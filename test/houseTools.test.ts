import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import type { Page, SearchResults } from '../shared/types/library'
import { linkifyCitations, readerPath } from '../shared/utils/display'
import { openDb, useDb } from '../server/utils/db'
import { createItem, houseFolder, processItem } from '../server/utils/house'
import { readHouseArticle, withHouse, withHouseResults } from '../server/utils/houseTools'
import { mockTools } from '../server/utils/mock'

const root = mkdtempSync(join(tmpdir(), 'library-house-tools-'))
process.env.LIBRARY_HOUSE_DIR = root
afterAll(() => rmSync(root, { recursive: true, force: true }))

beforeEach(async () => {
  useDb(openDb(':memory:'))
  mkdirSync(houseFolder('pump'), { recursive: true })
  copyFileSync(join(import.meta.dirname, 'fixtures/house/well-pump.md'), join(houseFolder('pump'), '0-well-pump.md'))
  createItem('pump', { title: 'Well pump notes', note: 'The pump in the crawlspace.', shelf: 'repair', asker: 'Dad', personId: null, token: '' },
    [{ name: 'well-pump.md', mime: 'text/markdown', size: 1, path: '0-well-pump.md' }])
  await processItem('pump')
})

const textOf = (r: { content?: Array<{ text?: string }> }) => r.content?.[0]?.text ?? ''
const library = { content: [{ type: 'text', text: '1 results for "pressure switch":\n\n1. Pressure switch (Wikipedia)' }], structuredContent: { query: 'pressure switch', total: 1, hits: [{ library: 'wikipedia', source: 'Wikipedia', title: 'Pressure switch', path: 'Pressure_switch' }] } as SearchResults }

describe('House shelf in the AI\'s tools', () => {
  it('puts the house\'s matches on every word ahead of the library\'s', () => {
    const r = withHouseResults(library, 'pressure switch')
    expect(textOf(r).startsWith('On the house\'s own shelf')).toBe(true)
    expect(textOf(r)).toContain('library: house  path: pump')
    expect(textOf(r)).toContain('1. Pressure switch (Wikipedia)')
    expect((r.structuredContent as SearchResults).hits.map(h => h.library)).toEqual(['house', 'wikipedia'])
  })

  it('adds matches on some words at the end, and nothing when nothing matches', () => {
    const some = withHouseResults(library, 'pressure cooker')
    expect(textOf(some)).toMatch(/1\. Pressure switch \(Wikipedia\)\n\nMaybe related, on the house's own shelf:/)
    expect(withHouseResults(library, 'volcano eruption')).toBe(library)
    // A search scoped to other libraries leaves the house out.
    expect(withHouseResults(library, 'pressure switch', ['wikipedia'])).toBe(library)
  })

  it('reads an item in kiwix-mcp\'s format, with the citation line', () => {
    const r = readHouseArticle({ path: 'pump' })
    const text = textOf(r)
    expect(text).toMatch(/^# Well pump notes\nSource: House \(library house, path pump\)\nAdded by Dad\./)
    expect(text).toContain('The pump in the crawlspace.')
    expect(text.endsWith('[When you use this, cite it as (House: Well pump notes).]')).toBe(true)
    expect((r.structuredContent as Page).library).toBe('house')
    const paged = readHouseArticle({ path: 'pump', max_chars: 1000, offset: 100 })
    expect(textOf(paged)).toMatch(/Characters 100-/)
    expect(readHouseArticle({ path: 'nope' }).isError).toBe(true)
  })

  it('routes read_article for the house to the store and the rest to the library', async () => {
    const tools = withHouse(mockTools())
    const call = { toolCallId: 't', messages: [] }
    const house = await tools.library_read_article!.execute!({ library: 'house', path: 'pump' }, call) as { structuredContent: Page }
    expect(house.structuredContent.title).toBe('Well pump notes')
    const lib = await tools.library_read_article!.execute!({ library: 'mock_water', path: 'Boiling' }, call) as { structuredContent: Page }
    expect(lib.structuredContent.title).toBe('Boiling water')
    const found = await tools.library_search!.execute!({ query: 'crawlspace pump' }, call) as { structuredContent: SearchResults }
    expect(found.structuredContent.hits[0]!.library).toBe('house')
  })

  it('links a House citation to the item\'s page', () => {
    expect(readerPath('house', 'pump')).toBe('/house/pump')
    const text = linkifyCitations('Check the air charge (House: Well pump notes).', [{ library: 'house', path: 'pump', title: 'Well pump notes', source: 'House' }])
    expect(text).toBe('Check the air charge ([House: Well pump notes](/house/pump)).')
  })
})
