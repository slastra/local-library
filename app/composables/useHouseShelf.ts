import { SHELVES } from '#shared/utils/shelves'

/** The shelf choices for something added: a library shelf it also belongs on, or none. */
export function houseShelfItems() {
  return [
    { label: 'House shelf only', value: 'none', icon: 'i-lucide-archive' },
    ...SHELVES.map(s => ({ label: `Also on ${s.short}`, value: s.id, icon: s.icon, color: s.color }))
  ]
}
