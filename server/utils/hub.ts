// Live updates. Every browser tab holds one stream; it gets a snapshot when it connects
// and then named events. Each client has a latest-wins slot per thing that can change, so
// a phone on a bad connection gets the newest state when it catches up, not a backlog.
import type { ChatDetail, DisplayMessage, ModelState, PresenceState, Snapshot, Where } from '../../shared/types/library'
import { getPerson, listPeople } from './people'
import type { Lookup, Report } from './presence'
import { TYPING_MS, cleanTyping, cleanWhere, forgetGone, summarize } from './presence'
import { chatInfo, getChat, listFeed, queueState } from './store'

export interface Client {
  /** The tab's own id, which its presence reports carry. */
  tab: string | null
  chatId: string | null
  push: (event: string, data: string) => Promise<unknown>
  pending: Map<string, { event: string, data: string }>
  busy: boolean
  closed: boolean
}

const clients = new Set<Client>()
/** The running answer as last published, so a tab that joins mid-answer starts from it. */
const live = new Map<string, DisplayMessage>()
let model: ModelState = 'ready'

function send(c: Client, key: string, event: string, data: string) {
  if (c.closed) return
  c.pending.set(key, { event, data })
  if (!c.busy) void flush(c)
}

async function flush(c: Client) {
  c.busy = true
  try {
    while (c.pending.size && !c.closed) {
      const [key, item] = c.pending.entries().next().value!
      c.pending.delete(key)
      await c.push(item.event, item.data)
    }
  } catch {
    removeClient(c)
  } finally {
    c.busy = false
  }
}

function broadcast(key: string, event: string, value: unknown, only?: (c: Client) => boolean) {
  if (!clients.size) return
  const data = JSON.stringify(value)
  for (const c of clients) {
    if (!only || only(c)) send(c, key, event, data)
  }
}

export function addClient(push: Client['push'], chatId: string | null, tab: string | null = null): Client {
  const c: Client = { tab, chatId, push, pending: new Map(), busy: false, closed: false }
  clients.add(c)
  send(c, 'snapshot', 'snapshot', JSON.stringify(snapshotFor(chatId)))
  if (tab) publishPresence()
  return c
}

export function removeClient(c: Client) {
  if (c.closed) return
  c.closed = true
  c.pending.clear()
  clients.delete(c)
  if (c.tab) publishPresence()
}

export function clientCount(): number {
  return clients.size
}

/** One conversation as saved, with a running answer as last published. */
export function chatFor(chatId: string): ChatDetail | null {
  const chat = getChat(chatId)
  if (chat) chat.messages = chat.messages.map(m => live.get(m.id) ?? m)
  return chat
}

export function snapshotFor(chatId: string | null): Snapshot {
  return { presence: presence(), people: listPeople(), feed: listFeed(), queue: queueState(), model, chat: chatId ? chatFor(chatId) : null }
}

/** Drop a running answer whose conversation is gone. */
export function forgetMessage(id: string) {
  live.delete(id)
}

/** Publish one message to the tabs showing its conversation. */
export function publishMessage(m: DisplayMessage) {
  if (m.status === 'running') live.set(m.id, m)
  else live.delete(m.id)
  broadcast(`message:${m.id}`, 'message', m, c => c.chatId === m.chatId)
}

export function publishFeed() {
  broadcast('feed', 'feed', listFeed())
  broadcast('queue', 'queue', queueState())
}

/** Something was added to, changed on, or taken off the House shelf. Pages refetch. */
export function publishHouse() {
  broadcast('house', 'house', Date.now())
}

/** The household list changed: someone was added, renamed or hidden. */
export function publishPeople() {
  broadcast('people', 'people', listPeople())
}

export function publishModel(state: ModelState) {
  if (state === model) return
  model = state
  broadcast('model', 'model', state)
}

export function modelState(): ModelState {
  return model
}

export function ping() {
  for (const c of clients) send(c, 'ping', 'ping', '1')
}

// Presence: who has the library open, and where (see presence.ts).
const reports = new Map<string, Report>()
const lookup: Lookup = { person: getPerson, chat: chatInfo }
let presenceTimer: ReturnType<typeof setTimeout> | null = null
let typingTimer: ReturnType<typeof setTimeout> | null = null

function connectedTabs(): Set<string> {
  const tabs = new Set<string>()
  for (const c of clients) if (c.tab) tabs.add(c.tab)
  return tabs
}

export function presence(now = Date.now()): PresenceState {
  const connected = connectedTabs()
  forgetGone(reports, connected, now)
  return summarize(reports, connected, lookup, now)
}

/** Send presence to every tab, at most once a second however many reports come in. */
export function publishPresence() {
  if (presenceTimer) return
  presenceTimer = setTimeout(() => {
    presenceTimer = null
    broadcast('presence', 'presence', presence())
  }, 1000)
}

export interface PresenceReport {
  personId?: string | null
  device?: string
  show?: boolean
  where?: Partial<Where> | null
  /** A conversation id or "new" while typing; null when the box was emptied or sent. */
  typing?: string | null
}

/** A tab says who it is, where, or that it is typing. */
export function reportPresence(tab: string, r: PresenceReport, now = Date.now()) {
  const had = reports.get(tab)
  const next: Report = had ?? { personId: null, device: '', show: true, where: null, typing: null, typingAt: 0, at: now }
  if (r.personId !== undefined) next.personId = r.personId && getPerson(r.personId) ? r.personId : null
  if (typeof r.device === 'string') next.device = r.device.slice(0, 64)
  if (typeof r.show === 'boolean') next.show = r.show
  if (r.where !== undefined) next.where = cleanWhere(r.where, lookup)
  if (r.typing !== undefined) {
    next.typing = cleanTyping(r.typing, lookup)
    next.typingAt = next.typing ? now : 0
    // Clear "is typing" once they stop, without waiting for another report.
    if (next.typing) {
      if (typingTimer) clearTimeout(typingTimer)
      typingTimer = setTimeout(() => {
        typingTimer = null
        publishPresence()
      }, TYPING_MS + 100)
    }
  }
  next.at = now
  reports.set(tab, next)
  publishPresence()
}
