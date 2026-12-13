// The shelves: the library's collections grouped the way a family would look for them.
// The catalog's own categories are too thin for this (half the collections have none), so
// the grouping is by collection name. The first shelf whose pattern matches wins.

export interface Shelf {
  id: string
  title: string
  /** A short name for a tile. */
  short: string
  icon: string
  /** The icon's color: one hue per shelf, a step lighter in dark mode. */
  color: string
  /** The same hue for the card's hover glow (UPageCard's spotlight). Written out in full so
   *  Tailwind sees the class. */
  glow?: string
  about: string
  match?: RegExp
}

export interface Collection {
  name: string
  title: string
  description: string
  articles: number
  date?: string
}

export interface FilledShelf extends Omit<Shelf, 'match'> {
  collections: Collection[]
}

export const SHELVES: Shelf[] = [
  {
    id: 'medicine', title: 'Medicine and first aid', short: 'Medical', icon: 'i-lucide-briefcase-medical', color: 'text-rose-500 dark:text-rose-400', glow: '[--spotlight-color:var(--color-rose-500)] dark:[--spotlight-color:var(--color-rose-400)]',
    about: 'Medical encyclopedias, medicines, field and military medicine.',
    match: /^(mdwiki|medlineplus|nhs\.uk|irp\.fas\.org|medcoe|quickguidesformedicine|zimgit-medicine|wikipedia_en_medicine|libretexts\.org_en_med)/
  },
  {
    id: 'survival', title: 'Survival and preparedness', short: 'Survival', icon: 'i-lucide-tent', color: 'text-orange-500 dark:text-orange-400', glow: '[--spotlight-color:var(--color-orange-500)] dark:[--spotlight-color:var(--color-orange-400)]',
    about: 'Disaster planning, water, power, living without the grid, radio.',
    match: /^(ready\.gov|survivorlibrary|zimgit-post-disaster|zimgit-water|lrnselfreliance|outdoors\.|sustainability\.|appropedia|energypedia|ham\.)/
  },
  {
    id: 'food', title: 'Food and garden', short: 'Food', icon: 'i-lucide-sprout', color: 'text-green-600 dark:text-green-400', glow: '[--spotlight-color:var(--color-green-600)] dark:[--spotlight-color:var(--color-green-400)]',
    about: 'Growing, cooking, canning and keeping food.',
    match: /^(zimgit-food|usda|cooking\.|gardening\.|homebrew\.)/
  },
  {
    id: 'repair', title: 'Repair and making', short: 'Repair', icon: 'i-lucide-wrench', color: 'text-sky-600 dark:text-sky-400', glow: '[--spotlight-color:var(--color-sky-600)] dark:[--spotlight-color:var(--color-sky-400)]',
    about: 'Fixing things, building, vehicles, electronics, knots.',
    match: /^(ifixit|diy\.|mechanics\.|woodworking\.|electronics\.|engineering\.|bicycles\.|crafts\.|wikipedia_en_knots|zimgit-knots|arduino\.|raspberrypi\.)/
  },
  {
    id: 'family', title: 'Family and animals', short: 'Family', icon: 'i-lucide-dog', color: 'text-amber-500 dark:text-amber-400', glow: '[--spotlight-color:var(--color-amber-500)] dark:[--spotlight-color:var(--color-amber-400)]',
    about: 'Raising children, pets and livestock.',
    match: /^(parenting\.|pets\.|wikivet)/
  },
  {
    id: 'reference', title: 'Encyclopedias and reference', short: 'Reference', icon: 'i-lucide-book-open', color: 'text-indigo-500 dark:text-indigo-400', glow: '[--spotlight-color:var(--color-indigo-500)] dark:[--spotlight-color:var(--color-indigo-400)]',
    about: 'Wikipedia, the dictionary, travel and maps.',
    match: /^(wikipedia_|wiktionary|wikivoyage|openstreetmap)/
  },
  {
    id: 'school', title: 'School and learning', short: 'Learn', icon: 'i-lucide-graduation-cap', color: 'text-violet-500 dark:text-violet-400', glow: '[--spotlight-color:var(--color-violet-500)] dark:[--spotlight-color:var(--color-violet-400)]',
    about: 'Textbooks and courses from grade school to college, and science questions.',
    match: /^(libretexts|wikibooks|wikiversity|phet|physics\.|chemistry\.|biology\.|earthscience\.)/
  },
  {
    id: 'books', title: 'Books', short: 'Books', icon: 'i-lucide-library', color: 'text-fuchsia-500 dark:text-fuchsia-400', glow: '[--spotlight-color:var(--color-fuchsia-500)] dark:[--spotlight-color:var(--color-fuchsia-400)]',
    about: 'Novels, classics and historical texts.',
    match: /^(gutenberg|wikisource)/
  },
  {
    id: 'computers', title: 'Computers and code', short: 'Computers', icon: 'i-lucide-monitor', color: 'text-teal-600 dark:text-teal-400', glow: '[--spotlight-color:var(--color-teal-600)] dark:[--spotlight-color:var(--color-teal-400)]',
    about: 'Programming manuals, Linux, and computer questions.',
    match: /^(devdocs|stackoverflow|superuser|serverfault|unix\.|askubuntu|security\.|archlinux|gentoo)/
  },
  {
    id: 'more', title: 'More', short: 'More', icon: 'i-lucide-layout-grid', color: 'text-muted',
    about: 'Everything else.'
  }
]

export function shelfOf(name: string): Shelf {
  return SHELVES.find(s => s.match?.test(name)) ?? SHELVES.at(-1)!
}

/** Collections sorted onto their shelves, biggest first; empty shelves are left out. */
export function fillShelves(collections: Collection[]): FilledShelf[] {
  const by = new Map<string, Collection[]>()
  for (const c of collections) {
    const id = shelfOf(c.name).id
    by.set(id, [...(by.get(id) ?? []), c])
  }
  return SHELVES.filter(s => by.has(s.id)).map(({ match: _, ...shelf }) => ({
    ...shelf,
    collections: by.get(shelf.id)!.sort((a, b) => b.articles - a.articles)
  }))
}

const oneDecimal = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const whole = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 0 })

/** Short and round: 18095848 → "18M", 363797 → "364K", 1347 → "1.3K", 654 → "654". */
export function roughCount(n: number): string {
  const lead = n >= 1e6 ? n / 1e6 : n >= 1e3 ? n / 1e3 : n
  return (lead < 10 ? oneDecimal : whole).format(n)
}
