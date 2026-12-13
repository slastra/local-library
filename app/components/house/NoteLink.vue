<script setup lang="ts">
import type { Editor } from '@tiptap/vue-3'

// Add, change or remove a link on the selected text.
const props = defineProps<{ editor: Editor }>()
const open = ref(false)
const url = ref('')
const active = computed(() => props.editor.isActive('link'))

watch(open, (o) => {
  if (o) url.value = props.editor.getAttributes('link').href ?? ''
})

function apply() {
  const href = url.value.trim()
  const chain = props.editor.chain().focus().extendMarkRange('link')
  if (href) chain.setLink({ href: /^(https?:|\/|#|mailto:)/.test(href) ? href : `https://${href}` }).run()
  else chain.unsetLink().run()
  open.value = false
}

function remove() {
  props.editor.chain().focus().extendMarkRange('link').unsetLink().run()
  open.value = false
}
</script>

<template>
  <UPopover v-model:open="open" :content="{ side: 'bottom', align: 'start' }">
    <UTooltip text="Link">
      <UButton
        icon="i-lucide-link"
        color="neutral"
        active-color="primary"
        variant="ghost"
        active-variant="soft"
        size="sm"
        aria-label="Link"
        :active="active"
      />
    </UTooltip>
    <template #content>
      <form class="flex items-center gap-1 p-1" @submit.prevent="apply">
        <UInput
          v-model="url"
          autofocus
          placeholder="Paste a link"
          variant="none"
          size="sm"
          class="w-56"
          aria-label="Link address"
        />
        <UButton
          type="submit"
          icon="i-lucide-corner-down-left"
          color="neutral"
          variant="ghost"
          size="sm"
          aria-label="Apply"
        />
        <UButton
          v-if="active"
          icon="i-lucide-trash-2"
          color="neutral"
          variant="ghost"
          size="sm"
          aria-label="Remove link"
          @click="remove"
        />
      </form>
    </template>
  </UPopover>
</template>
