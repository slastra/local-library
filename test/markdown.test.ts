import { describe, expect, it } from 'vitest'
import { parseMarkdown } from 'comark'
import security from 'comark/plugins/security'
import { renderHtmlFromDocument } from 'comark/render/html'
import { securityOptions } from '../shared/utils/markdown'

async function render(md: string): Promise<string> {
  return renderHtmlFromDocument(await parseMarkdown(md, { plugins: [security(securityOptions)] }))
}

describe('answer markdown', () => {
  it('keeps formatting and links into the library', async () => {
    const html = await render('Boil **one minute** ([WikiMed: Water](/read/wikimed/Water)).\n\n| a |\n|---|\n| 1 |')
    expect(html).toContain('<strong>one minute</strong>')
    expect(html).toContain('<a href="/read/wikimed/Water">WikiMed: Water</a>')
    expect(html).toContain('<table>')
  })

  it('drops anything that loads from outside or runs', async () => {
    const html = await render([
      '<img src="http://evil.example/p.png"> <iframe src="http://evil.example"></iframe>',
      '<form action="/api/chats"><input name="a"></form> <style>body{display:none}</style> <script>alert(1)</script>',
      '![pic](http://evil.example/a.png) [out](https://evil.example/x) [js](javascript:alert(1))',
      '<a href="//evil.example" onclick="x()">x</a>',
      '::u-button{to="https://evil.example"}\nclick\n::'
    ].join('\n\n'))
    for (const bad of ['<img', '<iframe', '<form', '<style', '<script', 'evil.example', 'onclick', 'u-button', 'href="javascript']) {
      expect(html).not.toContain(bad)
    }
  })
})
