import type { Page, PageMedia, Video } from '../../shared/types/library'
import { settings } from './settings'
import { listCollections } from './shelves'

// Entries the text reader cannot read: PDFs, the video pages of YouTube-channel collections,
// and pages that only work as their own app (PhET simulations, file libraries, single-page
// sites). The reader shows each the way it is meant to be seen instead of an error.

/** An entry's address under the app's /kiwix proxy, as the browser loads it. */
export function rawUrl(library: string, path: string): string {
  return `/kiwix/raw/${encodeURIComponent(library)}/content/${path.split('/').map(encodeURIComponent).join('/')}`
}

/** The same address as a page in kiwix-serve's own viewer, for an app that needs its frame. */
export function contentUrl(library: string, path: string): string {
  return `/kiwix/content/${encodeURIComponent(library)}/${path.split('/').map(encodeURIComponent).join('/')}`
}

async function fetchRaw(library: string, path: string): Promise<Response | null> {
  try {
    const res = await fetch(`${settings.kiwixUrl}${rawUrl(library, path)}`, { signal: AbortSignal.timeout(15_000) })
    return res.ok ? res : null
  } catch {
    return null
  }
}

async function json<T>(library: string, path: string): Promise<T | null> {
  const res = await fetchRaw(library, path)
  return res ? await res.json().catch(() => null) as T | null : null
}

const scrapers = new Map<string, Promise<string>>()

/** The tool that built a collection ("youtube2zim 3.5.0", "sotoki v3.1.1"), from its metadata. */
export function scraperOf(library: string): Promise<string> {
  let known = scrapers.get(library)
  if (!known) {
    known = (async () => {
      try {
        const res = await fetch(`${settings.kiwixUrl}/kiwix/raw/${encodeURIComponent(library)}/meta/Scraper`, { signal: AbortSignal.timeout(5000) })
        return res.ok ? (await res.text()).trim() : ''
      } catch {
        return ''
      }
    })()
    scrapers.set(library, known)
  }
  return known
}

/**
 * Collections whose short pages are apps rather than articles: file libraries (nautilus),
 * Gutenberg's book browser, PhET simulations, YouTube channels, LibreTexts' front pages.
 */
const APP_SCRAPERS = /^(nautiluszim|gutenberg2zim|openzim\/phet|phet2zim|youtube2zim|mindtouch2zim)\b/

/** A page the text reader found almost nothing in, from a collection built as an app. */
export async function looksLikeApp(library: string, page: Page): Promise<boolean> {
  return page.total_chars < 600 && APP_SCRAPERS.test(await scraperOf(library))
}

/** A readable title from a PDF's file name: "farming_for_boys_1868.pdf" becomes "Farming for boys 1868". */
export function pdfTitle(path: string): string {
  const name = decodeURIComponent(path.split('/').at(-1) ?? path).replace(/\.pdf$/i, '').replace(/[_+]+|-(?=\S)/g, ' ').replace(/\s+/g, ' ').trim()
  return name ? name[0]!.toUpperCase() + name.slice(1) : path
}

/**
 * Gutenberg's search entries are cover pages ("Pride and Prejudice_cover.1342") linking to
 * the book ("Pride and Prejudice.1342"). Other paths come back as they are.
 */
export async function bookFor(library: string, path: string): Promise<string> {
  const cover = /^(.+)_cover\.(\d+)$/.exec(path)
  if (!cover || !(await scraperOf(library)).startsWith('gutenberg2zim')) return path
  return `${cover[1]}.${cover[2]}`
}

export function isPdfPath(path: string): boolean {
  return /\.pdf$/i.test(path)
}

// ISO 8601 durations as the YouTube scraper writes them: PT1H2M3S.
export function seconds(iso?: string): number | undefined {
  const m = iso ? /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso) : null
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : undefined
}

interface VideoFile {
  title: string
  description?: string
  videoPath: string
  thumbnailPath?: string
  duration?: string
  subtitlePath?: string | null
  subtitleList?: Array<{ code: string, name: string }>
  chapterList?: Array<{ startTime: number, title: string }>
}

