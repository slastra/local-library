<script setup lang="ts">
import type { ChatPromptQueueItem } from '@nuxt/ui'

// The follow-up box under a conversation, styled as in Nuxt UI's chat template.
const props = withDefaults(defineProps<{
  status?: 'ready' | 'submitted' | 'streaming' | 'error'
  placeholder?: string
}>(), { status: 'ready', placeholder: 'Ask a follow-up' })

const emit = defineEmits<{ submit: [], send: [], stop: [] }>()

const input = defineModel<string>({ default: '' })
// Follow-ups sent during an answer wait here when the parent binds `v-model:queue`.
const queue = defineModel<ChatPromptQueueItem[]>('queue')

const busy = computed(() => props.status === 'submitted' || props.status === 'streaming')
const shownPlaceholder = computed(() => queue.value && busy.value ? 'Queue a follow-up…' : props.placeholder)
</script>

<template>
  <UChatPrompt
    v-model="input"
    v-model:queue="queue"
    :status="status"
    :placeholder="shownPlaceholder"
    color="neutral"
    variant="subtle"
    :ui="{ base: 'px-1.5' }"
    @submit="emit('submit')"
    @send="emit('send')"
  >
    <template #footer>
      <p class="text-xs text-muted px-1.5 truncate">
        <slot name="hint" />
      </p>
      <UChatPromptSubmit
        :status="status"
        color="neutral"
        size="sm"
        class="ms-auto"
        @stop="emit('stop')"
      />
    </template>
  </UChatPrompt>
</template>
