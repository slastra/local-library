import type { Hit, SearchResults } from '../types/library'

/**
 * One list from a library search: title matches (collections without a full-text index,
 * such as video channels), then full-text hits, then PDF documents. An entry found more
 * than one way appears once.
 */
export function mergeHits(lib: SearchResults | null | undefined): Hit[] {
  if (!lib) return []
  const seen = new Set<string>()
  return [...(lib.titles ?? []), ...(lib.hits ?? []), ...(lib.documents ?? [])].filter((h) => {
    const key = `${h.library}/${h.path}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
