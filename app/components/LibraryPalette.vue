<script setup lang="ts">
import type { CommandPaletteGroup, CommandPaletteItem } from '@nuxt/ui'
import type { Hit, HouseHit, PastAnswer, SearchResults } from '#shared/types/library'
import { readerPath } from '#shared/utils/display'
import { EMERGENCY } from '~/data/emergency'

// One box for everything: emergency guides, past answers, the library, pages, and asking
// the AI. Ctrl/Cmd+K or "/" opens it, and so does the search button in the header.
const { open } = usePalette()
const { feed, model } = useLive()
const ai = useAiState()
const { ask } = useAsk()

const term = ref('')
const answers = ref<PastAnswer[]>([])
const house = ref<HouseHit[]>([])
const hits = ref<Hit[]>([])
const searching = ref(false)
let latest = 0

async function search(value: string) {
  const q = value.trim()
  const mine = ++latest
  if (q.length < 2) {
    answers.value = []
    house.value = []
    hits.value = []
    searching.value = false
    return
  }
  searching.value = true
  try {
    const res = await $fetch<{ answers: PastAnswer[], house: HouseHit[], library: SearchResults | null }>('/api/search', { query: { q } })
    if (mine !== latest) return
    answers.value = res.answers
    house.value = res.house ?? []
    hits.value = mergeHits(res.library)
  } catch {
    if (mine === latest) hits.value = []
  } finally {
    if (mine === latest) searching.value = false
  }
}

// Wait for a pause in typing before asking the library.
let timer: ReturnType<typeof setTimeout> | undefined
watch(term, (value) => {
  clearTimeout(timer)
  timer = setTimeout(() => void search(value), 250)
})

watch(open, (isOpen) => {
  if (!isOpen) term.value = ''
})

function go(to: Parameters<typeof navigateTo>[0], external = false) {
  open.value = false
  return navigateTo(to, { external })
}

const groups = computed<CommandPaletteGroup<CommandPaletteItem>[]>(() => {
  const q = term.value.trim()
  const list: CommandPaletteGroup<CommandPaletteItem>[] = [{
    id: 'emergency',
    label: 'Emergency guides',
    items: EMERGENCY.map(t => ({ label: t.title, suffix: t.when, icon: t.icon, onSelect: () => go(`/help/${t.slug}`) }))
  }]
  if (q) {
    list.push({
      id: 'actions',
      label: 'With what you typed',
      ignoreFilter: true,
      items: [
        {
          label: `Ask the AI: “${q}”`,
          suffix: model.value === 'down' ? 'The AI is switched off' : 'about a minute, with sources',
          icon: 'i-lucide-sparkles',
          disabled: model.value === 'down',
          onSelect: () => {
            open.value = false
            void ask(q)
          }
        },
        { label: `See all results for “${q}”`, icon: 'i-lucide-search', onSelect: () => go({ path: '/search', query: { q } }) }
      ]
    })
  }
  if (answers.value.length) {
    list.push({
      id: 'answers',
      label: 'Already answered here',
      ignoreFilter: true,
      items: answers.value.slice(0, 5).map(a => ({ label: a.question, icon: 'i-lucide-message-circle', onSelect: () => go(`/q/${a.chatId}`) }))
    })
  }
  if (house.value.length) {
    list.push({
      id: 'house',
      label: 'On the House shelf',
      ignoreFilter: true,
      items: house.value.slice(0, 5).map(h => ({ label: h.title, icon: 'i-lucide-archive', onSelect: () => go(`/house/${h.id}`) }))
    })
  }
  if (hits.value.length) {
    list.push({
      id: 'library',
      label: 'In the library',
      ignoreFilter: true,
      items: hits.value.slice(0, 8).map(h => ({ label: h.title, suffix: h.source, icon: 'i-lucide-book-open-text', onSelect: () => go(readerPath(h.library, h.path)) }))
    })
  }
  if (feed.value.length) {
    list.push({
      id: 'recent',
      label: 'Recently asked',
      items: feed.value.slice(0, 8).map(c => ({ label: c.title, suffix: c.asker || undefined, icon: 'i-lucide-message-circle', onSelect: () => go(`/q/${c.id}`) }))
    })
  }
  list.push({
    id: 'go',
    label: 'Go to',
    items: [
      { label: 'Home', icon: 'i-lucide-house', onSelect: () => go('/') },
      { label: 'All questions', icon: 'i-lucide-messages-square', onSelect: () => go('/ask') },
      { label: 'Search page', icon: 'i-lucide-search', onSelect: () => go('/search') },
      { label: 'Address card to print', icon: 'i-lucide-printer', onSelect: () => go('/card') },
      { label: 'Shelves', suffix: 'Every collection in the library', icon: 'i-lucide-library', onSelect: () => go('/shelves') }
    ]
  })
  return list
})

// Ctrl+K (⌘K) comes with the dashboard search; "/" also opens it when no box has the cursor.
defineShortcuts({
  '/': () => {
    open.value = true
  }
})
</script>

<template>
  <!-- Nuxt UI's dashboard search: the sidebar's search button opens it, and it adds the
       light/dark switch. Its window loads the first time it opens. -->
  <UDashboardSearch
    v-model:open="open"
    v-model:search-term="term"
    :groups="groups"
    :loading="searching"
    preserve-group-order
    title="Find anything in the library"
    description="Search guides, past answers, the House shelf and the library, or ask the AI."
    placeholder="Search the library or type a question…"
  >
    <template #empty>
      <span v-if="searching">Looking…</span>
      <span v-else>Nothing found. Try fewer or different words.</span>
    </template>
    <template #footer>
      <div class="flex items-center justify-between gap-2 text-xs text-muted px-1">
        <span>{{ ai.text }}</span>
        <span class="hidden sm:flex items-center gap-1">
          <UKbd value="meta" /><UKbd value="K" /> opens this from any page
        </span>
      </div>
    </template>
  </UDashboardSearch>
</template>
