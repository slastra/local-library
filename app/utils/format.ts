export function timeAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000))
  if (s < 60) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return d === 1 ? 'yesterday' : `${d} days ago`
}

/** The AI's state as the pages show it: the model's own, or "offline" when this page has lost the library. */
export type AiState = 'asleep' | 'waking' | 'ready' | 'answering' | 'down' | 'offline'
export interface AiLook { state: AiState, text: string, color: 'success' | 'warning' | 'neutral' | 'info', icon: string }

const AI_LOOKS: Record<AiState, Omit<AiLook, 'state'>> = {
  ready: { text: 'AI ready', color: 'success', icon: 'i-lucide-sparkles' },
  answering: { text: 'AI answering', color: 'info', icon: 'i-lucide-loader-circle' },
  waking: { text: 'AI waking up', color: 'info', icon: 'i-lucide-sunrise' },
  asleep: { text: 'AI asleep, wakes when asked', color: 'neutral', icon: 'i-lucide-moon' },
  down: { text: 'AI is off', color: 'warning', icon: 'i-lucide-power' },
  offline: { text: 'Reconnecting…', color: 'warning', icon: 'i-lucide-wifi-off' }
}

/** Words, color and icon for the AI's state. A state this version does not know reads as off. */
export function aiLook(model: string, online = true): AiLook {
  const state: AiState = !online ? 'offline' : model in AI_LOOKS && model !== 'offline' ? model as AiState : 'down'
  return { state, ...AI_LOOKS[state] }
}

/** Group things by when they happened, newest first: Today, Yesterday, This week, Earlier. */
export function groupByDay<T>(items: T[], when: (item: T) => number, now = Date.now()): Array<{ label: string, items: T[] }> {
  const midnight = new Date(now).setHours(0, 0, 0, 0)
  const day = 24 * 3600_000
  const groups = [
    { label: 'Today', from: midnight, items: [] as T[] },
    { label: 'Yesterday', from: midnight - day, items: [] as T[] },
    { label: 'This week', from: midnight - 6 * day, items: [] as T[] },
    { label: 'Earlier', from: -Infinity, items: [] as T[] }
  ]
  for (const item of items) groups.find(g => when(item) >= g.from)!.items.push(item)
  return groups.filter(g => g.items.length).map(({ label, items }) => ({ label, items }))
}
