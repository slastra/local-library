import { convertToModelMessages, isStepCount, readUIMessageStream, streamText } from 'ai'
import type { LanguageModel, ToolSet, UIMessage } from 'ai'
import type { AboutRef, SourceRef } from '../../shared/types/library'
import { aboutOf, collectSources } from '../../shared/utils/display'
import { PROMPT } from './prompt'
import { limits } from './settings'

type Parts = UIMessage['parts']

export interface AnswerDeps {
  model: LanguageModel
  /** Opens the library tools for one answer and closes them afterwards. */
  withTools: <T>(fn: (tools: ToolSet) => Promise<T>) => Promise<T>
  steps?: number
}

export interface AnswerResult {
  parts: Parts
  sources: SourceRef[]
  outcome: 'done' | 'stopped' | 'error'
  error?: string
}

/** What the model is told about the article a question was asked beside. */
export function aboutNote(a: AboutRef): string {
  return `[I have the article "${a.title}" from ${a.source} open. My question is about it. `
    + `Read it first with library_read_article (library "${a.library}", path "${a.path}"), then answer.]\n\n`
}

const FINAL_NUDGE = 'Answer now from what you have read. Do not call any more tools.'

/**
 * What the model sees of earlier turns: no thinking, and tool results only from the most
 * recent answer, so a follow-up can use what was just read without carrying every article.
 */
export function historyForModel(history: UIMessage[]): UIMessage[] {
  const lastAssistant = history.findLastIndex(m => m.role === 'assistant' && m.parts.some(p => p.type === 'text'))
  const out: UIMessage[] = []
  history.forEach((m, i) => {
    // A question from the reader's ask panel names the article the person has open.
    const about = m.role === 'user' ? aboutOf(m.parts) : null
    let noted = false
    const parts = m.parts.filter((p) => {
      if (p.type === 'text') return (p as { text: string }).text.length > 0
      if (p.type === 'dynamic-tool') return i === lastAssistant && (p as { state: string }).state === 'output-available'
      return false
    }).map((p) => {
      if (!about || noted || p.type !== 'text') return p
      noted = true
      return { ...p, text: aboutNote(about) + (p as { text: string }).text }
    })
    if (parts.length) out.push({ ...m, parts })
  })
  return out
}

export async function runAnswer(
  job: { messageId: string, history: UIMessage[] },
  signal: AbortSignal,
  onState: (parts: Parts) => void,
  deps: AnswerDeps
): Promise<AnswerResult> {
  let parts: Parts = []
  let failure: string | undefined
  const steps = deps.steps ?? limits.steps

  try {
    await deps.withTools(async (tools) => {
      const result = streamText({
        model: deps.model,
        instructions: PROMPT,
        messages: await convertToModelMessages(historyForModel(job.history), { tools }),
        tools,
        reasoning: 'low',
        maxRetries: 0,
        maxOutputTokens: limits.outputTokens,
        abortSignal: signal,
        timeout: { totalMs: limits.totalMs, firstChunkMs: limits.firstChunkMs, chunkMs: limits.chunkMs },
        stopWhen: isStepCount(steps),
        // The last allowed step must be an answer, not another search. toolChoice keeps the
        // prompt prefix intact, so the model's cache of the conversation still applies.
        prepareStep: ({ stepNumber, messages }) => stepNumber < steps - 1
          ? undefined
          : { toolChoice: 'none', messages: [...messages, { role: 'user', content: FINAL_NUDGE }] },
        onError: ({ error }) => {
          failure = errorText(error)
        }
      })
      const stream = result.toUIMessageStream({
        sendReasoning: true,
        onError: (error) => {
          failure = errorText(error)
          return failure
        }
      })
      const seed: UIMessage = { id: job.messageId, role: 'assistant', parts: [] }
      const onError = (e: unknown) => {
        failure ??= errorText(e)
      }
      for await (const state of readUIMessageStream({ message: seed, stream, onError })) {
        parts = state.parts
        onState(parts)
      }
    })
  } catch (e) {
    failure ??= errorText(e)
  }

  // A stopped answer keeps what was written; half-finished tool calls are dropped.
  parts = parts.filter(p => p.type !== 'dynamic-tool' || ['output-available', 'output-error'].includes((p as { state: string }).state))
  const sources = collectSources(parts)
  if (signal.aborted) return { parts, sources, outcome: 'stopped' }
  if (failure) return { parts, sources, outcome: 'error', error: friendly(failure) }
  if (!parts.some(p => p.type === 'text' && (p as { text: string }).text.trim())) {
    return { parts, sources, outcome: 'error', error: 'The AI finished without writing an answer. Try again.' }
  }
  return { parts, sources, outcome: 'done' }
}

function errorText(e: unknown): string {
  if (e instanceof Error) return e.message || e.name
  return typeof e === 'string' ? e : JSON.stringify(e)
}

function friendly(message: string): string {
  if (/ECONNREFUSED|fetch failed|Cannot connect|connect/i.test(message)) return 'The AI or the library is not running right now. Search and the reader still work.'
  if (/timeout|timed out/i.test(message)) return 'The AI took too long and was stopped. Try again.'
  if (/context|exceed/i.test(message)) return 'This conversation got too long for the AI. Start a new question.'
  return `The AI ran into a problem: ${message.slice(0, 200)}`
}
