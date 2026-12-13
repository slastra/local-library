<script setup lang="ts">
import type { ChatSummary } from '#shared/types/library'

defineProps<{ chats: ChatSummary[] }>()
const { colorOf } = usePerson()
const { inChat } = usePresence()

const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => now.value = Date.now(), 30_000)
})
onUnmounted(() => clearInterval(timer))

function state(c: ChatSummary) {
  if (c.status === 'running') return { label: 'Answering now', color: 'info' as const }
  if (c.status === 'queued') return { label: 'Waiting', color: 'neutral' as const }
  if (c.status === 'error') return { label: 'No answer', color: 'warning' as const }
  return null
}
</script>

<template>
  <ul class="divide-y divide-default rounded-lg ring ring-default bg-default">
    <li v-for="c in chats" :key="c.id">
      <NuxtLink :to="`/q/${c.id}`" class="flex items-center gap-3 px-4 py-3 hover:bg-elevated/60 focus-visible:bg-elevated/60 outline-none">
        <div class="min-w-0 flex-1">
          <p class="font-medium text-highlighted line-clamp-2">
            {{ c.title }}
          </p>
          <p class="flex items-center gap-1.5 text-sm text-muted">
            <PersonAvatar
              v-if="c.asker"
              :name="c.asker"
              :color="colorOf(c.personId)"
              size="3xs"
            />
            {{ c.asker || 'Someone' }} · {{ timeAgo(c.updatedAt, now) }}<template v-if="c.answers > 1">
              · {{ c.answers }} answers
            </template>
          </p>
        </div>
        <PersonGroup
          :people="inChat(c.id)"
          size="3xs"
          :max="3"
          verb="reading this now"
        />
        <UBadge
          v-if="state(c)"
          :color="state(c)!.color"
          variant="subtle"
          :label="state(c)!.label"
        />
        <UIcon name="i-lucide-chevron-right" class="size-5 text-dimmed shrink-0" />
      </NuxtLink>
    </li>
  </ul>
</template>