interface PlaylistFile {
  title: string
  description?: string
  videos: Array<{ slug: string }>
}

async function video(library: string, slug: string): Promise<Video | null> {
  const v = await json<VideoFile>(library, `videos/${slug}.json`)
  if (!v?.videoPath) return null
  return {
    slug,
    title: v.title,
    description: v.description ?? '',
    src: rawUrl(library, v.videoPath),
    poster: v.thumbnailPath ? rawUrl(library, v.thumbnailPath) : undefined,
    duration: seconds(v.duration),
    // The scraper's own player builds the same paths.
    subtitles: v.subtitlePath
      ? (v.subtitleList ?? []).map(s => ({ src: rawUrl(library, `${v.subtitlePath}/video.${s.code}.vtt`), lang: s.code, label: s.name }))
      : [],
    // YouTube names chapters nobody titled "<Untitled Chapter 1>".
    chapters: (v.chapterList ?? []).map(c => ({ start: c.startTime, title: /^<Untitled Chapter \d+>$/.test(c.title) ? (c.startTime ? 'Untitled' : 'Start') : c.title }))
  }
}

/** The longest playlist the reader lists; its videos load one file each. */
const PLAYLIST_MAX = 40

/**
 * The video pages of a YouTube-channel collection are stubs that send the browser into the
 * collection's own app (`index.html#/watch/<slug>` or `#/playlist/<slug>`). Read the app's
 * data files instead.
 */
async function videoMedia(library: string, html: string): Promise<{ media: PageMedia, title: string } | null> {
  const target = /URL='[^']*index\.html#\/(watch|playlist)\/([^'?]+)/.exec(html)
  if (!target) return null
  const [, kind, slug] = target
  if (kind === 'watch') {
    const v = await video(library, slug!)
    return v ? { media: { kind: 'video', videos: [v] }, title: v.title } : null
  }
  const list = await json<PlaylistFile>(library, `playlists/${slug}.json`)
  if (!list?.videos?.length) return null
  const videos = (await Promise.all(list.videos.slice(0, PLAYLIST_MAX).map(v => video(library, v.slug)))).filter(v => v !== null)
  return videos.length ? { media: { kind: 'video', videos, playlist: list.title }, title: list.title } : null
}

function titleOf(html: string): string | undefined {
  return /<title>\s*([^<]*?)\s*<\/title>/i.exec(html)?.[1]?.replace(/[‪-‮]/g, '').trim() || undefined
}

/** A collection's title. Collections are listed by name without the date their file carries. */
async function collectionTitle(library: string): Promise<string> {
  const all = await listCollections().catch(() => [])
  const hit = all.find(c => c.name === library) ?? all.filter(c => library.startsWith(`${c.name}_`)).sort((a, b) => b.name.length - a.name.length)[0]
  return hit?.title ?? library
}

/**
 * What to show for an entry the text reader found nothing in. Null when the entry is not
 * there at all.
 */
export async function mediaPage(library: string, path: string): Promise<Page | null> {
  const res = await fetchRaw(library, path)
  if (!res) return null
  const type = res.headers.get('content-type') ?? ''
  const source = await collectionTitle(library)
  const base = { library, source, path, text: '', offset: 0, next_offset: 0, total_chars: 0 }
  if (type.startsWith('application/pdf')) {
    await res.body?.cancel()
    return { ...base, title: pdfTitle(path), media: { kind: 'pdf', src: rawUrl(library, path), text: false } }
  }
  if (!type.startsWith('text/html')) {
    await res.body?.cancel()
    return { ...base, title: path.split('/').at(-1) ?? path, media: { kind: 'app', src: rawUrl(library, path) } }
  }
  const html = await res.text()
  const videos = await videoMedia(library, html)
  if (videos) return { ...base, title: videos.title, media: videos.media }
  // Anything else with no readable text runs as the page it is, in a frame.
  return { ...base, title: titleOf(html) ?? path, media: { kind: 'app', src: contentUrl(library, path) } }
}
