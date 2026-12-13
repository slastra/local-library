import { onPortal, signIn } from '../../utils/portal'

// "Done" on the welcome page: this phone has seen where the library is, so its online
// checks may now pass and its sign-in window can close.
export default defineEventHandler((event) => {
  const req = event.node.req
  if (!onPortal(req.socket.localAddress) || !req.socket.remoteAddress) return { ok: false }
  signIn(req.socket.remoteAddress)
  return { ok: true }
})
