import { getDetail } from '../../utils/house'

export default defineEventHandler(async (event) => {
  const item = await getDetail(getRouterParam(event, 'id') ?? '')
  if (!item) throw createError({ statusCode: 404, statusMessage: 'Not on the House shelf' })
  return item
})
