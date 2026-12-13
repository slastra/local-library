import { settings } from '../../utils/settings'

// The original pages, as published, straight from kiwix-serve (which runs with
// --urlRootLocation=/kiwix so its own links stay under this prefix). Read-only.
export default defineEventHandler((event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD') throw createError({ statusCode: 405 })
  // The address exactly as it was sent: some entries have an escaped ? or & in their name,
  // and a decoded copy would turn those into a query string.
  return proxyRequest(event, `${settings.kiwixUrl}${event.node.req.url ?? event.path}`)
})
