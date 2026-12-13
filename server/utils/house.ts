import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, stat, statfs, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { HouseDetail, HouseFile, HouseHit, HouseItem } from '../../shared/types/library'
import type { HouseKind } from '../../shared/utils/house'
import { HOUSE_LIMITS, fileKind, isInline, itemKind, plainMentions } from '../../shared/utils/house'
import { SHELVES } from '../../shared/utils/shelves'
import { getDb } from './db'
import { settings } from './settings'
import { StoreError, ftsQuery } from './store'

// The House shelf: what the household adds itself. The files sit on disk, one folder per
// submission; the details and the searchable text sit in SQLite, like past answers.

const run = promisify(execFile)

interface ItemRow {
  id: string
  title: string
  note: string
  shelf: string
  kind: HouseKind
  status: HouseItem['status']
  text: string
  words: number
  asker: string
  person_id: string | null
  token: string
  hidden: number
  written: number
  created_at: number
  updated_at: number
}
interface FileRow { id: string, item_id: string, seq: number, name: string, mime: string, size: number, path: string }

type Arg = string | number | null
const all = <T>(sql: string, ...args: Arg[]) => getDb().prepare(sql).all(...args) as unknown as T[]
const get = <T>(sql: string, ...args: Arg[]) => getDb().prepare(sql).get(...args) as unknown as T | undefined
const exec = (sql: string, ...args: Arg[]) => getDb().prepare(sql).run(...args)

export const houseFolder = (id: string) => join(settings.houseDir, id)

/** A note written in the editor is one of the shelf's notes, whatever pictures it holds. */
const WRITTEN_KIND: HouseKind = 'text'

export function validShelf(shelf: unknown): string {
  return typeof shelf === 'string' && SHELVES.some(s => s.id === shelf) ? shelf : ''
}

const toFile = (f: FileRow): HouseFile => ({
  id: f.id, name: f.name, mime: f.mime, size: f.size, url: `/house-files/${f.item_id}/${f.id}`, inline: isInline(f.mime)
})

function toItem(r: ItemRow, files: FileRow[]): HouseItem {
  const item: HouseItem = {
    id: r.id, title: r.title, note: r.note, shelf: r.shelf, kind: r.kind, status: r.status, words: r.words,
    asker: r.asker, createdAt: r.created_at, updatedAt: r.updated_at, files: files.map(toFile)
  }
  if (r.person_id) item.personId = r.person_id
  if (r.hidden) item.hidden = true
  if (r.written) item.written = true
  const excerpt = plainText(r.text).slice(0, 280)
  if (excerpt) item.excerpt = excerpt
  return item
}

/** Is there room for another upload? Keeps a reserve so the library itself never fills the disk. */
export async function hasRoom(): Promise<boolean> {
  await mkdir(settings.houseDir, { recursive: true })
  const s = await statfs(settings.houseDir)
  return s.bavail * s.bsize > HOUSE_LIMITS.reserveBytes
}

export interface NewItem { title: string, note: string, shelf: string, asker: string, personId: string | null, token: string, written?: boolean }
export interface SavedFile { name: string, mime: string, size: number, path: string }

