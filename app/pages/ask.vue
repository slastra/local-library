<script setup lang="ts">
import type { ChatSummary } from '#shared/types/library'

const { feed } = useLive()
const { data } = await useFetch<ChatSummary[]>('/api/chats', { key: 'feed' })
if (data.value && !feed.value.length) feed.value = data.value

useHead({ title: 'Questions · Local Library' })
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <AppHeader title="Questions" />
    </template>
    <template #body>
      <UContainer class="space-y-8 py-6 sm:py-8 lg:max-w-4xl">
        <AskBox autofocus />
        <section v-if="feed.length" class="space-y-3">
          <h2 class="section-label">
            Asked on this network
          </h2>
          <FeedList :chats="feed" />
        </section>
        <p v-else class="text-muted">
          No questions yet. Ask the first one.
        </p>
      </UContainer>
    </template>
  </UDashboardPanel>
</template>
