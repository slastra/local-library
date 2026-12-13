<script setup lang="ts">
import { KINDS } from '#shared/utils/kinds'
import type { FilledShelf } from '#shared/utils/shelves'

// The search filters: shelves, kinds of material, and single collections. Each is a
// multi-select; together they narrow the search to what all of them allow.
const props = defineProps<{ library: FilledShelf[], stacked?: boolean }>()
const shelves = defineModel<string[]>('shelves', { required: true })
const kinds = defineModel<string[]>('kinds', { required: true })
const collections = defineModel<string[]>('collections', { required: true })

const shelfItems = computed(() => props.library.map(s => ({ label: s.short, value: s.id, icon: s.icon, color: s.color })))
const kindItems = KINDS.map(k => ({ label: k.label, value: k.id, icon: k.icon }))
// Collections grouped by shelf, biggest first, as on the shelves page.
const collectionItems = computed(() => props.library.map(s => [
  // Group headings carry a value only to satisfy the menu's typing; they can't be chosen.
  { type: 'label' as const, label: s.title, value: `shelf:${s.id}` },
  ...s.collections.map(c => ({ label: c.title, value: c.name }))
]))

/** What a closed menu shows: the first choice, and how many more. */
function summary(values: string[], items: { label: string, value: string }[], empty: string): string {
  if (!values.length) return empty
  const first = items.find(i => i.value === values[0])?.label ?? values[0]
  return values.length > 1 ? `${first} +${values.length - 1}` : first!
}
const allCollections = computed(() => collectionItems.value.flat().filter((i): i is { label: string, value: string } => 'value' in i))
const width = computed(() => props.stacked ? 'w-full' : 'w-40')
</script>

<template>
  <div :class="stacked ? 'flex flex-col gap-3' : 'flex items-center gap-1.5'">
    <USelectMenu
      v-model="shelves"
      :items="shelfItems"
      value-key="value"
      multiple
      :search-input="false"
      icon="i-lucide-library"
      :class="width"
      aria-label="Shelves"
    >
      <template #default>
        <span class="truncate" :class="shelves.length ? '' : 'text-dimmed'">{{ summary(shelves, shelfItems, 'All shelves') }}</span>
      </template>
      <template #item-leading="{ item }">
        <UIcon :name="item.icon" class="size-5 shrink-0" :class="item.color" />
      </template>
    </USelectMenu>

    <USelectMenu
      v-model="kinds"
      :items="kindItems"
      value-key="value"
      multiple
      :search-input="false"
      icon="i-lucide-shapes"
      :class="stacked ? 'w-full' : 'w-56'"
      aria-label="Kinds"
    >
      <template #default>
        <span class="truncate" :class="kinds.length ? '' : 'text-dimmed'">{{ summary(kinds, kindItems, 'All kinds') }}</span>
      </template>
    </USelectMenu>

    <USelectMenu
      v-model="collections"
      :items="collectionItems"
      value-key="value"
      multiple
      :search-input="{ placeholder: 'Find a collection…' }"
      icon="i-lucide-book-open"
      :class="stacked ? 'w-full' : 'w-52'"
      :ui="{ content: 'min-w-72' }"
      aria-label="Collections"
    >
      <template #default>
        <span class="truncate" :class="collections.length ? '' : 'text-dimmed'">{{ summary(collections, allCollections, 'All collections') }}</span>
      </template>
    </USelectMenu>
  </div>
</template>
