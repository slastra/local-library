<script setup lang="ts">
import { CLOUD } from '#shared/utils/cloud'

// The cloud. It sits still, bobs while the AI answers, and fades in and out while the AI wakes
// or the page has lost the library. Size and color come from the caller's classes.
defineProps<{ state?: string }>()
</script>

<template>
  <svg
    class="cloud"
    :data-state="state ?? 'ready'"
    :viewBox="CLOUD.viewBox"
    fill="currentColor"
    aria-hidden="true"
  >
    <path fill-rule="evenodd" :d="CLOUD.d" />
  </svg>
</template>

<style scoped>
.cloud[data-state='answering'] {
  animation: cloud-bob 1.1s ease-in-out infinite alternate;
}

.cloud[data-state='waking'],
.cloud[data-state='offline'] {
  animation: cloud-wake 1.7s ease-in-out infinite;
}

@keyframes cloud-bob {
  from { transform: translateY(1px); }
  to { transform: translateY(-2px); }
}

@keyframes cloud-wake {
  0%, 100% { opacity: 0.25; }
  50% { opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .cloud { animation: none !important; }
}
</style>
