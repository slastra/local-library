<script setup lang="ts">
const props = defineProps<{ initial?: string, autofocus?: boolean }>()

const input = ref(props.initial ?? '')
const listed = ref(true)
const { ask, sending } = useAsk()
useTypingReport(input, () => 'new')
const { model } = useLive()
const { me, ready } = usePerson()

const off = computed(() => model.value === 'down')

// Who can see the question: shared on the questions list, or private (link only, deleted
// after a day). A select like the chat template's mode picker, icon only on a phone.
const visibility = [
  { label: 'Shared', value: 'shared', icon: 'i-lucide-users', description: 'Everyone at home can read it' },
  { label: 'Private', value: 'private', icon: 'i-lucide-eye-off', description: 'Kept off the list, deleted after a day' }
]
const seen = computed({
  get: () => listed.value ? 'shared' : 'private',
  set: (v: string) => { listed.value = v === 'shared' }
})
const seenItem = computed(() => visibility.find(v => v.value === seen.value)!)

// Starting points, as in the chat template. A tap fills the box rather than asking at once:
// questions are shared, and an answer takes the one GPU a minute.
const starters = [
  { label: 'How do I make water safe to drink?', icon: 'i-lucide-droplets' },
  { label: 'How do I treat a burn?', icon: 'i-lucide-flame' },
  { label: 'What vegetables grow fastest from seed?', icon: 'i-lucide-sprout' },
  { label: 'How do I fix a flat bicycle tire?', icon: 'i-lucide-wrench' }
]
const prompt = useTemplateRef<{ textareaRef?: HTMLTextAreaElement }>('prompt')
function start(text: string) {
  input.value = text
  nextTick(() => prompt.value?.textareaRef?.focus())
}

async function submit() {
  const text = input.value
  if (await ask(text, listed.value)) input.value = ''
}

function search() {
  if (input.value.trim()) navigateTo({ path: '/search', query: { q: input.value.trim() } })
}
</script>

<template>
  <div class="space-y-2">
    <UChatPrompt
      ref="prompt"
      v-model="input"
      placeholder="What do you need to know?"
      :autofocus="autofocus"
      :rows="2"
      :status="sending ? 'submitted' : 'ready'"
      color="neutral"
      variant="subtle"
      class="p-0 gap-0 [view-transition-name:chat-prompt]"
      :ui="{ base: 'p-3 text-base', footer: 'px-2 py-2 border-t border-default' }"
      @submit="submit"
    >
      <template #footer>
        <div class="flex items-center gap-1 min-w-0">
          <!-- Who is asking is set in the sidebar's menu. This is only the nudge for a device
               that has not picked a name: on a phone the sidebar is closed. -->
          <WhoAmI v-if="ready && !me" compact />
          <USelect
            v-model="seen"
            :items="visibility"
            :icon="seenItem.icon"
            color="neutral"
            variant="ghost"
            size="sm"
            :content="{ align: 'start' }"
            :ui="{ content: 'min-w-64' }"
            aria-label="Who can see this question"
          >
            <span class="hidden sm:inline">{{ seenItem.label }}</span>
          </USelect>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <UButton
            icon="i-lucide-search"
            color="neutral"
            variant="ghost"
            size="sm"
            :disabled="!input.trim()"
            aria-label="Search the library"
            @click="search"
          >
            <span class="hidden sm:inline">Search</span>
          </UButton>
          <UButton
            type="submit"
            label="Ask"
            icon="i-lucide-sparkles"
            size="sm"
            :loading="sending"
            :disabled="!input.trim() || off"
          />
        </div>
      </template>
    </UChatPrompt>
    <div v-if="!off" class="flex flex-wrap gap-2 pt-1">
      <UButton
        v-for="(s, i) in starters"
        :key="s.label"
        :icon="s.icon"
        :label="s.label"
        size="sm"
        color="neutral"
        variant="outline"
        :class="{ 'hidden sm:inline-flex': i > 1 }"
        @click="start(s.label)"
      />
    </div>
    <p class="text-sm text-muted px-1">
      <template v-if="off">
        The AI is switched off right now. <strong>Search</strong> and the emergency pages still work.
      </template>
      <template v-else-if="!listed">
        This question stays out of the shared list and is deleted after a day.
      </template>
      <template v-else>
        <strong>Ask</strong> takes about a minute and shows its sources. Everyone on this network can read the questions.
        <strong>Search</strong> is instant.
      </template>
    </p>
  </div>
</template>
