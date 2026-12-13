import { publishFeed, publishMessage } from '../../../utils/hub'
import { readAsk, storeError } from '../../../utils/http'
import { addFollowUp, getChat } from '../../../utils/store'
import { pump } from '../../../utils/worker'

// A follow-up, from anyone: conversations are shared.
export default defineEventHandler(async (event) => {
  const chatId = getRouterParam(event, 'id')!
  const ask = await readAsk(event)
  let messageId: string
  try {
    messageId = addFollowUp(chatId, ask)
  } catch (e) {
    storeError(e)
  }
  for (const m of getChat(chatId)!.messages.slice(-2)) publishMessage(m)
  publishFeed()
  pump()
  return { id: chatId, messageId }
})
