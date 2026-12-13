// A small in-memory rate limit: at most `max` actions per key in a sliding window. It
// resets when the app restarts, which is fine for keeping one device from flooding things.
const seen = new Map<string, number[]>()

export function allow(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  const recent = (seen.get(key) ?? []).filter(t => now - t < windowMs)
  if (recent.length >= max) {
    seen.set(key, recent)
    return false
  }
  recent.push(now)
  seen.set(key, recent)
  // Keep the map from growing without end on a busy open network.
  if (seen.size > 5000) {
    for (const [k, v] of seen) if (!v.some(t => now - t < windowMs)) seen.delete(k)
  }
  return true
}
