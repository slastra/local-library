<script setup lang="ts">
// Text with the searched-for words highlighted, as a highlighter pen would. Plain text only.
// Each part stays on one line: a line break here would become a space beside the mark.
defineProps<{ parts: { text: string, mark: boolean }[] }>()
</script>

<template>
  <template v-for="(p, i) in parts" :key="i">
    <mark v-if="p.mark" class="rounded-[2px] bg-amber-200/80 px-px text-inherit dark:bg-amber-400/30">{{ p.text }}</mark>
    <span v-else>{{ p.text }}</span>
  </template>
</template>
