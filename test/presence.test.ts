import { describe, expect, it } from 'vitest'
import type { Person } from '../shared/types/library'
import type { Lookup, Report } from '../server/utils/presence'
import { FORGET_MS, TYPING_MS, cleanTyping, cleanWhere, forgetGone, summarize } from '../server/utils/presence'

const people: Record<string, Person> = {
  mom: { id: 'mom', name: 'Mom', color: 'red' },
  dad: { id: 'dad', name: 'Dad', color: 'sky' }
}
const chats: Record<string, { title: string, listed: boolean }> = {
  shared: { title: 'Is the well water safe?', listed: true },
  secret: { title: 'Birthday present ideas', listed: false }
}
const lookup: Lookup = { person: id => people[id] ?? null, chat: id => chats[id] ?? null }

const NOW = 1_000_000
function report(r: Partial<Report>): Report {
  return { personId: null, device: '', show: true, where: null, typing: null, typingAt: 0, at: NOW, ...r }
}

describe('presence', () => {
  it('merges a person\'s tabs, newest place first, and counts guest devices once', () => {
    const reports = new Map<string, Report>([
      ['t1', report({ personId: 'mom', where: { kind: 'home', label: 'Home', path: '/' }, at: NOW - 5000 })],
      ['t2', report({ personId: 'mom', where: { kind: 'read', label: 'WikiMed: Burns', path: '/read/w/Burns' }, at: NOW })],
      ['t3', report({ device: 'phone', at: NOW })],
      ['t4', report({ device: 'phone', at: NOW })],
      ['t5', report({ device: 'tablet', at: NOW })],
      ['t6', report({ personId: 'dad', at: NOW })]
    ])
    const s = summarize(reports, new Set(['t1', 't2', 't3', 't4', 't5']), lookup, NOW)
    expect(s.guests).toBe(2)
    expect(s.people.map(p => p.name)).toEqual(['Mom'])
    expect(s.people[0]!.places.map(w => w.label)).toEqual(['WikiMed: Burns', 'Home'])
  })

  it('hides places for someone who keeps them to themselves', () => {
    const reports = new Map([['t1', report({ personId: 'dad', show: false, where: { kind: 'home', label: 'Home', path: '/' } })]])
    expect(summarize(reports, new Set(['t1']), lookup, NOW).people[0]!.places).toEqual([])
  })

  it('takes a conversation\'s title from the store, and keeps a private one private', () => {
    expect(cleanWhere({ kind: 'chat', label: 'made up', chatId: 'shared' }, lookup)).toEqual({ kind: 'chat', label: 'Is the well water safe?', path: '/q/shared', chatId: 'shared' })
    expect(cleanWhere({ kind: 'chat', chatId: 'secret' }, lookup)).toEqual({ kind: 'private', label: 'Asking privately' })
    expect(cleanWhere({ kind: 'chat', chatId: 'gone' }, lookup)).toBeNull()
    expect(cleanWhere({ kind: 'private', label: 'x' }, lookup)).toBeNull()
    expect(cleanWhere({ kind: 'read', label: '  a\n b ', path: '//evil.example' }, lookup)).toEqual({ kind: 'read', label: 'a b' })
  })

  it('shows typing for a few seconds, never in a private conversation', () => {
    expect(cleanTyping('secret', lookup)).toBeNull()
    expect(cleanTyping('shared', lookup)).toBe('shared')
    expect(cleanTyping('new', lookup)).toBe('new')
    const reports = new Map([['t1', report({ personId: 'mom', typing: 'shared', typingAt: NOW })]])
    expect(summarize(reports, new Set(['t1']), lookup, NOW + 1000).people[0]!.typing).toBe('shared')
    expect(summarize(reports, new Set(['t1']), lookup, NOW + TYPING_MS + 1).people[0]!.typing).toBeUndefined()
  })

  it('forgets tabs that went away a while ago, not ones still connected', () => {
    const reports = new Map([['gone', report({ at: NOW })], ['here', report({ at: NOW })]])
    forgetGone(reports, new Set(['here']), NOW + FORGET_MS + 1)
    expect([...reports.keys()]).toEqual(['here'])
  })
})
