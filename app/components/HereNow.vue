<script setup lang="ts">
import type { Present, Where } from '#shared/types/library'

// "Here now": the household members who have the library open, and where each one is.
defineProps<{ collapsed?: boolean }>()
const { others, guests } = usePresence()

const WHERE_ICONS: Record<Where['kind'], string> = {
  home: 'i-lucide-house', questions: 'i-lucide-messages-square', chat: 'i-lucide-message-circle', read: 'i-lucide-book-open', search: 'i-lucide-search',
  shelves: 'i-lucide-library', guide: 'i-lucide-cross', house: 'i-lucide-archive', other: 'i-lucide-compass', private: 'i-lucide-eye-off'
}

function doing(p: Present): string {
  if (p.typing === 'new') return 'Typing a question…'
  if (p.typing) return 'Typing a reply…'
  return ''
}
const guestLabel = computed(() => guests.value === 1 ? '1 guest' : `${guests.value} guests`)
</script>

<template>
  <UPopover v-if="others.length || guests" :content="{ side: 'right', align: 'end' }">
    <UButton
      color="neutral"
      variant="ghost"
      :block="!collapsed"
      :square="collapsed"
      class="min-w-0"
      :class="collapsed ? '' : 'justify-start'"
      :aria-label="`Here now: ${others.map(p => p.name).join(', ')}${guests ? `, ${guestLabel}` : ''}`"
    >
      <PersonGroup v-if="others.length" :people="others" :max="collapsed ? 2 : 4" />
      <UIcon v-else name="i-lucide-users" class="size-5 text-dimmed" />
      <span v-if="!collapsed" class="truncate text-sm text-muted">
        Here now<template v-if="guests"> · {{ guestLabel }}</template>
      </span>
    </UButton>

    <template #content>
      <div class="w-72 p-1.5">
        <p class="px-2 py-1.5 text-xs font-medium text-muted">
          Here now
        </p>
        <ul>
          <li v-for="p in others" :key="p.id" class="flex gap-2.5 rounded-md px-2 py-1.5">
            <PersonAvatar
              :name="p.name"
              :color="p.color"
              size="xs"
              class="mt-0.5"
            />
            <div class="min-w-0 flex-1">
              <p class="text-sm font-medium text-highlighted">
                {{ p.name }}
              </p>
              <p v-if="doing(p)" class="text-xs text-primary">
                {{ doing(p) }}
              </p>
              <template v-for="(w, i) in p.places" :key="i">
                <NuxtLink v-if="w.path" :to="w.path" class="flex items-center gap-1 text-xs text-muted hover:text-highlighted">
                  <UIcon :name="WHERE_ICONS[w.kind]" class="size-3.5 shrink-0" />
                  <span class="truncate">{{ w.label }}</span>
                </NuxtLink>
                <p v-else class="flex items-center gap-1 text-xs text-muted">
                  <UIcon :name="WHERE_ICONS[w.kind]" class="size-3.5 shrink-0" />
                  <span class="truncate">{{ w.label }}</span>
                </p>
              </template>
              <p v-if="!p.places.length && !doing(p)" class="text-xs text-dimmed">
                In the library
              </p>
            </div>
          </li>
          <li v-if="guests" class="flex items-center gap-2.5 px-2 py-1.5 text-sm text-muted">
            <PersonAvatar size="xs" />
            {{ guestLabel }}, not named
          </li>
        </ul>
      </div>
    </template>
  </UPopover>
</template>
