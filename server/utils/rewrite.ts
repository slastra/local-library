import { generateText } from 'ai'
import type { LanguageModel } from 'ai'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import type { RewriteMode } from '../../shared/utils/rewrite'
import { settings } from './settings'
import { borrowModel } from './worker'

// Rewriting part of a note in the House shelf's editor: one short request to the library's
// model, outside the question queue's conversations. It keeps the writer's markdown.

const KEEP = 'Keep the markdown formatting (bold, italics, lists, links) as it is, and add none. Reply with the new text only: no preamble, no quotation marks, no notes.'

const ASK: Record<RewriteMode, { instructions: string, tokens: number }> = {
  fix: { instructions: `Fix the spelling, grammar and punctuation of the text. Change nothing else. ${KEEP}`, tokens: 800 },
  simplify: { instructions: `Rewrite the text in plain words and short sentences, so anyone in the family can follow it. Keep every fact, number and step. ${KEEP}`, tokens: 800 },
  shorter: { instructions: `Make the text shorter by cutting words that are not needed. Keep every fact, number and step. ${KEEP}`, tokens: 600 },
  longer: { instructions: `Make the text a little longer and clearer, by explaining what it already says. Do not add facts, numbers or steps that are not in it. ${KEEP}`, tokens: 900 },
  summarize: { instructions: 'Summarize the text in a few sentences that keep its key facts and numbers. Write it as the note itself, in the same voice, not about the text (never "The text says"). Reply with the summary only: no preamble, no notes.', tokens: 400 }
}

let modelOverride: LanguageModel | null = null
/** Tests supply a scripted model. */
export function setRewriteModel(m: LanguageModel | null) {
  modelOverride = m
}

function model(): LanguageModel {
  if (modelOverride) return modelOverride
  return createOpenAICompatible({ name: 'llamacpp', baseURL: `${settings.llamaUrl}/v1` })('local')
}

/** Strip what a model tends to wrap its reply in: a preamble, quotes, bold the writer never used. */
export function cleanRewrite(out: string, input = ''): string {
  let t = out.trim()
  t = t.replace(/^(here is|here's)[^\n:]*:\s*\n+/i, '')
  if (/^(["“]).*(["”])$/s.test(t) && !t.slice(1, -1).includes('"') && !/^["“]/.test(input.trim())) t = t.slice(1, -1)
  for (const mark of ['**', '__', '*', '_']) {
    const inner = t.slice(mark.length, -mark.length)
    if (t.length > mark.length * 2 && t.startsWith(mark) && t.endsWith(mark) && !inner.includes(mark) && !input.trim().startsWith(mark)) {
      t = inner
      break
    }
  }
  return t.trim()
}

export async function rewrite(mode: RewriteMode, text: string, signal?: AbortSignal): Promise<string> {
  if (settings.mock && !modelOverride) return text
  const { instructions, tokens } = ASK[mode]
  return borrowModel(async () => {
    const { text: out } = await generateText({
      model: model(),
      instructions,
      prompt: text,
      // llama.cpp ignores reasoning_effort; its chat template takes this instead. Thinking
      // would spend the whole allowance before a word of the reply.
      providerOptions: { llamacpp: { chat_template_kwargs: { enable_thinking: false } } },
      maxOutputTokens: tokens,
      maxRetries: 0,
      abortSignal: signal,
      timeout: { totalMs: 120_000 }
    })
    return cleanRewrite(out, text)
  }, signal)
}
