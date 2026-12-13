import { settings } from '../utils/settings'

// The address to print on the card and show on the Wi-Fi's welcome page: the configured one,
// or however this request reached us.
export default defineEventHandler(event => ({
  address: settings.address || getRequestURL(event).origin
}))
