import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { HOUSE_LIMITS } from '../../../shared/utils/house'
import { createNote, getItem, hasRoom } from '../../utils/house'
import { publishHouse } from '../../utils/hub'
import { getPerson } from '../../utils/people'
import { allow } from '../../utils/rate'

const schema = z.object({
  title: z.string().max(400),
  markdown: z.string().max(HOUSE_LIMITS.noteBytes),
  shelf: z.string().max(40).optional(),
  personId: z.string().max(64).optional(),
  token: z.string().max(64).optional()
})

// Start a note written in the library's editor. It counts against the same hourly limit as
// uploads; later saves go to /api/house/<id>/note.
export default defineEventHandler(async (event) => {
  const parsed = schema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'That note could not be read' })
  const { title, markdown, shelf, personId, token } = parsed.data
  if (!title.trim() && !markdown.trim()) throw createError({ statusCode: 400, statusMessage: 'Write something first' })
  if (!allow(`house:${getRequestIP(event) ?? 'unknown'}`, HOUSE_LIMITS.perHour, 3_600_000)) {
    throw createError({ statusCode: 429, statusMessage: 'That is a lot for one hour. Try again a little later.' })
  }
  if (!(await hasRoom())) throw createError({ statusCode: 507, statusMessage: 'The library\'s disk is nearly full, so nothing more can be added.' })

  const id = randomUUID()
  const person = getPerson(personId)
  await createNote(id, {
    title: title.trim() || 'Untitled note',
    note: '',
    shelf: shelf ?? '',
    asker: person?.name ?? '',
    personId: person?.id ?? null,
    token: token ?? ''
  }, markdown)
  publishHouse()
  return getItem(id)
})
