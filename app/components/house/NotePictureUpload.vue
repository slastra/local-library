<script setup lang="ts">
import type { NodeViewProps } from '@tiptap/vue-3'
import { NodeViewWrapper } from '@tiptap/vue-3'
import { NOTE_PICTURES } from './NotePicture'

// The drop zone for a picture in a note. Once uploaded, it is replaced by the picture.
const props = defineProps<NodeViewProps>()
const upload = inject(NOTE_PICTURES)

const error = ref('')
const loading = ref(false)

async function onFile(value: File | null | undefined) {
  if (!value || !upload) return
  loading.value = true
  error.value = ''
  try {
    const src = await upload(value)
    const pos = props.getPos()
    if (typeof pos !== 'number') return
    props.editor.chain().focus()
      .deleteRange({ from: pos, to: pos + 1 })
      .insertContentAt(pos, { type: 'image', attrs: { src, alt: value.name.replace(/\.[^.]+$/, '') } })
      .run()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'The picture did not upload'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <NodeViewWrapper contenteditable="false">
    <UFileUpload
      accept="image/*,.heic,.heif"
      label="Add a picture"
      :description="error || 'A photo or picture from this device'"
      :preview="false"
      :disabled="loading"
      class="min-h-40"
      :ui="{ description: error ? 'text-error' : '' }"
      @update:model-value="onFile"
    >
      <template #leading>
        <UAvatar
          :icon="error ? 'i-lucide-circle-alert' : loading ? 'i-lucide-loader-circle' : 'i-lucide-image'"
          size="xl"
          :ui="{ icon: [loading && 'animate-spin', error && 'text-error'] }"
        />
      </template>
    </UFileUpload>
  </NodeViewWrapper>
</template>
