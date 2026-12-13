<script setup lang="ts">
import type { HouseDetail, HouseFile, HouseItem } from '#shared/types/library'
import { HOUSE_LIMITS } from '#shared/utils/house'
import { NOTE_PICTURES } from '~/components/house/NotePicture'

// Writing a note for the House shelf. A new note is saved when "Save" is pressed or a
// picture is added; from then on each change saves itself a moment later. ?id= edits one.
const route = useRoute()
const { personId, token } = usePerson()
const toast = useToast()

const id = ref(typeof route.query.id === 'string' ? route.query.id : '')
const title = ref('')
const markdown = ref('')
const shelf = ref('none')
const shelfItems = houseShelfItems()
const shelfIcon = computed(() => {
  const it = shelfItems.find(i => i.value === shelf.value)
  return { icon: it?.icon ?? 'i-lucide-archive', color: it && 'color' in it ? String(it.color) : 'text-muted' }
})
const headers = computed(() => ({ 'x-library-token': token.value }))

// Editing: load the note, and check this device may change it.
const loading = ref(!!id.value)
const refused = ref('')
onMounted(async () => {
  if (!id.value) return
  try {
    const [item, mine] = await Promise.all([
      $fetch<HouseDetail>(`/api/house/${id.value}`),
      $fetch<{ canEdit: boolean }>(`/api/house/${id.value}/mine`, { headers: headers.value })
    ])
    if (!item.written) refused.value = 'Only notes written here can be edited here.'
    else if (!mine.canEdit) refused.value = 'Only the device that wrote this note can change it.'
    const file = item.files.find(f => f.name === 'note.md')
    title.value = item.title
    markdown.value = file ? item.texts[file.id] ?? '' : ''
    shelf.value = item.shelf || 'none'
  } catch {
    refused.value = 'That note is not on the House shelf.'
  } finally {
    loading.value = false
    await nextTick()
    lastSaved.value = snapshot()
  }
})

// Saving.
type State = 'new' | 'saved' | 'saving' | 'unsaved' | 'failed'
const state = ref<State>(id.value ? 'saved' : 'new')
const snapshot = () => JSON.stringify([title.value.trim(), markdown.value.trimEnd(), shelf.value])
const lastSaved = ref(snapshot())
const dirty = computed(() => snapshot() !== lastSaved.value)
const shelfValue = () => shelf.value === 'none' ? '' : shelf.value

let creating: Promise<string> | null = null
/** The note's id, saving it first if it is new. */
function ensureNote(): Promise<string> {
  if (id.value) return Promise.resolve(id.value)
  creating ??= (async () => {
    state.value = 'saving'
    const sent = snapshot()
    const item = await $fetch<HouseItem>('/api/house/notes', {
      method: 'POST',
      body: { title: title.value.trim() || 'Untitled note', markdown: markdown.value, shelf: shelfValue(), personId: personId.value ?? undefined, token: token.value }
    })
    id.value = item.id
    if (!title.value.trim()) title.value = item.title
    lastSaved.value = sent
    settle()
    await navigateTo({ query: { id: item.id } }, { replace: true })
    return item.id
  })().catch((e) => {
    creating = null
    state.value = 'failed'
    throw e
  })
  return creating
}

let saving: Promise<void> | null = null
async function save() {
  if (refused.value) return
  if (saving) await saving
  if (!dirty.value && id.value) {
    if (state.value !== 'failed') state.value = 'saved'
    return
  }
  saving = (async () => {
    try {
      if (!id.value) {
        await ensureNote()
        return
      }
      state.value = 'saving'
      const sent = snapshot()
      const item = await $fetch<HouseItem>(`/api/house/${id.value}/note`, { method: 'PUT', headers: headers.value, body: { markdown: markdown.value, title: title.value.trim() || 'Untitled note' } })
      if (item.shelf !== shelfValue()) await $fetch(`/api/house/${id.value}`, { method: 'PATCH', headers: headers.value, body: { shelf: shelfValue() } })
      lastSaved.value = sent
      settle()
    } catch (e) {
      state.value = 'failed'
      const err = e as { data?: { statusMessage?: string } }
      toast.add({ title: err.data?.statusMessage ?? 'The note did not save', description: 'It is still here. Saving again shortly.', color: 'warning', icon: 'i-lucide-circle-alert' })
    }
  })()
  await saving
  saving = null
}

// The editor tidies a note's spacing when it opens; that is not a change to save.
function onReady(normalized: string) {
  if (!id.value || state.value !== 'saved') return
  markdown.value = normalized
  lastSaved.value = snapshot()
  settle()
}

// Once a note exists, each change saves itself after a pause in typing.
let timer: ReturnType<typeof setTimeout> | undefined
/** After a save, or a change: saved, or another save shortly. */
function settle() {
  state.value = dirty.value ? 'unsaved' : 'saved'
  clearTimeout(timer)
  if (dirty.value) timer = setTimeout(save, 1200)
}
watch([title, markdown, shelf], () => {
  if (loading.value || !id.value || saving) return
  settle()
})
watch(state, (s) => {
  if (s === 'failed') {
    clearTimeout(timer)
    timer = setTimeout(save, 8000)
  }
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  if (id.value && dirty.value) void save()
})
// Leaving with words that are not saved: the browser asks first.
function onLeave(e: BeforeUnloadEvent) {
  if (dirty.value && state.value !== 'saved') e.preventDefault()
}
onMounted(() => window.addEventListener('beforeunload', onLeave))
onBeforeUnmount(() => window.removeEventListener('beforeunload', onLeave))

