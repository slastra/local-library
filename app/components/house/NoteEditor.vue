<script setup lang="ts">
import type { DropdownMenuItem, EditorCustomHandlers, EditorMentionMenuItem, EditorSuggestionMenuItem, EditorToolbarItem } from '@nuxt/ui'
import type { Editor } from '@tiptap/vue-3'
import type { BubbleMenuPluginProps } from '@tiptap/extension-bubble-menu'
import type { Editor as CoreEditor } from '@tiptap/core'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { TableKit } from '@tiptap/extension-table'
import { CellSelection } from '@tiptap/pm/tables'
import { mapEditorItems } from '@nuxt/ui/utils/editor'
import { NotePicture } from './NotePicture'

// The House shelf's note editor: Nuxt UI's editor, saving markdown. Type / for blocks, @ for
// someone in the household, select text for formatting and the AI's rewrites. Built after
// the Nuxt UI editor template (MIT).
const model = defineModel<string>({ required: true })
defineProps<{ placeholder?: string, toolbarTo?: string }>()
/** The note as the editor writes it, once loaded: it tidies spacing, so this is what saved looks like. */
const emit = defineEmits<{ ready: [markdown: string] }>()
function onCreate({ editor }: { editor: CoreEditor }) {
  emit('ready', editor.getMarkdown())
}

const { handlers: aiHandlers, busy } = useNoteRewrite()

const blank = { canExecute: () => true, isActive: () => false, isDisabled: undefined }
const handlers = {
  picture: {
    ...blank,
    canExecute: (editor: Editor) => editor.can().insertContent({ type: 'notePicture' }),
    execute: (editor: Editor) => editor.chain().focus().insertContent({ type: 'notePicture' }),
    isActive: (editor: Editor) => editor.isActive('notePicture')
  },
  table: {
    ...blank,
    canExecute: (editor: Editor) => editor.can().insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
    execute: (editor: Editor) => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
    isActive: (editor: Editor) => editor.isActive('table')
  },
  ...aiHandlers
} satisfies EditorCustomHandlers
type H = typeof handlers

const extensions = [NotePicture, TableKit, TaskList, TaskItem.configure({ nested: true })]

// Blocks, for "Turn into" and the / menu.
const blocks = [
  { kind: 'paragraph', label: 'Text', icon: 'i-lucide-type' },
  { kind: 'heading', level: 1, label: 'Heading 1', icon: 'i-lucide-heading-1' },
  { kind: 'heading', level: 2, label: 'Heading 2', icon: 'i-lucide-heading-2' },
  { kind: 'heading', level: 3, label: 'Heading 3', icon: 'i-lucide-heading-3' },
  { kind: 'bulletList', label: 'Bullet list', icon: 'i-lucide-list' },
  { kind: 'orderedList', label: 'Numbered list', icon: 'i-lucide-list-ordered' },
  { kind: 'taskList', label: 'Checklist', icon: 'i-lucide-list-checks' },
  { kind: 'blockquote', label: 'Quote', icon: 'i-lucide-text-quote' },
  { kind: 'codeBlock', label: 'Code', icon: 'i-lucide-square-code' }
] as const

const toolbar: EditorToolbarItem<H>[][] = [[
  { kind: 'undo', icon: 'i-lucide-undo-2', tooltip: { text: 'Undo' } },
  { kind: 'redo', icon: 'i-lucide-redo-2', tooltip: { text: 'Redo' } }
], [{
  label: 'Text',
  trailingIcon: 'i-lucide-chevron-down',
  activeColor: 'neutral',
  activeVariant: 'ghost',
  tooltip: { text: 'Turn into' },
  content: { align: 'start' },
  items: [...blocks]
}], [
  { kind: 'mark', mark: 'bold', icon: 'i-lucide-bold', tooltip: { text: 'Bold' } },
  { kind: 'mark', mark: 'italic', icon: 'i-lucide-italic', tooltip: { text: 'Italic' } },
  { kind: 'mark', mark: 'strike', icon: 'i-lucide-strikethrough', tooltip: { text: 'Strikethrough' } },
  { slot: 'link' as const }
], [
  { kind: 'bulletList', icon: 'i-lucide-list', tooltip: { text: 'Bullet list' } },
  { kind: 'orderedList', icon: 'i-lucide-list-ordered', tooltip: { text: 'Numbered list' } },
  { kind: 'taskList', icon: 'i-lucide-list-checks', tooltip: { text: 'Checklist' } }
], [
  { kind: 'picture', icon: 'i-lucide-image', tooltip: { text: 'Add a picture' } },
  { kind: 'table', icon: 'i-lucide-table', tooltip: { text: 'Add a table' } }
]]

