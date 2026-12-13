import type { Section } from '../types/library'

/** One entry of the reader's contents list (the shape Nuxt UI's ContentToc takes). */
export interface TocLink {
  id: string
  depth: number
  text: string
  children?: TocLink[]
}

export function sectionId(n: number): string {
  return `section-${n}`
}

const HEADING = /^#{2,6} +\S/

/**
 * Gives each section heading the id the contents list links to.
 *
 * The library numbers sections as every `##` to `######` heading outside a code fence, in
 * order. `before` is how many sections start ahead of this piece of text.
 */
export function tagSections(text: string, before = 0): string {
  let n = before
  let fence = false
  return text.split('\n').map((line) => {
    if (line.startsWith('```')) {
      fence = !fence
      return line
    }
    if (fence || !HEADING.test(line)) return line
    n++
    // A heading that already ends in {…} would be read as attributes: replace them.
    return `${line.replace(/\s*\{[^{}]*\}\s*$/, '')} {#${sectionId(n)}}`
  }).join('\n')
}

/** How many sections start before this offset (offsets are the library's, in bytes). */
export function sectionsBefore(outline: Section[], offset: number): number {
  return outline.filter(s => s.start < offset).length
}

/**
 * The contents list: the outline's top level, with one level beneath it. Deeper headings
 * stay in the text but are left out of the list, as documentation sites do.
 */
export function tocLinks(outline: Section[]): TocLink[] {
  if (!outline.length) return []
  const top = Math.min(...outline.map(s => s.level))
  const links: TocLink[] = []
  for (const s of outline) {
    const text = headingLabel(s.title)
    if (!text) continue
    const link: TocLink = { id: sectionId(s.n), depth: s.level, text }
    const parent = links.at(-1)
    if (s.level === top || !parent) links.push(link)
    else if (s.level === top + 1) (parent.children ??= []).push(link)
  }
  return links
}

/**
 * A heading as plain words for the contents list. Pictures become their alt text and links
 * their text. A heading that is only a picture (Gutenberg's illustrated chapter heads) or a
 * page marker like {ix} has no words and is left out of the list; it stays in the text.
 */
export function headingLabel(title: string): string {
  return title
    .replace(/!\[([^\]]*)\]\((?:<[^>]*>|[^)]*)\)/g, '$1')
    .replace(/\[([^\]]*)\]\((?:<[^>]*>|[^)]*)\)/g, '$1')
    .replace(/^\{[^{}]*\}$/, '')
    .trim()
}
