<script setup lang="ts">
// The top of the home page: how the library is doing, what this place is, and the ask box.
// The cloud lives in the sidebar only: one logo per screen.
defineProps<{ collections?: number }>()

const ai = useAiState()
const DOTS: Record<string, string> = {
  ready: 'bg-success',
  answering: 'bg-info animate-pulse',
  waking: 'bg-info animate-pulse',
  asleep: 'bg-(--ui-border-accented)'
}
const dot = computed(() => DOTS[ai.value.state] ?? 'bg-warning')
</script>

<template>
  <UPageHero
    title="No internet, no problem."
    description="Wikipedia, medical references, repair guides, textbooks and survival guides, all stored on a computer in this house. Search them, or ask a question and the AI answers from the library and shows its sources."
    :ui="{
      container: 'max-w-none px-0 sm:px-0 lg:px-0 py-2 sm:py-4 lg:py-6 gap-0',
      wrapper: 'text-left',
      headline: 'justify-start mb-4 sm:mb-5',
      title: 'text-3xl sm:text-5xl',
      description: 'text-base sm:text-lg text-pretty max-w-2xl mt-3 sm:mt-4',
      body: 'mt-6 sm:mt-8'
    }"
  >
    <!-- A mesh of the shelves' colors behind the top of the hero, faded out at the edges. -->
    <template #top>
      <div class="mesh" aria-hidden="true" />
    </template>

    <template #headline>
      <p class="flex items-center gap-2 font-mono text-xs text-muted">
        <span class="size-1.5 shrink-0 rounded-full" :class="dot" />
        {{ ai.text }}<span v-if="collections" class="hidden sm:inline">
          · {{ collections }} collections</span>
      </p>
    </template>

    <template #body>
      <AskBox />
    </template>
  </UPageHero>
</template>

<style scoped>
/* Overlapping soft spots, one per shelf color, blended into a mesh. The colors are the
   shelves' own (shared/utils/shelves.ts), so the hero and the shelf cards belong together. */
.mesh {
  position: absolute;
  inset: -2.5rem -1rem 0;
  z-index: -1;
  pointer-events: none;
  --a: 34%;
  background:
    radial-gradient(38% 55% at 8% 18%, color-mix(in oklab, var(--color-rose-500) var(--a), transparent), transparent 70%),
    radial-gradient(34% 50% at 26% 0%, color-mix(in oklab, var(--color-orange-500) var(--a), transparent), transparent 70%),
    radial-gradient(36% 55% at 44% 22%, color-mix(in oklab, var(--color-amber-500) var(--a), transparent), transparent 70%),
    radial-gradient(36% 52% at 60% 2%, color-mix(in oklab, var(--color-green-600) var(--a), transparent), transparent 70%),
    radial-gradient(34% 55% at 76% 24%, color-mix(in oklab, var(--color-sky-600) var(--a), transparent), transparent 70%),
    radial-gradient(38% 52% at 94% 4%, color-mix(in oklab, var(--color-violet-500) var(--a), transparent), transparent 70%),
    radial-gradient(30% 45% at 88% 48%, color-mix(in oklab, var(--color-fuchsia-500) var(--a), transparent), transparent 70%),
    radial-gradient(30% 45% at 18% 50%, color-mix(in oklab, var(--color-teal-600) var(--a), transparent), transparent 70%),
    radial-gradient(30% 45% at 52% 55%, color-mix(in oklab, var(--color-indigo-500) var(--a), transparent), transparent 70%);
  /* Fades out on every side: strongest behind the headline, gone before the ask box. */
  mask-image: radial-gradient(ellipse 60% 75% at 45% 15%, black 25%, transparent 72%);
  filter: blur(28px);
}

:global(.dark) .mesh {
  --a: 22%;
}
</style>
