import security from 'comark/plugins/security'
import { securityOptions } from '#shared/utils/markdown'

// Markdown for anything the model or the library wrote. See shared/utils/markdown.ts.
export default defineMarkdownComponent({
  name: 'AnswerMarkdown',
  plugins: [security(securityOptions)],
  class: '*:first:mt-0 *:last:mb-0'
})
