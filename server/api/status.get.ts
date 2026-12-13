import { modelState } from '../utils/hub'
import { listFeed, queueState } from '../utils/store'
import { refreshModelState } from '../utils/worker'

// The AI's state, the queue and the shared list, for the first paint before the live stream connects.
// Checked now rather than remembered: with no page open the model is only looked at once a minute.
export default defineEventHandler(async () => {
  await refreshModelState()
  return { model: modelState(), queue: queueState(), feed: listFeed() }
})
