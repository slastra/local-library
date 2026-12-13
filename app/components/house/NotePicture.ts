import { Node, mergeAttributes } from '@tiptap/core'
import type { NodeViewRenderer } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import NotePictureUpload from './NotePictureUpload.vue'

// A place in a note waiting for a picture: it shows a drop zone, and becomes the picture once
// it is uploaded. It is never saved: markdown has no way to write it, and none is needed.
export const NotePicture = Node.create({
  name: 'notePicture',
  group: 'block',
  atom: true,
  draggable: true,
  parseHTML() {
    return [{ tag: 'div[data-type="note-picture"]' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'note-picture' })]
  },
  renderMarkdown() {
    return ''
  },
  addNodeView(): NodeViewRenderer {
    return VueNodeViewRenderer(NotePictureUpload)
  }
})

/** How the editor's pictures are uploaded: given by the page that knows the note. */
export const NOTE_PICTURES = Symbol('note-pictures') as InjectionKey<(file: File) => Promise<string>>
