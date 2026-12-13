import type { ToolSet } from 'ai'
import { dynamicTool, jsonSchema } from 'ai'
import type { Hit, HouseHit, Page, SearchResults } from '../../shared/types/library'
import { HOUSE_LIBRARY, HOUSE_SOURCE, houseKind } from '../../shared/utils/house'
import { readHouse, searchHouse } from './house'

// The House shelf, through the AI's library tools. The evaluated prompt names only
// library_search and library_read_article, so the House shelf comes in through those two:
// search adds the house's matches to the library's, in the same format, and read_article
// with library "house" reads an item from the store. The prompt stays word for word.

interface ToolResult {
  content?: Array<{ type: string, text?: string }>
  structuredContent?: unknown
  isError?: boolean
}

const plain = (snippet: string) => snippet.replace(/<\/?b>/g, '').replace(/\s+/g, ' ').trim()

const toHit = (h: HouseHit): Hit => ({ library: HOUSE_LIBRARY, source: HOUSE_SOURCE, title: h.title, path: h.id, snippet: h.snippet, words: h.words })

function listing(hits: HouseHit[]): string {
  return hits.map(h => `\n- ${h.title} (${HOUSE_SOURCE}, ${houseKind(h.kind).label.toLowerCase()}${h.asker ? `, added by ${h.asker}` : ''})\n  library: ${HOUSE_LIBRARY}  path: ${h.id}${h.snippet ? `\n  ${plain(h.snippet)}` : ''}`).join('')
}

/**
 * The house's matches with a library search result. Matches on every word go first: those
 * are about this house ("our generator"). Matches on some words go last, at most two.
 */
export function withHouseResults(out: ToolResult, query: string, libraries?: string[]): ToolResult {
  if (libraries?.length && !libraries.includes(HOUSE_LIBRARY)) return out
  const strong = searchHouse(query, { strict: true, limit: 3 })
  const weak = strong.length ? [] : searchHouse(query, { limit: 2 })
  if (!strong.length && !weak.length) return out
  const text = out.content?.find(c => c.type === 'text')?.text ?? ''
  const head = strong.length ? `On the house's own shelf (things this household added):${listing(strong)}\n\n` : ''
  const tail = weak.length ? `\n\nMaybe related, on the house's own shelf:${listing(weak)}` : ''
  const sc = (out.structuredContent ?? { query, total: 0, hits: [] }) as SearchResults
  return {
    ...out,
    isError: false,
    content: [{ type: 'text', text: head + text + tail }],
    structuredContent: { ...sc, hits: [...strong.map(toHit), ...(sc.hits ?? []), ...weak.map(toHit)] }
  }
}

/** read_article for an item on the House shelf, in kiwix-mcp's format. */
export function readHouseArticle(args: { path?: string, offset?: number, max_chars?: number }): ToolResult {
  const max = Math.min(30_000, Math.max(1000, Number(args.max_chars) || 8000))
  const r = readHouse(String(args.path ?? ''), Math.max(0, Number(args.offset) || 0), max)
  if (!r) return { isError: true, content: [{ type: 'text', text: 'That is not on the house\'s shelf. Search again to find its path.' }] }
  const { item } = r
  const lines = [`# ${item.title}`, `Source: ${HOUSE_SOURCE} (library ${HOUSE_LIBRARY}, path ${item.id})`]
  const about = [item.asker && `Added by ${item.asker}.`, `${houseKind(item.kind).label}: ${item.files.map(f => f.name).join(', ')}.`].filter(Boolean).join(' ')
  lines.push(about)
  const { start } = r
  if (start > 0 || r.next) lines.push(`Characters ${start}-${start + r.text.length} of ${r.total}.`)
  let text = `${lines.join('\n')}\n\n${r.text}`
  if (r.next) text += `\n\n[Continues: call read_article with offset ${r.next} for the next part.]`
  text += `\n\n[When you use this, cite it as (${HOUSE_SOURCE}: ${item.title}).]`
  const page: Page = { library: HOUSE_LIBRARY, source: HOUSE_SOURCE, path: item.id, title: item.title, text: r.text, offset: start, next_offset: r.next, total_chars: r.total }
  return { isError: false, content: [{ type: 'text', text }], structuredContent: page }
}

/** The library tools with the House shelf added to search and read_article. */
export function withHouse(tools: ToolSet): ToolSet {
  const search = tools.library_search
  const read = tools.library_read_article
  const out: ToolSet = { ...tools }
  if (search?.execute) {
    out.library_search = dynamicTool({
      description: search.description ?? 'Search the library',
      inputSchema: search.inputSchema ?? jsonSchema({ type: 'object' }),
      execute: async (input, opts) => {
        const a = input as { query?: string, libraries?: string[] }
        const others = a.libraries?.filter(l => l !== HOUSE_LIBRARY)
        // Only the house was asked for: no need to ask kiwix.
        const res = a.libraries?.length && !others?.length
          ? { content: [{ type: 'text', text: `No library results for "${a.query}".` }], structuredContent: { query: a.query, total: 0, hits: [] } }
          : await search.execute!({ ...a, ...(a.libraries ? { libraries: others } : {}) }, opts) as ToolResult
        return withHouseResults(res, String(a.query ?? ''), a.libraries)
      }
    })
  }
  if (read?.execute) {
    out.library_read_article = dynamicTool({
      description: read.description ?? 'Read an article',
      inputSchema: read.inputSchema ?? jsonSchema({ type: 'object' }),
      execute: async (input, opts) => {
        const a = input as { library?: string, path?: string, offset?: number, max_chars?: number }
        return a.library === HOUSE_LIBRARY ? readHouseArticle(a) : read.execute!(input, opts)
      }
    })
  }
  return out
}
