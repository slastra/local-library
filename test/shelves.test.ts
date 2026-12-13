import { describe, expect, it } from 'vitest'
import { fillShelves, roughCount, shelfOf } from '../shared/utils/shelves'

const c = (name: string, articles = 1) => ({ name, title: name, description: '', articles })

describe('shelves', () => {
  it('puts collections where a reader would look', () => {
    const expected: Record<string, string> = {
      'medlineplus.gov_en_all': 'medicine',
      'wikipedia_en_medicine_maxi': 'medicine',
      'libretexts.org_en_med': 'medicine',
      'libretexts.org_en_chem': 'school',
      'chemistry.stackexchange.com_en_all': 'school',
      'wikipedia_en_all_maxi': 'reference',
      'wikipedia_en_knots_maxi': 'repair',
      'ready.gov_en_all': 'survival',
      'cooking.stackexchange.com_en_all': 'food',
      'ifixit_en_all': 'repair',
      'pets.stackexchange.com_en_all': 'family',
      'gutenberg_en_all': 'books',
      'devdocs_en_python': 'computers',
      'something_new_en': 'more'
    }
    for (const [name, shelf] of Object.entries(expected)) expect(shelfOf(name).id, name).toBe(shelf)
  })

  it('fills shelves biggest first and drops empty ones', () => {
    const shelves = fillShelves([c('gutenberg_en_all', 5), c('wikisource_en_all_maxi', 9), c('ifixit_en_all')])
    expect(shelves.map(s => s.id)).toEqual(['repair', 'books'])
    expect(shelves[1]!.collections.map(x => x.name)).toEqual(['wikisource_en_all_maxi', 'gutenberg_en_all'])
    expect(shelves[0]).not.toHaveProperty('match')
  })

  it('rounds article counts for reading', () => {
    expect(roughCount(18_095_848)).toBe('18M')
    expect(roughCount(1_200_000)).toBe('1.2M')
    expect(roughCount(372_000)).toBe('372K')
    expect(roughCount(363_797)).toBe('364K')
    expect(roughCount(23_041)).toBe('23K')
    expect(roughCount(1347)).toBe('1.3K')
    expect(roughCount(654)).toBe('654')
  })
})
