import { describe, expect, it } from 'vitest'
import type { UIMessage } from 'ai'
import { answerText, articlePath, collectSources, linkifyCitations, readApiPath, readerPath, shortTitle, toDisplayParts } from '../shared/utils/display'

type Part = UIMessage['parts'][number]

function readPart(library: string, path: string, title: string, source: string, text = 'long article text'): Part {
  return {
    type: 'dynamic-tool', toolName: 'library_read_article', toolCallId: `c-${path}`, state: 'output-available',
    input: { library, path },
    output: { content: [{ type: 'text', text }], structuredContent: { library, path, title, source, text, offset: 0, next_offset: 0, total_chars: text.length } }
  } as Part
}

const searchPart = {
  type: 'dynamic-tool', toolName: 'library_search', toolCallId: 's1', state: 'output-available',
  input: { query: 'snakebite' },
  output: {
    content: [{ type: 'text', text: '2 results' }],
    structuredContent: {
      query: 'snakebite', total: 2,
      titles: [{ library: 'wikipedia_en_all_maxi', source: 'Wikipedia', title: 'Snakebite', path: 'Snakebite', title_match: true }],
      hits: [{ library: 'wikimed', source: 'WikiMed', title: 'Antivenom', path: 'Antivenom', snippet: '…' }]
    }
  }
} as Part

describe('toDisplayParts', () => {
  it('replaces tool outputs with summaries and drops the article text', () => {
    const parts = toDisplayParts([searchPart, readPart('wikimed', 'Hypothermia', 'Hypothermia', 'WikiMed', 'x'.repeat(8000))])
    const json = JSON.stringify(parts)
    expect(json.length).toBeLessThan(1500)
    expect((parts[0] as { output: unknown }).output).toEqual({
      kind: 'search', total: 2,
      hits: [
        { library: 'wikipedia_en_all_maxi', path: 'Snakebite', title: 'Snakebite', source: 'Wikipedia' },
        { library: 'wikimed', path: 'Antivenom', title: 'Antivenom', source: 'WikiMed' }
      ]
    })
    expect((parts[1] as { output: unknown }).output).toEqual({ kind: 'read', library: 'wikimed', path: 'Hypothermia', title: 'Hypothermia', source: 'WikiMed' })
  })

  it('is idempotent and leaves unfinished calls alone', () => {
    const pending = { type: 'dynamic-tool', toolName: 'library_search', toolCallId: 's2', state: 'input-available', input: { query: 'q' } } as Part
    const once = toDisplayParts([searchPart, pending])
    expect(toDisplayParts(once)).toEqual(once)
    expect(once[1]).toBe(pending)
  })
})

describe('collectSources', () => {
  it('lists each opened article once, from full or display parts', () => {
    const parts = [
      readPart('wikimed', 'Hypothermia', 'Hypothermia', 'WikiMed'),
      readPart('wikimed', 'Hypothermia', 'Hypothermia', 'WikiMed'),
      readPart('wikipedia_en_all_maxi', 'Snakebite', 'Snakebite', 'Wikipedia'),
      searchPart
    ]
    const want = [
      { library: 'wikimed', path: 'Hypothermia', title: 'Hypothermia', source: 'WikiMed' },
      { library: 'wikipedia_en_all_maxi', path: 'Snakebite', title: 'Snakebite', source: 'Wikipedia' }
    ]
    expect(collectSources(parts)).toEqual(want)
    expect(collectSources(toDisplayParts(parts))).toEqual(want)
  })
})

describe('linkifyCitations', () => {
  const sources = [
    { library: 'wikimed', path: 'Hypothermia', title: 'Hypothermia', source: 'WikiMed' },
    { library: 'wikipedia_en_all_maxi', path: 'Stop_the_Bleeding_(Tourniquet_album)', title: 'Stop the Bleeding (Tourniquet album)', source: 'Wikipedia' },
    { library: 'outdoors.stackexchange.com_en_all', path: 'questions/1/a b?c', title: 'Hypothermia Prevention: Post Ice Water Fall', source: 'The Great Outdoors Q&A' }
  ]

  it('links a plain citation and keeps the sentence', () => {
    expect(linkifyCitations('Handle them gently (WikiMed: Hypothermia).', sources))
      .toBe('Handle them gently ([WikiMed: Hypothermia](/read/wikimed/Hypothermia)).')
  })

  it('handles titles with parentheses, colons and odd paths', () => {
    expect(linkifyCitations('(Wikipedia: Stop the Bleeding (Tourniquet album))', sources))
      .toBe('([Wikipedia: Stop the Bleeding (Tourniquet album)](/read/wikipedia_en_all_maxi/Stop_the_Bleeding_(Tourniquet_album)))')
    expect(linkifyCitations('x (The Great Outdoors Q&A: Hypothermia Prevention: Post Ice Water Fall; WikiMed: Hypothermia)', sources))
      .toBe('x ([The Great Outdoors Q&A: Hypothermia Prevention: Post Ice Water Fall](/read/outdoors.stackexchange.com_en_all/-?path=questions%2F1%2Fa%20b%3Fc); [WikiMed: Hypothermia](/read/wikimed/Hypothermia))')
  })

  it('links a Q&A title cited without its site name', () => {
    const qa = [{ library: 'bicycles.stackexchange.com_en_all', path: 'questions/9/tear', title: 'Tear in sidewall - does it need to be fixed? - Bicycles Stack Exchange', source: 'Bicycles Q&A' }]
    expect(linkifyCitations('Boot it (Bicycles Q&A: Tear in sidewall - does it need to be fixed?).', qa))
      .toBe('Boot it ([Bicycles Q&A: Tear in sidewall - does it need to be fixed?](/read/bicycles.stackexchange.com_en_all/questions/9/tear)).')
    expect(shortTitle('Bowline')).toBe('Bowline')
    expect(shortTitle('How to exit vim - Stack Overflow')).toBe('How to exit vim')
  })

  it('leaves unknown citations and existing links untouched', () => {
    const text = 'a (WikiMed: Frostbite) b [WikiMed: Hypothermia](/read/wikimed/Hypothermia)'
    expect(linkifyCitations(text, sources)).toBe(text)
    expect(linkifyCitations('no sources', [])).toBe('no sources')
  })
})

describe('helpers', () => {
  it('joins text parts and builds reader paths', () => {
    expect(answerText([{ type: 'text', text: 'a' }, searchPart, { type: 'text', text: 'b' }] as Part[])).toBe('ab')
    expect(readerPath('lib', 'A/B c', 'First aid')).toBe('/read/lib/A/B%20c?section=First%20aid')
  })
})

describe('articlePath', () => {
  it('keeps a trailing slash', () => {
    expect(articlePath('/api/read/nhs/www.nhs.uk/medicines/diltiazem/', 3)).toBe('www.nhs.uk/medicines/diltiazem/')
    expect(articlePath('/read/lib/A/B%20c?section=x', 2)).toBe('A/B c')
  })
  it('round-trips readerPath for ordinary names', () => {
    for (const p of ['A/B c', 'www.nhs.uk/medicines/x/', 'C++_(lang)', '100%_juice'])
      expect(articlePath(readerPath('lib', p), 2)).toBe(p)
  })
  it('puts a name with ? or # in the query', () => {
    expect(readerPath('wv', 'Intro/What is it?', 'Systems')).toBe('/read/wv/-?path=Intro%2FWhat%20is%20it%3F&section=Systems')
    expect(readApiPath('wv', 'C#')).toBe('/api/read/wv/-?path=C%23')
  })
})
