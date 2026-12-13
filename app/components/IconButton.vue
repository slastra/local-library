<script setup lang="ts">
import type { ButtonProps } from '@nuxt/ui'

// A button that is an icon alone. Its label is both the tooltip and what a screen reader
// says, so the two cannot drift apart. Quiet by default (neutral, ghost); anything else a
// UButton takes (to, size, loading, disabled, a click handler) passes through to it.
defineOptions({ inheritAttrs: false })
withDefaults(defineProps<{
  label: string
  icon: string
  color?: ButtonProps['color']
  variant?: ButtonProps['variant']
}>(), { color: 'neutral', variant: 'ghost' })
</script>

<template>
  <UTooltip :text="label">
    <UButton
      :icon="icon"
      :color="color"
      :variant="variant"
      :aria-label="label"
      v-bind="$attrs"
    />
  </UTooltip>
</template>
