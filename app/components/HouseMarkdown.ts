import security from 'comark/plugins/security'
import { houseSecurity } from '#shared/utils/markdown'

// A note written on the House shelf, with its pictures. See shared/utils/markdown.ts.
export default defineMarkdownComponent({
  name: 'HouseMarkdown',
  plugins: [security(houseSecurity)],
  class: '*:first:mt-0 *:last:mb-0'
})
