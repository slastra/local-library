<script setup lang="ts">
// "Read aloud" for one piece of text. Hidden where the device has no voice.
const props = defineProps<{
  id: string
  text: string
  size?: 'xs' | 'sm' | 'md'
  /** Icon only, with the label as a tooltip: for a row of message actions. */
  compact?: boolean
}>()
const { available, speaking, toggle } = useSpeech()
const on = computed(() => speaking.value === props.id)
const label = computed(() => on.value ? 'Stop reading' : 'Read aloud')
</script>

<template>
  <UTooltip v-if="available && text.trim()" :text="label" :disabled="!compact">
    <UButton
      :label="compact ? undefined : label"
      :aria-label="label"
      :icon="on ? 'i-lucide-square' : 'i-lucide-volume-2'"
      :color="on ? 'primary' : 'neutral'"
      :variant="on ? 'soft' : 'ghost'"
      :size="size ?? 'sm'"
      :aria-pressed="on"
      @click="toggle(id, text)"
    />
  </UTooltip>
</template>
