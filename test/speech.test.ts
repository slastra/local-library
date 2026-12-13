import { describe, expect, it } from 'vitest'
import { speechChunks, speechText } from '../shared/utils/speech'

describe('speechText', () => {
  it('drops markup and citation asides', () => {
    const md = '## How to tie it\n\nMake a **small loop** ([Wikipedia: Bowline](/read/w/Bowline)) (Source: Wikibooks: Knots (loop)/Bowline).\n\n- First `step`\n- Second step'
    expect(speechText(md)).toBe('How to tie it.\nMake a small loop (Wikipedia: Bowline).\nFirst step.\nSecond step')
  })

  it('reads a table row as a list', () => {
    expect(speechText('| Age | Dose |\n|---|---|\n| Adult | 2 |')).toContain('Adult, 2')
  })

  it('never passes HTML through', () => {
    expect(speechText('Hello <img src=x onerror=alert(1)> there')).toBe('Hello there')
  })
})

describe('speechChunks', () => {
  it('keeps sentences whole and under the limit', () => {
    const text = 'One short sentence. Another short sentence. ' + 'A longer one that goes on, '.repeat(12) + 'and ends.'
    const chunks = speechChunks(text, 80)
    expect(chunks[0]).toBe('One short sentence. Another short sentence.')
    expect(chunks.every(c => c.length <= 81)).toBe(true)
    expect(chunks.join(' ').replace(/\s+/g, ' ')).toBe(text.replace(/\s+/g, ' '))
  })

  it('returns nothing for nothing', () => {
    expect(speechChunks('  \n ')).toEqual([])
  })

  it('skips the reader\'s pictures and formulas', () => {
    const text = speechText('Before.\n\n![A knot](</kiwix/content/lib/Knot_(1).jpg>)\n\n*The finished knot*\n\nThe sum `$a^{2}+b^{2}$` holds.\n\n```math\nE=mc^{2}\n```\n\nAfter.')
    expect(text).not.toMatch(/kiwix|jpg|\^|mc/)
    expect(text).toContain('The finished knot.')
    expect(text).toContain('After.')
  })
})
