import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { fileKind, isInline, itemKind, mimeOf, safeFileName, titleFromName } from '../shared/utils/house'
import { openDb, useDb } from '../server/utils/db'
import { canEdit, createItem, deleteItem, getDetail, houseFolder, listItems, processItem, readHouse, searchHouse, updateItem } from '../server/utils/house'

const root = mkdtempSync(join(tmpdir(), 'library-house-'))
process.env.LIBRARY_HOUSE_DIR = root
const fixtures = join(import.meta.dirname, 'fixtures/house')

beforeEach(() => {
  useDb(openDb(':memory:'))
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

/** Put fixture files in a new item's folder and save it, as the upload does. */
async function add(id: string, names: string[], extra: { title?: string, note?: string, shelf?: string, token?: string } = {}) {
  mkdirSync(houseFolder(id), { recursive: true })
  const files = names.map((n, i) => {
    copyFileSync(join(fixtures, n), join(houseFolder(id), `${i}-${n}`))
    return { name: n, mime: mimeOf(n), size: 1, path: `${i}-${n}` }
  })
  createItem(id, { title: extra.title ?? 'Pump and generator', note: extra.note ?? '', shelf: extra.shelf ?? 'repair', asker: 'Mom', personId: null, token: extra.token ?? 'tok' }, files)
  await processItem(id)
}

describe('house shelf store', () => {
  it('reads notes and PDFs, and finds them with marks', async () => {
    await add('a', ['well-pump.md', 'generator.pdf'])
    const item = (await getDetail('a'))!
    expect(item.kind).toBe('mixed')
    expect(item.status).toBe('ready')
    expect(item.words).toBeGreaterThan(50)
    expect(Object.values(item.texts)[0]).toContain('pressure switch')
    const hits = searchHouse('oil 10W-30')
    expect(hits.map(h => h.id)).toEqual(['a'])
    expect(hits[0]!.snippet).toMatch(/<b>oil<\/b>/)
    expect(searchHouse('crawlspace tank', { shelves: ['medicine'] })).toEqual([])
    expect(searchHouse('crawlspace tank', { shelves: ['repair'] })).toHaveLength(1)
  })

  it('pages an item\'s text for the AI', async () => {
    await add('a', ['well-pump.md'], { note: 'For the outage box.' })
    const first = readHouse('a', 0, 40)!
    expect(first.text.startsWith('For the outage box.')).toBe(true)
    expect(first.next).toBe(40)
    const rest = readHouse('a', first.next, 100_000)!
    expect(rest.next).toBe(0)
    expect(readHouse('missing')).toBeNull()
  })

  it('lets the adding device or the library computer edit, and hides from search', async () => {
    await add('a', ['well-pump.md'], { token: 'mine' })
    expect(canEdit('a', 'mine', false)).toBe(true)
    expect(canEdit('a', 'other', false)).toBe(false)
    expect(canEdit('a', '', false)).toBe(false)
    expect(canEdit('a', '', true)).toBe(true)
    updateItem('a', { title: 'Well pump', shelf: 'nowhere' })
    expect(listItems()[0]).toMatchObject({ title: 'Well pump', shelf: '' })
    updateItem('a', { hidden: true })
    expect(searchHouse('pressure switch')).toEqual([])
    expect(listItems()).toEqual([])
    expect(listItems({ includeHidden: true })).toHaveLength(1)
    expect(() => updateItem('a', { title: '  ' })).toThrow('Give it a title')
  })

  it('removes the files with the item', async () => {
    await add('a', ['well-pump.md'])
    expect(existsSync(houseFolder('a'))).toBe(true)
    expect(await deleteItem('a')).toBe(true)
    expect(existsSync(houseFolder('a'))).toBe(false)
    expect(searchHouse('pressure')).toEqual([])
    expect(await deleteItem('a')).toBe(false)
  })
})

describe('house files', () => {
  it('takes the type from the name, and shows only safe types', () => {
    expect(mimeOf('IMG_0001.HEIC', 'application/octet-stream')).toBe('image/heic')
    expect(mimeOf('notes.md', 'text/x-markdown')).toBe('text/markdown')
    expect(mimeOf('page.html', 'text/html')).toBe('text/html')
    expect(isInline('text/html')).toBe(false)
    expect(isInline('image/svg+xml')).toBe(false)
    expect(isInline('video/mp4')).toBe(true)
    expect(fileKind('audio/mp4')).toBe('audio')
    expect(itemKind(['image/jpeg', 'image/png'])).toBe('image')
    expect(itemKind(['image/jpeg', 'application/pdf'])).toBe('mixed')
  })

  it('keeps file names safe on disk and makes titles from them', () => {
    expect(safeFileName('../../etc/passwd')).toBe('passwd')
    expect(safeFileName('a\\b\\.hidden')).toBe('hidden')
    expect(safeFileName('Grandma\'s recipe <1>.md')).toBe('Grandma_s recipe _1_.md')
    expect(safeFileName('')).toBe('file')
    expect(titleFromName('well_pump-manual.pdf')).toBe('well pump manual')
  })
})
