import { parseMarkdown } from 'comark'
import security from 'comark/plugins/security'
import { renderHtmlFromDocument } from 'comark/render/html'
import type { Page } from '../../shared/types/library'
import { EMERGENCY } from '../../app/data/emergency'
import { callLibrary } from './llm'

// Every emergency guide as one page that needs nothing else: no scripts, no pictures, no
// links back to the library. It is what "save to this device" downloads and what gets
// printed, for when the library itself cannot be reached.

const TAGS = ['p', 'strong', 'em', 'ul', 'ol', 'li', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'br', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'sup', 'sub']

const STYLE = `
:root { color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0 auto; max-width: 44rem; padding: 1.25rem; font: 1.125rem/1.6 system-ui, sans-serif; color: #171717; background: #fafafa; }
h1, h2, h3, h4 { font-family: system-ui, sans-serif; line-height: 1.25; }
h1 { font-size: 1.9rem; margin: 0 0 .25rem; }
h2 { font-size: 1.6rem; margin: 2.5rem 0 .25rem; padding-top: 1rem; border-top: 3px solid #b91c1c; color: #7f1d1d; }
h3 { font-size: 1.2rem; margin: 1.5rem 0 .5rem; }
h4, h5, h6 { font-size: 1.05rem; margin: 1.25rem 0 .5rem; }
p, ul, ol { margin: .6rem 0; }
li { margin: .3rem 0; }
.note { font-size: .95rem; color: #525252; }
.call { font-family: system-ui, sans-serif; font-weight: 600; padding: .75rem 1rem; border: 2px solid #b91c1c; border-radius: .5rem; background: #fff; }
nav ol { columns: 2; padding-left: 1.25rem; font-family: system-ui, sans-serif; }
a { color: inherit; }
.source { font-size: .85rem; color: #737373; margin-top: 0; }
table { border-collapse: collapse; } td, th { border: 1px solid #d4d4d4; padding: .25rem .5rem; text-align: left; }
@media print {
  body { background: #fff; max-width: none; padding: 0; font-size: 12pt; }
  nav, .screen { display: none; }
  h2 { break-before: page; border-top: 0; padding-top: 0; margin-top: 0; }
  h2.first { break-before: auto; }
  h3 { break-after: avoid; }
}
`

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[c]!)
}

async function sectionHtml(text: string): Promise<string> {
  // The section opens with its own heading, which the guide's label replaces. Any heading
  // inside it sits below the guide's (h2) and the part's (h3).
  const body = text.replace(/^#+ .*\n+/, '').replace(/^#{1,6} /gm, '#### ')
  const doc = await parseMarkdown(body, { plugins: [security({ allowedTags: TAGS, allowedLinkPrefixes: [], allowedImagePrefixes: [] })] })
  return renderHtmlFromDocument(doc)
}

let cached: { html: string, at: number } | undefined

/** The whole document. Null when the library could not be read at all. */
export async function emergencyDocument(now = Date.now()): Promise<string | null> {
  if (cached && now - cached.at < 10 * 60_000) return cached.html

  const topics = await Promise.all(EMERGENCY.map(async topic => ({
    topic,
    parts: await Promise.all(topic.refs.map(async (ref) => {
      const args: Record<string, unknown> = { library: ref.library, path: ref.path, max_chars: 30_000 }
      if (ref.section) args.section = ref.section
      const page = await callLibrary<Page>('read_article', args).catch(() => null)
      return { ref, source: page?.source, html: page ? await sectionHtml(page.text) : null }
    }))
  })))
  if (!topics.some(t => t.parts.some(p => p.html))) return null

  const sources = [...new Set(topics.flatMap(t => t.parts.map(p => p.source)).filter(Boolean))]
  const saved = new Date(now).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  const out: string[] = [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>Emergency guides · Local Library</title>',
    `<style>${STYLE}</style></head><body>`,
    '<h1>Emergency guides</h1>',
    `<p class="note">From the Local Library, saved ${escapeHtml(saved)}. ${sources.length ? `Text from ${escapeHtml(sources.join(' and '))}.` : ''}</p>`,
    '<p class="call">If you can call 911, call first. These guides do not replace emergency services or training.</p>',
    '<p class="note screen">This page works with no connection. Keep it on this device, or print it with your browser\'s Print command: each guide starts on its own sheet.</p>',
    '<nav><ol>',
    ...topics.map(({ topic }) => `<li><a href="#${topic.slug}">${escapeHtml(topic.title)}</a></li>`),
    '</ol></nav>'
  ]
  topics.forEach(({ topic, parts }, i) => {
    out.push(`<h2 id="${topic.slug}"${i === 0 ? ' class="first"' : ''}>${escapeHtml(topic.title)}</h2>`)
    out.push(`<p class="note">${escapeHtml(topic.when)}</p>`)
    for (const part of parts) {
      out.push(`<h3>${escapeHtml(part.ref.label)}</h3>`)
      if (part.source) out.push(`<p class="source">${escapeHtml(part.source)}</p>`)
      out.push(part.html ?? '<p class="note">This part could not be loaded when the page was saved.</p>')
    }
  })
  out.push('</body></html>')

  const html = out.join('\n')
  // Only a complete copy is worth keeping around.
  if (topics.every(t => t.parts.every(p => p.html))) cached = { html, at: now }
  return html
}