// Pictures: the note is saved first, so the picture has somewhere to go.
provide(NOTE_PICTURES, async (file: File) => {
  if (file.size > HOUSE_LIMITS.imageBytes) throw new Error('That picture is larger than 50 MB.')
  const noteId = await ensureNote()
  const body = new FormData()
  body.set('file', file)
  try {
    const saved = await $fetch<HouseFile>(`/api/house/${noteId}/pictures`, { method: 'POST', headers: headers.value, body })
    return saved.url
  } catch (e) {
    const err = e as { data?: { statusMessage?: string } }
    throw new Error(err.data?.statusMessage ?? 'The picture did not upload.', { cause: e })
  }
})

const status = computed(() => ({
  new: 'Not saved yet',
  saved: 'Saved',
  saving: 'Saving…',
  unsaved: 'Saving soon',
  failed: 'Not saved'
})[state.value])

// One button for saving and its state: save, a spinner, saved (which opens the note), or a
// failed save to try again.
const saveButton = computed(() => {
  switch (state.value) {
    case 'new': return { icon: 'i-lucide-save', color: 'primary' as const, variant: 'solid' as const, tip: 'Save' }
    case 'saved': return { icon: 'i-lucide-check', color: 'neutral' as const, variant: 'ghost' as const, tip: 'Saved. Open the note' }
    case 'failed': return { icon: 'i-lucide-cloud-alert', color: 'warning' as const, variant: 'soft' as const, tip: 'Not saved. Try again' }
    default: return { icon: 'i-lucide-save', color: 'neutral' as const, variant: 'ghost' as const, tip: state.value === 'saving' ? 'Saving…' : 'Saving soon. Save now' }
  }
})
async function onSaveButton() {
  await save()
  if (id.value && state.value === 'saved') await navigateTo(`/house/${id.value}`)
}

const { setHere } = usePresence()
watch(title, t => setHere({ kind: 'house', label: t.trim() ? `Writing "${t.trim()}"` : 'Writing a note', path: id.value ? `/house/${id.value}` : '/house' }), { immediate: true })

useHead({ title: () => `${id.value ? 'Edit note' : 'Write a note'} · House shelf · Local Library` })
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <AppHeader :title="id ? 'Edit note' : 'Write a note'">
        <span class="sr-only" aria-live="polite">{{ status }}</span>
        <IconButton
          :label="saveButton.tip"
          :icon="saveButton.icon"
          :color="saveButton.color"
          :variant="saveButton.variant"
          :loading="state === 'saving'"
          :disabled="!!refused || (state === 'new' && !title.trim() && !markdown.trim())"
          @click="onSaveButton"
        />
      </AppHeader>
      <UDashboardToolbar v-if="!refused && !loading" :ui="{ root: 'overflow-x-auto', left: 'min-w-0' }">
        <template #left>
          <div id="note-toolbar" class="flex items-center" />
        </template>
      </UDashboardToolbar>
    </template>

    <template #body>
      <UContainer class="max-w-3xl pb-24">
        <UAlert
          v-if="refused"
          color="warning"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="refused"
          class="mt-8"
        />
        <template v-else-if="!loading">
          <!-- Laid out like the note's own page (UPageHeader), so writing looks like reading. -->
          <div class="border-b border-default py-8">
            <div class="mb-2.5">
              <HouseShelfLink class="text-sm font-semibold" />
            </div>
            <UTextarea
              v-model="title"
              placeholder="Title"
              variant="none"
              :rows="1"
              autoresize
              autofocus
              :maxlength="HOUSE_LIMITS.titleChars"
              aria-label="Title"
              class="w-full"
              :ui="{ base: 'p-0 text-3xl sm:text-4xl md:text-4xl font-bold text-highlighted placeholder:text-dimmed resize-none overflow-hidden' }"
              @keydown.enter.prevent
            />
          </div>
          <div class="flex flex-wrap items-center gap-x-4 gap-y-2 pt-6 text-sm text-muted">
            <WhoAmI compact class="-ms-2.5" />
            <USelect
              v-model="shelf"
              :items="shelfItems"
              value-key="value"
              variant="ghost"
              size="sm"
              aria-label="Shelf"
              class="min-w-40"
            >
              <template #leading>
                <UIcon :name="shelfIcon.icon" class="size-4" :class="shelfIcon.color" />
              </template>
              <template #item-leading="{ item }">
                <UIcon :name="item.icon" class="size-5 shrink-0" :class="'color' in item ? item.color : 'text-muted'" />
              </template>
            </USelect>
          </div>
          <ClientOnly>
            <LazyHouseNoteEditor v-model="markdown" toolbar-to="#note-toolbar" @ready="onReady" />
            <template #fallback>
              <USkeleton class="mt-8 h-80 w-full" />
            </template>
          </ClientOnly>
        </template>
        <USkeleton v-else class="mt-8 h-96 w-full" />
      </UContainer>
    </template>
  </UDashboardPanel>
</template>
