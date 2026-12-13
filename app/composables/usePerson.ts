import type { Person } from '#shared/types/library'
import type { PersonColor } from '#shared/utils/people'

// Who is using this device: someone from the household list, or nobody ("just browsing").
// The choice is kept on the device; the list itself arrives over the live stream. A random
// device token also lets this device stop its own answers. No accounts, no passwords.
export function usePerson() {
  const people = useState<Person[]>('live:people', () => [])
  const personId = useState<string>('person:id', () => '')
  const token = useState('person:token', () => '')
  const ready = useState('person:ready', () => false)
  const toast = useToast()

  const me = computed(() => people.value.find(p => p.id === personId.value) ?? null)
  const name = computed(() => me.value?.name ?? '')

  onMounted(() => {
    if (ready.value) return
    ready.value = true
    let t = localStorage.getItem('library:token')
    if (!t) {
      t = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
      localStorage.setItem('library:token', t)
    }
    token.value = t
    personId.value = localStorage.getItem('library:person') ?? ''
    // Devices from before the household list kept a typed name; it becomes a person.
    const old = localStorage.getItem('library:name')?.trim()
    if (old && !personId.value) void add(old, 'sky', true)
    localStorage.removeItem('library:name')
  })

  function choose(id: string | null) {
    personId.value = id ?? ''
    if (id) localStorage.setItem('library:person', id)
    else localStorage.removeItem('library:person')
  }

  /** Add someone to the household list (or find them, if the name is taken) and be them. */
  async function add(personName: string, color: PersonColor, quiet = false): Promise<Person | null> {
    try {
      const { person } = await $fetch<{ person: Person }>('/api/people', { method: 'POST', body: { name: personName, color } })
      if (!people.value.some(p => p.id === person.id)) people.value = [...people.value, person]
      choose(person.id)
      return person
    } catch (e) {
      const err = e as { data?: { statusMessage?: string } }
      if (!quiet) toast.add({ title: err.data?.statusMessage ?? 'That name could not be added', color: 'warning', icon: 'i-lucide-circle-alert' })
      return null
    }
  }

  /** A person's color, for showing who asked; none when they're not on the list. */
  const colorOf = (id: string | undefined) => id ? people.value.find(p => p.id === id)?.color : undefined

  // `ready`: this device's choice has been read, so "nobody" really means nobody picked.
  return { people, personId, me, name, token, ready, choose, add, colorOf }
}