const bubble = computed<EditorToolbarItem<H>[][]>(() => [[{
  icon: 'i-lucide-sparkles',
  label: busy.value ? 'Working…' : 'Improve',
  loading: !!busy.value,
  activeColor: 'neutral',
  activeVariant: 'ghost',
  content: { align: 'start' },
  items: [
    { kind: 'aiFix', label: 'Fix spelling and grammar', icon: 'i-lucide-spell-check' },
    { kind: 'aiSimplify', label: 'Simpler words', icon: 'i-lucide-lightbulb' },
    { kind: 'aiShorter', label: 'Shorter', icon: 'i-lucide-fold-vertical' },
    { kind: 'aiLonger', label: 'Longer', icon: 'i-lucide-unfold-vertical' },
    { kind: 'aiSummarize', label: 'Summarize', icon: 'i-lucide-list' }
  ]
}], [
  { kind: 'mark', mark: 'bold', icon: 'i-lucide-bold', tooltip: { text: 'Bold' } },
  { kind: 'mark', mark: 'italic', icon: 'i-lucide-italic', tooltip: { text: 'Italic' } },
  { kind: 'mark', mark: 'strike', icon: 'i-lucide-strikethrough', tooltip: { text: 'Strikethrough' } },
  { kind: 'mark', mark: 'code', icon: 'i-lucide-code', tooltip: { text: 'Code' } },
  { slot: 'link' as const }
]])

// When each floating toolbar shows: text, a picture, or table cells.
type ShouldShow = NonNullable<BubbleMenuPluginProps['shouldShow']>
const showForText: ShouldShow = ({ editor, view, state }) =>
  !editor.isActive('image') && !editor.isActive('notePicture') && !(state.selection instanceof CellSelection) && view.hasFocus() && !state.selection.empty
const showForPicture: ShouldShow = ({ editor, view }) => editor.isActive('image') && view.hasFocus()
const showForTable: ShouldShow = ({ state, view }) => state.selection instanceof CellSelection && view.hasFocus()

function pictureItems(editor: Editor): EditorToolbarItem<H>[][] {
  return [[{
    icon: 'i-lucide-trash-2',
    tooltip: { text: 'Remove picture' },
    onClick: () => {
      const { from } = editor.state.selection
      const node = editor.state.doc.nodeAt(from)
      if (node?.type.name === 'image') editor.chain().focus().deleteRange({ from, to: from + node.nodeSize }).run()
    }
  }]]
}

function tableItems(editor: Editor): EditorToolbarItem<H>[][] {
  const act = (fn: () => void) => () => fn()
  return [[
    { icon: 'i-lucide-between-vertical-start', tooltip: { text: 'Row above' }, onClick: act(() => editor.chain().focus().addRowBefore().run()) },
    { icon: 'i-lucide-between-vertical-end', tooltip: { text: 'Row below' }, onClick: act(() => editor.chain().focus().addRowAfter().run()) },
    { icon: 'i-lucide-between-horizontal-start', tooltip: { text: 'Column before' }, onClick: act(() => editor.chain().focus().addColumnBefore().run()) },
    { icon: 'i-lucide-between-horizontal-end', tooltip: { text: 'Column after' }, onClick: act(() => editor.chain().focus().addColumnAfter().run()) }
  ], [
    { icon: 'i-lucide-rows-3', tooltip: { text: 'Delete row' }, onClick: act(() => editor.chain().focus().deleteRow().run()) },
    { icon: 'i-lucide-columns-3', tooltip: { text: 'Delete column' }, onClick: act(() => editor.chain().focus().deleteColumn().run()) },
    { icon: 'i-lucide-trash-2', tooltip: { text: 'Delete table' }, onClick: act(() => editor.chain().focus().deleteTable().run()) }
  ]]
}

