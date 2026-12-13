// The House shelf: what the household adds itself. Shared by the server and the pages.

/** The House shelf's name where the library's collections have theirs: in AI tool calls and sources. */
export const HOUSE_LIBRARY = 'house'
/** How the AI cites it: (House: Title). */
export const HOUSE_SOURCE = 'House'

export type HouseFileKind = 'image' | 'pdf' | 'audio' | 'video' | 'text' | 'other'
export type HouseKind = HouseFileKind | 'mixed'

/** Types the library shows in the page. Anything else is offered as a download only. */
const INLINE = new Set([
  'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif',
  'application/pdf',
  'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/webm', 'audio/flac',
  'video/mp4', 'video/webm', 'video/ogg', 'video/quicktime',
  'text/plain', 'text/markdown'
])

const BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac', opus: 'audio/ogg',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', ogv: 'video/ogg',
  txt: 'text/plain', md: 'text/markdown', markdown: 'text/markdown'
}

/**
 * A file's type from its name, which phones get right more often than the type they send.
 * The browser's type is used only when the name says nothing.
 */
export function mimeOf(name: string, sent = ''): string {
  const ext = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? ''
  return BY_EXT[ext] ?? (sent && /^[\w.+-]+\/[\w.+-]+$/.test(sent) ? sent.toLowerCase() : 'application/octet-stream')
}

export function isInline(mime: string): boolean {
  return INLINE.has(mime)
}

export function fileKind(mime: string): HouseFileKind {
  if (mime === 'application/pdf') return 'pdf'
  if (mime === 'text/plain' || mime === 'text/markdown') return 'text'
  const top = mime.split('/')[0]
  if (top === 'image' || top === 'audio' || top === 'video') return top
  return 'other'
}

/** One kind for the whole submission: its files' kind when they agree, else mixed. */
export function itemKind(mimes: string[]): HouseKind {
  const kinds = new Set(mimes.map(fileKind))
  if (kinds.size === 1) return [...kinds][0]!
  return kinds.size ? 'mixed' : 'other'
}

export const HOUSE_KINDS: Record<HouseKind, { label: string, icon: string }> = {
  image: { label: 'Photos', icon: 'i-lucide-image' },
  pdf: { label: 'PDF', icon: 'i-lucide-file-text' },
  audio: { label: 'Audio', icon: 'i-lucide-audio-lines' },
  video: { label: 'Video', icon: 'i-lucide-video' },
  text: { label: 'Notes', icon: 'i-lucide-notebook-pen' },
  other: { label: 'Files', icon: 'i-lucide-file' },
  mixed: { label: 'Mixed', icon: 'i-lucide-layers' }
}

/** A kind's label and icon. A kind this version does not know shows as plain files, not an error. */
export function houseKind(kind: string): { label: string, icon: string } {
  return HOUSE_KINDS[kind as HouseKind] ?? HOUSE_KINDS.other
}

/** A file name safe to keep on disk: no folders, no odd characters, not too long. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  const clean = base.normalize('NFKC').replace(/[^\p{L}\p{N}._ -]+/gu, '_').replace(/^\.+/, '').trim().slice(-120)
  return clean || 'file'
}

/** A title from a file name, when none is typed: "well_pump-manual.pdf" → "well pump manual". */
export function titleFromName(name: string): string {
  return name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled'
}

export const HOUSE_LIMITS = {
  files: 20,
  fileBytes: 1024 ** 3,
  /** Uploads stop when the disk has less than this free. */
  reserveBytes: 20 * 1024 ** 3,
  perHour: 20,
  titleChars: 120,
  noteChars: 4000,
  /** How much of a text or PDF is kept for search and the AI. */
  textChars: 2_000_000,
  /** A written note's markdown, and each picture added to one. */
  noteBytes: 1_000_000,
  imageBytes: 50 * 1024 ** 2
} as const

/**
 * Mentions as people read them. The editor saves "@Mom" as [@ label="Mom"] so it comes back
 * as a mention; the page, search and the AI get the plain name.
 */
export function plainMentions(md: string): string {
  return md.replace(/\[@\s+[^\]]*?label="([^"]*)"[^\]]*\]/g, '@$1')
}
