<script setup lang="ts">
import type { HouseDetail, HouseFile } from '#shared/types/library'
import { HOUSE_LIMITS, fileKind, houseKind, plainMentions } from '#shared/utils/house'
import { SHELVES } from '#shared/utils/shelves'

// One thing from the House shelf, shown in the page: pictures, PDFs, players, notes.
const route = useRoute()
const id = computed(() => String(route.params.id))
const { token, colorOf } = usePerson()
const { house } = useLive()
const toast = useToast()

const { data: item, error, refresh } = await useFetch<HouseDetail>(() => `/api/house/${id.value}`, { key: `house-${id.value}` })
watch(house, () => refresh())

// While its text is being read, look again shortly.
let poll: ReturnType<typeof setTimeout> | undefined
watch(() => item.value?.status, (s) => {
  clearTimeout(poll)
  if (s === 'processing') poll = setTimeout(() => refresh(), 2000)
}, { immediate: true })
onBeforeUnmount(() => clearTimeout(poll))

// Whether this device may change it: asked on the device, since only it knows its token.
const canEdit = ref(false)
onMounted(async () => {
  canEdit.value = (await $fetch<{ canEdit: boolean }>(`/api/house/${id.value}/mine`, { headers: { 'x-library-token': token.value } }).catch(() => ({ canEdit: false }))).canEdit
})

// A written note shows as its text, with its pictures inside it; uploads show file by file.
const by = (k: string) => computed(() => item.value?.written ? [] : item.value?.files.filter(f => f.inline && fileKind(f.mime) === k) ?? [])
const images = by('image')
const pdfs = by('pdf')
const audio = by('audio')
const video = by('video')
const notes = by('text')
const others = computed(() => item.value?.written ? [] : item.value?.files.filter(f => !f.inline) ?? [])
const written = computed(() => {
  const f = item.value?.written ? item.value.files.find(f => f.name === 'note.md') : undefined
  return f ? plainMentions(item.value?.texts[f.id] ?? '') : null
})
const shelf = computed(() => SHELVES.find(s => s.id === item.value?.shelf))
const kind = computed(() => item.value ? houseKind(item.value.kind) : null)

