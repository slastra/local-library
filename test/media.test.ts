import { describe, expect, it } from 'vitest'
import { mergeHits } from '../shared/utils/hits'
import { contentUrl, isPdfPath, pdfTitle, rawUrl, seconds } from '../server/utils/media'

describe('media helpers', () => {
  it('reads YouTube durations', () => {
    expect(seconds('PT12M16S')).toBe(736)
    expect(seconds('PT1H2M3S')).toBe(3723)
    expect(seconds('PT45S')).toBe(45)
    expect(seconds(undefined)).toBeUndefined()
    expect(seconds('12:16')).toBeUndefined()
  })

  it('makes readable titles from PDF file names', () => {
    expect(pdfTitle('www.survivorlibrary.com/library/farming_for_boys_1868.pdf')).toBe('Farming for boys 1868')
    expect(pdfTitle('irp.fas.org/doddir/milmed/sfhandbook-pt2.pdf')).toBe('Sfhandbook pt2')
    expect(pdfTitle('a/Ch8-Exertional%20Heat.PDF')).toBe('Ch8 Exertional Heat')
  })

  it('addresses entries under the proxy, escaping each part of the path', () => {
    expect(rawUrl('lib_2026', 'videos/a b/video.webm')).toBe('/kiwix/raw/lib_2026/content/videos/a%20b/video.webm')
    expect(contentUrl('lib', 'A?B/c')).toBe('/kiwix/content/lib/A%3FB/c')
    expect(isPdfPath('x/y.PDF')).toBe(true)
    expect(isPdfPath('x/y.pdf.html')).toBe(false)
  })
})

describe('mergeHits', () => {
  const hit = (path: string) => ({ library: 'l', source: 'L', title: path, path })
  it('puts titles first, then hits, then documents, once each', () => {
    const merged = mergeHits({ query: 'q', total: 2, titles: [hit('a')], hits: [hit('b'), hit('a')], documents: [hit('c')] })
    expect(merged.map(h => h.path)).toEqual(['a', 'b', 'c'])
    expect(mergeHits(null)).toEqual([])
  })
})
