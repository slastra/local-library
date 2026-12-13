import { isLocal } from '../../../utils/http'
import { messageOwner } from '../../../utils/store'
import { stopMessage } from '../../../utils/worker'

// Only the device that asked (or the library computer) can stop an answer.
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const body = await readBody<{ token?: string }>(event).catch(() => ({} as { token?: string }))
  const owner = messageOwner(id)
  if (!owner) throw createError({ statusCode: 404 })
  if (!isLocal(event) && (!body?.token || body.token !== owner.token)) {
    throw createError({ statusCode: 403, statusMessage: 'Only the person who asked can stop this answer' })
  }
  return { stopped: stopMessage(id) }
})
