import type { ChatDetail, ChatSummary, DisplayMessage, ModelState, Person, PresenceState, QueueState, Snapshot } from '#shared/types/library'

// One live stream per tab. It always carries the feed, the queue and the model's state,
// and the messages of the conversation this tab is looking at, if any.
let handle: EventStreamHandle | null = null
let watching: string | null = null

function mergeMessages(have: DisplayMessage[], incoming: DisplayMessage[]): DisplayMessage[] {
  const old = new Map(have.map(m => [m.id, m]))
  return incoming.map((m) => {
    const prev = old.get(m.id)
    return prev && prev.rev > m.rev ? prev : m
  })
}

export function useLive() {
  const people = useState<Person[]>('live:people', () => [])
  const presence = useState<PresenceState>('live:presence', () => ({ people: [], guests: 0 }))
  /** Changes when anything on the House shelf changes, so its pages can refetch. */
  const house = useState('live:house', () => 0)
  const feed = useState<ChatSummary[]>('live:feed', () => [])
  const queue = useState<QueueState>('live:queue', () => ({ running: null, waiting: [] }))
  const model = useState<ModelState>('live:model', () => 'ready')
  const chat = useState<ChatDetail | null>('live:chat', () => null)
  const online = useState('live:online', () => true)

  function onEvent(name: string, data: unknown) {
    if (name === 'snapshot') {
      const s = data as Snapshot
      people.value = s.people
      presence.value = s.presence
      feed.value = s.feed
      queue.value = s.queue
      model.value = s.model
      if (s.chat && s.chat.chat.id === watching) {
        const have = chat.value?.chat.id === watching ? chat.value.messages : []
        chat.value = { chat: s.chat.chat, messages: mergeMessages(have, s.chat.messages) }
      }
    } else if (name === 'house') {
      house.value = Number(data) || Date.now()
    } else if (name === 'presence') {
      presence.value = data as PresenceState
    } else if (name === 'people') {
      people.value = data as Person[]
    } else if (name === 'feed') {
      feed.value = data as ChatSummary[]
    } else if (name === 'queue') {
      queue.value = data as QueueState
    } else if (name === 'model') {
      model.value = data as ModelState
    } else if (name === 'message') {
      const m = data as DisplayMessage
      const c = chat.value
      if (!c || c.chat.id !== m.chatId) return
      const i = c.messages.findIndex(x => x.id === m.id)
      if (i < 0) c.messages.push(m)
      else if (c.messages[i]!.rev < m.rev) c.messages[i] = m
    }
  }

  /** Open the stream once per tab; safe to call from every page. */
  function start() {
    if (!import.meta.client || handle) return
    handle = useEventStream(
      () => `/api/events?tab=${presenceTab()}${watching ? `&chat=${encodeURIComponent(watching)}` : ''}`,
      onEvent,
      ['snapshot', 'house', 'presence', 'people', 'feed', 'queue', 'model', 'message', 'ping'],
      (open) => { online.value = open }
    )
    // Phones drop background connections without telling the page. The server pings every
    // 20 s, so a long silence on return means the stream is dead.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && handle && handle.quietFor() > 30_000) handle.restart()
    })
  }

  /** Follow one conversation (or none). The stream reconnects to carry its messages. */
  function watchChat(id: string | null) {
    if (!import.meta.client || watching === id) return
    watching = id
    if (handle) handle.restart()
    else start()
  }

  return { house, people, feed, queue, model, chat, online, start, watchChat }
}
