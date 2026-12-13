import { z } from 'zod'
import { HOUSE_LIMITS } from '../../../../shared/utils/house'
import { canEdit, saveNote } from '../../../utils/house'
import { isLocal, storeError } from '../../../utils/http'
import { publishHouse } from '../../../utils/hub'
import { allow } from '../../../utils/rate'

const schema = z.object({
  markdown: z.string().max(HOUSE_LIMITS.noteBytes),
  title: z.string().max(400).optional()
})

// Save a written note: the editor sends the whole note a moment after each change.
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? ''
  if (!canEdit(id, getRequestHeader(event, 'x-library-token') ?? '', isLocal(event))) {
    throw createError({ statusCode: 403, statusMessage: 'Only the device that wrote this can change it' })
  }
  if (!allow(`note:${id}`, 900, 3_600_000)) throw createError({ statusCode: 429, statusMessage: 'Saving too often. Wait a moment.' })
  const parsed = schema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'That note is too long to save' })
  try {
    const item = await saveNote(id, parsed.data)
    publishHouse()
    return item
  } catch (e) {
    storeError(e)
  }
})
