import { chatFor } from '../../utils/hub'

export default defineEventHandler((event) => {
  const chat = chatFor(getRouterParam(event, 'id')!)
  if (!chat) throw createError({ statusCode: 404, statusMessage: 'Conversation not found' })
  return chat
})
