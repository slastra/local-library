import { requireLocal } from '../../utils/http'
import { listPeople } from '../../utils/people'

export default defineEventHandler((event) => {
  requireLocal(event)
  return { people: listPeople({ includeHidden: true }) }
})
