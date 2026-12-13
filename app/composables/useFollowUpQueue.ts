import { watchDebounced } from '@vueuse/core'
import type { ChatPromptQueueItem } from '@nuxt/ui'

// Follow-ups typed while an answer is still being written wait in a queue (Nuxt UI's prompt
// collects them) and go out one at a time as each answer finishes.
export function useFollowUpQueue(
  id: Ref<string | null>,
  status: Ref<'ready' | 'submitted' | 'streaming' | 'error'>,
  followUp: (chatId: string, text: string) => Promise<boolean>,
  stop: () => Promise<void>
) {
  const queue = ref<ChatPromptQueueItem[]>([])

  // Debounced: between a follow-up being accepted and its answer showing up on the live
  // stream the conversation looks ready for a moment.
  watchDebounced(status, async (now) => {
    const next = queue.value[0]
    if (now !== 'ready' || !next || !id.value) return
    if (await followUp(id.value, next.text)) queue.value = queue.value.slice(1)
  }, { debounce: 600 })

  watch(id, () => queue.value = [])

  /** "Send now" on a queued item: the prompt has moved it to the front; end the current answer. */
  function sendNow() {
    void stop()
  }

  return { queue, sendNow }
}
