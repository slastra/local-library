<script setup lang="ts">
import type { Page } from '#shared/types/library'
import { readerPath } from '#shared/utils/display'
import { EMERGENCY } from '~/data/emergency'

const route = useRoute()
const topic = computed(() => EMERGENCY.find(t => t.slug === route.params.topic))
if (!topic.value) throw createError({ statusCode: 404, statusMessage: 'No such guide', fatal: true })

const { data: pages } = await useAsyncData(`help-${route.params.topic}`, () => Promise.all(
  topic.value!.refs.map(r => $fetch<Page>(
    `/api/read/${encodeURIComponent(r.library)}/${r.path.split('/').map(encodeURIComponent).join('/')}`,
    { query: r.section ? { section: r.section } : {} }
  ).catch(() => null))
))

useHead({ title: () => `${topic.value?.title} · Local Library` })
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <AppHeader :title="topic?.title" />
    </template>
    <template #body>
      <UContainer v-if="topic" class="max-w-3xl">
        <UPageHeader :title="topic.title" :description="topic.when" :ui="{ root: 'py-6' }">
          <template #headline>
            <span class="inline-flex items-center gap-1.5 text-error">
              <UIcon :name="topic.icon" class="size-4" />
              Emergency guide
            </span>
          </template>
        </UPageHeader>
        <!-- The steps come first: on a phone they start on the first screen. -->
        <UPageBody class="mt-6 space-y-6">
          <p class="text-sm text-muted">
            If you can call 911, call first. This does not replace emergency services or training.
          </p>

          <section v-for="(r, i) in topic.refs" :key="i" class="rounded-lg ring ring-default bg-default p-4 sm:p-5 space-y-3">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h2 class="text-xl font-semibold text-highlighted">
                {{ r.label }}
              </h2>
              <ULink :to="readerPath(r.library, r.path)" class="text-sm">
                {{ pages?.[i]?.source ?? 'Open the article' }}: full article
              </ULink>
            </div>
            <ReadAloud
              v-if="pages?.[i]"
              :id="`help-${topic.slug}-${i}`"
              :text="`${r.label}. ${pages[i]!.text}`"
              class="-ms-2"
            />
            <article v-if="pages?.[i]" class="text-base sm:text-lg leading-relaxed">
              <AnswerMarkdown :value="pages[i]!.text.replace(/^#+ .*\n+/, '')" />
            </article>
            <p v-else class="text-muted">
              This part could not be loaded. Open the full article.
            </p>
          </section>

          <GuidesToKeep />
        </UPageBody>
      </UContainer>
    </template>
  </UDashboardPanel>
</template>
