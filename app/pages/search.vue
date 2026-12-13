<script setup lang="ts">
import { useIntersectionObserver } from '@vueuse/core'
import type { FilledShelf } from '#shared/utils/shelves'
import { houseKind } from '#shared/utils/house'
import { SORTS, SORT_WINDOW, markSnippet, markTerms } from '#shared/utils/search'

// The search page, laid out as a Nuxt UI dashboard list: the search box, filters and sort
// stay put in the header, and only the results scroll.
const { q, input, filters, sort, filterCount, update, submit, data, status, hits, terms, nextOffset, loadingMore, loadMore } = await useLibrarySearch()
const { data: shelfData } = await useFetch<{ shelves: FilledShelf[] }>('/api/shelves', { key: 'shelves' })
const library = computed(() => shelfData.value?.shelves ?? [])
const { ask, sending } = useAsk()

const shelves = computed({ get: () => filters.value.shelves, set: v => update({ shelves: v }) })
const kinds = computed({ get: () => filters.value.kinds, set: v => update({ kinds: v }) })
const collections = computed({ get: () => filters.value.collections, set: v => update({ collections: v }) })
const sortModel = computed({ get: () => sort.value, set: v => update({ sort: v }) })
const clearFilters = () => update({ shelves: [], kinds: [], collections: [] })
const filtersOpen = ref(false)

const pending = computed(() => status.value === 'pending')
const answers = computed(() => data.value?.answers ?? [])
const houseHits = computed(() => data.value?.house ?? [])
const summary = computed(() => {
  if (!q.value || !data.value?.library) return ''
  if (sort.value !== 'best') return `Top ${hits.value.length} of the matches`
  const total = Math.max(data.value.library.total ?? 0, hits.value.length)
  return `${total.toLocaleString()} ${total === 1 ? 'result' : 'results'}`
})

// More results load as the end of the list comes into view.
const end = ref<HTMLElement>()
useIntersectionObserver(end, ([e]) => {
  if (e?.isIntersecting) loadMore()
}, { rootMargin: '400px' })

