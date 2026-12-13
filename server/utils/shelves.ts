import type { Collection } from '../../shared/utils/shelves'
import { callLibrary } from './llm'

interface Listed { name: string, title: string, description?: string, articles?: number, date?: string }

let cached: { at: number, collections: Collection[] } | undefined

/** Every collection the library holds. Kept for a few minutes: it changes only when a download finishes. */
export async function listCollections(now = Date.now()): Promise<Collection[]> {
  if (cached && now - cached.at < 5 * 60_000) return cached.collections
  const { libraries } = await callLibrary<{ libraries: Listed[] }>('list_libraries', {})
  const seen = new Set<string>()
  const collections = (libraries ?? []).filter(l => !seen.has(l.name) && seen.add(l.name)).map(l => ({
    name: l.name, title: l.title || l.name, description: l.description ?? '', articles: l.articles ?? 0, date: l.date
  }))
  if (collections.length) cached = { at: now, collections }
  return collections
}
