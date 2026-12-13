<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core'
import type { Page } from '#shared/types/library'
import { sectionsBefore, tagSections, tocLinks } from '#shared/utils/reader'

// The reader follows Nuxt UI's documentation layout: a page header, the article, and a
// contents list that stays beside the text (a fold-away bar on phones).
const route = useRoute()
const library = computed(() => String(route.params.library))
const path = computed(() => typeof route.query.path === 'string' ? route.query.path : articlePath(route.path, 2))
const encodedPath = computed(() => path.value.split('/').map(encodeURIComponent).join('/'))

const api = computed(() => readApiPath(library.value, path.value))
const { data: page, error } = await useFetch<Page>(api)

// The library may open a different entry than the one asked for (a book's cover page opens
// the book); the address follows, so links and questions name the entry on screen.
watch(page, (p) => {
  if (p && p.path !== path.value) navigateTo(readerPath(library.value, p.path), { replace: true })
}, { immediate: true })

// Most articles arrive whole. A very long one comes in a few large pieces.
const more = ref<Page[]>([])
const loadingMore = ref(false)
watch(page, () => more.value = [])
const loaded = computed(() => page.value ? [page.value, ...more.value] : [])
const tail = computed(() => loaded.value.at(-1))

async function loadMore(): Promise<boolean> {
  const offset = tail.value?.next_offset
  if (!offset || loadingMore.value) return false
  loadingMore.value = true
  try {
    more.value.push(await $fetch<Page>(api.value, { query: { offset } }))
    return true
  } catch {
    return false
  } finally {
    loadingMore.value = false
  }
}

// Entries that are more than text: a PDF, videos, or a small app of their own.
const media = computed(() => page.value?.media)
const hasText = computed(() => !!page.value?.text)

const outline = computed(() => page.value?.outline ?? [])
const links = computed(() => tocLinks(outline.value))

