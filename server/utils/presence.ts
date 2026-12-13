import type { Person, PresenceState, Present, Where } from '../../shared/types/library'

// Who has the library open, and where. Each browser tab reports its page, its person and
// whether it is typing; the tab's live stream says whether it is still there. Kept in
// memory only: nothing about who looked at what is saved.

export interface Report {
  personId: string | null
  /** The device's token, only to count guests' devices once. Never sent out. */
  device: string
  /** False when the person keeps where they are to themselves. */
  show: boolean
  where: Where | null
  /** Where they are typing (a conversation id, or "new") and when they last typed. */
  typing: string | null
  typingAt: number
  /** When this tab last reported or typed. */
  at: number
}

export const TYPING_MS = 6_000
/** A tab whose stream is gone is forgotten after this, unless it comes back. */
export const FORGET_MS = 60_000

export interface Lookup {
  person: (id: string) => Person | null
  /** A conversation's title and whether it is on the shared list; null when it is gone or hidden. */
  chat: (id: string) => { title: string, listed: boolean } | null
}

/**
 * Check a page a tab reports. The client's word is taken only for labels of pages anyone can
 * open; a conversation's title and privacy come from the store.
 */
export function cleanWhere(w: Partial<Where> | null | undefined, lookup: Lookup): Where | null {
  if (!w || typeof w.kind !== 'string') return null
  const kinds: Where['kind'][] = ['home', 'questions', 'chat', 'read', 'search', 'shelves', 'guide', 'house', 'other']
  if (!kinds.includes(w.kind)) return null
  if (w.kind === 'chat') {
    const chat = typeof w.chatId === 'string' ? lookup.chat(w.chatId) : null
    if (!chat) return null
    if (!chat.listed) return { kind: 'private', label: 'Asking privately' }
    return { kind: 'chat', label: chat.title, path: `/q/${w.chatId}`, chatId: w.chatId }
  }
  const label = typeof w.label === 'string' ? w.label.replace(/\s+/g, ' ').trim().slice(0, 120) : ''
  const path = typeof w.path === 'string' && w.path.startsWith('/') && !w.path.startsWith('//') ? w.path.slice(0, 500) : undefined
  return { kind: w.kind, label: label || 'In the library', ...(path ? { path } : {}) }
}

/** Typing in a private conversation shows nowhere. */
export function cleanTyping(t: unknown, lookup: Lookup): string | null {
  if (t === 'new') return 'new'
  if (typeof t !== 'string' || !t) return null
  const chat = lookup.chat(t)
  return chat?.listed ? t : null
}

/** The presence everyone sees: one entry per person across their tabs, and a guest count. */
export function summarize(reports: Map<string, Report>, connected: Set<string>, lookup: Lookup, now = Date.now()): PresenceState {
  const byPerson = new Map<string, Report[]>()
  const guests = new Set<string>()
  for (const [client, r] of reports) {
    if (!connected.has(client)) continue
    if (!r.personId) {
      guests.add(r.device || client)
      continue
    }
    byPerson.set(r.personId, [...(byPerson.get(r.personId) ?? []), r])
  }
  const people: Present[] = []
  for (const [id, tabs] of byPerson) {
    const person = lookup.person(id)
    if (!person) continue
    tabs.sort((a, b) => b.at - a.at)
    const show = tabs.every(t => t.show)
    const places: Where[] = []
    if (show) {
      for (const t of tabs) {
        if (t.where && !places.some(p => p.kind === t.where!.kind && p.path === t.where!.path && p.label === t.where!.label)) places.push(t.where)
      }
    }
    const typer = tabs.find(t => t.typing && now - t.typingAt < TYPING_MS)
    const entry: Present = { id, name: person.name, color: person.color, places }
    if (typer?.typing) entry.typing = typer.typing
    people.push(entry)
  }
  people.sort((a, b) => a.name.localeCompare(b.name))
  return { people, guests: guests.size }
}

/** Drop tabs that went away a while ago. */
export function forgetGone(reports: Map<string, Report>, connected: Set<string>, now = Date.now()) {
  for (const [client, r] of reports) {
    if (!connected.has(client) && now - r.at > FORGET_MS) reports.delete(client)
  }
}
