import { publishFeed } from '../../../utils/hub'
import { requireLocal } from '../../../utils/http'
import { deleteChat, messageOwner } from '../../../utils/store'
import { runningMessageId, stopMessage } from '../../../utils/worker'

export default defineEventHandler((event) => {
  requireLocal(event)
  const id = getRouterParam(event, 'id')!
  const running = runningMessageId()
  if (running && messageOwner(running)?.chatId === id) stopMessage(running)
  if (!deleteChat(id)) throw createError({ statusCode: 404 })
  publishFeed()
  return { ok: true }
})
