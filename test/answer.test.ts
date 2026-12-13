import { describe, expect, it } from 'vitest'
import type { UIMessage } from 'ai'
import { historyForModel, runAnswer } from '../server/utils/answer'
import type { AnswerDeps } from '../server/utils/answer'
import { MOCK_ANSWER, mockModel, mockTools } from '../server/utils/mock'
import { answerText } from '../shared/utils/display'

const question: UIMessage[] = [{ id: 'u1', role: 'user', parts: [{ type: 'text', text: 'How long do I boil water?' }] }]

async function deps(opts: Parameters<typeof mockModel>[0] = {}, steps?: number): Promise<AnswerDeps> {
  return { model: await mockModel(opts), withTools: fn => fn(mockTools()), steps }
}

describe('runAnswer', () => {
  it('searches, reads, answers, and reports every state on the way', async () => {
    const states: number[] = []
    const r = await runAnswer({ messageId: 'm1', history: question }, new AbortController().signal, p => states.push(p.length), await deps())
    expect(r.outcome).toBe('done')
    expect(answerText(r.parts)).toBe(MOCK_ANSWER)
    expect(r.sources).toEqual([{ library: 'mock_water', path: 'Boiling', title: 'Boiling water', source: 'Mock Water Guide' }])
    const tools = r.parts.filter(p => p.type === 'dynamic-tool') as Array<{ toolName: string, state: string, output: { structuredContent: unknown } }>
    expect(tools.map(t => [t.toolName, t.state])).toEqual([['library_search', 'output-available'], ['library_read_article', 'output-available']])
    expect(tools[1]!.output.structuredContent).toMatchObject({ title: 'Boiling water' })
    expect(r.parts.some(p => p.type === 'reasoning')).toBe(true)
    expect(states.length).toBeGreaterThan(10)
  })

  it('forces an answer on the last allowed step', async () => {
    const r = await runAnswer({ messageId: 'm1', history: question }, new AbortController().signal, () => {}, await deps({ neverAnswer: true }, 3))
    expect(r.outcome).toBe('done')
    expect(r.parts.filter(p => p.type === 'dynamic-tool')).toHaveLength(2)
    expect(answerText(r.parts)).toBe(MOCK_ANSWER)
  })

  it('keeps what was written when stopped', async () => {
    const abort = new AbortController()
    let seen = 0
    const r = await runAnswer({ messageId: 'm1', history: question }, abort.signal, (p) => {
      if (answerText(p).length > 20 && !seen++) abort.abort()
    }, await deps({ delayMs: 2 }))
    expect(r.outcome).toBe('stopped')
    expect(answerText(r.parts).length).toBeGreaterThan(20)
    expect(answerText(r.parts).length).toBeLessThan(MOCK_ANSWER.length)
    expect(r.sources).toHaveLength(1)
  })

  it('reports a friendly error when the model is unreachable', async () => {
    const r = await runAnswer({ messageId: 'm1', history: question }, new AbortController().signal, () => {}, await deps({ failAt: 1 }))
    expect(r.outcome).toBe('error')
    expect(r.error).toMatch(/not running right now/)
    expect(r.parts.filter(p => p.type === 'dynamic-tool')).toHaveLength(1)
  })
})

describe('historyForModel', () => {
  it('tells the model which article a question was asked beside', () => {
    const about = { library: 'wikipedia_en_all_maxi', path: 'Bowline', title: 'Bowline', source: 'Wikipedia' }
    const h = [
      { id: 'u1', role: 'user', parts: [{ type: 'data-about', data: about }, { type: 'text', text: 'Is it safe for climbing?' }] },
      { id: 'a1', role: 'assistant', parts: [{ type: 'text', text: 'No.' }] },
      { id: 'u2', role: 'user', parts: [{ type: 'text', text: 'Why not?' }] }
    ] as UIMessage[]
    const out = historyForModel(h)
    expect(out[0]!.parts).toHaveLength(1)
    const first = (out[0]!.parts[0] as { text: string }).text
    expect(first).toContain('library "wikipedia_en_all_maxi", path "Bowline"')
    expect(first.endsWith('Is it safe for climbing?')).toBe(true)
    expect((out[2]!.parts[0] as { text: string }).text).toBe('Why not?')
    // The stored message is left as the person wrote it.
    expect((h[0]!.parts[1] as { text: string }).text).toBe('Is it safe for climbing?')
  })

  it('drops thinking, and tool results from all but the latest answer', () => {
    const tool = (id: string, state = 'output-available') => ({ type: 'dynamic-tool', toolName: 'library_search', toolCallId: id, state, input: {}, output: {} })
    const h = [
      { id: 'u1', role: 'user', parts: [{ type: 'text', text: 'q1' }] },
      { id: 'a1', role: 'assistant', parts: [{ type: 'step-start' }, { type: 'reasoning', text: 'hmm' }, tool('t1'), { type: 'text', text: 'a1' }] },
      { id: 'u2', role: 'user', parts: [{ type: 'text', text: 'q2' }] },
      { id: 'a2', role: 'assistant', parts: [tool('t2'), tool('t3', 'input-available'), { type: 'text', text: 'a2' }] },
      { id: 'a3', role: 'assistant', parts: [] },
      { id: 'u3', role: 'user', parts: [{ type: 'text', text: 'q3' }] }
    ] as UIMessage[]
    const out = historyForModel(h)
    expect(out.map(m => m.id)).toEqual(['u1', 'a1', 'u2', 'a2', 'u3'])
    expect(out[1]!.parts.map(p => p.type)).toEqual(['text'])
    expect(out[3]!.parts.map(p => (p as { toolCallId?: string }).toolCallId ?? p.type)).toEqual(['t2', 'text'])
  })
})
