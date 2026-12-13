<script setup lang="ts">
import katex from 'katex'
import 'katex/dist/katex.min.css'

// A formula from an article, drawn from its LaTeX source. KaTeX escapes what it is given
// and, untrusted, refuses commands that make links or load anything.
const props = defineProps<{ latex: string, display?: boolean }>()

const html = computed(() => {
  try {
    return katex.renderToString(props.latex, { displayMode: props.display, throwOnError: false, strict: 'ignore', trust: false, maxExpand: 300 })
  } catch {
    return ''
  }
})
</script>

<template>
  <!-- eslint-disable vue/no-v-html -->
  <div v-if="html && display" class="my-4 overflow-x-auto overflow-y-hidden py-1" v-html="html" />
  <span v-else-if="html" v-html="html" />
  <code v-else>{{ latex }}</code>
</template>
