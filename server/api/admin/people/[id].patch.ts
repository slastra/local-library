import { z } from 'zod'
import { publishFeed, publishPeople } from '../../../utils/hub'
import { requireLocal, storeError } from '../../../utils/http'
import { updatePerson } from '../../../utils/people'

const schema = z.object({ name: z.string().max(80).optional(), color: z.string().max(20).optional(), hidden: z.boolean().optional() })

export default defineEventHandler(async (event) => {
  requireLocal(event)
  const parsed = schema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400 })
  try {
    const person = updatePerson(getRouterParam(event, 'id')!, parsed.data)
    publishPeople()
    publishFeed()
    return { person }
  } catch (e) {
    storeError(e)
  }
})