// The library's text repeats the title as a heading; the page header shows it instead.
// Each section heading gets the id its entry in the contents list points to.
const pieces = computed(() => loaded.value.map((p, i) =>
  tagSections(i === 0 ? p.text.replace(/^# .*\n+/, '') : p.text, sectionsBefore(outline.value, p.offset))
))
const spoken = computed(() => loaded.value.map(p => p.text).join('\n'))

// Moving to a section: load up to it if it is not on the page yet, then scroll there. The
// article scrolls inside the panel, so the router's own scrolling does not reach it.
const tocOpen = ref(false)
async function goTo(hash: string) {
  const n = Number(/^#section-(\d+)$/.exec(hash)?.[1])
  const target = outline.value[n - 1]
  if (!target) return
  if (tocOpen.value) {
    // On a phone the list folds away first; scrolling while it shrinks would overshoot.
    tocOpen.value = false
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  while (tail.value?.next_offset && target.start >= tail.value.next_offset) {
    if (!await loadMore()) break
  }
  const heading = await rendered(hash.slice(1))
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  heading?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
}

// The article's markdown is drawn a moment after its text arrives: wait for the heading.
async function rendered(id: string): Promise<HTMLElement | null> {
  for (let i = 0; i < 60; i++) {
    const el = document.getElementById(id)
    if (el) return el
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  return null
}
watch(() => route.hash, hash => goTo(hash))

// The contents list looks for its headings when a page finishes loading: tell it again
// whenever more of the article has been drawn.
const nuxtApp = useNuxtApp()
const article = useTemplateRef<HTMLElement>('article')
let settle: ReturnType<typeof setTimeout> | undefined
let drawn: MutationObserver | undefined
onMounted(() => {
  drawn = new MutationObserver(() => {
    clearTimeout(settle)
    settle = setTimeout(() => nuxtApp.callHook('page:loading:end'), 200)
  })
  if (article.value) drawn.observe(article.value, { childList: true, subtree: true })
})
onUnmounted(() => {
  drawn?.disconnect()
  clearTimeout(settle)
})

onMounted(() => {
  // Older links named a section in the query.
  const legacy = typeof route.query.section === 'string' ? Number(route.query.section) : 0
  if (legacy > 0) return navigateTo({ path: route.path, query: typeof route.query.path === 'string' ? { path: route.query.path } : {}, hash: `#section-${legacy}` }, { replace: true })
  if (route.hash) goTo(route.hash)
})

// The ask panel: docked beside the article on a wide screen, a sheet over it on a phone.
const asking = ref(false)
const roomy = useMediaQuery('(min-width: 1280px)')
const veryWide = useMediaQuery('(min-width: 1700px)')
const docked = computed(() => asking.value && roomy.value)
// The contents list gives way to the panel unless there is room for both.
const showToc = computed(() => links.value.length > 0 && (!docked.value || veryWide.value))
const original = computed(() => `/kiwix/content/${encodeURIComponent(library.value)}/${encodedPath.value}`)
const elsewhere = computed(() => [
  { label: `Browse ${page.value?.source ?? 'this collection'}`, icon: 'i-lucide-library', to: `/kiwix/content/${encodeURIComponent(library.value)}/`, external: true },
  { label: 'Search the library', icon: 'i-lucide-search', to: '/search' }
])

useHead({ title: () => page.value ? `${page.value.title} · Local Library` : 'Local Library' })

// Tell the others what is being read here, and show who else has it open.
const { setHere, atPath } = usePresence()
watch(page, (p) => {
  if (p) setHere({ kind: 'read', label: `${p.source}: ${p.title}`, path: route.fullPath })
}, { immediate: true })
const readers = computed(() => atPath(route.fullPath))
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <AppHeader :title="page?.title">
        <!-- The article's actions, as icons in the toolbar: always in reach, on phones too. -->
        <div v-if="page" class="flex items-center gap-1">
          <PersonGroup :people="readers" verb="reading this too" class="me-1" />
          <IconButton
            v-if="hasText"
            label="Ask about this"
            icon="i-lucide-sparkles"
            :color="asking ? 'primary' : 'neutral'"
            :variant="asking ? 'soft' : 'ghost'"
            :aria-pressed="asking"
            @click="asking = !asking"
          />
          <ReadAloud
            v-if="hasText"
            :id="`read-${library}/${path}`"
            :text="spoken"
            size="md"
            compact
          />
          <IconButton
            v-if="media?.kind === 'pdf'"
            label="Open the PDF"
            :to="media.src"
            target="_blank"
            external
            icon="i-lucide-file-text"
          />
          <IconButton
            v-else-if="!media"
            label="Full page"
            :to="original"
            external
            icon="i-lucide-app-window"
          />
        </div>
      </AppHeader>
    </template>
    <template #body>
      <!-- An app (simulation, file library) gets the whole panel, with a bar to open it on its own. -->
      <div v-if="page && media?.kind === 'app'" class="flex-1 flex flex-col min-h-0">
        <div class="flex items-center gap-3 px-4 sm:px-6 py-2 border-b border-default">
          <p class="min-w-0 flex-1 truncate text-sm">
            <span class="text-muted">{{ page.source }}</span>
          </p>
          <UButton
            :to="media.src"
            target="_blank"
            external
            label="Open on its own"
            icon="i-lucide-maximize-2"
            color="neutral"
            variant="ghost"
            size="sm"
          />
        </div>
        <ReaderAppFrame :src="media.src" :title="page.title" class="flex-1" />
      </div>

      <UContainer v-else-if="page" :class="showToc ? 'lg:max-w-5xl' : 'lg:max-w-3xl'">
        <UPage :ui="showToc ? { center: 'lg:col-span-7', right: 'lg:col-span-3' } : {}">
          <UPageHeader :headline="page.source" :title="page.title" />

          <UPageBody>
            <ReaderVideoPlayer v-if="media?.kind === 'video'" :videos="media.videos" :playlist="media.playlist" />

            <template v-if="media?.kind === 'pdf' && !hasText">
              <UAlert
                color="neutral"
                variant="subtle"
                icon="i-lucide-scan-line"
                title="This PDF is scanned pages"
                description="It has no text to show here or for the AI to read, so it opens as the pages themselves."
              />
              <iframe :src="media.src" :title="page.title" class="hidden lg:block w-full h-[80vh] border border-default" />
            </template>

            <article v-if="hasText" ref="article" class="text-base sm:text-lg leading-relaxed">
              <ReaderMarkdown v-for="(text, i) in pieces" :key="i" :value="text" />
            </article>

            <UButton
              v-if="tail?.next_offset"
              label="Keep reading"
              icon="i-lucide-chevrons-down"
              color="neutral"
              variant="outline"
              block
              :loading="loadingMore"
              @click="loadMore"
            />
          </UPageBody>

          <template v-if="showToc" #right>
            <UContentToc
              v-model:open="tocOpen"
              title="On this page"
              highlight
              :links="links"
              :ui="{ root: 'top-0 bg-default backdrop-blur-none max-h-[calc(100dvh-var(--ui-header-height))]', top: 'hidden lg:flex lg:flex-col lg:shrink-0 gap-6 mb-6' }"
            >
              <template #top>
                <UPageLinks title="This article" :links="elsewhere" />
                <USeparator type="dashed" />
              </template>
            </UContentToc>
          </template>
        </UPage>
      </UContainer>

      <UContainer v-else class="py-16 text-center space-y-4">
        <UIcon name="i-lucide-book-open" class="size-10 text-dimmed" />
        <p class="text-lg font-medium">
          {{ error?.statusCode === 404 ? 'This article could not be opened.' : 'The library is not answering right now.' }}
        </p>
        <UButton to="/search" label="Search the library" />
      </UContainer>
    </template>
  </UDashboardPanel>

  <aside
    v-if="page && docked"
    class="w-[26rem] 2xl:w-[30rem] shrink-0 h-svh"
    aria-label="Ask about this article"
  >
    <AskBeside
      :library="library"
      :path="path"
      :title="page.title"
      @close="asking = false"
    />
  </aside>

  <ClientOnly>
    <USlideover
      v-if="page && !roomy"
      v-model:open="asking"
      title="Ask about this article"
      description="A conversation with the AI about the article that is open"
      :ui="{ content: 'max-w-lg' }"
    >
      <template #content>
        <AskBeside
          :library="library"
          :path="path"
          :title="page.title"
          @close="asking = false"
        />
      </template>
    </USlideover>
  </ClientOnly>
</template>
