import { publishFeed } from '../utils/hub'
import { readAsk } from '../utils/http'
import { createQuestion } from '../utils/store'
import { pump } from '../utils/worker'

// A new question. Returns at once; the answer arrives over /api/events.
export default defineEventHandler(async (event) => {
  const ask = await readAsk(event)
  const { chatId, messageId } = createQuestion(ask)
  publishFeed()
  pump()
  return { id: chatId, messageId }
})