function size(n: number) {
  return n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`
}
const isMarkdown = (f: HouseFile) => f.mime === 'text/markdown'

// Editing: title, note and shelf.
const editing = ref(false)
const form = reactive({ title: '', note: '', shelf: 'none' })
const shelfItems = houseShelfItems()
function startEdit() {
  if (!item.value) return
  if (item.value.written) return navigateTo(`/house/write?id=${id.value}`)
  Object.assign(form, { title: item.value.title, note: item.value.note, shelf: item.value.shelf || 'none' })
  editing.value = true
}
const headers = computed(() => ({ 'x-library-token': token.value }))
async function saveEdit() {
  try {
    await $fetch(`/api/house/${id.value}`, { method: 'PATCH', headers: headers.value, body: { title: form.title, note: form.note, shelf: form.shelf === 'none' ? '' : form.shelf } })
    editing.value = false
    await refresh()
  } catch (e) {
    const err = e as { data?: { statusMessage?: string } }
    toast.add({ title: err.data?.statusMessage ?? 'That did not save', color: 'warning', icon: 'i-lucide-circle-alert' })
  }
}

const removing = ref(false)
async function remove() {
  try {
    await $fetch(`/api/house/${id.value}`, { method: 'DELETE', headers: headers.value })
    toast.add({ title: 'Taken off the House shelf', icon: 'i-lucide-trash-2', color: 'neutral' })
    await navigateTo('/house')
  } catch (e) {
    const err = e as { data?: { statusMessage?: string } }
    toast.add({ title: err.data?.statusMessage ?? 'That could not be removed', color: 'warning', icon: 'i-lucide-circle-alert' })
  }
}

// Presence: say what is open here, and show who else is looking at it.
const { setHere, atPath } = usePresence()
watch(item, (i) => {
  if (i) setHere({ kind: 'house', label: `House: ${i.title}`, path: route.path })
}, { immediate: true })
const viewers = computed(() => atPath(route.path))

useHead({ title: () => item.value ? `${item.value.title} · House shelf · Local Library` : 'House shelf · Local Library' })
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <AppHeader :title="item?.title ?? 'House shelf'">
        <div v-if="item" class="flex items-center gap-1">
          <PersonGroup :people="viewers" verb="looking at this too" class="me-1" />
          <template v-if="canEdit">
            <IconButton
              label="Edit"
              icon="i-lucide-pencil"
              @click="startEdit"
            />
            <IconButton
              label="Remove"
              icon="i-lucide-trash-2"
              @click="removing = true"
            />
          </template>
        </div>
      </AppHeader>
    </template>

    <template #body>
      <UContainer v-if="item" class="max-w-3xl">
        <UPageHeader :title="item.title" :description="item.note || undefined" :ui="{ description: 'whitespace-pre-line' }">
          <template #headline>
            <HouseShelfLink />
          </template>
        </UPageHeader>

        <UPageBody class="space-y-6">
          <p class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            <span v-if="item.asker" class="inline-flex items-center gap-1.5">
              <PersonAvatar :name="item.asker" :color="colorOf(item.personId)" size="2xs" />
              Added by {{ item.asker }}
            </span>
            <ClientOnly><span>{{ timeAgo(item.createdAt) }}</span></ClientOnly>
            <span v-if="kind" class="inline-flex items-center gap-1"><UIcon :name="kind.icon" class="size-4" />{{ kind.label }}</span>
            <NuxtLink v-if="shelf" :to="`/shelves#${shelf.id}`" class="inline-flex items-center gap-1 hover:text-highlighted">
              <UIcon :name="shelf.icon" class="size-4" :class="shelf.color" />{{ shelf.short }}
            </NuxtLink>
          </p>
          <UAlert
            v-if="item.status === 'processing'"
            color="neutral"
            variant="subtle"
            icon="i-lucide-loader-circle"
            title="Reading the text so search and the AI can find it…"
            :ui="{ icon: 'animate-spin' }"
          />
          <UAlert
            v-else-if="item.status === 'scanned'"
            color="neutral"
            variant="subtle"
            icon="i-lucide-scan-line"
            title="A scanned PDF"
            description="Its pages are pictures, so only the title and note can be searched for now."
          />
          <div v-if="images.length" class="grid gap-3" :class="images.length > 1 ? 'sm:grid-cols-2' : ''">
            <a
              v-for="f in images"
              :key="f.id"
              :href="f.url"
              target="_blank"
              class="block overflow-hidden rounded-lg ring ring-default bg-elevated"
            >
              <img
                :src="f.url"
                :alt="f.name"
                loading="lazy"
                class="w-full max-h-[80vh] object-contain"
              >
            </a>
          </div>

          <div v-for="f in video" :key="f.id" class="overflow-hidden rounded-lg ring ring-default bg-black">
            <video
              :src="f.url"
              controls
              playsinline
              preload="metadata"
              class="w-full max-h-[75vh]"
            />
          </div>

          <div v-for="f in audio" :key="f.id" class="space-y-1.5">
            <p class="text-sm text-muted">
              {{ f.name }}
            </p>
            <audio
              :src="f.url"
              controls
              preload="metadata"
              class="w-full"
            />
          </div>

          <HouseMarkdown v-if="written !== null" :value="written" class="house-note" />

          <div v-for="f in notes" :key="f.id" class="rounded-lg ring ring-default bg-default p-4 sm:p-6">
            <AnswerMarkdown v-if="isMarkdown(f)" :value="item.texts[f.id] ?? ''" />
            <pre v-else class="whitespace-pre-wrap font-sans text-sm text-default">{{ item.texts[f.id] }}</pre>
          </div>

          <div v-for="f in pdfs" :key="f.id" class="space-y-2">
            <div class="flex items-center justify-between gap-3">
              <p class="truncate text-sm text-muted">
                {{ f.name }} · {{ size(f.size) }}
              </p>
              <UButton
                :to="f.url"
                target="_blank"
                external
                icon="i-lucide-external-link"
                label="Open"
                color="neutral"
                variant="outline"
                size="sm"
              />
            </div>
            <iframe :src="f.url" :title="f.name" class="h-[80vh] w-full rounded-lg ring ring-default bg-white" />
          </div>

          <div v-if="others.length" class="space-y-2">
            <p class="text-sm text-muted">
              Files to download
            </p>
            <UButton
              v-for="f in others"
              :key="f.id"
              :to="f.url"
              external
              download
              :label="`${f.name} · ${size(f.size)}`"
              icon="i-lucide-download"
              color="neutral"
              variant="outline"
              class="me-2"
            />
          </div>
        </UPageBody>
      </UContainer>

      <UError
        v-else
        :error="{ statusCode: error?.statusCode ?? 404, statusMessage: 'Not on the House shelf', message: 'It may have been taken off the shelf.' }"
        :clear="{ label: 'Back to the House shelf', to: '/house' }"
        class="min-h-full"
      />
    </template>
  </UDashboardPanel>

  <UModal v-model:open="editing" title="Edit">
    <template #body>
      <form id="house-edit" class="space-y-5" @submit.prevent="saveEdit">
        <UFormField label="Title">
          <UInput v-model="form.title" :maxlength="HOUSE_LIMITS.titleChars" class="w-full" />
        </UFormField>
        <UFormField label="Note">
          <UTextarea
            v-model="form.note"
            :rows="4"
            autoresize
            :maxlength="HOUSE_LIMITS.noteChars"
            class="w-full"
          />
        </UFormField>
        <UFormField label="Shelf">
          <USelect
            v-model="form.shelf"
            :items="shelfItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          label="Cancel"
          color="neutral"
          variant="ghost"
          @click="editing = false"
        />
        <UButton
          type="submit"
          form="house-edit"
          label="Save"
          :disabled="!form.title.trim()"
        />
      </div>
    </template>
  </UModal>

  <UModal v-model:open="removing" title="Take this off the House shelf?" description="Its files are deleted from the library computer. This cannot be undone.">
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          label="Keep it"
          color="neutral"
          variant="ghost"
          @click="removing = false"
        />
        <UButton label="Remove" color="error" @click="remove" />
      </div>
    </template>
  </UModal>
</template>
