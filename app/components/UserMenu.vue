<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { personAvatar } from '#shared/utils/people'

// The sidebar's footer menu, after the Nuxt UI dashboard template's user menu: who is using
// the library on this device, switching person, whether others see what you are reading,
// light or dark, and the address card. The AI's state sits beside the logo (AiStatus).
defineProps<{ collapsed?: boolean }>()
const { me, adding, household, browsing, addSomeone, showReading, stay } = usePersonMenu()
const colorMode = useColorMode()

const items = computed<DropdownMenuItem[][]>(() => [
  [me.value
    ? { type: 'label', label: me.value.name, avatar: personAvatar(me.value.name, me.value.color) }
    : { type: 'label', label: 'Who\'s this?', icon: 'i-lucide-user' }],
  [{
    label: me.value ? 'Switch person' : 'Pick your name',
    icon: 'i-lucide-users',
    children: [household.value, [browsing.value]]
  }, addSomeone], [showReading.value, {
    label: 'Appearance',
    icon: 'i-lucide-sun-moon',
    children: (['system', 'light', 'dark'] as const).map(mode => ({
      label: { system: 'Like this device', light: 'Light', dark: 'Dark' }[mode],
      icon: { system: 'i-lucide-monitor', light: 'i-lucide-sun', dark: 'i-lucide-moon' }[mode],
      type: 'checkbox' as const,
      checked: colorMode.preference === mode,
      onUpdateChecked: () => {
        colorMode.preference = mode
      },
      onSelect: stay
    }))
  }], [{
    label: 'Print the address card',
    icon: 'i-lucide-printer',
    to: '/card'
  }]
])
</script>

<template>
  <UDropdownMenu
    :items="items"
    :content="{ align: 'center', side: 'top', collisionPadding: 12 }"
    :ui="{ content: collapsed ? 'w-56' : 'w-(--reka-dropdown-menu-trigger-width) min-w-56' }"
  >
    <UButton
      color="neutral"
      variant="ghost"
      block
      :square="collapsed"
      class="data-[state=open]:bg-elevated"
      :class="collapsed ? '' : 'justify-start'"
      :aria-label="me ? `${me.name}. Open the menu` : 'Who\'s this? Open the menu'"
    >
      <PersonAvatar :name="me?.name" :color="me?.color" size="xs" />
      <template v-if="!collapsed">
        <span class="min-w-0 flex-1 truncate text-start" :class="me ? 'text-highlighted' : 'text-muted'">{{ me?.name ?? 'Who\'s this?' }}</span>
        <UIcon name="i-lucide-chevrons-up-down" class="size-4 shrink-0 text-dimmed" />
      </template>
    </UButton>
  </UDropdownMenu>
  <PersonAdd v-model:open="adding" />
</template>
