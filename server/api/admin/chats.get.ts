import { requireLocal } from '../../utils/http'
import { listAdminChats } from '../../utils/store'

export default defineEventHandler((event) => {
  requireLocal(event)
  return listAdminChats()
})
