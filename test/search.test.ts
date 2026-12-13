import { describe, expect, it } from 'vitest'
import type { Hit } from '../shared/types/library'
import { kindFor } from '../shared/utils/kinds'
import { dropRepeatedPages, includesAnswers, includesHouse, listParam, markSnippet, markTerms, queryTerms, readingTime, resolveLibraries, snippetParts, sortHits, sortId } from '../shared/utils/search'
import type { Collection } from '../shared/utils/shelves'

const col = (name: string, articles = 10): Collection => ({ name, title: name, description: '', articles })
const collections = [
  col('wikipedia_en_all_maxi', 100), col('wikipedia_en_all_mini', 200), col('wikipedia_en_medicine_maxi'),
  col('diy.stackexchange.com_en_all'), col('ifixit_en_all'), col('mdwiki_en_all_maxi'), col('gutenberg_en_all')
]
const kinds: Record<string, string> = {
  'wikipedia_en_all_maxi': 'wiki', 'wikipedia_en_all_mini': 'wiki', 'wikipedia_en_medicine_maxi': 'wiki',
  'diy.stackexchange.com_en_all': 'qa', 'ifixit_en_all': 'guide', 'mdwiki_en_all_maxi': 'wiki', 'gutenberg_en_all': 'book'
}
const kindOf = (n: string) => kinds[n] ?? 'other'
const none = { shelves: [], kinds: [], collections: [] }

describe('resolveLibraries', () => {
  it('searches everything with no filter', () => {
    expect(resolveLibraries(collections, kindOf, none)).toBeNull()
  })
  it('intersects shelf and kind', () => {
    expect(resolveLibraries(collections, kindOf, { ...none, shelves: ['repair'], kinds: ['qa'] })).toEqual(['diy.stackexchange.com_en_all'])
  })
  it('keeps one size of a collection, the largest', () => {
    const got = resolveLibraries(collections, kindOf, { ...none, kinds: ['wiki'] })!
    expect(got).toContain('wikipedia_en_all_mini')
    expect(got).not.toContain('wikipedia_en_all_maxi')
  })
  it('keeps a size picked by name', () => {
    expect(resolveLibraries(collections, kindOf, { ...none, collections: ['wikipedia_en_all_maxi'] })).toEqual(['wikipedia_en_all_maxi'])
  })
  it('returns nothing when the filters exclude everything', () => {
    expect(resolveLibraries(collections, kindOf, { ...none, shelves: ['repair'], kinds: ['book'] })).toEqual([])
    expect(resolveLibraries(collections, kindOf, { ...none, kinds: ['answers'] })).toEqual([])
    expect(resolveLibraries(collections, kindOf, { ...none, kinds: ['house'] })).toEqual([])
    // A shelf with only non-library kinds still searches no collections.
    expect(resolveLibraries(collections, kindOf, { ...none, shelves: ['repair'], kinds: ['house'] })).toEqual([])
    expect(resolveLibraries(collections, kindOf, { ...none, shelves: ['repair'], kinds: ['answers'] })).toEqual([])
  })
})

describe('includesAnswers', () => {
  it('only when nothing narrows the library, or answers are asked for', () => {
    expect(includesAnswers(none)).toBe(true)
    expect(includesAnswers({ ...none, kinds: ['answers', 'qa'] })).toBe(true)
    expect(includesAnswers({ ...none, kinds: ['qa'] })).toBe(false)
    expect(includesAnswers({ ...none, shelves: ['repair'] })).toBe(false)
  })
})

describe('params', () => {
  it('reads repeated and comma-separated values', () => {
    expect(listParam(['a,b', 'b', ' c '])).toEqual(['a', 'b', 'c'])
    expect(listParam(undefined)).toEqual([])
  })
  it('falls back to best match', () => {
    expect(sortId('title')).toBe('title')
    expect(sortId('nonsense')).toBe('best')
  })
})

