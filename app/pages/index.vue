<script setup lang="ts">
import type { ChatSummary } from '#shared/types/library'
import type { FilledShelf } from '#shared/utils/shelves'
import { SHELVES } from '#shared/utils/shelves'

const { feed } = useLive()
const { data } = await useFetch<ChatSummary[]>('/api/chats', { key: 'feed' })
if (data.value && !feed.value.length) feed.value = data.value

// How much each shelf holds. The tiles still work when the library is not answering.
const { data: counts } = await useFetch('/api/shelves', {
  key: 'shelf-counts',
  transform: (r: { shelves: FilledShelf[] }) => Object.fromEntries(r.shelves.map(s => [s.id, s.collections.length]))
})
const shelves = computed(() => SHELVES.filter(s => s.id !== 'more' && (!counts.value || counts.value[s.id])))
const total = computed(() => counts.value ? Object.values(counts.value).reduce((a, b) => a + b, 0) : undefined)
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <AppHeader title="Home" />
    </template>
    <template #body>
      <UContainer class="space-y-10 sm:space-y-12 pt-4 sm:pt-6 pb-12 lg:max-w-4xl">
        <HomeHero class="rise" :collections="total" />

        <section class="rise space-y-3" style="--i: 1">
          <h2 class="section-label">
            Emergency guides
          </h2>
          <EmergencyCard />
        </section>

        <section class="rise space-y-3" style="--i: 2">
          <div class="flex items-baseline justify-between gap-4">
            <h2 class="section-label">
              Shelves
            </h2>
            <ULink to="/shelves" class="text-sm">
              See every collection
            </ULink>
          </div>
          <!-- One horizontal card per shelf, two columns on wide screens: what it holds on the left, its icon on the
               right, on a soft circle of its own color. -->
          <UPageGrid :ui="{ base: 'lg:grid-cols-2 gap-4' }">
            <UPageCard
              v-for="s in shelves"
              :key="s.id"
              :to="{ path: '/shelves', hash: `#${s.id}` }"
              :title="s.title"
              :description="s.about"
              orientation="horizontal"
              spotlight
              :class="['group', s.glow]"
              :ui="{ container: 'flex-row items-center lg:grid-cols-[1fr_auto]' }"
            >
              <template v-if="counts?.[s.id]" #footer>
                <span class="text-sm text-dimmed">{{ counts[s.id] }} collections</span>
              </template>
              <span class="grid size-16 shrink-0 place-items-center rounded-full bg-current/10 transition-colors group-hover:bg-current/20 sm:size-24" :class="s.color">
                <UIcon :name="s.icon" class="size-8 sm:size-12" />
              </span>
            </UPageCard>
          </UPageGrid>
        </section>

        <!-- On wide screens the sidebar already lists these. -->
        <section v-if="feed.length" class="rise space-y-3 lg:hidden" style="--i: 3">
          <div class="flex items-baseline justify-between gap-4">
            <h2 class="section-label">
              Recently asked
            </h2>
            <ULink to="/ask" class="text-sm">
              All questions
            </ULink>
          </div>
          <FeedList :chats="feed.slice(0, 6)" />
        </section>
      </UContainer>
    </template>
  </UDashboardPanel>
</template>
