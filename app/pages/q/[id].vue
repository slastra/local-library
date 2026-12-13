<script setup lang="ts">
import type { ChatDetail, DisplayMessage } from '#shared/types/library'

const route = useRoute()
const id = computed(() => String(route.params.id))
const { chat, watchChat } = useLive()
const { followUp, sending } = useAsk()

const { data, error } = await useFetch<ChatDetail>(() => `/api/chats/${id.value}`, { key: `chat-${id.value}` })
if (data.value) chat.value = data.value

onMounted(() => watchChat(id.value))
onBeforeUnmount(() => watchChat(null))

const { detail, shown, allSources, status, waitingText, stop, retry } = useConversation(id, data, sending)
const { queue, sendNow } = useFollowUpQueue(id, status, followUp, stop)

const input = ref('')
useTypingReport(input, () => id.value)
const { inChat, typingIn } = usePresence()
const here = computed(() => inChat(id.value))
const typers = computed(() => typingIn(id.value))
const typingText = computed(() => {
  const n = typers.value.map(p => p.name)
  if (!n.length) return ''
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)} are typing…` : `${n[0]} is typing…`
})
async function submit() {
  const text = input.value
  if (await followUp(id.value, text)) input.value = ''
}

const first = computed(() => detail.value?.messages[0]?.id)

useHead({ title: () => detail.value ? `${detail.value.chat.title} · Local Library` : 'Local Library' })
</script>

<template>
  <UDashboardPanel
    v-if="detail"
    id="chat"
    class="relative min-h-0"
    :ui="{ body: 'overscroll-none' }"
  >
    <template #header>
      <AppHeader :title="detail.chat.title">
        <PersonGroup :people="here" verb="in this conversation" />
        <UBadge
          v-if="!detail.chat.listed"
          label="Not saved"
          icon="i-lucide-eye-off"
          color="neutral"
          variant="subtle"
        />
      </AppHeader>
    </template>

    <template #body>
      <div class="flex flex-1">
        <UContainer class="flex-1 flex flex-col gap-4 sm:gap-6">
          <UChatMessages
            should-auto-scroll
            :messages="shown"
            :status="status"
            :assistant="{ ui: { actions: '[@media(hover:hover)]:opacity-100' } }"
            class="pt-4 sm:pt-6"
            :ui="{ footer: 'pt-4 sm:pt-6' }"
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
                :asker="message.id === first ? (detail.chat.asker || 'Someone') : undefined"
                :person-id="detail.chat.personId"
              />
            </template>

            <template #footer>
              <ChatPrompt
                v-model="input"
                v-model:queue="queue"
                :status="status"
                class="[view-transition-name:chat-prompt] rounded-b-none bg-elevated backdrop-blur-none"
                @submit="submit"
                @send="sendNow"
                @stop="stop"
              >
                <template #hint>
                  <span v-if="typingText" class="text-primary" aria-live="polite">{{ typingText }}</span>
                  <template v-else>
                    Anyone at home can add to this<span class="hidden sm:inline"> conversation</span>.
                  </template>
                </template>
              </ChatPrompt>
            </template>
          </UChatMessages>
        </UContainer>
      </div>
    </template>
  </UDashboardPanel>

  <UDashboardPanel v-else>
    <template #header>
      <AppHeader title="Conversation" />
    </template>
    <template #body>
      <UError
        :error="{
          statusCode: error?.statusCode ?? 404,
          statusMessage: error?.statusCode && error.statusCode !== 404 ? 'Could not load this conversation' : 'This conversation is not here anymore',
          message: 'It may have been a question that was not saved: those are removed after a day.'
        }"
        :clear="{ label: 'Back to the library' }"
        class="min-h-full"
      />
    </template>
  </UDashboardPanel>
</template>
