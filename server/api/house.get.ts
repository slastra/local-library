import { houseCount, listItems } from '../utils/house'

// The House shelf, newest first, optionally one kind, one person's or one shelf's.
export default defineEventHandler((event) => {
  const q = getQuery(event)
  const str = (v: unknown) => typeof v === 'string' && v ? v.slice(0, 64) : undefined
  return { items: listItems({ kind: str(q.kind), personId: str(q.person), shelf: str(q.shelf), limit: 200 }), count: houseCount() }
})
