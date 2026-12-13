import { fillShelves } from '../../shared/utils/shelves'
import { listCollections } from '../utils/shelves'

// The library's collections, grouped onto shelves.
export default defineEventHandler(async () => {
  try {
    return { shelves: fillShelves(await listCollections()) }
  } catch {
    throw createError({ statusCode: 503, statusMessage: 'The library is not running right now' })
  }
})
