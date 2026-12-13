import type { Page } from '../../../../shared/types/library'
import { LibraryError, callLibrary } from '../../../utils/llm'
import { bookFor, isPdfPath, looksLikeApp, mediaPage, pdfTitle, rawUrl } from '../../../utils/media'
import { settings } from '../../../utils/settings'
import { articlePath } from '../../../../shared/utils/display'

// How much of an article one request returns. Nearly every article fits; a longer one
// continues from next_offset.
const BUDGET = 120_000

// One article for a person to read: text with its pictures, tables and formulas, and the
// section list. Entries with no text (videos, scanned PDFs, simulations) come back with
// `media` instead. It comes from the library server's reader endpoint, not from the tools the
// AI uses, whose text is plainer on purpose.
export default defineEventHandler(async (event): Promise<Page> => {
  const library = getRouterParam(event, 'library', { decode: true })!
  const query = getQuery(event)
  // A page whose name has a "?" or "#" comes in ?path= (see readerPath).
  const asked = typeof query.path === 'string' && query.path ? query.path : articlePath(event.path, 3)
  // A Gutenberg cover page is what search finds; the reader opens the book itself.
  const path = await bookFor(library, asked)
  const offset = typeof query.offset === 'string' && Number(query.offset) > 0 ? Number(query.offset) : 0

  // One named section, as the emergency guides ask for: just that part, as plain text.
  if (typeof query.section === 'string' && query.section) {
    try {
      return await callLibrary<Page>('read_article', { library, path, max_chars: 30_000, section: query.section })
    } catch (e) {
      if (e instanceof LibraryError) throw createError({ statusCode: 404, statusMessage: e.message.slice(0, 200) })
      throw createError({ statusCode: 503, statusMessage: 'The library is not running right now' })
    }
  }

  if (settings.mock) {
    try {
      return await callLibrary<Page>('read_article', { library, path })
    } catch (e) {
      throw createError({ statusCode: e instanceof LibraryError ? 404 : 503, statusMessage: 'This article could not be opened' })
    }
  }

  const params = new URLSearchParams({ library, path, offset: String(offset), max_chars: String(BUDGET) })
  let res: Response
  try {
    res = await fetch(`${settings.readUrl}?${params}`, { signal: AbortSignal.timeout(30_000) })
  } catch {
    throw createError({ statusCode: 503, statusMessage: 'The library is not running right now' })
  }
  if (res.status === 404) {
    // No text to read: a scanned PDF, a video, a simulation. Show it as what it is.
    const media = offset ? null : await mediaPage(library, path)
    if (media) return media
    const body = await res.json().catch(() => null) as { error?: string } | null
    throw createError({ statusCode: 404, statusMessage: (body?.error ?? 'This article could not be opened').slice(0, 200) })
  }
  if (!res.ok) throw createError({ statusCode: 503, statusMessage: 'The library is not running right now' })
  const page = await res.json() as Page
  if (!offset && await looksLikeApp(library, page)) return await mediaPage(library, path) ?? page
  // A PDF with a text layer reads as text; the file itself is offered beside it.
  if (isPdfPath(path)) {
    page.media = { kind: 'pdf', src: rawUrl(library, path), text: true }
    if (/\.pdf$/i.test(page.title)) page.title = pdfTitle(path)
  }
  return page
})
