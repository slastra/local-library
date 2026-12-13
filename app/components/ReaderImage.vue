<script setup lang="ts">
// A picture from the library, at its own size. The library stores small copies, so
// stretching one across the column would only blur it.
defineProps<{ src?: string, alt?: string }>()
</script>

<template>
  <img
    v-if="src"
    :src="src"
    :alt="alt ?? ''"
    loading="lazy"
    decoding="async"
    class="mx-auto my-5 max-w-full h-auto max-h-[70dvh] rounded-md bg-white"
  >
</template>
