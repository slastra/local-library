<script setup lang="ts">
import { HOUSE_LIMITS } from '#shared/utils/house'

// Adding to the House shelf: one or more files (a manual's pages go in together), a title,
// a note, and a library shelf it also belongs on. Who adds it comes from "Who's this?".
const { personId, token, me } = usePerson()
const toast = useToast()

const files = ref<File[]>([])
const title = ref('')
const note = ref('')
const shelf = ref('none')
const shelfItems = houseShelfItems()

const sending = ref(false)
const progress = ref(0)
const total = computed(() => files.value.reduce((n, f) => n + f.size, 0))
const tooBig = computed(() => files.value.find(f => f.size > HOUSE_LIMITS.fileBytes))
const tooMany = computed(() => files.value.length > HOUSE_LIMITS.files)
const problem = computed(() => tooBig.value ? `${tooBig.value.name} is larger than 1 GB.` : tooMany.value ? `Add at most ${HOUSE_LIMITS.files} files at a time.` : '')

function size(n: number) {
  return n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`
}

// XMLHttpRequest rather than fetch, for the progress bar: a video takes a while on Wi-Fi.
function upload(body: FormData): Promise<{ id: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/house')
    xhr.responseType = 'json'
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) progress.value = Math.round(e.loaded / e.total * 100)
    }
    xhr.onload = () => xhr.status < 300 ? resolve(xhr.response) : reject(new Error(xhr.response?.statusMessage || 'The upload did not go through.'))
    xhr.onerror = () => reject(new Error('The connection dropped. Try again.'))
    xhr.send(body)
  })
}

async function save() {
  if (!files.value.length || problem.value || sending.value) return
  sending.value = true
  progress.value = 0
  const body = new FormData()
  body.set('title', title.value)
  body.set('note', note.value)
  body.set('shelf', shelf.value === 'none' ? '' : shelf.value)
  body.set('personId', personId.value)
  body.set('token', token.value)
  for (const f of files.value) body.append('files', f, f.name)
  try {
    const { id } = await upload(body)
    toast.add({ title: 'Added to the House shelf', icon: 'i-lucide-circle-check', color: 'success' })
    await navigateTo(`/house/${id}`)
  } catch (e) {
    toast.add({ title: (e as Error).message, color: 'warning', icon: 'i-lucide-circle-alert' })
  } finally {
    sending.value = false
  }
}

useHead({ title: 'Add to the House shelf · Local Library' })
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <AppHeader title="Add to the House shelf">
        <IconButton
          label="Write a note instead"
          to="/house/write"
          icon="i-lucide-square-pen"
        />
      </AppHeader>
    </template>

    <template #body>
      <UContainer class="max-w-3xl">
        <UPageHeader
          title="Add to the House shelf"
          description="Manuals, recipes, photos, recordings and videos. Search finds them, and the AI answers from them too."
        >
          <template #headline>
            <HouseShelfLink />
          </template>
        </UPageHeader>
        <UPageBody>
          <form class="space-y-6" @submit.prevent="save">
            <UFileUpload
              v-model="files"
              multiple
              layout="list"
              label="Drop files here, or tap to choose"
              description="Photos, PDFs, notes (.md or .txt), audio and video. Up to 20 files, 1 GB each. The pages of one manual can go in together."
              icon="i-lucide-upload"
              class="w-full min-h-44"
              :disabled="sending"
            />

            <UAlert
              v-if="problem"
              color="warning"
              variant="subtle"
              icon="i-lucide-circle-alert"
              :title="problem"
            />

            <UFormField label="Title" hint="Optional" help="Left empty, the first file's name is used.">
              <UInput
                v-model="title"
                placeholder="Well pump manual"
                :maxlength="HOUSE_LIMITS.titleChars"
                class="w-full"
                :disabled="sending"
              />
            </UFormField>

            <UFormField label="Note" hint="Optional" help="Searchable, and the AI reads it: say what this is and anything worth knowing.">
              <UTextarea
                v-model="note"
                :rows="4"
                autoresize
                placeholder="The pump in the crawlspace. Pressure switch on the left of the tank."
                :maxlength="HOUSE_LIMITS.noteChars"
                class="w-full"
                :disabled="sending"
              />
            </UFormField>

            <div class="grid gap-6 sm:grid-cols-2">
              <UFormField label="Shelf">
                <USelect
                  v-model="shelf"
                  :items="shelfItems"
                  value-key="value"
                  class="w-full"
                  :disabled="sending"
                >
                  <template #item-leading="{ item }">
                    <UIcon :name="item.icon" class="size-5 shrink-0" :class="'color' in item ? item.color : 'text-muted'" />
                  </template>
                </USelect>
              </UFormField>
              <UFormField label="Added by" :help="me ? undefined : 'Pick your name, or add it as no one.'">
                <WhoAmI compact />
              </UFormField>
            </div>

            <div class="flex items-center gap-3">
              <UButton
                type="submit"
                label="Add to the shelf"
                icon="i-lucide-plus"
                size="lg"
                :loading="sending"
                :disabled="!files.length || !!problem"
              />
              <span v-if="files.length && !sending" class="text-sm text-muted">{{ files.length }} {{ files.length === 1 ? 'file' : 'files' }}, {{ size(total) }}</span>
              <div v-if="sending" class="flex flex-1 items-center gap-3">
                <UProgress v-model="progress" class="flex-1" />
                <span class="text-sm text-muted tabular-nums">{{ progress }}%</span>
              </div>
            </div>
          </form>
        </UPageBody>
      </UContainer>
    </template>
  </UDashboardPanel>
</template>
