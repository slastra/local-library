// A scripted model and library, switched on with LIBRARY_MOCK=1. Lets the pages and the
// tests run without the GPU: search, read, then a short cited answer, streamed slowly.
import { dynamicTool, jsonSchema } from 'ai'
import type { LanguageModel, ToolSet } from 'ai'
import type { Page, SearchResults } from '../../shared/types/library'

const PAGE: Page = {
  library: 'mock_water', source: 'Mock Water Guide', path: 'Boiling', title: 'Boiling water',
  text: '# Boiling water\n\nBring water to a rolling boil for one minute. Above 2,000 m, boil for three minutes.\n\n## Storage\n\nKeep boiled water in clean covered containers.',
  offset: 0, next_offset: 0, total_chars: 160,
  outline: [{ n: 1, level: 2, title: 'Storage', start: 100, end: 160 }]
}

export function mockSearch(query: string): SearchResults {
  return {
    query, total: 2,
    titles: [{ library: PAGE.library, source: PAGE.source, title: PAGE.title, path: PAGE.path, title_match: true, snippet: 'Bring water to a rolling boil for one minute.' }],
    hits: [{ library: PAGE.library, source: PAGE.source, title: 'Water storage', path: 'Storage', snippet: 'Keep boiled water in clean covered containers.' }]
  }
}

export function mockRead(library: string, path: string): Page {
  return { ...PAGE, library, path }
}

function result(text: string, structuredContent: unknown) {
  return { content: [{ type: 'text', text }], structuredContent, isError: false }
}

export function mockTools(): ToolSet {
  return {
    library_search: dynamicTool({
      description: 'Search the library',
      inputSchema: jsonSchema({ type: 'object', properties: { query: { type: 'string' } }, required: ['query'] }),
      execute: async (input) => {
        const q = (input as { query: string }).query
        return result(`2 results for "${q}"`, mockSearch(q))
      }
    }),
    library_read_article: dynamicTool({
      description: 'Read an article',
      inputSchema: jsonSchema({ type: 'object', properties: { library: { type: 'string' }, path: { type: 'string' } }, required: ['library', 'path'] }),
      execute: async (input) => {
        const a = input as { library: string, path: string }
        return result(PAGE.text, mockRead(a.library, a.path))
      }
    })
  }
}

const usage = { inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 10, text: 10, reasoning: 0 } }

export const MOCK_ANSWER = 'Bring the water to a **rolling boil for one minute** (Mock Water Guide: Boiling water).\n\n- Above 2,000 m, boil for three minutes (Mock Water Guide: Boiling water).\n- Store it in clean covered containers.'

/** Options: delayMs between chunks; script(step) overrides the default three-step script. */
export async function mockModel(opts: { delayMs?: number, failAt?: number, neverAnswer?: boolean } = {}): Promise<LanguageModel> {
  const { MockLanguageModelV4, simulateReadableStream } = await import('ai/test')
  const delay = opts.delayMs ?? 0
  return new MockLanguageModelV4({
    doStream: async ({ prompt, toolChoice }) => {
      const step = prompt.filter(m => m.role === 'tool').length
      if (opts.failAt === step) throw new Error('fetch failed')
      const chunks: unknown[] = [{ type: 'stream-start', warnings: [] }]
      const call = (id: string, toolName: string, input: unknown) => {
        chunks.push({ type: 'tool-call', toolCallId: id, toolName, input: JSON.stringify(input) })
        chunks.push({ type: 'finish', finishReason: { unified: 'tool-calls', raw: 'tool_calls' }, usage })
      }
      const forced = toolChoice?.type === 'none'
      if (!forced && (step === 0 || opts.neverAnswer)) {
        chunks.push({ type: 'reasoning-start', id: 'r' }, { type: 'reasoning-delta', id: 'r', delta: 'I should search the library.' }, { type: 'reasoning-end', id: 'r' })
        call(`s${step}`, 'library_search', { query: 'boil water safe' })
      } else if (!forced && step === 1) {
        call('r1', 'library_read_article', { library: 'mock_water', path: 'Boiling' })
      } else {
        chunks.push({ type: 'text-start', id: 't' })
        for (const word of MOCK_ANSWER.split(/(?<= )/)) chunks.push({ type: 'text-delta', id: 't', delta: word })
        chunks.push({ type: 'text-end', id: 't' }, { type: 'finish', finishReason: { unified: 'stop', raw: 'stop' }, usage })
      }
      return { stream: simulateReadableStream({ chunks, chunkDelayInMs: delay, initialDelayInMs: delay }) as never }
    }
  }) as unknown as LanguageModel
}