/** Save a submission whose files are already in its folder. Its text is read afterwards. */
export function createItem(id: string, item: NewItem, files: SavedFile[]): string {
  const now = Date.now()
  const db = getDb()
  db.exec('BEGIN')
  try {
    exec(
      `INSERT INTO house_items (id, title, note, shelf, kind, status, asker, person_id, token, written, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'processing', ?, ?, ?, ?, ?, ?)`,
      id, item.title.slice(0, HOUSE_LIMITS.titleChars), item.note.slice(0, HOUSE_LIMITS.noteChars), validShelf(item.shelf),
      item.written ? WRITTEN_KIND : itemKind(files.map(f => f.mime)), item.asker.slice(0, 40), item.personId, item.token.slice(0, 64), item.written ? 1 : 0, now, now
    )
    files.forEach((f, i) => exec(
      'INSERT INTO house_files (id, item_id, seq, name, mime, size, path) VALUES (?, ?, ?, ?, ?, ?, ?)',
      randomUUID(), id, i, f.name, f.mime, f.size, f.path
    ))
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
  index(id)
  return id
}

function filesOf(id: string): FileRow[] {
  return all<FileRow>('SELECT * FROM house_files WHERE item_id = ? ORDER BY seq', id)
}

export function getItem(id: string, opts: { includeHidden?: boolean } = {}): HouseItem | null {
  const r = get<ItemRow>('SELECT * FROM house_items WHERE id = ?', id)
  if (!r || (r.hidden && !opts.includeHidden)) return null
  return toItem(r, filesOf(id))
}

/** An item with the text of its note files, for its page. */
export async function getDetail(id: string, opts: { includeHidden?: boolean } = {}): Promise<HouseDetail | null> {
  const item = getItem(id, opts)
  if (!item) return null
  const texts: Record<string, string> = {}
  for (const f of filesOf(id)) {
    if (fileKind(f.mime) !== 'text') continue
    texts[f.id] = (await readFile(join(houseFolder(id), f.path), 'utf8').catch(() => '')).slice(0, 200_000)
  }
  return { ...item, texts }
}

export function getFile(itemId: string, fileId: string): (FileRow & { abs: string }) | null {
  const f = get<FileRow>('SELECT * FROM house_files WHERE id = ? AND item_id = ?', fileId, itemId)
  return f ? { ...f, abs: join(houseFolder(itemId), f.path) } : null
}

export interface ListOptions { kind?: string, personId?: string, shelf?: string, limit?: number, includeHidden?: boolean }

export function listItems(o: ListOptions = {}): HouseItem[] {
  const where: string[] = []
  const args: Arg[] = []
  if (!o.includeHidden) where.push('hidden = 0')
  if (o.kind) {
    where.push('kind = ?')
    args.push(o.kind)
  }
  if (o.personId) {
    where.push('person_id = ?')
    args.push(o.personId)
  }
  if (o.shelf) {
    where.push('shelf = ?')
    args.push(o.shelf)
  }
  const rows = all<ItemRow>(
    `SELECT * FROM house_items ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC LIMIT ?`,
    ...args, Math.min(o.limit ?? 200, 500)
  )
  return rows.map(r => toItem(r, filesOf(r.id)))
}

/** How many things are on the House shelf. */
export function houseCount(): number {
  return get<{ n: number }>('SELECT COUNT(*) AS n FROM house_items WHERE hidden = 0')?.n ?? 0
}

/** May this device change the item? The one that added it, or the library computer. */
export function canEdit(id: string, token: string, local: boolean): boolean {
  if (local) return true
  const r = get<{ token: string }>('SELECT token FROM house_items WHERE id = ?', id)
  return !!r && !!token && r.token === token
}

export function updateItem(id: string, patch: { title?: string, note?: string, shelf?: string, hidden?: boolean }): HouseItem {
  const r = get<ItemRow>('SELECT * FROM house_items WHERE id = ?', id)
  if (!r) throw new StoreError(404, 'Not on the House shelf')
  const title = patch.title === undefined ? r.title : patch.title.trim().slice(0, HOUSE_LIMITS.titleChars)
  if (!title) throw new StoreError(400, 'Give it a title')
  exec(
    'UPDATE house_items SET title = ?, note = ?, shelf = ?, hidden = ?, updated_at = ? WHERE id = ?',
    title,
    patch.note === undefined ? r.note : patch.note.trim().slice(0, HOUSE_LIMITS.noteChars),
    patch.shelf === undefined ? r.shelf : validShelf(patch.shelf),
    patch.hidden === undefined ? r.hidden : (patch.hidden ? 1 : 0),
    Date.now(), id
  )
  index(id)
  return getItem(id, { includeHidden: true })!
}

export async function deleteItem(id: string): Promise<boolean> {
  const r = get<{ id: string }>('SELECT id FROM house_items WHERE id = ?', id)
  if (!r) return false
  exec('DELETE FROM house_fts WHERE item_id = ?', id)
  exec('DELETE FROM house_items WHERE id = ?', id)
  await rm(houseFolder(id), { recursive: true, force: true })
  return true
}

/** Rebuild an item's search row. Hidden items are not searchable. */
function index(id: string) {
  exec('DELETE FROM house_fts WHERE item_id = ?', id)
  const r = get<ItemRow>('SELECT * FROM house_items WHERE id = ?', id)
  if (r && !r.hidden) exec('INSERT INTO house_fts (title, note, text, item_id) VALUES (?, ?, ?, ?)', r.title, r.note, r.text, id)
}

/** Markdown as plain words, for a card: no marks, headings run into the text. */
function plainText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s{0,3}(#{1,6}|[-*+]|\d+\.|>)\s+(\[[ xX]\]\s+)?/gm, '')
    .replace(/[*_~`|]+/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

/** A picture in markdown is its description, for search and the AI: the address is noise. */
export const withoutPictures = (md: string) => plainMentions(md).replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')

const countWords = (t: string) => t.match(/[\p{L}\p{N}]+/gu)?.length ?? 0

/**
 * Read a submission's text after it is saved: notes as they are, PDFs through pdftotext.
 * HEIC photos become JPEG, since browsers do not show HEIC. A PDF that gives no text is a
 * scan: kept and shown, searchable by its title and note only.
 */
export async function processItem(id: string): Promise<void> {
  const parts: string[] = []
  let scanned = false
  for (const f of filesOf(id)) {
    const abs = join(houseFolder(id), f.path)
    try {
      if (f.mime === 'image/heic' || f.mime === 'image/heif') {
        const jpg = f.path.replace(/\.[^.]+$/, '') + '.jpg'
        await run('heif-convert', ['-q', '90', abs, join(houseFolder(id), jpg)], { timeout: 120_000 })
        const size = (await stat(join(houseFolder(id), jpg))).size
        await unlink(abs).catch(() => {})
        exec('UPDATE house_files SET path = ?, name = ?, mime = ?, size = ? WHERE id = ?', jpg, f.name.replace(/\.[^.]+$/, '') + '.jpg', 'image/jpeg', size, f.id)
      } else if (fileKind(f.mime) === 'text') {
        parts.push(withoutPictures(await readFile(abs, 'utf8')).slice(0, HOUSE_LIMITS.textChars))
      } else if (f.mime === 'application/pdf') {
        const { stdout } = await run('pdftotext', ['-layout', '-q', '-enc', 'UTF-8', abs, '-'], { timeout: 120_000, maxBuffer: 64 * 1024 * 1024 })
        const text = stdout.replace(/\f/g, '\n\n').replace(/[ \t]+\n/g, '\n').trim()
        if (countWords(text) < 10) scanned = true
        else parts.push(`${f.name}\n\n${text}`)
      }
    } catch (e) {
      console.warn(`house: could not read ${f.name} in ${id}:`, (e as Error).message)
      if (f.mime === 'application/pdf') scanned = true
    }
  }
  const text = parts.join('\n\n').slice(0, HOUSE_LIMITS.textChars)
  const mimes = filesOf(id).map(f => f.mime)
  // A written note stays a note, whatever pictures it holds.
  const kind = isWritten(id) ? WRITTEN_KIND : itemKind(mimes)
  exec(
    'UPDATE house_items SET text = ?, words = ?, status = ?, kind = ?, updated_at = updated_at WHERE id = ?',
    text, countWords(text), scanned && !text ? 'scanned' : 'ready', kind, id
  )
  index(id)
}

/** Search the House shelf. Matched words come back between <b> marks, as kiwix's do. */
export function searchHouse(q: string, opts: { limit?: number, shelves?: string[], strict?: boolean } = {}): HouseHit[] {
  // Every word first; then any word, unless strict.
  for (const joiner of opts.strict ? [' AND '] : [' AND ', ' OR ']) {
    const match = ftsQuery(q, joiner)
    if (!match) return []
    const shelves = opts.shelves?.length ? opts.shelves : null
    const rows = all<{ id: string, title: string, snippet: string, shelf: string, kind: HouseKind, words: number, asker: string, note: string, text: string }>(
      `SELECT i.id, i.title, snippet(house_fts, -1, '<b>', '</b>', '…', 24) AS snippet, i.shelf, i.kind, i.words, i.asker, i.note, substr(i.text, 1, 600) AS text
       FROM house_fts JOIN house_items i ON i.id = house_fts.item_id
       WHERE house_fts MATCH ? AND i.hidden = 0 ${shelves ? `AND i.shelf IN (${shelves.map(() => '?').join(',')})` : ''}
       ORDER BY bm25(house_fts, 6.0, 3.0, 1.0) LIMIT ?`,
      match, ...(shelves ?? []), opts.limit ?? 10
    )
    // A match in the title alone gives the title back as its snippet: show how the item
    // starts instead, which says more.
    if (rows.length) {
      return rows.map(({ note, text, ...hit }) => {
        if (hit.snippet.replace(/<\/?b>/g, '').trim() !== hit.title.trim()) return hit
        const start = plainText(note || text).slice(0, 160)
        return { ...hit, snippet: start && start.length === 160 ? `${start}…` : start }
      })
    }
  }
  return []
}

/** An item's text for the AI, a page at a time, as kiwix-mcp's read_article pages an article. */
export function readHouse(id: string, offset = 0, maxChars = 8000): { item: HouseItem, text: string, start: number, total: number, next: number } | null {
  const r = get<ItemRow>('SELECT * FROM house_items WHERE id = ? AND hidden = 0', id)
  if (!r) return null
  const files = filesOf(id)
  const whole = [r.note, r.text].filter(Boolean).join('\n\n') || '(This has no text: only its title and pictures, audio or video.)'
  const start = Math.max(0, Math.min(offset, whole.length))
  const text = whole.slice(start, start + maxChars)
  const end = start + text.length
  return { item: toItem(r, files), text, start, total: whole.length, next: end < whole.length ? end : 0 }
}

// Notes written in the library's editor. The note is one markdown file, note.md, in the
// item's folder; pictures added to it are files of the same item, linked from the markdown.

export const NOTE_FILE = 'note.md'

/** Save a new written note. Its text is read straight after, like an upload's. */
export async function createNote(id: string, item: NewItem, markdown: string): Promise<void> {
  await mkdir(houseFolder(id), { recursive: true })
  await writeFile(join(houseFolder(id), NOTE_FILE), markdown)
  createItem(id, { ...item, written: true }, [{ name: NOTE_FILE, mime: 'text/markdown', size: Buffer.byteLength(markdown), path: NOTE_FILE }])
  await processItem(id)
}

/** A picture is kept a while before it may be dropped, so a save sent before it was placed cannot take it. */
const PICTURE_GRACE_MS = 10 * 60_000

/**
 * Replace a written note's text. Pictures it no longer shows are deleted, once they are
 * old enough that the editor has saved since adding them.
 */
export async function saveNote(id: string, patch: { markdown: string, title?: string }): Promise<HouseItem> {
  const r = get<ItemRow>('SELECT * FROM house_items WHERE id = ?', id)
  if (!r) throw new StoreError(404, 'Not on the House shelf')
  if (!r.written) throw new StoreError(400, 'Only notes written here can be edited here')
  const dir = houseFolder(id)
  // Write beside it and swap, so a reader never sees half a note.
  await writeFile(join(dir, `${NOTE_FILE}.tmp`), patch.markdown)
  await rename(join(dir, `${NOTE_FILE}.tmp`), join(dir, NOTE_FILE))
  exec('UPDATE house_files SET size = ? WHERE item_id = ? AND path = ?', Buffer.byteLength(patch.markdown), id, NOTE_FILE)
  const now = Date.now()
  for (const f of filesOf(id)) {
    if (f.path === NOTE_FILE || patch.markdown.includes(`/house-files/${id}/${f.id}`)) continue
    const added = (await stat(join(dir, f.path)).catch(() => null))?.mtimeMs ?? 0
    if (now - added < PICTURE_GRACE_MS) continue
    exec('DELETE FROM house_files WHERE id = ?', f.id)
    await unlink(join(dir, f.path)).catch(() => {})
  }
  if (patch.title !== undefined) updateItem(id, { title: patch.title })
  else exec('UPDATE house_items SET updated_at = ? WHERE id = ?', now, id)
  await processItem(id)
  return getItem(id, { includeHidden: true })!
}

/** Add a picture, already saved in the item's folder, to a written note. */
export function addNotePicture(id: string, file: SavedFile): HouseFile {
  const seq = get<{ n: number }>('SELECT COALESCE(MAX(seq), -1) + 1 AS n FROM house_files WHERE item_id = ?', id)?.n ?? 0
  const fileId = randomUUID()
  exec('INSERT INTO house_files (id, item_id, seq, name, mime, size, path) VALUES (?, ?, ?, ?, ?, ?, ?)', fileId, id, seq, file.name, file.mime, file.size, file.path)
  return toFile({ id: fileId, item_id: id, seq, ...file })
}

export function isWritten(id: string): boolean {
  return !!get<{ written: number }>('SELECT written FROM house_items WHERE id = ?', id)?.written
}
