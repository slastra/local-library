import type { ChatDetail, DisplayMessage } from '#shared/types/library'

// One conversation as the live stream reports it: what to show, whether an answer is on
// its way, and the stop and retry buttons. Used by the conversation page and by the ask
// panel beside an article.
export function useConversation(
  id: Ref<string | null>,
  /** What the page loaded before the stream connected. */
  seed: Ref<ChatDetail | null | undefined> = ref(null),
  /** True while a question is being sent. */
  sending: Ref<boolean> = ref(false)
) {
  const { chat, queue, model } = useLive()
  const { token } = usePerson()
  const toast = useToast()

  const detail = computed(() => {
    if (!id.value) return null
    if (chat.value?.chat.id === id.value) return chat.value
    return seed.value?.chat.id === id.value ? seed.value : null
  })
  const messages = computed<DisplayMessage[]>(() => detail.value?.messages ?? [])
  const last = computed(() => messages.value.at(-1))
  const pending = computed(() => last.value?.role === 'assistant' && (last.value.status === 'queued' || last.value.status === 'running') ? last.value : null)

  // Nuxt UI draws its own "working" row while the answer has nothing to show yet.
  // It also skips any message with no parts, which would hide an answer that failed before
  // it wrote anything, along with its "Try again" button. Those get an empty step to hold
  // their place.
  const shown = computed(() => messages.value
    .filter(m => !(m === pending.value && !m.parts.length))
    .map(m => m.parts.length ? m : { ...m, parts: [{ type: 'step-start' }] } as DisplayMessage))
  const allSources = computed(() => messages.value.flatMap(m => m.sources ?? []))
  const status = computed(() => {
    if (sending.value) return 'submitted' as const
    if (!pending.value) return 'ready' as const
    return pending.value.parts.length ? 'streaming' as const : 'submitted' as const
  })

  const waitingText = computed(() => {
    const p = pending.value
    if (p?.status === 'queued') {
      const ahead = queue.value.waiting.indexOf(p.id) + (queue.value.running ? 1 : 0)
      if (ahead > 0) return ahead === 1 ? 'Waiting: one question ahead of this one' : `Waiting: ${ahead} questions ahead of this one`
      return 'Starting'
    }
    if (model.value === 'waking') return 'Waking up the librarian (about 15 seconds)'
    return 'Thinking'
  })

  async function stop() {
    if (!pending.value) return
    try {
      await $fetch(`/api/messages/${pending.value.id}/stop`, { method: 'POST', body: { token: token.value } })
    } catch {
      toast.add({ title: 'Only the person who asked can stop this answer.', color: 'neutral' })
    }
  }

  async function retry(messageId: string) {
    try {
      await $fetch(`/api/messages/${messageId}/retry`, { method: 'POST', body: { token: token.value } })
    } catch (e) {
      toast.add({ title: (e as { data?: { statusMessage?: string } }).data?.statusMessage ?? 'Could not try again.', color: 'warning' })
    }
  }

  return { detail, messages, shown, pending, allSources, status, waitingText, stop, retry }
}
