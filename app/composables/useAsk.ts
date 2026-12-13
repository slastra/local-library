// Sending a question. The server answers at once with the conversation's id; the answer
// itself arrives over the live stream.
export function useAsk() {
  const { name, personId, token } = usePerson()
  const toast = useToast()
  const sending = ref(false)

  async function post(url: string, text: string, listed = true, about?: { library: string, path: string }): Promise<string | null> {
    if (!text.trim() || sending.value) return null
    sending.value = true
    try {
      const res = await $fetch<{ id: string }>(url, {
        method: 'POST',
        body: { text, asker: name.value || undefined, personId: personId.value || undefined, token: token.value || undefined, listed, about }
      })
      return res.id
    } catch (e) {
      const err = e as { statusMessage?: string, data?: { statusMessage?: string } }
      toast.add({ title: err.data?.statusMessage ?? err.statusMessage ?? 'That did not go through. Try again.', color: 'warning', icon: 'i-lucide-circle-alert' })
      return null
    } finally {
      sending.value = false
    }
  }

  async function ask(text: string, listed = true) {
    const id = await post('/api/chats', text, listed)
    if (id) await navigateTo(`/q/${id}`)
    return !!id
  }

  /** A question about the article the reader has open. Stays on the page; returns the new conversation's id. */
  function askAbout(text: string, about: { library: string, path: string }) {
    return post('/api/chats', text, true, about)
  }

  async function followUp(chatId: string, text: string) {
    return !!(await post(`/api/chats/${chatId}/messages`, text))
  }

  return { ask, askAbout, followUp, sending }
}
