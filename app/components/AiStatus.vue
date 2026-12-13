<script setup lang="ts">
// The AI's state as one icon, with its words in a tooltip: ready, answering, waking, asleep,
// off, or the page has lost the library.
const ai = useAiState()

const TONES = { success: 'text-success', info: 'text-info', warning: 'text-warning', neutral: 'text-dimmed' }
const motion = computed(() => ai.value.state === 'answering' ? 'animate-spin' : ai.value.state === 'waking' ? 'animate-pulse' : '')
</script>

<template>
  <UTooltip :text="ai.text">
    <span class="inline-flex size-8 shrink-0 items-center justify-center" role="img" :aria-label="ai.text">
      <UIcon :name="ai.icon" class="size-4 transition-colors duration-500" :class="[TONES[ai.color], motion]" />
    </span>
  </UTooltip>
</template>
