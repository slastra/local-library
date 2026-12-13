// Thin EventSource wrapper with exponential-backoff reconnect.
// Handlers receive (eventName, parsedData).
export interface EventStreamHandle {
  close: () => void
  /** Drop the connection and open a new one now (the URL may have changed). */
  restart: () => void
  /** Milliseconds since the last event, pings included. */
  quietFor: () => number
}

export function useEventStream(
  url: () => string,
  onEvent: (name: string, data: unknown) => void,
  events: string[],
  onState?: (open: boolean) => void
): EventStreamHandle {
  let es: EventSource | null = null
  let closed = false
  let backoff = 1000
  let last = Date.now()
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null

  const handle = (name: string) => (e: MessageEvent) => {
    last = Date.now()
    let data: unknown = e.data
    try {
      data = e.data ? JSON.parse(e.data) : null
    } catch { /* keep raw */ }
    onEvent(name, data)
  }

  function connect() {
    if (closed) return
    es = new EventSource(url())
    es.addEventListener('open', () => {
      backoff = 1000
      last = Date.now()
      onState?.(true)
    })
    for (const name of events) {
      es!.addEventListener(name, handle(name))
    }
    es.onerror = () => {
      es?.close()
      es = null
      onState?.(false)
      if (closed) return
      reconnectTimer = setTimeout(connect, backoff + Math.random() * 500)
      backoff = Math.min(backoff * 2, 15_000)
    }
  }

  connect()

  return {
    close() {
      closed = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      es?.close()
      es = null
    },
    restart() {
      if (closed) return
      if (reconnectTimer) clearTimeout(reconnectTimer)
      es?.close()
      backoff = 1000
      connect()
    },
    quietFor: () => Date.now() - last
  }
}
