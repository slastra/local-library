import { existsSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { HOUSE_KINDS, houseKind, plainMentions } from '../shared/utils/house'
import { getDb, openDb, useDb } from '../server/utils/db'
import { NOTE_FILE, addNotePicture, createNote, getDetail, houseFolder, listItems, readHouse, saveNote, searchHouse } from '../server/utils/house'
import { readHouseArticle, withHouseResults } from '../server/utils/houseTools'
import { cleanRewrite } from '../server/utils/rewrite'
import { borrowModel, setAnswerDeps } from '../server/utils/worker'

const root = mkdtempSync(join(tmpdir(), 'library-notes-'))
process.env.LIBRARY_HOUSE_DIR = root

beforeEach(() => {
  useDb(openDb(':memory:'))
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

const note = { title: 'Generator winter checklist', note: '', shelf: 'repair', asker: 'Mom', personId: null, token: 'tok' }

/** A picture file in the note's folder, added the given minutes ago. */
function picture(id: string, name: string, minutesAgo: number) {
  writeFileSync(join(houseFolder(id), name), 'png')
  const when = (Date.now() - minutesAgo * 60_000) / 1000
  utimesSync(join(houseFolder(id), name), when, when)
  return addNotePicture(id, { name, mime: 'image/png', size: 3, path: name })
}

describe('written notes', () => {
  it('saves markdown as a searchable note, with plain mentions', async () => {
    await createNote('n', note, '## Before the freeze\n\n- [ ] Check the pull cord, ask [@ label="Shaun"]\n')
    const item = (await getDetail('n'))!
    expect(item.written).toBe(true)
    expect(item.kind).toBe('text')
    expect(item.files.map(f => f.name)).toEqual([NOTE_FILE])
    expect(searchHouse('pull cord')[0]!.id).toBe('n')
    expect(readHouse('n')!.text).toContain('ask @Shaun')
    expect(readHouse('n')!.text).not.toContain('label=')
  })

  it('replaces the text and drops pictures it no longer shows, once they are old enough', async () => {
    await createNote('n', note, 'First')
    const kept = picture('n', 'kept.png', 30)
    const dropped = picture('n', 'dropped.png', 30)
    const fresh = picture('n', 'fresh.png', 1)
    await saveNote('n', { markdown: `Oil to 5W-30\n\n![kept](${kept.url})\n`, title: 'Generator' })
    const item = (await getDetail('n'))!
    expect(item.title).toBe('Generator')
    expect(item.kind).toBe('text')
    expect(item.files.map(f => f.name).sort()).toEqual(['fresh.png', 'kept.png', NOTE_FILE].sort())
    expect(existsSync(join(houseFolder('n'), 'dropped.png'))).toBe(false)
    expect(dropped.id).not.toBe(fresh.id)
    // The picture's address is not searchable text; its description is.
    expect(readHouse('n')!.text).toContain('kept')
    expect(readHouse('n')!.text).not.toContain('/house-files/')
    expect(searchHouse('5W-30')[0]!.id).toBe('n')
  })

  it('is one of the shelf\'s notes everywhere a kind is shown', async () => {
    await createNote('n', note, 'Check the furnace filter every month.')
    const picture1 = picture('n', 'one.png', 1)
    await saveNote('n', { markdown: `Check the furnace filter.\n\n![one](${picture1.url})\n` })
    // Every kind the store saves must be one the pages can show.
    for (const item of listItems()) expect(Object.keys(HOUSE_KINDS)).toContain(item.kind)
    expect(listItems({ kind: 'text' }).map(i => i.id)).toEqual(['n'])
    expect(HOUSE_KINDS[searchHouse('furnace')[0]!.kind].label).toBe('Notes')
    // The AI's search and read tools name the kind too.
    const empty = { content: [{ type: 'text', text: '0 results' }], structuredContent: { query: 'furnace filter', total: 0, hits: [] } }
    expect(withHouseResults(empty, 'furnace filter').content?.[0]?.text).toContain('House, notes')
    expect(readHouseArticle({ path: 'n' }).content?.[0]?.text).toContain('Notes: ')
  })

  it('repairs a kind saved by the first version, and shows an unknown kind as files', async () => {
    await createNote('n', note, 'Old note')
    getDb().exec('UPDATE house_items SET kind = \'note\' WHERE id = \'n\'')
    expect(houseKind('note')).toEqual(HOUSE_KINDS.other)
    expect(houseKind('video').label).toBe('Video')
    // Opening the database again runs the repair, as a restart does.
    const file = join(root, 'repair.db')
    const old = openDb(file)
    old.exec('INSERT INTO house_items (id, title, kind, status, created_at, updated_at, written) VALUES (\'x\', \'Old\', \'note\', \'ready\', 1, 1, 1)')
    old.close()
    const again = openDb(file)
    expect((again.prepare('SELECT kind FROM house_items WHERE id = \'x\'').get() as { kind: string }).kind).toBe('text')
    again.close()
  })

  it('shows how a note starts when only its title matched', async () => {
    await createNote('n', note, '## Before the freeze\n\n- Change the oil to 5W-30')
    const [hit] = searchHouse('checklist')
    expect(hit!.snippet).toBe('Before the freeze Change the oil to 5W-30')
    // A match in the text still shows where it matched.
    expect(searchHouse('oil')[0]!.snippet).toMatch(/<b>oil<\/b>/)
  })

  it('refuses to edit an uploaded item as a note', async () => {
    await expect(saveNote('missing', { markdown: 'x' })).rejects.toThrow(/Not on the House shelf/)
  })
})

describe('rewrites', () => {
  it('turns mentions into names', () => {
    expect(plainMentions('ask [@ label="Shaun"] or [@ id="2" label="Mom"]')).toBe('ask @Shaun or @Mom')
  })

  it('unwraps what the model adds, and keeps what the writer wrote', () => {
    expect(cleanRewrite('**Change the oil.**', 'chang the oil')).toBe('Change the oil.')
    expect(cleanRewrite('**Change the oil.**', '**chang the oil**')).toBe('**Change the oil.**')
    expect(cleanRewrite('Change the **oil**.', 'chang the **oil**')).toBe('Change the **oil**.')
    expect(cleanRewrite('Here is the corrected text:\n\n"Change the oil."', 'chang the oil')).toBe('Change the oil.')
  })

  it('takes turns at the model', async () => {
    setAnswerDeps(async () => {
      throw new Error('unused')
    })
    const order: string[] = []
    const slow = borrowModel(async () => {
      order.push('a start')
      await new Promise(r => setTimeout(r, 20))
      order.push('a end')
    })
    const quick = borrowModel(async () => {
      order.push('b')
    })
    await Promise.all([slow, quick])
    expect(order).toEqual(['a start', 'a end', 'b'])
    setAnswerDeps(null)
  })
})
