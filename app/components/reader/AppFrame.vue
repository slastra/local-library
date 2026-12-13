<script setup lang="ts">
// A page that only works as its own app (a PhET simulation, a file library, a collection's
// front page), run in a frame from the library. Same address as everything else, so it
// works offline like the rest.
defineProps<{ src: string, title: string }>()
</script>

<template>
  <iframe
    :src="src"
    :title="title"
    class="block w-full h-full border-0 bg-white"
    allow="fullscreen"
    allowfullscreen
  />
</template>
