<script setup lang="ts">
import type { ChatSummary, ModelState, QueueState } from '#shared/types/library'

const { model, queue, feed, start } = useLive()

// Start from the server's view, so the page never claims the AI is ready when it is not.
const { data } = await useFetch<{ model: ModelState, queue: QueueState, feed: ChatSummary[] }>('/api/status', { key: 'status' })
if (data.value && import.meta.server) {
  model.value = data.value.model
  queue.value = data.value.queue
  feed.value = data.value.feed
}

usePresenceReporter()

const speech = useSpeech()
const route = useRoute()
watch(() => route.path, () => speech.stop())

onMounted(() => {
  start()
  speech.init()
})
onBeforeUnmount(() => speech.stop())
</script>

<template>
  <UDashboardGroup unit="rem">
    <AppSidebar />
    <slot />
    <LibraryPalette />
  </UDashboardGroup>
</template>
