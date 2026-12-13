import { portalAnswer } from '../utils/portal'

// The captive portal: see server/utils/portal.ts.
export default defineEventHandler((event) => {
  const req = event.node.req
  const answer = portalAnswer({ localAddress: req.socket.localAddress, host: getRequestHeader(event, 'host'), path: event.path, client: req.socket.remoteAddress })
  if (!answer) return
  setResponseHeader(event, 'Cache-Control', 'no-store')
  if ('redirect' in answer) return sendRedirect(event, answer.redirect, 302)
  setResponseStatus(event, answer.status)
  setResponseHeader(event, 'Content-Type', answer.type)
  return answer.body
})
