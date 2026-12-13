import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'
import { cleanName, initials, personAvatar, personColor } from '../shared/utils/people'
import { openDb, useDb } from '../server/utils/db'
import { addPerson, listPeople, updatePerson } from '../server/utils/people'
import { allow } from '../server/utils/rate'
import * as store from '../server/utils/store'

beforeEach(() => {
  useDb(openDb(':memory:'))
})

describe('household list', () => {
  it('adds people and finds an existing name whatever its case', () => {
    const a = addPerson('  Dad ', 'sky')
    expect(a.created).toBe(true)
    expect(a.person.name).toBe('Dad')
    const b = addPerson('dad', 'red')
    expect(b.created).toBe(false)
    expect(b.person).toEqual(a.person)
    expect(listPeople()).toHaveLength(1)
  })

  it('refuses an empty name or an unknown color', () => {
    expect(() => addPerson('   ', 'sky')).toThrow('Type a name first')
    expect(() => addPerson('Mom', 'chartreuse')).toThrow('Pick one of the colors')
  })

  it('renames, recolors and hides; adding a hidden name shows it again', () => {
    const { person } = addPerson('Ana', 'pink')
    addPerson('Sam', 'green')
    expect(() => updatePerson(person.id, { name: 'sam' })).toThrow('Someone already has that name')
    expect(updatePerson(person.id, { name: 'Ana R', color: 'violet' })).toEqual({ id: person.id, name: 'Ana R', color: 'violet' })
    updatePerson(person.id, { hidden: true })
    expect(listPeople().map(p => p.name)).toEqual(['Sam'])
    expect(listPeople({ includeHidden: true }).find(p => p.id === person.id)?.hidden).toBe(true)
    addPerson('ana r', 'sky')
    expect(listPeople().map(p => p.name)).toEqual(['Ana R', 'Sam'])
  })

  it('keeps the person on a question, and the name it was asked under', () => {
    const { person } = addPerson('Mom', 'amber')
    store.createQuestion({ text: 'Is the well water safe?', asker: person.name, personId: person.id, token: 't' })
    updatePerson(person.id, { name: 'Mama' })
    const [c] = store.listFeed()
    expect(c!.personId).toBe(person.id)
    expect(c!.asker).toBe('Mom')
  })

  it('adds the person column to a database made before it', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'library-')), 'old.db')
    const d = new DatabaseSync(file)
    d.exec('CREATE TABLE chats (id TEXT PRIMARY KEY, title TEXT NOT NULL, asker TEXT NOT NULL DEFAULT \'\', listed INTEGER NOT NULL DEFAULT 1, hidden INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)')
    d.exec('INSERT INTO chats VALUES (\'c1\', \'Old question\', \'Dad\', 1, 0, 1, 1)')
    d.close()
    const db = openDb(file)
    const cols = (db.prepare('PRAGMA table_info(chats)').all() as { name: string }[]).map(c => c.name)
    expect(cols).toContain('person_id')
    expect(db.prepare('SELECT asker, person_id FROM chats').get()).toEqual({ asker: 'Dad', person_id: null })
    db.close()
    rmSync(dirname(file), { recursive: true })
  })
})

describe('names', () => {
  it('makes initials and cleans names', () => {
    expect(initials('Mom')).toBe('M')
    expect(initials('ana  ruiz garcia')).toBe('AG')
    expect(initials('')).toBe('?')
    expect(cleanName('  Big   Al  ')).toBe('Big Al')
    expect(cleanName('x'.repeat(60))).toHaveLength(40)
  })
})

describe('rate limit', () => {
  it('allows a set number per window', () => {
    expect([1, 2, 3].map(() => allow('k', 2, 1000, 5000))).toEqual([true, true, false])
    expect(allow('k', 2, 1000, 6500)).toBe(true)
  })

  it('makes an avatar of initials on the person\'s color, gray when the color is unknown', () => {
    expect(personAvatar('Mom', 'red')).toMatchObject({ text: 'M', alt: 'Mom', ui: { root: personColor('red').bg } })
    expect(personAvatar('Old name', undefined).ui.root).toBe(personColor(undefined).bg)
  })
})
