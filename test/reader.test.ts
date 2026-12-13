import { describe, expect, it } from 'vitest'
import type { Section } from '../shared/types/library'
import { headingLabel, sectionsBefore, tagSections, tocLinks } from '../shared/utils/reader'

const section = (n: number, level: number, title: string, start = 0): Section => ({ n, level, title, start, end: 0 })

describe('tagSections', () => {
  it('numbers headings in order and leaves the rest alone', () => {
    const out = tagSections('Lead text\n\n## Signs\n\ntext\n\n### Venom\n\n# Not a section\n####### seven\n##NoSpace')
    expect(out).toContain('## Signs {#section-1}')
    expect(out).toContain('### Venom {#section-2}')
    expect(out).toContain('\n# Not a section\n####### seven\n##NoSpace')
  })

  it('continues the count for a later piece of the article', () => {
    expect(tagSections('## Treatment', 5)).toBe('## Treatment {#section-6}')
  })

  it('skips headings inside code fences', () => {
    const out = tagSections('```\n## not a heading\n```\n## Real')
    expect(out).toBe('```\n## not a heading\n```\n## Real {#section-1}')
  })

  it('replaces attributes a heading already carries', () => {
    expect(tagSections('## Title {.x #evil}')).toBe('## Title {#section-1}')
  })
})

describe('sectionsBefore', () => {
  it('counts sections that start ahead of an offset', () => {
    const outline = [section(1, 2, 'A', 100), section(2, 2, 'B', 500), section(3, 2, 'C', 900)]
    expect(sectionsBefore(outline, 0)).toBe(0)
    expect(sectionsBefore(outline, 500)).toBe(1)
    expect(sectionsBefore(outline, 901)).toBe(3)
  })
})

describe('tocLinks', () => {
  it('nests one level and drops deeper headings', () => {
    const links = tocLinks([section(1, 2, 'Treatment'), section(2, 3, 'First aid'), section(3, 4, 'Detail'), section(4, 2, 'History')])
    expect(links).toEqual([
      { id: 'section-1', depth: 2, text: 'Treatment', children: [{ id: 'section-2', depth: 3, text: 'First aid' }] },
      { id: 'section-4', depth: 2, text: 'History' }
    ])
  })

  it('treats the shallowest level as the top', () => {
    expect(tocLinks([section(1, 3, 'A'), section(2, 3, 'B')]).map(l => l.text)).toEqual(['A', 'B'])
  })
})

describe('headingLabel', () => {
  it('turns pictures and links into words', () => {
    expect(headingLabel('![Chapter I.](</kiwix/content/g/1342_i_030.jpg>)')).toBe('Chapter I.')
    expect(headingLabel('See [the guide](a/b.pdf) now')).toBe('See the guide now')
    expect(headingLabel('Tourniquet')).toBe('Tourniquet')
  })
  it('leaves out headings with no words', () => {
    expect(headingLabel('![](</kiwix/content/g/1342_front.png>)')).toBe('')
    expect(headingLabel('{ix}')).toBe('')
    const outline: Section[] = [
      { n: 1, level: 2, title: '{ix}', start: 0, end: 1 },
      { n: 2, level: 2, title: '![](</x.jpg>)', start: 1, end: 2 },
      { n: 3, level: 2, title: 'Chapter 1', start: 2, end: 3 }
    ]
    expect(tocLinks(outline).map(l => l.text)).toEqual(['Chapter 1'])
  })
})