describe('sortHits', () => {
  const h = (title: string, words?: number): Hit => ({ library: 'l', source: 's', path: title, title, words })
  const hits = [h('banana', 500), h('Apple', 100), h('cherry')]
  it('sorts by title, ignoring case', () => {
    expect(sortHits(hits, 'title').map(x => x.title)).toEqual(['Apple', 'banana', 'cherry'])
  })
  it('sorts by length, unknown lengths last when shortest', () => {
    expect(sortHits(hits, 'longest').map(x => x.title)).toEqual(['banana', 'Apple', 'cherry'])
    expect(sortHits(hits, 'shortest').map(x => x.title)).toEqual(['Apple', 'banana', 'cherry'])
  })
  it('leaves best match alone', () => {
    expect(sortHits(hits, 'best')).toBe(hits)
  })
})

describe('highlighting', () => {
  it('splits kiwix snippets into marked words, never passing HTML through', () => {
    expect(snippetParts('Stop the <b>bleeding</b> with a <i>tourniquet</i> &amp; <b>pressure</b>.')).toEqual([
      { text: 'Stop the ', mark: false }, { text: 'bleeding', mark: true },
      { text: ' with a tourniquet & ', mark: false }, { text: 'pressure', mark: true }, { text: '.', mark: false }
    ])
    expect(snippetParts('<script>alert(1)</script>x').map(p => p.text).join('')).toBe('alert(1)x')
  })
  it('marks query words at the start of words in titles', () => {
    const terms = queryTerms('How to treat a burn?')
    expect(terms).toEqual(['treat', 'burn'])
    expect(markTerms('Burns and sunburn', ['burn']).filter(p => p.mark).map(p => p.text)).toEqual(['Burns'])
    expect(markTerms('C++ (lang)', ['c++']).map(p => p.text).join('')).toBe('C++ (lang)')
  })
  it('gives a reading time', () => {
    expect(readingTime(1000)).toBe('4 min read')
    expect(readingTime(50)).toBe('1 min read')
    expect(readingTime(undefined)).toBe('')
  })
})

describe('kindFor', () => {
  it('reads the scraper, then the name', () => {
    expect(kindFor('diy.stackexchange.com_en_all', 'sotoki 2.1').id).toBe('qa')
    expect(kindFor('wikipedia_en_all_maxi', 'mwoffliner 2.1.1').id).toBe('wiki')
    expect(kindFor('nhs.uk_en_medicines', 'warc2zim 2.3.1,Browsertrix').id).toBe('website')
    expect(kindFor('phet_en_all', 'openzim/phet').id).toBe('sim')
    expect(kindFor('ifixit_en_all', '<!DOCTYPE html>').id).toBe('guide')
    expect(kindFor('mystery', '').id).toBe('other')
  })
})

describe('results', () => {
  const h = (library: string, title: string, path = title): Hit => ({ library, source: library, title, path })
  it('marks snippets kiwix sent without marks', () => {
    expect(markSnippet('Cool the burned skin', ['burn']).filter(p => p.mark).map(p => p.text)).toEqual(['burned'])
    expect(markSnippet('a <b>burn</b>', ['skin']).filter(p => p.mark).map(p => p.text)).toEqual(['burn'])
  })
  it('keeps one page per title for website crawls only', () => {
    const hits = [h('ready', 'Burns', 'a'), h('ready', 'burns ', 'b?x'), h('wiki', 'Burns', 'c'), h('wiki', 'Burns', 'd')]
    expect(dropRepeatedPages(hits, x => x.library === 'ready').map(x => x.path)).toEqual(['a', 'c', 'd'])
  })
})

describe('house in search', () => {
  const none = { shelves: [], kinds: [], collections: [] }
  it('searches the House shelf unless a collection is picked or the kinds leave it out', () => {
    expect(includesHouse(none)).toBe(true)
    expect(includesHouse({ ...none, shelves: ['repair'] })).toBe(true)
    expect(includesHouse({ ...none, kinds: ['qa'] })).toBe(false)
    expect(includesHouse({ ...none, kinds: ['house', 'qa'] })).toBe(true)
    expect(includesHouse({ ...none, collections: ['ifixit_en_all'] })).toBe(false)
  })
})
