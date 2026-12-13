import { z } from 'zod'
import { canEdit, updateItem } from '../../utils/house'
import { isLocal, storeError } from '../../utils/http'
import { publishHouse } from '../../utils/hub'

const schema = z.object({
  title: z.string().max(400).optional(),
  note: z.string().max(20_000).optional(),
  shelf: z.string().max(40).optional(),
  hidden: z.boolean().optional()
})

// Change an item's title, note or shelf: the device that added it, or the library computer.
// Hiding is for the library computer only.
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? ''
  const local = isLocal(event)
  if (!canEdit(id, getRequestHeader(event, 'x-library-token') ?? '', local)) {
    throw createError({ statusCode: 403, statusMessage: 'Only the device that added this can change it' })
  }
  const parsed = schema.safeParse(await readBody(event))
  if (!parsed.success || (parsed.data.hidden !== undefined && !local)) throw createError({ statusCode: 400 })
  try {
    const item = updateItem(id, parsed.data)
    publishHouse()
    return item
  } catch (e) {
    storeError(e)
  }
})
