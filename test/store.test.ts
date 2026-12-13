import { beforeEach, describe, expect, it } from 'vitest'
import type { UIMessage } from 'ai'
import { openDb, useDb } from '../server/utils/db'
import * as store from '../server/utils/store'

const text = (t: string) => [{ type: 'text', text: t }] as UIMessage['parts']

beforeEach(() => {
  useDb(openDb(':memory:'))
})

describe('store', () => {
  it('queues a question, runs it in order and saves the answer', () => {
    const a = store.createQuestion({ text: 'How long do I boil water?', asker: 'Sam', token: 't1' })
    const b = store.createQuestion({ text: 'Second question', token: 't2' })
    expect(store.queueState()).toEqual({ running: null, waiting: [a.messageId, b.messageId] })
    expect(store.hasPending('t1')).toBe(true)

    const job = store.claimNext()!
    expect(job.messageId).toBe(a.messageId)
    expect(job.history).toHaveLength(1)
    expect(job.history[0]!.role).toBe('user')
    expect(store.queueState()).toEqual({ running: a.messageId, waiting: [b.messageId] })

    store.finish(a.messageId, 'done', text('One minute at a rolling boil.'), [])
    expect(store.hasPending('t1')).toBe(false)
    const chat = store.getChat(a.chatId)!
    expect(chat.chat.title).toBe('How long do I boil water?')
    expect(chat.chat.asker).toBe('Sam')
    expect(chat.messages.map(m => [m.role, m.status])).toEqual([['user', 'done'], ['assistant', 'done']])
  })

  it('finds past answers by word stem, listed conversations only', () => {
    const a = store.createQuestion({ text: 'How long do I boil water?' })
    store.finish(store.claimNext()!.messageId, 'done', text('Boil for one minute.'), [])
    const hidden = store.createQuestion({ text: 'Private boiling question', listed: false })
    store.finish(store.claimNext()!.messageId, 'done', text('Also boil it.'), [])

    const hits = store.searchAnswers('boiling water')
    expect(hits.map(h => h.chatId)).toEqual([a.chatId])
    expect(store.listFeed().map(c => c.id)).toEqual([a.chatId])
    expect(store.getChat(hidden.chatId)).not.toBeNull()
    expect(store.searchAnswers('"; DROP')).toEqual([])
  })

  it('refuses a follow-up while an answer is pending, then carries history', () => {
    const a = store.createQuestion({ text: 'q1' })
    expect(() => store.addFollowUp(a.chatId, { text: 'q2' })).toThrow(/still being answered/)
    store.finish(store.claimNext()!.messageId, 'done', text('a1'), [])
    store.addFollowUp(a.chatId, { text: 'q2' })
    const job = store.claimNext()!
    expect(job.history.map(m => m.role)).toEqual(['user', 'assistant', 'user'])
  })

  it('gives rising revs across queued, running, done and a retry', () => {
    const a = store.createQuestion({ text: 'q' })
    const queued = store.getDisplayMessage(a.messageId)!.rev
    store.claimNext()
    const running = store.getDisplayMessage(a.messageId)!.rev
    store.finish(a.messageId, 'error', [], [], 'boom')
    const failed = store.getDisplayMessage(a.messageId)!
    expect(failed.error).toBe('boom')
    expect(store.requeue(a.messageId)).toBe(true)
    const again = store.getDisplayMessage(a.messageId)!.rev
    expect([queued, running, failed.rev, again]).toEqual([...[queued, running, failed.rev, again]].sort((x, y) => x - y))
    expect(new Set([queued, running, failed.rev, again]).size).toBe(4)
    expect(store.requeue(a.messageId)).toBe(false)
  })

  it('retries an interrupted answer once after a restart', () => {
    const a = store.createQuestion({ text: 'q' })
    store.claimNext()
    expect(store.recoverOnBoot()).toBe(1)
    store.claimNext()
    expect(store.recoverOnBoot()).toBe(0)
    expect(store.getDisplayMessage(a.messageId)!.status).toBe('error')
  })

  it('hides, deletes and purges', () => {
    const a = store.createQuestion({ text: 'boil water' })
    store.finish(store.claimNext()!.messageId, 'done', text('boil'), [])
    store.setHidden(a.chatId, true)
    expect(store.getChat(a.chatId)).toBeNull()
    expect(store.searchAnswers('boil')).toEqual([])
    store.setHidden(a.chatId, false)
    expect(store.searchAnswers('boil')).toHaveLength(1)
    expect(store.deleteChat(a.chatId)).toBe(true)
    expect(store.searchAnswers('boil')).toEqual([])

    const u = store.createQuestion({ text: 'private', listed: false })
    expect(store.purgeUnlisted(-1000)).toBe(0) // still pending
    store.finish(store.claimNext()!.messageId, 'done', text('x'), [])
    expect(store.purgeUnlisted(-1000)).toBe(1)
    expect(store.getChat(u.chatId)).toBeNull()
  })

  it('lists all conversations for admin, including unlisted and hidden', () => {
    const listed = store.createQuestion({ text: 'First question', asker: 'Sam' })
    const unlisted = store.createQuestion({ text: 'Unlisted question', listed: false })
    const hidden = store.createQuestion({ text: 'Hidden question' })
    store.setHidden(hidden.chatId, true)

    const rows = store.listAdminChats()
    expect(rows).toHaveLength(3)
    expect(new Set(rows.map(r => r.id))).toEqual(new Set([listed.chatId, unlisted.chatId, hidden.chatId]))
    expect(rows.find(r => r.id === listed.chatId)).toMatchObject({ title: 'First question', asker: 'Sam', listed: 1, hidden: 0 })
    expect(rows.find(r => r.id === unlisted.chatId)).toMatchObject({ listed: 0, hidden: 0 })
    expect(rows.find(r => r.id === hidden.chatId)).toMatchObject({ listed: 1, hidden: 1 })
    expect(store.listAdminChats(2)).toHaveLength(2)
  })

  it('returns the latest assistant answer record with unstripped parts and sources', () => {
    expect(store.getLastAnswer('missing')).toBeNull()

    const a = store.createQuestion({ text: 'First question' })
    store.finish(store.claimNext()!.messageId, 'done', text('First answer'), [])

    const followUpId = store.addFollowUp(a.chatId, { text: 'Second question' })
    store.claimNext()
    const toolPart: UIMessage['parts'][number] = {
      type: 'dynamic-tool',
      toolName: 'library_search',
      toolCallId: 'c1',
      state: 'output-available',
      input: { query: 'water' },
      output: { content: [{ type: 'text', text: 'raw tool output' }] }
    }
    const sources = [{ library: 'ready.gov_en_all', path: 'www.ready.gov/water', title: 'Water', source: 'Ready.gov' }]
    store.finish(followUpId, 'done', [toolPart, ...text('Second answer')], sources)

    const record = store.getLastAnswer(a.chatId)!
    expect(record.status).toBe('done')
    expect(record.error).toBeNull()
    expect(record.finishedAt).not.toBeNull()
    expect(record.sources).toEqual(sources)
    expect(record.parts).toEqual([toolPart, ...text('Second answer')])
  })
})
