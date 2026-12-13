<script setup lang="ts">
import type { HouseItem } from '#shared/types/library'
import { houseKind } from '#shared/utils/house'
import { SHELVES } from '#shared/utils/shelves'

// One thing on the House shelf, as a card like the Shelves page's: its first picture at its
// own shape (the shelf is laid out in columns), or its kind's icon; title, note or the start
// of its text, and who added it.
const props = defineProps<{ item: HouseItem }>()
const { colorOf } = usePerson()
const picture = computed(() => props.item.files.find(f => f.inline && f.mime.startsWith('image/')))
const kind = computed(() => houseKind(props.item.kind))
const shelf = computed(() => SHELVES.find(s => s.id === props.item.shelf))
const pictures = computed(() => props.item.files.filter(f => f.mime.startsWith('image/')).length)
</script>

<template>
  <UPageCard
    :to="`/house/${item.id}`"
    :title="item.title"
    :description="item.note || item.excerpt"
    :icon="picture ? undefined : kind.icon"
    :ui="{
      container: 'p-4 sm:p-4 gap-y-3',
      header: '-mx-4 -mt-4 mb-1 overflow-hidden rounded-t-lg bg-elevated',
      leadingIcon: 'size-5 text-muted',
      title: 'text-base text-pretty',
      description: 'text-sm line-clamp-4',
      footer: 'pt-1 w-full'
    }"
  >
    <template v-if="picture" #header>
      <img
        :src="picture.url"
        :alt="item.title"
        loading="lazy"
        class="block max-h-96 w-full object-cover"
      >
    </template>
    <template #footer>
      <p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-dimmed">
        <span v-if="item.asker" class="inline-flex items-center gap-1">
          <PersonAvatar :name="item.asker" :color="colorOf(item.personId)" size="3xs" />
          {{ item.asker }}
        </span>
        <span class="inline-flex items-center gap-1">
          <UIcon :name="kind.icon" class="size-3.5" />
          {{ kind.label }}<template v-if="pictures > 1"> · {{ pictures }} pictures</template>
        </span>
        <span v-if="shelf" class="inline-flex items-center gap-1">
          <UIcon :name="shelf.icon" class="size-3.5" :class="shelf.color" />
          {{ shelf.short }}
        </span>
        <ClientOnly>
          <span class="ms-auto">{{ timeAgo(item.createdAt) }}</span>
        </ClientOnly>
      </p>
    </template>
  </UPageCard>
</template>
