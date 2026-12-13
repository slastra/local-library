// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt(
  {
    rules: {
      'vue/multi-word-component-names': 'off',
      'vue/no-multiple-template-root': 'off',
      'vue/max-attributes-per-line': ['error', { singleline: 3 }]
    }
  },
  {
    // shared/ is imported by both sides, so it may not reach into either.
    files: ['shared/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['~/*', '~~/server/*', '#imports'] }]
    }
  }
)
