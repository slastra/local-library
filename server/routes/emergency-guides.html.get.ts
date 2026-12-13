import { emergencyDocument } from '../utils/guides'

// All the emergency guides as one self-contained page: open it to print, or add
// ?download=1 to save it to the device. It runs no scripts and loads nothing.
export default defineEventHandler(async (event) => {
  const html = await emergencyDocument()
  if (!html) throw createError({ statusCode: 503, statusMessage: 'The library is not running right now' })
  setHeader(event, 'Content-Type', 'text/html; charset=utf-8')
  setHeader(event, 'Content-Security-Policy', 'default-src \'none\'; style-src \'unsafe-inline\'')
  setHeader(event, 'Cache-Control', 'no-store')
  if (getQuery(event).download) {
    setHeader(event, 'Content-Disposition', 'attachment; filename="emergency-guides.html"')
  }
  return html
})
