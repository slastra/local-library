import { settings } from './settings'

// The captive portal's answers. On the open Wi-Fi every name resolves to this server, so a
// phone's "am I online?" check lands here. Until the person taps Done on the welcome page
// the check is redirected there, which makes the phone show it as the sign-in page. After
// that the check gets the answer it wants, so the phone stops asking (an iPhone would
// otherwise offer only Cancel, which can drop the network).

export type PortalAnswer
  = | { redirect: string }
    | { status: number, body: string, type: string }

const SIGNED_IN_MS = 24 * 3600_000
const signedIn = new Map<string, number>()

function bare(ip: string): string {
  // Node reports IPv4 on a dual-stack socket as ::ffff:a.b.c.d.
  return ip.replace(/^::ffff:/, '')
}

/** True when the request arrived on the portal network's address. */
export function onPortal(localAddress: string | undefined, portal = settings.portalAddress): boolean {
  return !!portal && !!localAddress && bare(localAddress) === portal
}

export function signIn(client: string, now = Date.now()) {
  signedIn.set(bare(client), now + SIGNED_IN_MS)
  for (const [ip, until] of signedIn) if (until < now) signedIn.delete(ip)
}

export function isSignedIn(client: string | undefined, now = Date.now()): boolean {
  return !!client && (signedIn.get(bare(client)) ?? 0) > now
}

/** Tests start from nobody signed in. */
export function forgetSignIns() {
  signedIn.clear()
}

function hostOf(address: string): string {
  return address ? new URL(address).hostname.toLowerCase() : ''
}

const APPLE_SUCCESS = '<HTML><HEAD><TITLE>Success</TITLE></HEAD><BODY>Success</BODY></HTML>'

/** What each platform's online check expects when the internet works. */
function probeSuccess(host: string, path: string): PortalAnswer | null {
  if (/\/(generate_204|gen_204)$/.test(path)) return { status: 204, body: '', type: 'text/plain' }
  if (host === 'captive.apple.com' || /^\/(hotspot-detect\.html|library\/test\/success\.html)$/.test(path)) {
    return { status: 200, body: APPLE_SUCCESS, type: 'text/html' }
  }
  if (path === '/connecttest.txt') return { status: 200, body: 'Microsoft Connect Test', type: 'text/plain' }
  if (path === '/ncsi.txt') return { status: 200, body: 'Microsoft NCSI', type: 'text/plain' }
  if (host === 'detectportal.firefox.com') {
    if (path === '/success.txt') return { status: 200, body: 'success\n', type: 'text/plain' }
    if (path === '/canonical.html') {
      return { status: 200, body: '<meta http-equiv="refresh" content="0;url=https://support.mozilla.org/kb/captive-portal"/>', type: 'text/html' }
    }
  }
  return null
}

/**
 * How to answer a request on the portal network that names some other host: a phone's
 * online check, or someone typing an address. Null for everything else (the home network,
 * the desk itself, and the library's own address).
 */
export function portalAnswer(
  req: { localAddress?: string, host?: string, path: string, client?: string },
  portal = settings.portalAddress,
  now = Date.now(),
  ownName = hostOf(settings.address)
): PortalAnswer | null {
  if (!onPortal(req.localAddress, portal)) return null
  const host = (req.host ?? '').replace(/:\d+$/, '').toLowerCase()
  // The library's own address and name (library.local) are the library, not a check.
  if (host === portal || (ownName && host === ownName)) return null
  const path = req.path.split('?')[0] ?? '/'
  // Send people to the name they will use (library.local), so the address bar teaches it.
  const home = `http://${ownName || portal}`
  if (!isSignedIn(req.client, now)) return { redirect: `${home}/welcome` }
  return probeSuccess(host, path) ?? { redirect: `${home}/` }
}
