import { publishFeed } from '../../../utils/hub'
import { requireLocal } from '../../../utils/http'
import { setHidden } from '../../../utils/store'

export default defineEventHandler(async (event) => {
  requireLocal(event)
  const { hidden } = await readBody<{ hidden: boolean }>(event)
  if (!setHidden(getRouterParam(event, 'id')!, !!hidden)) throw createError({ statusCode: 404 })
  publishFeed()
  return { ok: true }
})
