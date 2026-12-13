import type { DropdownMenuItem } from '@nuxt/ui'
import { personAvatar } from '#shared/utils/people'

/**
 * The menu items for saying who is using this device, shared by the sidebar's user menu and
 * the name chip in the ask box and forms. `adding` opens the add-someone dialog.
 */
export function usePersonMenu() {
  const { people, me, personId, choose } = usePerson()
  const { show, setShow } = usePresence()
  const adding = ref(false)

  /** Keep the menu open, so a switch can be seen to change. */
  const stay = (e: Event) => e.preventDefault()

  /** The household, each in their color, with a check on the one this device is. */
  const household = computed<DropdownMenuItem[]>(() => people.value.map(p => ({
    label: p.name,
    type: 'checkbox' as const,
    checked: p.id === personId.value,
    avatar: personAvatar(p.name, p.color),
    onUpdateChecked: () => choose(p.id)
  })))

  const browsing = computed<DropdownMenuItem>(() => ({
    label: 'Just browsing',
    icon: 'i-lucide-user',
    type: 'checkbox' as const,
    checked: !me.value,
    onUpdateChecked: () => choose(null)
  }))

  const addSomeone: DropdownMenuItem = {
    label: 'Add someone…',
    icon: 'i-lucide-user-plus',
    onSelect: () => {
      adding.value = true
    }
  }

  const showReading = computed<DropdownMenuItem>(() => ({
    label: 'Show what I\'m reading',
    icon: 'i-lucide-eye',
    type: 'checkbox' as const,
    checked: show.value,
    onUpdateChecked: (v: boolean) => setShow(v),
    onSelect: stay
  }))

  return { me, adding, household, browsing, addSomeone, showReading, stay }
}
