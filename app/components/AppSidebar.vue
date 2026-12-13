<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'
import { EMERGENCY } from '~/data/emergency'

// The left sidebar: where things are, the emergency guides, and what was asked lately.
// On a phone it is a drawer behind the menu button.
const { feed } = useLive()

const places: NavigationMenuItem[] = [
  { label: 'Home', icon: 'i-lucide-house', to: '/', exact: true },
  { label: 'All questions', icon: 'i-lucide-messages-square', to: '/ask' },
  { label: 'Search', icon: 'i-lucide-search', to: '/search' },
  { label: 'Shelves', icon: 'i-lucide-library', to: '/shelves' },
  { label: 'House shelf', icon: 'i-lucide-archive', to: '/house' }
]

const guides = computed<NavigationMenuItem[]>(() => [
  { label: 'Emergency guides', type: 'label' },
  ...EMERGENCY.map(t => ({ label: t.title, icon: t.icon, to: `/help/${t.slug}` }))
])

// The latest questions, under the day they were asked (as the chat template lists chats).
const recent = computed<NavigationMenuItem[]>(() => groupByDay(feed.value.slice(0, 14), c => c.updatedAt).flatMap(group => [
  { label: group.label, type: 'label' as const },
  ...group.items.map(c => ({
    label: c.title,
    to: `/q/${c.id}`,
    chip: c.status === 'running' || c.status === 'queued' ? { color: 'primary' as const } : undefined
  }))
]))
</script>

<template>
  <UDashboardSidebar
    id="main"
    collapsible
    resizable
    :min-size="13"
    :default-size="17"
    :max-size="24"
    class="bg-elevated/25"
    :ui="{ footer: 'lg:border-t lg:border-default' }"
  >
    <!-- As in Nuxt UI's dashboard template: the name sits in one button the height of the
         page's navbar, and folds to the mark alone when the sidebar is collapsed. -->
    <template #header="{ collapsed }">
      <div class="flex w-full items-center gap-1">
        <UButton
          to="/"
          color="neutral"
          variant="ghost"
          block
          :square="collapsed"
          aria-label="Local Library, home"
          class="py-2"
          :class="collapsed ? 'justify-center' : 'flex-1 justify-start items-center gap-2'"
        >
          <LibraryMark />
          <LibraryWordmark v-if="!collapsed" />
        </UButton>
        <AiStatus v-if="!collapsed" />
      </div>
    </template>

    <template #default="{ collapsed }">
      <UDashboardSearchButton :collapsed="collapsed" label="Search or ask…" class="bg-transparent ring-default" />

      <UNavigationMenu
        :items="places"
        :collapsed="collapsed"
        orientation="vertical"
        tooltip
      />
      <UNavigationMenu
        :items="guides"
        :collapsed="collapsed"
        orientation="vertical"
        tooltip
        :ui="{ linkLeadingIcon: 'text-error' }"
      />
      <UNavigationMenu
        v-if="!collapsed && feed.length"
        :items="recent"
        orientation="vertical"
        :ui="{ linkLabel: 'truncate' }"
      />
    </template>

    <template #footer="{ collapsed }">
      <div class="flex w-full flex-col gap-1" :class="collapsed ? 'items-center' : ''">
        <HereNow :collapsed="collapsed" />
        <UserMenu :collapsed="collapsed" />
      </div>
    </template>
  </UDashboardSidebar>
</template>
