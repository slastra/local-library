import type { RouteLocationNormalizedLoaded } from 'vue-router'
import type { PresenceState, Present, Where } from '#shared/types/library'
import { EMERGENCY } from '~/data/emergency'

// Who else has the library open, and where. This tab reports its page and its person; the
// live stream brings back everyone's (see server/utils/presence.ts).

let tabId = ''
/** This tab's id: new for each tab and each reload, never stored. */
export function presenceTab(): string {
  if (!tabId) tabId = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return tabId
}

export function sendPresence(body: Record<string, unknown>) {
  if (!import.meta.client) return
  $fetch('/api/presence', { method: 'POST', body: { tab: presenceTab(), ...body } }).catch(() => {})
}

/** The place a page is, from its address alone. Pages that know a better label set it. */
export function whereFromRoute(route: RouteLocationNormalizedLoaded): Where {
  const p = route.path
  if (p === '/') return { kind: 'home', label: 'Home', path: '/' }
  if (p === '/ask') return { kind: 'questions', label: 'Questions', path: '/ask' }
  if (p.startsWith('/q/')) return { kind: 'chat', label: '', chatId: String(route.params.id ?? '') }
  if (p === '/search') return { kind: 'search', label: 'Searching', path: '/search' }
  if (p === '/shelves') return { kind: 'shelves', label: 'Shelves', path: '/shelves' }
  if (p.startsWith('/help/')) {
    const guide = EMERGENCY.find(t => t.slug === route.params.topic)
    return { kind: 'guide', label: guide ? `Emergency guide: ${guide.title}` : 'Emergency guides', path: p }
  }
  if (p.startsWith('/read/')) return { kind: 'read', label: 'Reading', path: route.fullPath }
  if (p.startsWith('/house')) return { kind: 'house', label: 'House shelf', path: p }
  return { kind: 'other', label: 'In the library', path: p }
}

export function usePresence() {
  const state = useState<PresenceState>('live:presence', () => ({ people: [], guests: 0 }))
  const here = useState<{ route: string, where: Where } | null>('presence:here', () => null)
  const show = useState('presence:show', () => true)
  const { personId } = usePerson()
  const route = useRoute()

  /** Everyone else from the household who is here (this device's person is left out). */
  const others = computed(() => state.value.people.filter(p => p.id !== personId.value))
  /** Guest devices other than this one. */
  const guests = computed(() => Math.max(0, state.value.guests - (personId.value ? 0 : 1)))

  /** A page with a better label than its address gives (the reader: the article's title). */
  function setHere(where: Where) {
    here.value = { route: route.path, where }
  }

  function setShow(v: boolean) {
    show.value = v
    localStorage.setItem('library:show-where', v ? 'on' : 'off')
  }

  /** Others who have this conversation open. */
  const inChat = (id: string): Present[] => others.value.filter(p => p.places.some(w => w.chatId === id))
  /** Others typing a follow-up in this conversation. */
  const typingIn = (id: string): Present[] => others.value.filter(p => p.typing === id)
  /** Others on this exact page (the reader). */
  const atPath = (path: string): Present[] => others.value.filter(p => p.places.some(w => w.path === path))

  return { state, here, show, others, guests, setHere, setShow, inChat, typingIn, atPath }
}

/** Run once, in the layout: report this tab's person and page whenever they change. */
export function usePresenceReporter() {
  const route = useRoute()
  const { personId, token } = usePerson()
  const { here, show } = usePresence()
  const { online } = useLive()

  const where = computed<Where>(() => here.value?.route === route.path ? here.value.where : whereFromRoute(route))
  let timer: ReturnType<typeof setTimeout> | undefined
  const report = () => {
    clearTimeout(timer)
    timer = setTimeout(() => sendPresence({ personId: personId.value || null, device: token.value, show: show.value, where: where.value }), 250)
  }

  onMounted(() => {
    show.value = localStorage.getItem('library:show-where') !== 'off'
    watch([where, personId, show, token], report, { deep: true, immediate: true })
    // After a reconnect the server may have restarted and forgotten this tab.
    watch(online, (v) => {
      if (v) report()
    })
  })
}

/**
 * Tell the others while this box has text in it, at most every three seconds, and stop
 * once it is empty (sent or cleared) or the page goes away.
 */
export function useTypingReport(input: Ref<string>, where: () => string) {
  let last = 0
  let typing = false
  watch(input, (v) => {
    const now = Date.now()
    if (v.trim()) {
      if (now - last > 3000) {
        last = now
        typing = true
        sendPresence({ typing: where() })
      }
    } else if (typing) {
      typing = false
      last = 0
      sendPresence({ typing: null })
    }
  })
  onBeforeUnmount(() => {
    if (typing) sendPresence({ typing: null })
  })
}