const slash: EditorSuggestionMenuItem<H>[][] = [
  [{ type: 'label', label: 'Blocks' }, ...blocks],
  [
    { type: 'label', label: 'Add' },
    { kind: 'mention', label: 'Someone in the house', icon: 'i-lucide-at-sign' },
    { kind: 'picture', label: 'Picture', icon: 'i-lucide-image' },
    { kind: 'table', label: 'Table', icon: 'i-lucide-table' },
    { kind: 'horizontalRule', label: 'Divider', icon: 'i-lucide-separator-horizontal' }
  ]
]

// @ lists the household, in their colors.
const { people } = usePerson()
const mentions = computed<EditorMentionMenuItem[]>(() => people.value.map(p => ({
  label: p.name,
  avatar: personAvatar(p.name, p.color)
})))

// The block handle: drag to move, or a menu to change, copy or delete the block.
const handlePos = ref<number>()
function handleItems(editor: Editor): DropdownMenuItem[][] {
  const pos = handlePos.value
  return [[
    { label: 'Turn into', icon: 'i-lucide-repeat-2', children: blocks.map(b => ({ ...b })) }
  ], [
    { kind: 'duplicate', pos, label: 'Duplicate', icon: 'i-lucide-copy' },
    { kind: 'delete', pos, label: 'Delete', icon: 'i-lucide-trash-2' }
  ]].map(group => mapEditorItems(editor, group, handlers)) as DropdownMenuItem[][]
}
</script>

<template>
  <UEditor
    v-slot="{ editor, handlers: all }"
    v-model="model"
    content-type="markdown"
    :extensions="extensions"
    :handlers="handlers"
    :placeholder="placeholder ?? 'Write, or type / for headings, lists, pictures and tables'"
    :ui="{ root: 'flex flex-col', base: 'px-0 sm:px-0 py-8 min-h-96', content: 'max-w-none' }"
    @create="onCreate"
  >
    <!-- The fixed toolbar shows in the page's toolbar bar; it stays inside the editor, which gives it the handlers. -->
    <Teleport :to="toolbarTo" defer :disabled="!toolbarTo">
      <UEditorToolbar :editor="editor" :items="toolbar">
        <template #link>
          <HouseNoteLink :editor="editor" />
        </template>
      </UEditorToolbar>
    </Teleport>

    <UEditorToolbar
      :editor="editor"
      :items="bubble"
      layout="bubble"
      :should-show="showForText"
    >
      <template #link>
        <HouseNoteLink :editor="editor" />
      </template>
    </UEditorToolbar>

    <UEditorToolbar
      :editor="editor"
      :items="pictureItems(editor)"
      layout="bubble"
      :should-show="showForPicture"
    />

    <UEditorToolbar
      :editor="editor"
      :items="tableItems(editor)"
      layout="bubble"
      :should-show="showForTable"
    />

    <UEditorMentionMenu :editor="editor" :items="mentions" />
    <UEditorSuggestionMenu :editor="editor" :items="slash" />

    <UEditorDragHandle v-slot="{ ui, onClick }" :editor="editor" @node-change="handlePos = $event?.pos">
      <UButton
        icon="i-lucide-plus"
        color="neutral"
        variant="ghost"
        size="sm"
        aria-label="Add a block"
        :class="ui.handle()"
        @click="(e: MouseEvent) => {
          e.stopPropagation()
          const node = onClick()
          all.suggestion?.execute(editor, { pos: node?.pos }).run()
        }"
      />
      <UDropdownMenu
        v-slot="{ open }"
        :modal="false"
        :items="handleItems(editor)"
        :content="{ side: 'left' }"
        :ui="{ content: 'w-44' }"
        @update:open="editor.chain().setMeta('lockDragHandle', $event).run()"
      >
        <UButton
          icon="i-lucide-grip-vertical"
          color="neutral"
          variant="ghost"
          active-variant="soft"
          size="sm"
          aria-label="Block menu"
          :active="open"
          :class="ui.handle()"
        />
      </UDropdownMenu>
    </UEditorDragHandle>
  </UEditor>
</template>
