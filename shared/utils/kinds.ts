// What a collection is made of, for the search filters. It comes from the tool that built the
// collection (the ZIM's Scraper metadata), which says more than its name: every Stack Exchange
// site is sotoki, every LibreTexts book mindtouch2zim. A collection with no Scraper tag falls
// back to its name.

export interface Kind {
  id: string
  label: string
  icon: string
  scraper?: RegExp
  name?: RegExp
}

/** Past answers from this house: not a collection, but searchable alongside them. */
export const ANSWERS_KIND: Kind = { id: 'answers', label: 'Answered here', icon: 'i-lucide-messages-square' }

/** What the household added itself: the House shelf. */
export const HOUSE_KIND: Kind = { id: 'house', label: 'From the house', icon: 'i-lucide-archive' }

export const KINDS: Kind[] = [
  ANSWERS_KIND,
  HOUSE_KIND,
  { id: 'wiki', label: 'Encyclopedias and wikis', icon: 'i-lucide-newspaper', scraper: /^mwoffliner/ },
  { id: 'qa', label: 'Questions and answers', icon: 'i-lucide-messages-square', scraper: /^sotoki/ },
  { id: 'textbook', label: 'Textbooks', icon: 'i-lucide-graduation-cap', scraper: /^mindtouch2zim/ },
  { id: 'guide', label: 'Repair guides', icon: 'i-lucide-wrench', name: /^ifixit/ },
  { id: 'website', label: 'Websites', icon: 'i-lucide-app-window', scraper: /^warc2zim/ },
  { id: 'pdf', label: 'PDF collections', icon: 'i-lucide-file-text', scraper: /^nautiluszim/ },
  { id: 'book', label: 'Books', icon: 'i-lucide-book-open', scraper: /^gutenberg2zim/ },
  { id: 'video', label: 'Videos', icon: 'i-lucide-video', scraper: /^youtube2zim/ },
  { id: 'sim', label: 'Simulations', icon: 'i-lucide-atom', scraper: /phet/ },
  { id: 'docs', label: 'Programming docs', icon: 'i-lucide-code', scraper: /^devdocs2zim/ }
]

export const OTHER_KIND: Kind = { id: 'other', label: 'Other', icon: 'i-lucide-file-text' }

/** The kind of a collection, from its Scraper tag ('' when it has none) and its name. */
export function kindFor(name: string, scraper: string): Kind {
  // kiwix-serve answers a missing tag with an HTML error page.
  const tag = scraper.trim().startsWith('<') ? '' : scraper.trim()
  return KINDS.find(k => (k.scraper && tag && k.scraper.test(tag)) || k.name?.test(name)) ?? OTHER_KIND
}

export function kindById(id: string | undefined): Kind | undefined {
  return id === OTHER_KIND.id ? OTHER_KIND : KINDS.find(k => k.id === id)
}
