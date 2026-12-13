<script setup lang="ts">
import { EMERGENCY } from '~/data/emergency'
</script>

<template>
  <section v-if="EMERGENCY.length" class="space-y-3" aria-label="Emergency guides">
    <UPageGrid :ui="{ base: 'grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3' }">
      <UPageCard
        v-for="t in EMERGENCY"
        :key="t.slug"
        :to="`/help/${t.slug}`"
        :icon="t.icon"
        :title="t.title"
        :description="t.when"
        spotlight
        spotlight-color="error"
        :ui="{
          container: 'p-3 sm:p-4 gap-y-2',
          leadingIcon: 'size-6 text-error',
          title: 'text-base leading-tight',
          description: 'hidden sm:block text-sm mt-1'
        }"
      />
    </UPageGrid>
    <GuidesToKeep />
  </section>
</template>
