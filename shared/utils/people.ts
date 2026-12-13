// The household: people who use the library, each with a color so they're easy to tell apart.

/** The colors a person can pick. Class names are written out so Tailwind keeps them. */
export const PERSON_COLORS = [
  { id: 'red', bg: 'bg-red-500', text: 'text-red-500', ring: 'ring-red-500' },
  { id: 'orange', bg: 'bg-orange-500', text: 'text-orange-500', ring: 'ring-orange-500' },
  { id: 'amber', bg: 'bg-amber-500', text: 'text-amber-500', ring: 'ring-amber-500' },
  { id: 'green', bg: 'bg-green-600', text: 'text-green-600', ring: 'ring-green-600' },
  { id: 'teal', bg: 'bg-teal-500', text: 'text-teal-500', ring: 'ring-teal-500' },
  { id: 'sky', bg: 'bg-sky-500', text: 'text-sky-500', ring: 'ring-sky-500' },
  { id: 'violet', bg: 'bg-violet-500', text: 'text-violet-500', ring: 'ring-violet-500' },
  { id: 'pink', bg: 'bg-pink-500', text: 'text-pink-500', ring: 'ring-pink-500' }
] as const

export type PersonColor = typeof PERSON_COLORS[number]['id']

export function isPersonColor(v: unknown): v is PersonColor {
  return PERSON_COLORS.some(c => c.id === v)
}

export function personColor(id: string | undefined) {
  return PERSON_COLORS.find(c => c.id === id) ?? PERSON_COLORS[5]
}

/** One or two letters for an avatar: "Mom" → "M", "Ana Ruiz" → "AR". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return '?'
  const letters = words.length > 1 ? [words[0]!, words.at(-1)!] : [words[0]!]
  return letters.map(w => [...w][0]!.toUpperCase()).join('')
}

/** A name as people type it: trimmed, inner spaces collapsed, at most 40 characters. */
/** A person as a Nuxt UI avatar: initials on their color. For menus that take an avatar object. */
export function personAvatar(name: string, color: string | undefined) {
  return { text: initials(name), alt: name, ui: { root: personColor(color).bg, fallback: 'text-white font-semibold' } }
}

export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, 40)
}
