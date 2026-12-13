import { canEdit, deleteItem } from '../../utils/house'
import { isLocal } from '../../utils/http'
import { publishHouse } from '../../utils/hub'

// Take something off the House shelf, files and all.
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? ''
  if (!canEdit(id, getRequestHeader(event, 'x-library-token') ?? '', isLocal(event))) {
    throw createError({ statusCode: 403, statusMessage: 'Only the device that added this can remove it' })
  }
  if (!(await deleteItem(id))) throw createError({ statusCode: 404 })
  publishHouse()
  return { ok: true }
})
