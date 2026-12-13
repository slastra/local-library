<script setup lang="ts">
import { PERSON_COLORS } from '#shared/utils/people'
import type { PersonColor } from '#shared/utils/people'

// Adding someone to the household list: a name and a color.
const open = defineModel<boolean>('open', { default: false })
const { people, add } = usePerson()
const name = ref('')
const color = ref<PersonColor>('sky')
const saving = ref(false)

// Start on a color nobody has yet.
watch(open, (v) => {
  if (!v) return
  name.value = ''
  color.value = PERSON_COLORS.find(c => !people.value.some(p => p.color === c.id))?.id ?? 'sky'
})

async function save() {
  if (!name.value.trim() || saving.value) return
  saving.value = true
  if (await add(name.value, color.value)) open.value = false
  saving.value = false
}
</script>

<template>
  <UModal v-model:open="open" title="Add someone" description="Your name shows with your questions and what you add. Everyone at home sees the list.">
    <template #body>
      <form id="person-add" class="space-y-5" @submit.prevent="save">
        <UFormField label="Name">
          <UInput
            v-model="name"
            placeholder="First name or nickname"
            autofocus
            maxlength="40"
            autocomplete="off"
            data-1p-ignore
            class="w-full"
          />
        </UFormField>
        <UFormField label="Color">
          <div role="radiogroup" aria-label="Color" class="flex flex-wrap gap-2">
            <button
              v-for="c in PERSON_COLORS"
              :key="c.id"
              type="button"
              role="radio"
              :aria-checked="color === c.id"
              :aria-label="c.id"
              class="size-9 rounded-full ring-offset-2 ring-offset-(--ui-bg) focus-visible:outline-2 focus-visible:outline-primary"
              :class="[c.bg, color === c.id ? `ring-2 ${c.ring}` : '']"
              @click="color = c.id"
            >
              <UIcon v-if="color === c.id" name="i-lucide-check" class="size-4 text-white" />
            </button>
          </div>
        </UFormField>
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          label="Cancel"
          color="neutral"
          variant="ghost"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="person-add"
          label="Add"
          :loading="saving"
          :disabled="!name.trim()"
        />
      </div>
    </template>
  </UModal>
</template>
