<script setup lang="ts">
import type { Video } from '#shared/types/library'

// Videos from a YouTube-channel collection: the browser's own player with subtitles, the
// chapters as places to jump to, and the rest of the playlist underneath.
const props = defineProps<{ videos: Video[], playlist?: string }>()

const current = ref(0)
const video = computed(() => props.videos[current.value]!)
const player = useTemplateRef<HTMLVideoElement>('player')
watch(() => props.videos, () => current.value = 0)

function clock(s?: number): string {
  if (s === undefined) return ''
  const h = Math.floor(s / 3600)
  const m = Math.floor(s % 3600 / 60)
  const sec = String(Math.floor(s % 60)).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

function seek(start: number) {
  if (!player.value) return
  player.value.currentTime = start
  player.value.play().catch(() => {})
}

function choose(i: number) {
  current.value = i
  nextTick(() => player.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
}
</script>

<template>
  <div class="space-y-6">
    <div class="space-y-3">
      <!-- The key makes a new element per video, so the old one stops and its tracks go. -->
      <video
        :key="video.src"
        ref="player"
        :src="video.src"
        :poster="video.poster"
        controls
        playsinline
        preload="metadata"
        class="w-full aspect-video bg-black"
      >
        <track
          v-for="(t, i) in video.subtitles"
          :key="t.src"
          kind="subtitles"
          :src="t.src"
          :srclang="t.lang"
          :label="t.label"
          :default="i === 0 && video.subtitles.length === 1"
        >
      </video>
      <div v-if="videos.length > 1" class="space-y-0.5">
        <p class="text-lg font-semibold text-highlighted">
          {{ video.title }}
        </p>
        <p class="text-sm text-muted">
          {{ current + 1 }} of {{ videos.length }}<template v-if="video.duration">
            · {{ clock(video.duration) }}
          </template>
        </p>
      </div>
    </div>

    <section v-if="video.chapters.length > 1" class="space-y-2">
      <h2 class="section-label">
        Chapters
      </h2>
      <div class="flex flex-wrap gap-1.5">
        <UButton
          v-for="c in video.chapters"
          :key="c.start"
          :label="c.title"
          color="neutral"
          variant="outline"
          size="sm"
          @click="seek(c.start)"
        >
          <template #trailing>
            <span class="text-dimmed font-mono text-xs">{{ clock(c.start) }}</span>
          </template>
        </UButton>
      </div>
    </section>

    <UCollapsible v-if="video.description" :default-open="videos.length === 1" class="space-y-2">
      <UButton
        label="About this video"
        color="neutral"
        variant="link"
        trailing-icon="i-lucide-chevron-down"
        class="px-0 group"
        :ui="{ trailingIcon: 'group-data-[state=open]:rotate-180 transition-transform duration-200' }"
      />
      <template #content>
        <p class="whitespace-pre-line text-muted text-pretty break-words">
          {{ video.description }}
        </p>
      </template>
    </UCollapsible>

    <section v-if="videos.length > 1" class="space-y-2">
      <h2 class="section-label">
        {{ playlist ?? 'Playlist' }}
      </h2>
      <ul class="divide-y divide-default border border-default">
        <li v-for="(v, i) in videos" :key="v.slug">
          <button
            type="button"
            class="w-full flex items-center gap-3 p-2 text-left hover:bg-elevated/50 transition-colors"
            :class="{ 'bg-elevated': i === current }"
            :aria-current="i === current"
            @click="choose(i)"
          >
            <img
              v-if="v.poster"
              :src="v.poster"
              alt=""
              loading="lazy"
              class="w-28 aspect-video object-cover bg-elevated shrink-0"
            >
            <span class="min-w-0 flex-1">
              <span class="block truncate" :class="i === current ? 'text-highlighted font-medium' : 'text-default'">{{ v.title }}</span>
              <span class="block text-xs text-dimmed font-mono">{{ clock(v.duration) }}</span>
            </span>
            <UIcon v-if="i === current" name="i-lucide-play" class="size-4 text-highlighted shrink-0 me-1" />
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>
