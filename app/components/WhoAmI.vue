<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

// "Who's this?": pick yourself from the household list, add yourself, or just browse.
// The choice stays on this device and shows with your questions.
const props = defineProps<{ compact?: boolean }>()
// Two roots (the menu and the add dialog), so a class given to this goes on the button.
defineOptions({ inheritAttrs: false })
const { me, adding, household, browsing, addSomeone, showReading } = usePersonMenu()

const items = computed<DropdownMenuItem[][]>(() => [
  [{ label: 'Who\'s this?', type: 'label' }],
  household.value,
  [addSomeone, browsing.value],
  [showReading.value]
])
const label = computed(() => me.value?.name ?? (props.compact ? 'Your name' : 'Who\'s this?'))
</script>

<template>
  <UDropdownMenu :items="items" :content="{ align: 'start', side: 'top' }" :ui="{ content: 'min-w-52' }">
    <UButton
      color="neutral"
      variant="ghost"
      :size="compact ? 'sm' : 'md'"
      :class="compact ? 'max-w-36' : 'min-w-0'"
      :aria-label="me ? `Using the library as ${me.name}. Change` : 'Who\'s this? Pick your name'"
      v-bind="$attrs"
    >
      <PersonAvatar :name="me?.name" :color="me?.color" :size="compact ? '2xs' : 'xs'" />
      <span class="truncate" :class="me ? '' : 'text-muted'">{{ label }}</span>
    </UButton>
  </UDropdownMenu>
  <PersonAdd v-model:open="adding" />
</template>
