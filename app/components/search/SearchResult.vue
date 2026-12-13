<script setup lang="ts">
import type { Hit } from '#shared/types/library'
import { readerPath } from '#shared/utils/display'
import { kindById } from '#shared/utils/kinds'
import { markSnippet, markTerms, readingTime } from '#shared/utils/search'
import { SHELVES } from '#shared/utils/shelves'

// One search result: the title and the matched words marked, then where it comes from.
const props = defineProps<{ hit: Hit, terms: string[] }>()

const title = computed(() => markTerms(props.hit.title, props.terms))
const snippet = computed(() => markSnippet(props.hit.snippet, props.terms))
const shelf = computed(() => SHELVES.find(s => s.id === props.hit.shelf))
const kind = computed(() => kindById(props.hit.kind))
const time = computed(() => readingTime(props.hit.words))
</script>

<template>
  <NuxtLink :to="readerPath(hit.library, hit.path)" class="block px-4 py-3 hover:bg-elevated/60 focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2">
    <p class="font-medium text-highlighted">
      <SearchMarked :parts="title" />
    </p>
    <p v-if="snippet.length" class="mt-0.5 text-sm text-muted line-clamp-2">
      <SearchMarked :parts="snippet" />
    </p>
    <p class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-dimmed">
      <span class="inline-flex items-center gap-1">
        <UIcon
          v-if="shelf"
          :name="shelf.icon"
          class="size-3.5"
          :class="shelf.color"
        />
        {{ hit.source }}
      </span>
      <span v-if="kind" class="inline-flex items-center gap-1">
        <UIcon :name="kind.icon" class="size-3.5" />
        {{ kind.label }}
      </span>
      <span v-if="time">{{ time }}</span>
    </p>
  </NuxtLink>
</template>
