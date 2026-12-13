<script setup lang="ts">
import type { AvatarGroupProps } from '@nuxt/ui'
import type { Present } from '#shared/types/library'
import { initials, personColor } from '#shared/utils/people'

// A few people as overlapping avatars, with their names on hover: who else is here.
const props = withDefaults(defineProps<{ people: Present[], size?: AvatarGroupProps['size'], max?: number, verb?: string }>(), { size: '2xs', max: 4, verb: 'here' })

const names = computed(() => {
  const n = props.people.map(p => p.name)
  const list = n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0]
  return `${list} ${n.length > 1 ? 'are' : 'is'} ${props.verb}`
})
</script>

<template>
  <UTooltip v-if="people.length" :text="names">
    <UAvatarGroup
      :size="size"
      :max="max"
      :aria-label="names"
      role="img"
    >
      <UAvatar
        v-for="p in people"
        :key="p.id"
        :text="initials(p.name)"
        :alt="p.name"
        :ui="{ root: personColor(p.color).bg, fallback: 'text-white font-semibold' }"
      />
    </UAvatarGroup>
  </UTooltip>
</template>
