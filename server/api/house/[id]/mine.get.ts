import { canEdit } from '../../../utils/house'
import { isLocal } from '../../../utils/http'

// Whether this device may change or remove the item: the one that added it, or the library computer.
export default defineEventHandler(event => ({
  canEdit: canEdit(getRouterParam(event, 'id') ?? '', getRequestHeader(event, 'x-library-token') ?? '', isLocal(event))
}))
