import { addClient, removeClient } from '../utils/hub'

// The one live stream a tab holds: a snapshot, then feed, queue, model and (when ?chat= is
// given) that conversation's messages. One stream, because browsers allow six connections
// per site and a second stream per tab would use them up with three tabs open.
//
// Frames are written straight to the socket so a slow phone pushes back: while its buffer
// is full the hub keeps only the newest state for it (h3's event stream ignores that signal).
export default defineEventHandler((event) => {
  const chat = getQuery(event).chat
  const chatId = typeof chat === 'string' && chat ? chat : null
  const tabParam = getQuery(event).tab
  const tab = typeof tabParam === 'string' && /^[\w-]{8,64}$/.test(tabParam) ? tabParam : null
  const res = event.node.res
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  })
  res.flushHeaders()

  let closed = false
  const waiting = new Set<() => void>()
  const push = (name: string, data: string) => new Promise<void>((resolve, reject) => {
    if (closed) return reject(new Error('closed'))
    if (res.write(`event: ${name}\ndata: ${data}\n\n`)) return resolve()
    // Wait for the socket to drain, or for the tab to go away.
    const done = () => {
      waiting.delete(done)
      res.off('drain', done)
      if (closed) reject(new Error('closed'))
      else resolve()
    }
    waiting.add(done)
    res.once('drain', done)
  })

  return new Promise<void>((resolve) => {
    const client = addClient(push, chatId, tab)
    res.once('close', () => {
      closed = true
      removeClient(client)
      for (const done of [...waiting]) done()
      resolve()
    })
  })
})
