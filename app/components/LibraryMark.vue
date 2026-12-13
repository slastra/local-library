<script setup lang="ts">
// The logo is also the AI's status light: the cloud sits still when the AI is ready or
// asleep, fades in while it wakes and bobs while it answers. It turns the warning color when
// the AI is off or the page has lost the library.
const ai = useAiState()
const tone = computed(() => ai.value.color === 'warning' ? 'text-warning' : 'text-highlighted')
</script>

<template>
  <UTooltip :text="ai.text">
    <span class="relative inline-flex" role="img" :aria-label="ai.text">
      <CloudMark class="h-5 w-auto transition-colors duration-500" :class="tone" :state="ai.state" />
    </span>
  </UTooltip>
</template>
