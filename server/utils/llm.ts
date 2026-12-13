import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createMCPClient } from '@ai-sdk/mcp'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import type { ToolSet } from 'ai'
import type { AnswerDeps } from './answer'
import { withHouse } from './houseTools'
import { mockModel, mockRead, mockSearch, mockTools } from './mock'
import { settings } from './settings'

async function openLibrary() {
  return createMCPClient({ transport: { type: 'http', url: settings.mcpUrl } })
}

/**
 * The library tools for one job. A client is opened per job and closed after it: kiwix-mcp
 * ends idle sessions after 30 minutes and a client does not start a new one by itself.
 * Tools are named library_* because the evaluated prompt calls them that. The House shelf
 * comes in through search and read_article (see houseTools.ts).
 */
async function withLibraryTools<T>(fn: (tools: ToolSet) => Promise<T>): Promise<T> {
  const mcp = await openLibrary()
  try {
    const tools = await mcp.tools()
    return await fn(withHouse(Object.fromEntries(Object.entries(tools).map(([name, tool]) => [`library_${name}`, tool])) as ToolSet))
  } finally {
    await mcp.close().catch(() => {})
  }
}

export async function answerDeps(): Promise<AnswerDeps> {
  if (settings.mock) return { model: await mockModel({ delayMs: 25 }), withTools: fn => fn(withHouse(mockTools())) }
  const llama = createOpenAICompatible({ name: 'llamacpp', baseURL: `${settings.llamaUrl}/v1`, includeUsage: true })
  return { model: llama('local'), withTools: withLibraryTools }
}

interface ToolResult {
  content?: Array<{ type: string, text?: string }>
  structuredContent?: unknown
  isError?: boolean
}

/** One library call from the pages (search box, reader), outside any answer. */
export async function callLibrary<T>(name: 'search' | 'read_article' | 'find_title' | 'list_libraries', args: Record<string, unknown>): Promise<T> {
  if (settings.mock) {
    if (name === 'search') return mockSearch(String(args.query)) as T
    if (name === 'read_article') return mockRead(String(args.library), String(args.path)) as T
    return {} as T
  }
  const mcp = await openLibrary()
  try {
    const tools = await mcp.tools()
    const tool = tools[name]
    if (!tool?.execute) throw new Error(`The library has no ${name} tool`)
    const out = await tool.execute(args, { toolCallId: `page-${name}`, messages: [], context: {} }) as ToolResult
    if (out.isError || !out.structuredContent) {
      throw new LibraryError(out.content?.find(c => c.type === 'text')?.text ?? 'The library returned nothing')
    }
    return out.structuredContent as T
  } finally {
    await mcp.close().catch(() => {})
  }
}

export class LibraryError extends Error {}

/**
 * Start the model's service again instead of waking the model in place. llama-server sizes
 * the model to the free video memory only when it starts; a wake reuses that first layout,
 * whatever the desktop has taken since, so it either runs out of memory and dies or leaves
 * the desktop less than its margin. A fresh start takes about as long as a wake and fits
 * the model to what is free now. False when no unit is configured or systemd refused.
 */
export async function restartModel(): Promise<boolean> {
  const unit = settings.llamaUnit
  if (!unit || settings.mock) return false
  try {
    await promisify(execFile)('systemctl', ['restart', unit], { timeout: 30_000 })
    return true
  } catch (e) {
    console.warn(`[library] could not restart ${unit}; waking the model in place:`, e instanceof Error ? e.message : e)
    return false
  }
}

/** asleep: llama-server unloaded the model after its idle time; down: not running at all. */
export async function probeModel(): Promise<'ready' | 'asleep' | 'down'> {
  if (settings.mock) return 'ready'
  try {
    // /props does not wake the model or reset its idle timer.
    const res = await fetch(`${settings.llamaUrl}/props`, { signal: AbortSignal.timeout(2500) })
    if (!res.ok) return 'down'
    const props = await res.json() as { is_sleeping?: boolean }
    return props.is_sleeping ? 'asleep' : 'ready'
  } catch {
    return 'down'
  }
}
