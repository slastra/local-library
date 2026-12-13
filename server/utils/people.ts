import { randomUUID } from 'node:crypto'
import type { Person } from '../../shared/types/library'
import { cleanName, isPersonColor } from '../../shared/utils/people'
import { getDb } from './db'
import { StoreError } from './store'

// The household roster. Anyone can add themselves; renaming and hiding are for the
// library computer's admin page.

interface PersonRow { id: string, name: string, color: string, hidden: number, created_at: number }

const toPerson = (r: PersonRow): Person => ({ id: r.id, name: r.name, color: r.color })

/** The people devices can pick, in the order they were added. */
export function listPeople(opts: { includeHidden?: boolean } = {}): (Person & { hidden?: boolean })[] {
  const rows = getDb().prepare(`SELECT * FROM people ${opts.includeHidden ? '' : 'WHERE hidden = 0'} ORDER BY created_at`).all() as unknown as PersonRow[]
  return rows.map(r => opts.includeHidden ? { ...toPerson(r), hidden: !!r.hidden } : toPerson(r))
}

export function getPerson(id: string | undefined | null): Person | null {
  if (!id) return null
  const r = getDb().prepare('SELECT * FROM people WHERE id = ?').get(id) as unknown as PersonRow | undefined
  return r ? toPerson(r) : null
}

/**
 * Add someone, or return them when the name is already on the list (names are matched
 * without regard to case, so "dad" finds "Dad"). Adding a hidden name shows it again.
 */
export function addPerson(name: string, color: string): { person: Person, created: boolean } {
  const clean = cleanName(name)
  if (!clean) throw new StoreError(400, 'Type a name first')
  if (!isPersonColor(color)) throw new StoreError(400, 'Pick one of the colors')
  const db = getDb()
  const have = db.prepare('SELECT * FROM people WHERE name = ?').get(clean) as unknown as PersonRow | undefined
  if (have) {
    if (have.hidden) db.prepare('UPDATE people SET hidden = 0 WHERE id = ?').run(have.id)
    return { person: toPerson(have), created: false }
  }
  const row: PersonRow = { id: randomUUID(), name: clean, color, hidden: 0, created_at: Date.now() }
  db.prepare('INSERT INTO people (id, name, color, hidden, created_at) VALUES (?, ?, ?, 0, ?)').run(row.id, row.name, row.color, row.created_at)
  return { person: toPerson(row), created: true }
}

/** Rename, recolor or hide someone. Their past questions keep the name they were asked under. */
export function updatePerson(id: string, patch: { name?: string, color?: string, hidden?: boolean }): Person {
  const db = getDb()
  const have = db.prepare('SELECT * FROM people WHERE id = ?').get(id) as unknown as PersonRow | undefined
  if (!have) throw new StoreError(404, 'No one by that id')
  const name = patch.name === undefined ? have.name : cleanName(patch.name)
  if (!name) throw new StoreError(400, 'Type a name first')
  if (patch.color !== undefined && !isPersonColor(patch.color)) throw new StoreError(400, 'Pick one of the colors')
  const clash = db.prepare('SELECT id FROM people WHERE name = ? AND id != ?').get(name, id)
  if (clash) throw new StoreError(409, 'Someone already has that name')
  db.prepare('UPDATE people SET name = ?, color = ?, hidden = ? WHERE id = ?').run(
    name, patch.color ?? have.color, patch.hidden === undefined ? have.hidden : (patch.hidden ? 1 : 0), id
  )
  return { id, name, color: patch.color ?? have.color }
}
