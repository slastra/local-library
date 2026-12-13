import { settings } from '../../utils/settings'

// The library's own front page. The catch-all beside this file does not match an empty path.
export default defineEventHandler((event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD') throw createError({ statusCode: 405 })
  return proxyRequest(event, `${settings.kiwixUrl}/kiwix/`)
})