useHead({ title: () => q.value ? `${q.value} · Search · Local Library` : 'Search · Local Library' })
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <AppHeader title="Search" />

      <UDashboardToolbar :ui="{ root: 'py-2' }">
        <form class="flex flex-1 gap-2" role="search" @submit.prevent="submit">
          <UInput
            v-model="input"
            placeholder="Search the library"
            icon="i-lucide-search"
            size="lg"
            class="flex-1"
            :loading="pending"
            autofocus
            aria-label="Search the library"
          />
          <UButton
            type="submit"
            label="Search"
            size="lg"
            class="hidden sm:flex"
          />
        </form>
      </UDashboardToolbar>

      <UDashboardToolbar>
        <template #left>
          <SearchFilters
            v-model:shelves="shelves"
            v-model:kinds="kinds"
            v-model:collections="collections"
            :library="library"
            class="hidden lg:flex"
          />
          <UButton
            label="Filters"
            icon="i-lucide-funnel"
            color="neutral"
            variant="outline"
            class="lg:hidden"
            @click="filtersOpen = true"
          >
            <template v-if="filterCount" #trailing>
              <UBadge :label="String(filterCount)" size="sm" />
            </template>
          </UButton>
          <UButton
            v-if="filterCount"
            label="Clear"
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            @click="clearFilters"
          />
        </template>
        <template #right>
          <span v-if="summary" class="hidden sm:inline text-sm text-muted whitespace-nowrap">{{ summary }}</span>
          <USelect
            v-model="sortModel"
            :items="[...SORTS]"
            value-key="id"
            label-key="label"
            icon="i-lucide-arrow-down-wide-narrow"
            class="w-40"
            aria-label="Sort"
          />
        </template>
      </UDashboardToolbar>

      <UDrawer v-model:open="filtersOpen" title="Filters" :ui="{ body: 'pb-8' }">
        <template #body>
          <SearchFilters
            v-model:shelves="shelves"
            v-model:kinds="kinds"
            v-model:collections="collections"
            :library="library"
            stacked
          />
          <div class="mt-6 flex gap-2">
            <UButton
              v-if="filterCount"
              label="Clear"
              color="neutral"
              variant="outline"
              class="flex-1 justify-center"
              @click="clearFilters"
            />
            <UButton label="Show results" class="flex-1 justify-center" @click="filtersOpen = false" />
          </div>
        </template>
      </UDrawer>
    </template>

    <template #body>
      <UContainer class="space-y-8 py-4 sm:py-6 lg:max-w-4xl" :class="pending ? 'opacity-60 transition-opacity' : ''">
        <template v-if="q">
          <section v-if="answers.length" class="space-y-3">
            <h2 class="section-label">
              Already answered here
            </h2>
            <ul class="space-y-2">
              <li v-for="a in answers" :key="a.chatId + a.question">
                <NuxtLink :to="`/q/${a.chatId}`" class="block rounded-lg ring ring-default bg-default px-4 py-3 hover:bg-elevated/60">
                  <p class="font-medium text-highlighted">
                    <SearchMarked :parts="markTerms(a.question, terms)" />
                  </p>
                  <p class="text-sm text-muted line-clamp-2">
                    <SearchMarked :parts="markTerms(a.excerpt.replace(/[*#_`]/g, ''), terms)" />
                  </p>
                </NuxtLink>
              </li>
            </ul>
          </section>

          <section v-if="houseHits.length" class="space-y-3">
            <h2 class="section-label">
              On the House shelf
            </h2>
            <ul class="divide-y divide-default rounded-lg ring ring-default bg-default overflow-hidden">
              <li v-for="h in houseHits" :key="h.id">
                <NuxtLink :to="`/house/${h.id}`" class="block px-4 py-3 hover:bg-elevated/60 focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2">
                  <p class="font-medium text-highlighted">
                    <SearchMarked :parts="markSnippet(h.title, terms)" />
                  </p>
                  <p class="mt-0.5 text-sm text-muted line-clamp-2">
                    <SearchMarked :parts="markSnippet(h.snippet, terms)" />
                  </p>
                  <p class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-dimmed">
                    <span class="inline-flex items-center gap-1"><UIcon name="i-lucide-archive" class="size-3.5" />House shelf</span>
                    <span class="inline-flex items-center gap-1"><UIcon :name="houseKind(h.kind).icon" class="size-3.5" />{{ houseKind(h.kind).label }}</span>
                    <span v-if="h.asker">Added by {{ h.asker }}</span>
                  </p>
                </NuxtLink>
              </li>
            </ul>
          </section>

          <section class="space-y-3">
            <h2 class="flex items-baseline justify-between gap-3 section-label">
              In the library
              <span v-if="summary" class="sm:hidden normal-case tracking-normal font-sans">{{ summary }}</span>
            </h2>
            <UAlert
              v-if="data?.libraryError"
              color="warning"
              variant="subtle"
              icon="i-lucide-circle-alert"
              title="The library did not answer"
              description="Its search service may be starting up. Try again in a moment."
            />
            <div v-else-if="pending && !hits.length" class="divide-y divide-default rounded-lg ring ring-default">
              <div v-for="i in 5" :key="i" class="space-y-2 px-4 py-3">
                <USkeleton class="h-4 w-2/3" />
                <USkeleton class="h-3 w-full" />
                <USkeleton class="h-3 w-1/3" />
              </div>
            </div>
            <p v-else-if="!hits.length" class="text-muted">
              Nothing found{{ filterCount ? ' with these filters' : ' for these words' }}.
              {{ filterCount ? 'Try clearing a filter.' : 'Try fewer or different words.' }}
            </p>
            <ul v-else class="divide-y divide-default rounded-lg ring ring-default bg-default overflow-hidden">
              <li v-for="h in hits" :key="`${h.library}/${h.path}`">
                <SearchResult :hit="h" :terms="terms" />
              </li>
            </ul>

            <div v-if="nextOffset" ref="end" class="flex justify-center pt-2">
              <UButton
                label="Show more"
                color="neutral"
                variant="outline"
                :loading="loadingMore"
                @click="loadMore"
              />
            </div>
            <p v-else-if="sort !== 'best' && hits.length >= SORT_WINDOW - 5" class="text-center text-sm text-dimmed">
              Sorting looks at the top {{ SORT_WINDOW }} matches. Choose Best match to see them all.
            </p>
          </section>

          <UButton
            :label="`Ask the AI: “${q}”`"
            icon="i-lucide-sparkles"
            variant="soft"
            :loading="sending"
            @click="ask(q)"
          />
        </template>
        <p v-else class="text-muted">
          Search looks through Wikipedia, medical references, repair guides, textbooks and survival guides, what the household added to the House shelf, and questions already answered here. Narrow it with the filters above.
        </p>
      </UContainer>
    </template>
  </UDashboardPanel>
</template>
