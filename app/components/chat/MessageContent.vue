<script setup lang="ts">
import { isReasoningUIPart, isTextUIPart } from 'ai'
import { isPartStreaming } from '@nuxt/ui/utils/ai'
import type { DisplayMessage, SourceRef } from '#shared/types/library'
import { ABOUT_PART, aboutOf, libraryToolName, linkifyCitations, readerPath, shortTitle } from '#shared/utils/display'

const props = defineProps<{
  message: DisplayMessage
  streaming: boolean
  /** Sources read earlier in the conversation, so a follow-up can cite them too. */
  earlier?: SourceRef[]
}>()
const about = computed(() => aboutOf(props.message.parts))
const citable = computed(() => [...props.message.sources, ...(props.earlier ?? [])])
const emit = defineEmits<{ retry: [id: string] }>()

// Once an answer is finished, the research that led to it (thinking, searches, articles
// read) folds into one line above the answer, so a phone shows the answer first.
const steps = computed(() => {
  const parts = props.message.parts
  let lastText = -1
  parts.forEach((p, i) => {
    if (isTextUIPart(p)) lastText = i
  })
  return parts.flatMap((p, i) => i < lastText && (isReasoningUIPart(p) || libraryToolName(p)) ? [i] : [])
})
const folded = computed(() => props.message.role === 'assistant' && !props.streaming
  && props.message.status !== 'running' && steps.value.length > 1)
const foldSummary = computed(() => {
  const searches = steps.value.filter((i) => {
    const name = libraryToolName(props.message.parts[i]!)
    return name === 'search' || name === 'find_title'
  }).length
  const reads = props.message.sources.length
  return [searches && `${searches} ${searches === 1 ? 'search' : 'searches'}`, reads && `${reads} ${reads === 1 ? 'article' : 'articles'}`]
    .filter(Boolean).join(', ')
})
</script>

<template>
  <template v-for="(part, index) in message.parts" :key="`${message.id}-${index}`">
    <template v-if="folded && steps.includes(index)">
      <UChatTool
        v-if="index === steps[0]"
        text="Researched the library"
        :suffix="foldSummary"
        icon="i-lucide-library"
        chevron="leading"
      >
        <div class="ps-2 mt-1 space-y-1 border-s border-default">
          <ChatStep
            v-for="i in steps"
            :key="`${message.id}-step-${i}`"
            :part="message.parts[i]!"
            :role="message.role"
            :streaming="false"
          />
        </div>
      </UChatTool>
    </template>

    <ChatStep
      v-else-if="isReasoningUIPart(part) || libraryToolName(part)"
      :part="part"
      :role="message.role"
      :streaming="streaming"
    />

    <template v-else-if="isTextUIPart(part)">
      <AnswerMarkdown
        v-if="message.role === 'assistant'"
        :value="linkifyCitations(part.text, citable)"
        :streaming="isPartStreaming(part, streaming)"
      />
      <p v-else class="whitespace-pre-wrap">
        {{ part.text }}
      </p>
    </template>

    <!-- A question asked beside an article says which one. -->
    <p v-else-if="part.type === ABOUT_PART && about" class="text-xs text-muted mb-1">
      About
      <ULink :to="readerPath(about.library, about.path)" class="font-medium text-default hover:text-primary">
        {{ about.title }}
      </ULink>
      <span class="text-dimmed"> · {{ about.source }}</span>
    </p>
  </template>

  <template v-if="message.role === 'assistant'">
    <div v-if="message.sources.length && message.status !== 'running'" class="mt-4 flex flex-wrap items-center gap-1.5">
      <span class="text-xs text-muted me-1">Sources it read</span>
      <UButton
        v-for="s in message.sources"
        :key="`${s.library}/${s.path}`"
        :to="readerPath(s.library, s.path)"
        :label="shortTitle(s.title)"
        icon="i-lucide-book-open-text"
        trailing-icon="i-lucide-arrow-up-right"
        size="xs"
        color="neutral"
        variant="outline"
        class="max-w-full"
        :ui="{ label: 'truncate' }"
      >
        <template #trailing>
          <span class="text-dimmed shrink-0">{{ s.source }}</span>
        </template>
      </UButton>
    </div>

    <UAlert
      v-if="message.status === 'error'"
      color="warning"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="No answer this time"
      :description="message.error ?? 'Something went wrong.'"
      :actions="[{ label: 'Try again', icon: 'i-lucide-rotate-cw', color: 'neutral', variant: 'outline', onClick: () => emit('retry', message.id) }]"
      class="mt-3"
    />
    <UAlert
      v-else-if="message.status === 'stopped'"
      color="neutral"
      variant="subtle"
      icon="i-lucide-square"
      title="Stopped before it finished"
      :actions="[{ label: 'Try again', icon: 'i-lucide-rotate-cw', color: 'neutral', variant: 'outline', onClick: () => emit('retry', message.id) }]"
      class="mt-3"
    />
  </template>
</template>
