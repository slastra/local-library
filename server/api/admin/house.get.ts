import { listItems } from '../../utils/house'
import { requireLocal } from '../../utils/http'

export default defineEventHandler((event) => {
  requireLocal(event)
  return { items: listItems({ includeHidden: true, limit: 500 }) }
})
