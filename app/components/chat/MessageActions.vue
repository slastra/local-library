<script setup lang="ts">
import { useClipboard } from '@vueuse/core'
import type { DisplayMessage } from '#shared/types/library'
import { answerText } from '#shared/utils/display'

// The row under a message, as in Nuxt UI's chat template: copy and read aloud under an
// answer, who asked and when under a question.
const props = defineProps<{
  message: DisplayMessage
  /** Shown with the question that opened the conversation. */
  asker?: string
  /** The asker's place on the household list, for their color. */
  personId?: string
}>()
const { colorOf } = usePerson()

const text = computed(() => answerText(props.message.parts))
const settled = computed(() => props.message.status === 'done' || props.message.status === 'stopped')

// The library is served over plain http, where the modern clipboard is not offered:
// `legacy` falls back to the older copy command.
const { copy, copied, isSupported } = useClipboard({ legacy: true, copiedDuring: 2000 })

const date = computed(() => {
  const d = new Date(props.message.createdAt)
  return {
    time: d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
    full: d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }),
    iso: d.toISOString()
  }
})
</script>

<template>
  <template v-if="message.role === 'assistant' && settled && text">
    <UTooltip v-if="isSupported" :text="copied ? 'Copied' : 'Copy answer'">
      <UButton
        size="sm"
        :color="copied ? 'primary' : 'neutral'"
        variant="ghost"
        :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
        aria-label="Copy answer"
        @click="copy(text)"
      />
    </UTooltip>
    <ReadAloud :id="message.id" :text="text" compact />
  </template>

  <template v-else-if="message.role === 'user'">
    <span v-if="asker" class="inline-flex items-center gap-1.5 text-xs text-muted">
      <PersonAvatar
        v-if="asker !== 'Someone'"
        :name="asker"
        :color="colorOf(personId)"
        size="3xs"
      />
      {{ asker }} ·
    </span>
    <ClientOnly>
      <UTooltip :text="date.full">
        <time :datetime="date.iso" class="text-xs text-muted">{{ date.time }}</time>
      </UTooltip>
    </ClientOnly>
  </template>
</template>
