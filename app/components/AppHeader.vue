<script setup lang="ts">
// Every page's navbar, as in Nuxt UI's dashboard template: the sidebar toggle and the page's
// title. The library's name lives only in the sidebar.
defineProps<{ title?: string }>()
</script>

<template>
  <UDashboardNavbar :title="title" :ui="{ title: 'truncate', right: 'gap-3' }">
    <template #leading>
      <UDashboardSidebarCollapse />
    </template>

    <template #right>
      <slot />
      <UDashboardSearchButton collapsed :kbds="[]" class="lg:hidden" />
    </template>
  </UDashboardNavbar>
</template>
