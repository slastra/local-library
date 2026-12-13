// Confirms every emergency reference opens and has real content.
// Usage: node scripts/check-emergency.mjs [http://127.0.0.1:3000]
import { EMERGENCY } from '../app/data/emergency.ts'

const base = process.argv[2] ?? 'http://127.0.0.1:3000'
let bad = 0
for (const topic of EMERGENCY) {
  for (const ref of topic.refs) {
    const url = new URL(`/api/read/${encodeURIComponent(ref.library)}/${ref.path.split('/').map(encodeURIComponent).join('/')}`, base)
    if (ref.section) url.searchParams.set('section', ref.section)
    let problem = ''
    try {
      const res = await fetch(url)
      const page = await res.json()
      if (!res.ok) problem = `HTTP ${res.status} ${page.statusMessage ?? ''}`
      else if (ref.section && page.section?.title?.toLowerCase() !== ref.section.toLowerCase()) problem = `section is "${page.section?.title}"`
      else if ((page.text ?? '').length < 200) problem = `only ${page.text?.length ?? 0} characters`
      else console.log(`ok   ${topic.slug.padEnd(10)} ${ref.label} (${page.text.length} chars)`)
    } catch (e) {
      problem = String(e.message ?? e)
    }
    if (problem) {
      bad++
      console.log(`FAIL ${topic.slug.padEnd(10)} ${ref.label}: ${problem}`)
    }
  }
}
console.log(bad ? `${bad} reference(s) need attention` : 'All emergency references open.')
process.exit(bad ? 1 : 0)
