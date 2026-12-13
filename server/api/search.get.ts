import type { Hit, SearchResults } from '../../shared/types/library'
import { shelfOf } from '../../shared/utils/shelves'
import type { SearchFilters } from '../../shared/utils/search'
import { SORT_WINDOW, includesAnswers, includesHouse, listParam, resolveLibraries, sortId } from '../../shared/utils/search'
import { searchHouse } from '../utils/house'
import { kindsOf } from '../utils/kinds'
import { callLibrary } from '../utils/llm'
import { listCollections } from '../utils/shelves'
import { searchAnswers } from '../utils/store'

const PAGE = 20

// Past answers and the House shelf first (instant, no AI), then the library itself, narrowed by the filters:
//   q        the words
//   shelf    shelf ids, kind kind ids, in collection names (each repeatable or comma-separated)
//   sort     best (kiwix's ranking, paged by offset) or title/longest/shortest, which the page
//            sorts within the top SORT_WINDOW matches, fetched here in one go
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const q = String(query.q ?? '').trim().slice(0, 200)
  const filters: SearchFilters = { shelves: listParam(query.shelf), kinds: listParam(query.kind), collections: listParam(query.in) }
  const sort = sortId(query.sort)
  const offset = Math.max(0, Math.floor(Number(query.offset)) || 0)
  const all = await listCollections().catch(() => [])
  // One chosen collection is still reported as the scope, as the shelves page links to it.
  const scope = filters.collections.length === 1 ? all.find(c => c.name === filters.collections[0]) ?? null : null
  const base = { query: q, scope, filters, sort }
  if (!q) return { ...base, answers: [], house: [], library: null, libraryError: null }

  const kinds = await kindsOf(all.map(c => c.name))
  const libraries = resolveLibraries(all, n => kinds.get(n)?.id ?? 'other', filters)
  const answers = offset === 0 && includesAnswers(filters) ? searchAnswers(q) : []
  const house = offset === 0 && includesHouse(filters) ? searchHouse(q, { shelves: filters.shelves, limit: 8 }) : []
  if (libraries && !libraries.length) return { ...base, answers, house, library: { query: q, total: 0, hits: [] } satisfies SearchResults, libraryError: null }

  const ask = (at: number, limit: number) =>
    callLibrary<SearchResults>('search', { query: q, limit, offset: at, ...(libraries ? { libraries } : {}) })
  try {
    let library: SearchResults
    if (sort === 'best') {
      library = await ask(offset, PAGE)
    } else {
      // Kiwix ranks but cannot sort: gather the top matches and let the page sort them.
      library = await ask(0, 25)
      let next = library.next_offset
      while (next && library.hits.length < SORT_WINDOW) {
        const more = await ask(next, 25)
        library.hits.push(...(more.hits ?? []))
        next = more.next_offset
      }
      library.hits = library.hits.slice(0, SORT_WINDOW)
      delete library.next_offset
    }
    // Some libraries index their own listing pages ("_categories_partials_…"). Not for readers.
    const tag = (list?: Hit[]) => list?.filter(h => !h.title.startsWith('_') && !h.path.startsWith('_'))
      .map(h => ({ ...h, shelf: shelfOf(h.library).id, kind: kinds.get(h.library)?.id ?? 'other' }))
    library.hits = tag(library.hits) ?? []
    library.titles = tag(library.titles)
    library.documents = tag(library.documents)
    return { ...base, answers, house, library, libraryError: null }
  } catch (e) {
    return { ...base, answers, house, library: null, libraryError: e instanceof Error ? e.message : 'The library did not answer' }
  }
})
