import { z } from 'zod'
import { publishPeople } from '../utils/hub'
import { storeError } from '../utils/http'
import { addPerson } from '../utils/people'
import { allow } from '../utils/rate'

const schema = z.object({ name: z.string().max(80), color: z.string().max(20) })

// Anyone can add themselves to the household list. A device can add a few people an hour.
export default defineEventHandler(async (event) => {
  const parsed = schema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'Type a name and pick a color' })
  try {
    const { person, created } = addPerson(parsed.data.name, parsed.data.color)
    if (created) {
      if (!allow(`people:${getRequestIP(event) ?? 'unknown'}`, 10, 3_600_000)) {
        throw createError({ statusCode: 429, statusMessage: 'Too many names added from this device. Try again later.' })
      }
      publishPeople()
    }
    return { person }
  } catch (e) {
    storeError(e)
  }
})
