<script setup lang="ts">
import type { HouseItem } from '#shared/types/library'
import { HOUSE_KINDS } from '#shared/utils/house'

// The House shelf: what the household added itself, newest first.
const route = useRoute()
const router = useRouter()
const { people } = usePerson()
const { house } = useLive()

const kind = computed({
  get: () => typeof route.query.kind === 'string' ? route.query.kind : 'all',
  set: v => router.replace({ query: { ...route.query, kind: v === 'all' ? undefined : v } })
})
const person = computed({
  get: () => typeof route.query.person === 'string' ? route.query.person : 'all',
  set: v => router.replace({ query: { ...route.query, person: v === 'all' ? undefined : v } })
})
const kindItems = [{ label: 'All kinds', value: 'all', icon: 'i-lucide-shapes' }, ...Object.entries(HOUSE_KINDS).map(([value, k]) => ({ label: k.label, value, icon: k.icon }))]
const personItems = computed(() => [{ label: 'Everyone', value: 'all' }, ...people.value.map(p => ({ label: p.name, value: p.id }))])

const query = computed(() => ({ kind: kind.value === 'all' ? undefined : kind.value, person: person.value === 'all' ? undefined : person.value }))
const { data, status, refresh } = await useFetch<{ items: HouseItem[], count: number }>('/api/house', { query, key: 'house' })
watch(house, () => refresh())

const filtered = computed(() => kind.value !== 'all' || person.value !== 'all')
useHead({ title: 'House shelf · Local Library' })
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <AppHeader title="House shelf">
        <!-- The top bar holds icon buttons only; each says what it does in a tooltip. -->
        <div class="flex items-center gap-1">
          <IconButton
            label="Write a note"
            to="/house/write"
            icon="i-lucide-square-pen"
          />
          <IconButton
            label="Add something"
            to="/house/new"
            icon="i-lucide-plus"
            color="primary"
            variant="solid"
          />
        </div>
      </AppHeader>
      <UDashboardToolbar>
        <template #left>
          <USelect
            v-model="kind"
            :items="kindItems"
            value-key="value"
            class="w-40"
            aria-label="Kind"
          />
          <USelect
            v-model="person"
            :items="personItems"
            value-key="value"
            icon="i-lucide-user"
            class="w-40"
            aria-label="Added by"
          />
        </template>
        <template #right>
          <span v-if="data" class="text-sm text-muted whitespace-nowrap">{{ data.items.length }} of {{ data.count }}</span>
        </template>
      </UDashboardToolbar>
    </template>

    <template #body>
      <UContainer class="lg:max-w-6xl">
        <UPageHeader
          headline="The library"
          title="House shelf"
          description="What the household added itself: manuals, notes, recipes, photos, recordings and videos. Search finds them, and the AI answers from them too."
        />
        <UPageBody :class="status === 'pending' ? 'opacity-60' : ''">
          <UPageColumns v-if="data?.items.length" :ui="{ base: 'gap-4 space-y-4 lg:columns-3' }">
            <HouseCard v-for="item in data.items" :key="item.id" :item="item" />
          </UPageColumns>
          <UEmpty
            v-else-if="filtered"
            icon="i-lucide-funnel"
            title="Nothing like that yet"
            description="Try another kind or person."
          />
          <UEmpty
            v-else
            icon="i-lucide-archive"
            title="Nothing here yet"
            description="Add a manual, a recipe or photos of a breaker panel, or write a note."
            :actions="[{ label: 'Add something', icon: 'i-lucide-plus', to: '/house/new' }, { label: 'Write a note', icon: 'i-lucide-square-pen', to: '/house/write', color: 'neutral', variant: 'outline' }]"
          />
        </UPageBody>
      </UContainer>
    </template>
  </UDashboardPanel>
</template>
