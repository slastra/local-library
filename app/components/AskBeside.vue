<script setup lang="ts">
import type { ChatDetail, DisplayMessage } from '#shared/types/library'

// Ask the AI about the article that is open, without leaving it. The question carries the
// article, so "what does this mean?" needs no explaining. One conversation per article,
// remembered on this device.
const props = defineProps<{ library: string, path: string, title: string }>()
const emit = defineEmits<{ close: [] }>()

const STORE = 'library:beside'
const key = computed(() => `${props.library}/${props.path}`)

const { chat, watchChat } = useLive()
const { askAbout, followUp, sending } = useAsk()

const chatId = ref<string | null>(null)
const seed = ref<ChatDetail | null>(null)
const { shown, allSources, status, waitingText, stop, retry } = useConversation(chatId, seed, sending)
const { queue, sendNow } = useFollowUpQueue(chatId, status, followUp, stop)
const first = computed(() => shown.value[0]?.id)

function remembered(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '{}')
  } catch {
    return {}
  }
}

function remember(id: string | null) {
  const all = remembered()
  if (id) all[key.value] = id
  else Reflect.deleteProperty(all, key.value)
  // Newest last; a device keeps its last thirty.
  const kept = Object.fromEntries(Object.entries(all).slice(-30))
  try {
    localStorage.setItem(STORE, JSON.stringify(kept))
  } catch {
    // Private browsing: the conversation still works, it is just not remembered.
  }
}

async function follow(id: string): Promise<boolean> {
  try {
    seed.value = await $fetch<ChatDetail>(`/api/chats/${id}`)
  } catch {
    return false
  }
  chat.value = seed.value
  chatId.value = id
  watchChat(id)
  return true
}

async function restore() {
  chatId.value = null
  seed.value = null
  const id = remembered()[key.value]
  if (id && !(await follow(id))) remember(null)
  else if (!id) watchChat(null)
}

onMounted(restore)
watch(key, restore)
onBeforeUnmount(() => watchChat(null))

const input = ref('')
useTypingReport(input, () => chatId.value || 'new')
async function submit(text = input.value) {
  if (!text.trim()) return
  if (chatId.value) {
    if (await followUp(chatId.value, text)) input.value = ''
    return
  }
  const id = await askAbout(text, { library: props.library, path: props.path })
  if (!id) return
  input.value = ''
  remember(id)
  await follow(id)
}

function startOver() {
  remember(null)
  chatId.value = null
  seed.value = null
  watchChat(null)
}

const starters = ['Summarize this article', 'What are the most important things to know?', 'Explain this in simple words']
</script>

<template>
  <div class="flex flex-col h-full min-h-0 bg-default">
    <div class="h-(--ui-header-height) shrink-0 flex items-center gap-1 px-4 border-b border-default">
      <UIcon name="i-lucide-sparkles" class="size-5 text-primary shrink-0" />
      <p class="font-medium text-highlighted truncate flex-1 ms-1">
        Ask about this article
      </p>
      <IconButton
        v-if="chatId"
        label="Start a new conversation"
        icon="i-lucide-square-pen"
        size="sm"
        @click="startOver"
      />
      <IconButton
        v-if="chatId"
        label="Open as a full page"
        :to="`/q/${chatId}`"
        icon="i-lucide-maximize-2"
        size="sm"
      />
      <UButton
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        size="sm"
        aria-label="Close"
        @click="emit('close')"
      />
    </div>

    <div class="flex-1 min-h-0 overflow-y-auto px-4 flex flex-col">
      <div v-if="!chatId" class="py-6 space-y-4">
        <p class="text-muted">
          The AI will read <span class="text-highlighted font-medium">{{ title }}</span> and answer from it. Questions and answers are shared with the household, like any other.
        </p>
        <div class="flex flex-col items-start gap-2">
          <UButton
            v-for="s in starters"
            :key="s"
            :label="s"
            icon="i-lucide-corner-down-right"
            color="neutral"
            variant="soft"
            :disabled="sending"
            class="text-left"
            @click="submit(s)"
          />
        </div>
      </div>

      <UChatMessages
        v-else
        should-auto-scroll
        compact
        :messages="shown"
        :status="status"
        :assistant="{ ui: { actions: '[@media(hover:hover)]:opacity-100' } }"
        class="flex-1 pt-4"
      >
        <template #indicator>
          <div class="flex items-center gap-1.5">
            <ChatIndicator />
            <UChatShimmer :text="waitingText" class="text-sm" />
          </div>
        </template>
        <template #content="{ message, streaming }">
          <ChatMessageContent
            :message="(message as DisplayMessage)"
            :earlier="allSources"
            :streaming="streaming && (message as DisplayMessage).status === 'running'"
            @retry="retry"
          />
        </template>
        <template #actions="{ message }">
          <ChatMessageActions
            :message="(message as DisplayMessage)"
            :asker="message.id === first ? (seed?.chat.asker || undefined) : undefined"
            :person-id="seed?.chat.personId"
          />
        </template>
      </UChatMessages>
    </div>

    <div class="shrink-0 p-3 pt-2">
      <ChatPrompt
        v-model="input"
        v-model:queue="queue"
        :placeholder="chatId ? 'Ask a follow-up' : 'Ask about this article'"
        :status="status"
        @submit="submit()"
        @send="sendNow"
        @stop="stop"
      />
    </div>
  </div>
</template>
