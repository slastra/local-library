// Everything here must work with no internet: no font or icon fetches, no telemetry.
export default defineNuxtConfig({
  modules: ['@nuxt/eslint', '@nuxt/ui', '@comark/vue'],
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  // content: the documentation components (contents list, page links) without @nuxt/content.
  ui: { fonts: false, content: true },
  // Used for one thing: the ask box carries over into a new conversation (see middleware).
  experimental: { viewTransition: true },
  compatibilityDate: '2026-06-30',
  telemetry: false,
  eslint: {
    config: {
      stylistic: { commaDangle: 'never', braceStyle: '1tbs' }
    }
  },
  icon: {
    provider: 'server',
    fallbackToApi: false,
    serverBundle: { collections: ['lucide'] },
    // Icons named in data rather than in a template are listed here, so every icon ships
    // with the page and none is fetched later.
    clientBundle: {
      scan: true,
      icons: [
        // Icons named in data rather than templates: kinds, shelves, guides, places, statuses.
        'lucide:align-center', 'lucide:align-left', 'lucide:app-window', 'lucide:archive',
        'lucide:arrow-down-wide-narrow', 'lucide:arrow-left', 'lucide:arrow-up-right', 'lucide:atom',
        'lucide:audio-lines', 'lucide:baby', 'lucide:bone', 'lucide:book-marked', 'lucide:book-open',
        'lucide:book-open-text', 'lucide:brain', 'lucide:briefcase-medical', 'lucide:check', 'lucide:chevron-down',
        'lucide:chevron-right', 'lucide:circle-alert', 'lucide:cloud-alert', 'lucide:code', 'lucide:command',
        'lucide:compass', 'lucide:contrast', 'lucide:copy', 'lucide:corner-down-right', 'lucide:cpu', 'lucide:cross',
        'lucide:dog', 'lucide:droplet', 'lucide:droplets', 'lucide:eye', 'lucide:eye-off', 'lucide:file',
        'lucide:file-text', 'lucide:flame', 'lucide:funnel', 'lucide:glass-water', 'lucide:graduation-cap',
        'lucide:hash', 'lucide:heart-pulse', 'lucide:house', 'lucide:image', 'lucide:layers', 'lucide:layout-grid',
        'lucide:library', 'lucide:list', 'lucide:loader-circle', 'lucide:maximize-2', 'lucide:menu',
        'lucide:message-circle', 'lucide:messages-square', 'lucide:monitor', 'lucide:moon', 'lucide:newspaper',
        'lucide:notebook-pen', 'lucide:panel-left', 'lucide:power', 'lucide:printer', 'lucide:rotate-cw',
        'lucide:save', 'lucide:scan-line', 'lucide:search', 'lucide:shapes', 'lucide:skull', 'lucide:sparkles',
        'lucide:sprout', 'lucide:square', 'lucide:square-pen', 'lucide:sun', 'lucide:sunrise', 'lucide:target',
        'lucide:tent', 'lucide:thermometer-snowflake', 'lucide:thermometer-sun', 'lucide:upload', 'lucide:user',
        'lucide:user-plus', 'lucide:users', 'lucide:video', 'lucide:volume-2', 'lucide:wheat', 'lucide:wifi-off',
        'lucide:wind', 'lucide:worm', 'lucide:wrench', 'lucide:x', 'lucide:zap'
      ]
    }
  }
})
