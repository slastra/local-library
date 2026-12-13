import type { Node as MarkdownNode, NodeTransform } from 'comark'
import breaks from 'comark/plugins/breaks'
import security from 'comark/plugins/security'
import { readerSecurity } from '#shared/utils/markdown'
import ReaderImage from './ReaderImage.vue'

// Load KaTeX (JS + CSS) only when an article actually contains a formula.
const MathFormula = defineAsyncComponent(() => import('./MathFormula.vue'))

function textOf(nodes: readonly MarkdownNode[]): string {
  return nodes.map(n => typeof n === 'string' ? n : n[0] === null ? '' : textOf(n.slice(2) as MarkdownNode[])).join('')
}

// The library marks formulas so markdown leaves their LaTeX alone: a code span holding
// $…$, or a ```math block. Draw those as formulas.
const formulas: NodeTransform = ({ tag, node, parent }) => {
  if (tag === 'pre' && node[1]?.language === 'math') {
    return { tag: 'math-formula', props: { latex: textOf(node.slice(2) as MarkdownNode[]).trim(), display: true } }
  }
  if (tag === 'code' && parent?.[0] !== 'pre') {
    const text = textOf(node.slice(2) as MarkdownNode[])
    if (text.length > 2 && text.startsWith('$') && text.endsWith('$')) {
      return { tag: 'math-formula', props: { latex: text.slice(1, -1) } }
    }
  }
}

// Markdown for an article in the reader: the library's text, with its own pictures.
// A single line break is kept (table rows that could not be drawn as a table, addresses).
export default defineMarkdownComponent({
  name: 'ReaderMarkdown',
  plugins: [breaks(), security(readerSecurity)],
  components: { 'math-formula': MathFormula, 'img': ReaderImage },
  transformNode: formulas,
  class: '*:first:mt-0 *:last:mb-0'
})
