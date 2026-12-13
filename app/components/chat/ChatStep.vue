<script setup lang="ts">
import { isReasoningUIPart } from 'ai'
import { isPartStreaming } from '@nuxt/ui/utils/ai'
import type { DisplayMessage, ToolSummary } from '#shared/types/library'
import { libraryToolName, readerPath, shortTitle } from '#shared/utils/display'

// One research step of an answer: the model's thinking, or a call to the library.
const props = defineProps<{
  part: DisplayMessage['parts'][number]
  role: DisplayMessage['role']
  streaming: boolean
}>()

interface ToolView {
  name: string
  done: boolean
  failed: boolean
  input: Record<string, unknown>
  summary: ToolSummary | null
}

function tool(part: DisplayMessage['parts'][number]): ToolView | null {
  const name = libraryToolName(part)
  if (!name) return null
  const p = part as unknown as { state: string, input?: Record<string, unknown>, output?: ToolSummary }
  const done = p.state === 'output-available'
  return { name, done, failed: p.state === 'output-error', input: p.input ?? {}, summary: done ? p.output ?? null : null }
}

function searchHits(t: ToolView) {
  return t.summary?.kind === 'search' ? t.summary.hits : []
}

function readOf(t: ToolView) {
  return t.summary?.kind === 'read' ? t.summary : null
}

function toolText(t: ToolView): string {
  const busy = !t.done && !t.failed && props.streaming
  switch (t.name) {
    case 'search': return busy ? 'Searching the library' : 'Searched the library'
    case 'read_article': return busy ? 'Reading' : 'Read'
    case 'find_title': return busy ? 'Looking up a title' : 'Looked up a title'
    case 'list_libraries': return busy ? 'Checking what the library holds' : 'Checked what the library holds'
    default: return busy ? 'Working' : 'Done'
  }
}

function toolSuffix(t: ToolView): string {
  if (t.name === 'search') return String(t.input.query ?? '')
  if (t.name === 'find_title') return String(t.input.title ?? '')
  if (t.name === 'read_article') {
    const s = t.summary?.kind === 'read' ? t.summary : null
    const title = s?.title ?? String(t.input.path ?? '').replace(/_/g, ' ')
    const section = s?.section ?? (t.input.section ? `section ${t.input.section}` : '')
    return section ? `${title}, ${section}` : title
  }
  return ''
}

function toolIcon(t: ToolView): string {
  if (t.name === 'search') return 'i-lucide-search'
  if (t.name === 'read_article') return 'i-lucide-book-open-text'
  return 'i-lucide-library'
}
</script>

<template>
  <UChatReasoning
    v-if="isReasoningUIPart(part) && role === 'assistant'"
    :text="part.text"
    :streaming="isPartStreaming(part, streaming)"
    chevron="leading"
  >
    <AnswerMarkdown :value="part.text" :streaming="isPartStreaming(part, streaming)" />
  </UChatReasoning>

  <template v-else-if="tool(part)">
    <UChatTool
      :text="toolText(tool(part)!)"
      :suffix="toolSuffix(tool(part)!)"
      :icon="toolIcon(tool(part)!)"
      :streaming="streaming && !tool(part)!.done && !tool(part)!.failed"
      :error="tool(part)!.failed"
      chevron="leading"
    >
      <div v-if="tool(part)!.summary?.kind === 'search'" class="p-1 border border-default rounded-md max-h-40 overflow-y-auto">
        <NuxtLink
          v-for="hit in searchHits(tool(part)!)"
          :key="`${hit.library}/${hit.path}`"
          :to="readerPath(hit.library, hit.path)"
          class="flex items-center gap-2 px-2 py-1 text-sm text-muted hover:text-default hover:bg-elevated/50 transition-colors min-w-0 rounded-md"
        >
          <UIcon name="i-lucide-file-text" class="size-4 shrink-0" />
          <span class="truncate">{{ shortTitle(hit.title) }}</span>
          <span class="text-xs text-dimmed ms-auto shrink-0">{{ hit.source }}</span>
        </NuxtLink>
        <p v-if="!searchHits(tool(part)!).length" class="px-2 py-1 text-sm text-muted">
          Nothing found for these words.
        </p>
      </div>
      <div v-else-if="readOf(tool(part)!)" class="p-1 border border-default rounded-md">
        <NuxtLink
          :to="readerPath(readOf(tool(part)!)!.library, readOf(tool(part)!)!.path)"
          class="flex items-center gap-2 px-2 py-1 text-sm text-muted hover:text-default hover:bg-elevated/50 transition-colors min-w-0 rounded-md"
        >
          <UIcon name="i-lucide-book-open-text" class="size-4 shrink-0" />
          <span class="truncate">Open this article</span>
          <span class="text-xs text-dimmed ms-auto shrink-0">{{ readOf(tool(part)!)!.source }}</span>
        </NuxtLink>
      </div>
      <p v-else-if="tool(part)!.failed" class="text-sm text-muted py-1">
        The library could not do this step.
      </p>
    </UChatTool>
  </template>
</template>
