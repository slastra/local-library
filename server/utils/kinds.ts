import type { Kind } from '../../shared/utils/kinds'
import { kindFor } from '../../shared/utils/kinds'
import { scraperOf } from './media'

/** The kind of each named collection (see shared/utils/kinds.ts). Scraper tags are cached. */
export async function kindsOf(names: string[]): Promise<Map<string, Kind>> {
  const pairs = await Promise.all(names.map(async n => [n, kindFor(n, await scraperOf(n))] as const))
  return new Map(pairs)
}
