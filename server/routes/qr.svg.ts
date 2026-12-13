import { renderSVG } from 'uqr'
import { settings } from '../utils/settings'

// The QR code on the printable card (/card): the library's address, drawn on request so it
// always matches LIBRARY_ADDRESS and needs nothing at build time.
export default defineEventHandler((event) => {
  const address = settings.address || getRequestURL(event).origin
  setResponseHeader(event, 'Content-Type', 'image/svg+xml')
  setResponseHeader(event, 'Cache-Control', 'no-cache')
  return renderSVG(address, { border: 1, ecc: 'M' })
})
