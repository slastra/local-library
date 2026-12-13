import { beforeEach, describe, expect, it } from 'vitest'
import type { DisplayMessage } from '../shared/types/library'
import { openDb, useDb } from '../server/utils/db'
import { addClient, publishMessage, removeClient } from '../server/utils/hub'
import { MOCK_ANSWER, mockModel, mockTools } from '../server/utils/mock'
import * as store from '../server/utils/store'
import { pump, setAnswerDeps, stopMessage, whenIdle } from '../server/utils/worker'
import { answerText } from '../shared/utils/display'

function listen(chatId: string | null) {
  const events: Array<{ event: string, data: unknown }> = []
  const client = addClient(async (event, data) => {
    events.push({ event, data: JSON.parse(data) })
  }, chatId)
  return { events, client, messages: () => events.filter(e => e.event === 'message').map(e => e.data as DisplayMessage) }
}

async function drain() {
  for (let i = 0; i < 20; i++) {
    await whenIdle()
    await new Promise(r => setTimeout(r, 5))
  }
}

beforeEach(() => {
  useDb(openDb(':memory:'))
  setAnswerDeps(async () => ({ model: await mockModel({ delayMs: 1 }), withTools: fn => fn(mockTools()) }))
})

describe('worker', () => {
  it('answers queued questions in order and streams snapshots with rising revs', async () => {
    const a = store.createQuestion({ text: 'How long do I boil water?' })
    const b = store.createQuestion({ text: 'Second' })
    const tab = listen(a.chatId)
    const other = listen(b.chatId)
    pump()
    await drain()

    const msgs = tab.messages()
    expect(msgs.length).toBeGreaterThanOrEqual(2)
    expect(msgs.every(m => m.id === a.messageId)).toBe(true)
    const revs = msgs.map(m => m.rev)
    expect(revs).toEqual([...revs].sort((x, y) => x - y))
    expect(new Set(revs).size).toBe(revs.length)
    const last = msgs.at(-1)!
    expect(last.status).toBe('done')
    expect(answerText(last.parts)).toBe(MOCK_ANSWER)
    expect(last.sources).toHaveLength(1)
    // Clients never get article text, only summaries.
    expect(JSON.stringify(msgs)).not.toContain('rolling boil for one minute. Above')

    expect(other.messages().at(-1)!.status).toBe('done')
    expect(store.queueState()).toEqual({ running: null, waiting: [] })
    expect(store.searchAnswers('boil')).toHaveLength(2)
    expect(tab.events.some(e => e.event === 'feed')).toBe(true)
    removeClient(tab.client)
    removeClient(other.client)
  })

  it('gives a tab that joins mid-answer the answer so far', async () => {
    setAnswerDeps(async () => ({ model: await mockModel({ delayMs: 8 }), withTools: fn => fn(mockTools()) }))
    const a = store.createQuestion({ text: 'q' })
    pump()
    await new Promise(r => setTimeout(r, 250))
    const late = listen(a.chatId)
    await new Promise(r => setTimeout(r, 10))
    const snap = late.events.find(e => e.event === 'snapshot')!.data as { chat: { messages: DisplayMessage[] }, queue: { running: string } }
    const mid = snap.chat.messages.at(-1)!
    expect(mid.status).toBe('running')
    expect(mid.parts.length).toBeGreaterThan(0)
    expect(snap.queue.running).toBe(a.messageId)
    await drain()
    expect(late.messages().at(-1)!.status).toBe('done')
    expect(late.messages().at(-1)!.rev).toBeGreaterThan(mid.rev)
    removeClient(late.client)
  })

  it('stops the running answer and moves on to the next', async () => {
    setAnswerDeps(async () => ({ model: await mockModel({ delayMs: 8 }), withTools: fn => fn(mockTools()) }))
    const a = store.createQuestion({ text: 'q1' })
    const b = store.createQuestion({ text: 'q2' })
    pump()
    await new Promise(r => setTimeout(r, 120))
    expect(stopMessage(a.messageId)).toBe(true)
    await drain()
    expect(store.getDisplayMessage(a.messageId)!.status).toBe('stopped')
    expect(store.getDisplayMessage(b.messageId)!.status).toBe('done')
    expect(stopMessage(b.messageId)).toBe(false)
  })

  it('stops an answer that is still waiting, and tells its tabs', async () => {
    setAnswerDeps(async () => ({ model: await mockModel({ delayMs: 8 }), withTools: fn => fn(mockTools()) }))
    const a = store.createQuestion({ text: 'q1' })
    const b = store.createQuestion({ text: 'q2' })
    const tab = listen(b.chatId)
    pump()
    expect(stopMessage(b.messageId)).toBe(true)
    await new Promise(r => setTimeout(r, 0))
    expect(tab.messages().at(-1)?.status).toBe('stopped')
    await drain()
    expect(store.getDisplayMessage(a.messageId)!.status).toBe('done')
    const stopped = store.getDisplayMessage(b.messageId)!
    expect(stopped.status).toBe('stopped')
    expect(stopped.parts).toEqual([])
    // A stopped question does not hold up a follow-up.
    expect(() => store.addFollowUp(b.chatId, { text: 'again' })).not.toThrow()
  })

  it('never leaves an answer running when the work itself fails', async () => {
    setAnswerDeps(async () => {
      throw new Error('tools went away')
    })
    const a = store.createQuestion({ text: 'q1' })
    const tab = listen(a.chatId)
    pump()
    await drain()
    expect(store.getDisplayMessage(a.messageId)!.status).toBe('error')
    expect(tab.messages().at(-1)?.status).toBe('error')
    expect(() => store.addFollowUp(a.chatId, { text: 'again' })).not.toThrow()
  })

  it('survives its conversation being deleted mid-answer', async () => {
    setAnswerDeps(async () => ({ model: await mockModel({ delayMs: 8 }), withTools: fn => fn(mockTools()) }))
    const a = store.createQuestion({ text: 'q1' })
    const b = store.createQuestion({ text: 'q2' })
    pump()
    await new Promise(r => setTimeout(r, 60))
    store.deleteChat(a.chatId)
    await drain()
    expect(store.getDisplayMessage(a.messageId)).toBeNull()
    expect(store.getDisplayMessage(b.messageId)!.status).toBe('done')
  })

  it('tries once more when waking the model kills it', async () => {
    let n = 0
    const states = ['asleep', 'down', 'ready'] as const
    let probes = 0
    setAnswerDeps(
      async () => ({ model: await mockModel({ failAt: n++ === 0 ? 0 : undefined }), withTools: fn => fn(mockTools()) }),
      { probe: async () => states[Math.min(probes++, states.length - 1)]!, restart: async () => false, waitMs: 50 }
    )
    const q = store.createQuestion({ text: 'Asked while the model slept' })
    pump()
    await drain()
    const answer = store.getDisplayMessage(q.messageId)!
    expect(answer.status).toBe('done')
    expect(answerText(answer.parts)).toBe(MOCK_ANSWER)
    expect(n).toBe(2)
  })

  it('starts a sleeping model fresh and waits for it before asking', async () => {
    const log: string[] = []
    let state: 'asleep' | 'down' | 'ready' = 'asleep'
    setAnswerDeps(
      async () => {
        log.push(`ask:${state}`)
        return { model: await mockModel({ delayMs: 1 }), withTools: fn => fn(mockTools()) }
      },
      {
        probe: async () => state,
        restart: async () => {
          log.push('restart')
          state = 'down'
          setTimeout(() => state = 'ready', 15)
          return true
        },
        waitMs: 500
      }
    )
    const a = store.createQuestion({ text: 'Asked while the model slept' })
    const b = store.createQuestion({ text: 'Asked right after' })
    pump()
    await drain()
    expect(store.getDisplayMessage(a.messageId)!.status).toBe('done')
    expect(store.getDisplayMessage(b.messageId)!.status).toBe('done')
    // One restart, and no question reached the model until it was ready.
    expect(log).toEqual(['restart', 'ask:ready', 'ask:ready'])
  })

  it('does not try again when the model was awake', async () => {
    let n = 0
    setAnswerDeps(async () => ({ model: await mockModel({ failAt: n++ === 0 ? 0 : undefined }), withTools: fn => fn(mockTools()) }), { probe: async () => 'ready', waitMs: 50 })
    const q = store.createQuestion({ text: 'Fails for another reason' })
    pump()
    await drain()
    expect(store.getDisplayMessage(q.messageId)!.status).toBe('error')
    expect(n).toBe(1)
  })

  it('records a failure and keeps going', async () => {
    let n = 0
    setAnswerDeps(async () => ({ model: await mockModel({ failAt: n++ === 0 ? 0 : undefined }), withTools: fn => fn(mockTools()) }))
    const a = store.createQuestion({ text: 'q1' })
    const b = store.createQuestion({ text: 'q2' })
    pump()
    await drain()
    const failed = store.getDisplayMessage(a.messageId)!
    expect(failed.status).toBe('error')
    expect(failed.error).toMatch(/not running/)
    expect(store.getDisplayMessage(b.messageId)!.status).toBe('done')
    expect(store.requeue(a.messageId)).toBe(true)
    pump()
    await drain()
    expect(store.getDisplayMessage(a.messageId)!.status).toBe('done')
  })
})

describe('hub', () => {
  it('keeps only the newest state for a tab that cannot keep up', async () => {
    const a = store.createQuestion({ text: 'q1' })
    const sent: string[] = []
    let release: () => void = () => {}
    const blocked = new Promise<void>(r => release = r)
    const client = addClient(async (event, data) => {
      sent.push(event === 'message' ? `message:${(JSON.parse(data) as DisplayMessage).rev}` : event)
      if (event === 'snapshot') await blocked
    }, a.chatId)
    const base = store.getDisplayMessage(a.messageId)!
    for (let rev = 1; rev <= 50; rev++) publishMessage({ ...base, status: 'running', rev })
    release()
    await new Promise(r => setTimeout(r, 5))
    removeClient(client)
    // The snapshot, then one message: the newest, not fifty.
    expect(sent).toEqual(['snapshot', 'message:50'])
  })
})
