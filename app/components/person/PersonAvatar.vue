<script setup lang="ts">
import type { AvatarProps } from '@nuxt/ui'
import { initials, personColor } from '#shared/utils/people'

// Someone's initials on their color; gray for a name from before the household list.
// With no name at all, a dashed outline: a guest.
const props = withDefaults(defineProps<{ name?: string, color?: string, size?: AvatarProps['size'] }>(), { size: 'xs' })
const bg = computed(() => props.color ? personColor(props.color).bg : 'bg-accented')
</script>

<template>
  <UAvatar
    v-if="name"
    :text="initials(name)"
    :alt="name"
    :size="size"
    :ui="{ root: bg, fallback: color ? 'text-white font-semibold' : 'text-default font-semibold' }"
  />
  <UAvatar
    v-else
    icon="i-lucide-user"
    :size="size"
    :ui="{ root: 'bg-transparent ring ring-dashed ring-accented', icon: 'text-dimmed' }"
  />
</template>
