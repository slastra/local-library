// The search page's filters and sorting, kept free of I/O so they can be tested.
import type { Hit } from '../types/library'
import type { Collection } from './shelves'
import { shelfOf } from './shelves'

export interface SearchFilters {
  shelves: string[]
  kinds: string[]
  collections: string[]
}

export const SORTS = [
  { id: 'best', label: 'Best match', icon: 'i-lucide-target' },
  { id: 'title', label: 'Title A–Z', icon: 'i-lucide-arrow-down-wide-narrow' },
  { id: 'longest', label: 'Longest first', icon: 'i-lucide-align-left' },
  { id: 'shortest', label: 'Shortest first', icon: 'i-lucide-align-center' }
] as const
export type SortId = typeof SORTS[number]['id']

/** How many matches a sort other than "best" looks at: kiwix can only rank, not sort. */
export const SORT_WINDOW = 100

export function sortId(value: unknown): SortId {
  return SORTS.some(s => s.id === value) ? value as SortId : 'best'
}

/** A query value that may come once or repeated (?kind=a&kind=b), or comma-separated. */
export function listParam(value: unknown): string[] {
  const all = (Array.isArray(value) ? value : [value]).filter((v): v is string => typeof v === 'string')
  return [...new Set(all.flatMap(v => v.split(',')).map(v => v.trim()).filter(Boolean))]
}

// Sizes of one collection (wikipedia_en_all maxi and mini) answer the same searches.
const FLAVOUR = /_(maxi|mini|nopic|novid)$/

/**
 * The collections a filtered search covers: the intersection of the filters, with one size of
 * each collection (the largest). `null` means no filter is set: search the whole library.
 * An empty list means the filters exclude every collection.
 */
/** Kinds that are not library collections: past answers and the House shelf. */
const NOT_LIBRARY = new Set(['answers', 'house'])

export function resolveLibraries(collections: Collection[], kindOf: (name: string) => string, f: SearchFilters): string[] | null {
  const libraryKinds = f.kinds.filter(k => !NOT_LIBRARY.has(k))
  // Only kinds that are not collections (past answers, the House shelf): no library at all.
  if (f.kinds.length && !libraryKinds.length) return []
  if (!f.shelves.length && !libraryKinds.length && !f.collections.length) {
    return null
  }
  const chosen = collections.filter(c =>
    (!f.shelves.length || f.shelves.includes(shelfOf(c.name).id))
    && (!libraryKinds.length || libraryKinds.includes(kindOf(c.name)))
    && (!f.collections.length || f.collections.includes(c.name)))
  const best = new Map<string, Collection>()
  for (const c of chosen) {
    const key = c.name.replace(FLAVOUR, '')
    const have = best.get(key)
    // A collection picked by name is kept even when a bigger size of it exists.
    if (!have || (c.articles > have.articles && !f.collections.includes(have.name))) best.set(key, c)
  }
  return [...best.values()].map(c => c.name)
}

/** Whether past answers belong in these results. */
/** The House shelf is searched unless a collection is picked or the kinds leave it out. Shelves narrow it. */
export function includesHouse(f: SearchFilters): boolean {
  if (f.collections.length) return false
  return !f.kinds.length || f.kinds.includes('house')
}

export function includesAnswers(f: SearchFilters): boolean {
  if (f.shelves.length || f.collections.length) return false
  return !f.kinds.length || f.kinds.includes('answers')
}

export function sortHits(hits: Hit[], sort: SortId): Hit[] {
  if (sort === 'best') return hits
  const words = (h: Hit) => h.words ?? 0
  const by: Record<Exclude<SortId, 'best'>, (a: Hit, b: Hit) => number> = {
    title: (a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base', numeric: true }),
    longest: (a, b) => words(b) - words(a),
    shortest: (a, b) => (words(a) || Infinity) - (words(b) || Infinity)
  }
  return [...hits].sort(by[sort])
}

/** Kiwix marks the matched words with <b>. Split them out as text, never as HTML. */
export function snippetParts(snippet?: string): { text: string, mark: boolean }[] {
  if (!snippet) return []
  const parts: { text: string, mark: boolean }[] = []
  const tidy = (s: string) => s.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, '\'').replace(/\s+/g, ' ')
  let rest = snippet
  for (;;) {
    const m = /<b>([\s\S]*?)<\/b>/i.exec(rest)
    if (!m) break
    if (m.index) parts.push({ text: tidy(rest.slice(0, m.index)), mark: false })
    parts.push({ text: tidy(m[1]!), mark: true })
    rest = rest.slice(m.index + m[0].length)
  }
  if (rest) parts.push({ text: tidy(rest), mark: false })
  const out = parts.filter(p => p.text)
  if (out.length) {
    out[0]!.text = out[0]!.text.trimStart()
    out.at(-1)!.text = out.at(-1)!.text.trimEnd()
  }
  return out.filter(p => p.text)
}

/** About how long a page takes to read, at 230 words a minute. */
export function readingTime(words?: number): string {
  if (!words) return ''
  const minutes = Math.max(1, Math.round(words / 230))
  return minutes < 60 ? `${minutes} min read` : `${Math.round(minutes / 60)} h read`
}

// Words too common to be worth marking.
const STOP = new Set(['and', 'the', 'not', 'how', 'what', 'why', 'when', 'who', 'which', 'can', 'for', 'with', 'does', 'are',
  'you', 'your', 'from', 'into', 'that', 'this', 'there', 'should', 'would', 'about'])

/** The words of a query worth marking: no one- or two-letter words, no common words. */
export function queryTerms(query: string): string[] {
  const words = query.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []
  return [...new Set(words.filter(w => w.length > 2 && !STOP.has(w)))]
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Text split around the query's words, for titles and past answers (kiwix marks only its
 * snippets). A word matches at the start of a word, so "burn" marks "burns" and "Burned".
 */
export function markTerms(text: string, terms: string[]): { text: string, mark: boolean }[] {
  if (!text) return []
  if (!terms.length) return [{ text, mark: false }]
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${terms.map(escapeRegExp).join('|')})[\\p{L}\\p{N}]*`, 'giu')
  const parts: { text: string, mark: boolean }[] = []
  let last = 0
  for (const m of text.matchAll(re)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index), mark: false })
    parts.push({ text: m[0], mark: true })
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push({ text: text.slice(last), mark: false })
  return parts
}

/** A snippet with the query's words marked: kiwix's own marks when it sent them, else ours. */
export function markSnippet(snippet: string | undefined, terms: string[]): { text: string, mark: boolean }[] {
  const parts = snippetParts(snippet)
  if (parts.some(p => p.mark)) return parts
  return markTerms(parts.map(p => p.text).join(''), terms)
}

/**
 * Website crawls keep one page under several addresses (with and without a query string), so
 * a search finds it several times. One per title is enough for those collections.
 */
export function dropRepeatedPages(hits: Hit[], repeats: (h: Hit) => boolean): Hit[] {
  const seen = new Set<string>()
  return hits.filter((h) => {
    if (!repeats(h)) return true
    const key = `${h.library}|${h.title.trim().toLowerCase()}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
