<script setup lang="ts">
import type { FilledShelf } from '#shared/utils/shelves'
import { roughCount } from '#shared/utils/shelves'

// What is in the library: every collection, grouped onto shelves. Same layout as the
// reader, with the shelves as the contents list.
const { data, error } = await useFetch<{ shelves: FilledShelf[] }>('/api/shelves', { key: 'shelves' })
const shelves = computed(() => data.value?.shelves ?? [])
const links = computed(() => shelves.value.map(s => ({ id: s.id, depth: 2, text: s.title })))
const total = computed(() => shelves.value.reduce((n, s) => n + s.collections.length, 0))

const tocOpen = ref(false)
useScrollToHash()

useHead({ title: 'Shelves · Local Library' })
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <AppHeader title="Shelves" />
    </template>
    <template #body>
      <UContainer v-if="shelves.length" class="lg:max-w-6xl">
        <UPage :ui="{ center: 'lg:col-span-8', right: 'lg:col-span-2' }">
          <UPageHeader
            headline="The library"
            title="Shelves"
            :description="`${total} collections, all stored on this computer. Open one to browse it the way it was published, or search inside it.`"
          />

          <UPageBody>
            <UPageCard
              to="/house"
              title="House shelf"
              description="What the household added itself: manuals, notes, recipes, photos, recordings and videos. Search and the AI use it too."
              icon="i-lucide-archive"
              orientation="horizontal"
              variant="subtle"
            >
              <div class="flex flex-wrap justify-end gap-2">
                <UButton
                  to="/house/write"
                  icon="i-lucide-square-pen"
                  label="Write a note"
                  color="neutral"
                  variant="outline"
                  @click.stop
                />
                <UButton
                  to="/house/new"
                  icon="i-lucide-plus"
                  label="Add something"
                  @click.stop
                />
              </div>
            </UPageCard>
            <section v-for="shelf in shelves" :key="shelf.id" class="space-y-4">
              <div>
                <h2 :id="shelf.id" class="flex items-center gap-2 text-xl font-semibold text-highlighted scroll-mt-20">
                  <UIcon :name="shelf.icon" class="size-[21px] shrink-0" :class="shelf.color" />
                  {{ shelf.title }}
                </h2>
                <p class="text-muted">
                  {{ shelf.about }}
                </p>
              </div>
              <UPageGrid :ui="{ base: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4' }">
                <UPageCard
                  v-for="c in shelf.collections"
                  :key="c.name"
                  :title="c.title"
                  :description="c.description"
                  :ui="{ container: 'p-4 sm:p-4 gap-y-3', title: 'text-base', description: 'text-sm line-clamp-3', footer: 'pt-3 mt-auto w-full' }"
                >
                  <template #footer>
                    <div class="flex w-full items-center gap-1">
                      <UButton
                        :to="`/kiwix/content/${encodeURIComponent(c.name)}/`"
                        external
                        label="Browse"
                        icon="i-lucide-book-open"
                        color="neutral"
                        variant="outline"
                        size="xs"
                      />
                      <IconButton
                        :label="`Search ${c.title}`"
                        :to="{ path: '/search', query: { in: c.name } }"
                        icon="i-lucide-search"
                        size="xs"
                      />
                      <span v-if="c.articles > 1" class="ms-auto text-xs text-dimmed whitespace-nowrap">{{ roughCount(c.articles) }} pages</span>
                    </div>
                  </template>
                </UPageCard>
              </UPageGrid>
            </section>
          </UPageBody>

          <template #right>
            <UContentToc
              v-model:open="tocOpen"
              title="Shelves"
              highlight
              :links="links"
              :ui="{ root: 'top-0 bg-default backdrop-blur-none max-h-[calc(100dvh-var(--ui-header-height))]' }"
              @move="tocOpen = false"
            >
              <template #bottom>
                <USeparator type="dashed" />
                <UPageLinks
                  title="See also"
                  :links="[
                    { label: 'The original catalog', icon: 'i-lucide-library', to: '/kiwix/', external: true },
                    { label: 'Search everything', icon: 'i-lucide-search', to: '/search' }
                  ]"
                />
              </template>
            </UContentToc>
          </template>
        </UPage>
      </UContainer>

      <UContainer v-else class="py-16 text-center space-y-4">
        <UIcon name="i-lucide-book-open" class="size-10 text-dimmed" />
        <p class="text-lg font-medium">
          {{ error ? 'The library is not answering right now.' : 'The library has no collections yet.' }}
        </p>
        <UButton
          to="/kiwix/"
          external
          label="Open the original catalog"
          color="neutral"
          variant="outline"
        />
      </UContainer>
    </template>
  </UDashboardPanel>
</template>
