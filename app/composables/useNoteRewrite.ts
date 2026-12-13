import type { MappablePosition } from '@tiptap/core'
import type { Editor } from '@tiptap/vue-3'
import type { RewriteMode } from '#shared/utils/rewrite'
import { REWRITE_MAX_CHARS } from '#shared/utils/rewrite'

// The editor's "Improve" menu: send the selected text to the library's model, then put its
// reply where the selection was. The place is tracked through edits made while waiting.
// Adapted from the Nuxt UI editor template (MIT), without its suggestions as you type: the
// library has one model, shared with everyone's questions.

export function useNoteRewrite() {
  const toast = useToast()
  const busy = ref<RewriteMode | null>(null)
  let target: { from: MappablePosition, to: MappablePosition } | null = null

  function track(editor: Editor, from: number, to: number) {
    target = { from: editor.utils.createMappablePosition(from), to: editor.utils.createMappablePosition(to) }
  }

  const followed = new WeakSet<Editor>()
  function follow(editor: Editor) {
    if (followed.has(editor)) return
    followed.add(editor)
    editor.on('transaction', ({ transaction }) => {
      if (!target) return
      track(
        editor,
        editor.utils.getUpdatedPosition(target.from, transaction).position.position,
        editor.utils.getUpdatedPosition(target.to, transaction).position.position
      )
    })
  }

  /** The text block holding the whole range, if there is one. */
  function textblockOf(editor: Editor, from: number, to: number) {
    const $from = editor.state.doc.resolve(from)
    return $from.parent.isTextblock && $from.sameParent(editor.state.doc.resolve(to)) ? $from.parent : undefined
  }

  /** The selection as markdown. Inside one block, only its words, so list or quote marks are not sent twice. */
  function selectionMarkdown(editor: Editor): string {
    const { $from, $to, from, to } = editor.state.selection
    const block = textblockOf(editor, from, to)
    if (!editor.markdown) return editor.state.doc.textBetween(from, to, '\n')
    if (block?.type.spec.code) return editor.state.doc.textBetween(from, to)
    if (block) {
      const content = block.cut($from.parentOffset, $to.parentOffset).content.toJSON()
      return editor.markdown.serialize({ type: 'doc', content: [{ type: 'paragraph', content }] })
    }
    return editor.markdown.serialize(editor.state.doc.cut(from, to).toJSON())
  }

  /** The reply as content. Inside one block, only inline content, so the block keeps its kind. */
  function replyContent(editor: Editor, from: number, to: number, text: string) {
    const block = textblockOf(editor, from, to)
    if (block?.type.spec.code) return [{ type: 'text', text }]
    const blocks = editor.markdown?.parse(text).content
    if (!blocks) return text
    if (block && blocks.length === 1 && blocks[0]?.type === 'paragraph') return blocks[0].content ?? []
    return blocks
  }

  async function run(editor: Editor, mode: RewriteMode) {
    const { from, to, empty } = editor.state.selection
    if (busy.value || empty) return
    const text = selectionMarkdown(editor)
    if (text.length > REWRITE_MAX_CHARS) {
      toast.add({ title: 'Select less text', description: `Up to ${REWRITE_MAX_CHARS.toLocaleString('en-US')} characters at a time.`, color: 'warning', icon: 'i-lucide-circle-alert' })
      return
    }
    follow(editor)
    track(editor, from, to)
    busy.value = mode
    try {
      const { text: reply } = await $fetch<{ text: string }>('/api/house/rewrite', { method: 'POST', body: { mode, text } })
      if (reply && target) {
        const range = { from: target.from.position, to: target.to.position }
        editor.chain().focus().insertContentAt(range, replyContent(editor, range.from, range.to, reply)).run()
      }
    } catch (e) {
      const err = e as { data?: { statusMessage?: string } }
      toast.add({ title: err.data?.statusMessage ?? 'The AI could not do that just now', color: 'warning', icon: 'i-lucide-circle-alert' })
    } finally {
      busy.value = null
      target = null
    }
  }

  function handler(mode: RewriteMode) {
    return {
      canExecute: (editor: Editor) => !editor.state.selection.empty && !busy.value,
      execute: (editor: Editor) => {
        void run(editor, mode)
        return editor.chain()
      },
      isActive: () => busy.value === mode,
      isDisabled: (editor: Editor) => editor.state.selection.empty || !!busy.value
    }
  }

  const handlers = {
    aiFix: handler('fix'),
    aiSimplify: handler('simplify'),
    aiShorter: handler('shorter'),
    aiLonger: handler('longer'),
    aiSummarize: handler('summarize')
  }

  return { handlers, busy }
}
