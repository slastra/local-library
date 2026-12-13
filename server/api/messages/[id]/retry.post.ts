import { publishFeed, publishMessage } from '../../../utils/hub'
import { limits } from '../../../utils/settings'
import { getDisplayMessage, hasPending, pendingCount, requeue } from '../../../utils/store'
import { pump } from '../../../utils/worker'

// "Try again" on an answer that failed or was stopped.
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const body = await readBody<{ token?: string }>(event).catch(() => ({} as { token?: string }))
  // The same limit as asking: one waiting question per device.
  const token = body?.token || `ip:${getRequestIP(event) ?? 'unknown'}`
  if (hasPending(token)) throw createError({ statusCode: 429, statusMessage: 'Your last question is still being answered. Wait for it to finish.' })
  if (pendingCount() >= limits.queue) throw createError({ statusCode: 429, statusMessage: 'Too many questions are waiting. Try again in a few minutes.' })
  if (!requeue(id, token)) throw createError({ statusCode: 409, statusMessage: 'This answer cannot be retried' })
  publishMessage(getDisplayMessage(id)!)
  publishFeed()
  pump()
  return { ok: true }
})
