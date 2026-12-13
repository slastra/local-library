import type { UIMessage } from 'ai'
import type { AboutRef, Hit, Page, ReadSummary, SearchResults, SourceRef, ToolSummary } from '../types/library'
import { HOUSE_LIBRARY } from './house'

type Part = UIMessage['parts'][number]

interface ToolPartLike {
  type: string
  toolName?: string
  state?: string
  input?: unknown
  output?: unknown
}

/** MCP tools come through the AI SDK as `dynamic-tool` parts named library_*. */
export function libraryToolName(part: Part): string | null {
  const p = part as ToolPartLike
  if (p.type !== 'dynamic-tool' || !p.toolName) return null
  return p.toolName.replace(/^library_/, '')
}

function structured<T>(output: unknown): T | null {
  if (!output || typeof output !== 'object') return null
  const sc = (output as { structuredContent?: unknown }).structuredContent
  return sc && typeof sc === 'object' ? sc as T : null
}

function isSummary(output: unknown): output is ToolSummary {
  return !!output && typeof output === 'object' && 'kind' in output
}

function hitRef(h: Hit) {
  return { library: h.library, path: h.path, title: h.title, source: h.source }
}

/** Cut a tool's full MCP result down to what the page shows. Idempotent. */
export function summarizeTool(name: string, input: unknown, output: unknown): ToolSummary {
  if (isSummary(output)) return output
  if (name === 'search') {
    const r = structured<SearchResults>(output)
    if (!r) return { kind: 'other' }
    const all = [...(r.titles ?? []), ...(r.hits ?? []), ...(r.documents ?? [])]
    return { kind: 'search', total: r.total ?? all.length, hits: all.slice(0, 8).map(hitRef) }
  }
  if (name === 'read_article') {
    const p = structured<Page>(output)
    if (!p) return { kind: 'other' }
    const s: ReadSummary = { kind: 'read', library: p.library, path: p.path, title: p.title, source: p.source }
    if (p.section?.title) s.section = p.section.title
    return s
  }
  if (name === 'find_title') {
    const t = structured<{ titles?: Array<{ title: string, path: string }> }>(output)
    const library = (input as { library?: string } | null)?.library ?? ''
    return { kind: 'titles', library, titles: (t?.titles ?? []).slice(0, 8) }
  }
  return { kind: 'other' }
}

/** The message as clients get it: same parts, tool outputs replaced by summaries. */
export function toDisplayParts(parts: Part[]): Part[] {
  return parts.map((part) => {
    const name = libraryToolName(part)
    if (!name) return part
    const p = part as ToolPartLike
    if (p.state !== 'output-available') return part
    return { ...part, output: summarizeTool(name, p.input, p.output) } as Part
  })
}

/** Every article the model opened, in order, once each. Works on full or display parts. */
export function collectSources(parts: Part[]): SourceRef[] {
  const seen = new Set<string>()
  const out: SourceRef[] = []
  for (const part of parts) {
    if (libraryToolName(part) !== 'read_article') continue
    const p = part as ToolPartLike
    if (p.state !== 'output-available') continue
    const s = summarizeTool('read_article', p.input, p.output)
    if (s.kind !== 'read' || !s.title) continue
    const key = `${s.library}/${s.path}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ library: s.library, path: s.path, title: s.title, source: s.source })
  }
  return out
}

/** The part type that carries the article a question is about. */
export const ABOUT_PART = 'data-about'

export function aboutOf(parts: Part[]): AboutRef | null {
  const part = parts.find(p => p.type === ABOUT_PART) as { data?: AboutRef } | undefined
  return part?.data ?? null
}

export function answerText(parts: Part[]): string {
  return parts.filter(p => p.type === 'text').map(p => (p as { text: string }).text).join('')
}

/**
 * The article path in a reader address, read from the URL's path. A router param would
 * drop a trailing slash, and some collections name pages that way (NHS medicines,
 * MedlinePlus). `skip` is how many segments come before the path: 2 for /read/<library>/,
 * 3 for /api/read/<library>/.
 */
export function articlePath(url: string, skip: number): string {
  const pathname = url.split(/[?#]/, 1)[0]!
  return pathname.split('/').slice(skip + 1).map(s => decodeURIComponent(s)).join('/')
}

// The server decodes an address before routing, so an escaped "?" or "#" in a page's name
// would start the query or the fragment. Those pages (Wikipedia and Wikiversity titles
// ending in "?") carry their path in ?path= instead, after a "-" placeholder.
function articleUrl(base: string, library: string, path: string, section?: string): string {
  const query: string[] = []
  let p = path.split('/').map(encodeURIComponent).join('/')
  if (/[?#]/.test(path)) {
    query.push(`path=${encodeURIComponent(path)}`)
    p = '-'
  }
  if (section) query.push(`section=${encodeURIComponent(section)}`)
  return `${base}/${encodeURIComponent(library)}/${p}${query.length ? `?${query.join('&')}` : ''}`
}

export function readerPath(library: string, path: string, section?: string): string {
  // The House shelf's items have their own pages.
  if (library === HOUSE_LIBRARY) return `/house/${encodeURIComponent(path)}`
  return articleUrl('/read', library, path, section)
}

export function readApiPath(library: string, path: string): string {
  return articleUrl('/api/read', library, path)
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function escapeLinkText(s: string): string {
  return s.replace(/[[\]]/g, '\\$&')
}

/** "Tear in sidewall - Bicycles Stack Exchange" → "Tear in sidewall": Q&A pages end with their site's name. */
export function shortTitle(title: string): string {
  return title.replace(/ - (?:[^-]{1,40} Stack Exchange|Stack Overflow|Super User|Server Fault|Ask Ubuntu)$/, '') || title
}

/**
 * Turn each "Source name: Article title" the model wrote into a link to the reader.
 * Matches the literal text of the sources that were read: titles hold parentheses and
 * colons, so a general "(X: Y)" pattern would cut them in the wrong place.
 */
export function linkifyCitations(text: string, sources: SourceRef[]): string {
  const byLabel = new Map<string, SourceRef>()
  for (const s of sources) {
    // The model usually drops a site's name from the end of a title, so both forms count.
    for (const title of new Set([s.title, shortTitle(s.title)])) {
      const label = `${s.source}: ${title}`
      if (!byLabel.has(label)) byLabel.set(label, s)
    }
  }
  if (!byLabel.size) return text
  const labels = [...byLabel.keys()].sort((a, b) => b.length - a.length)
  // Skip anything already inside a markdown link, then match the labels, longest first.
  const re = new RegExp(`\\[[^\\]]*\\]\\([^)]*\\)|${labels.map(escapeRegExp).join('|')}`, 'g')
  return text.replace(re, (m) => {
    const s = byLabel.get(m)
    return s ? `[${escapeLinkText(m)}](${readerPath(s.library, s.path)})` : m
  })
}
