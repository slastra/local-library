<script setup lang="ts">
import { PERSON_COLORS } from '#shared/utils/people'

// Works only in a browser on the library computer itself: the server checks the address.
const { data: rows, error, refresh } = useFetch('/api/admin/chats', { key: 'admin', server: false })

async function setHidden(id: string, hidden: boolean) {
  await $fetch(`/api/admin/chats/${id}`, { method: 'PATCH', body: { hidden } })
  await refresh()
}

// The household list: rename, recolor, or hide someone who no longer uses the library.
const { data: roster, refresh: refreshPeople } = useFetch('/api/admin/people', { key: 'admin-people', server: false })
const toast = useToast()
const colorItems: { label: string, value: string }[] = PERSON_COLORS.map(c => ({ label: c.id, value: c.id }))
async function editPerson(id: string, patch: { name?: string, color?: string, hidden?: boolean }) {
  try {
    await $fetch(`/api/admin/people/${id}`, { method: 'PATCH', body: patch })
  } catch (e) {
    const err = e as { data?: { statusMessage?: string } }
    toast.add({ title: err.data?.statusMessage ?? 'That did not save', color: 'warning', icon: 'i-lucide-circle-alert' })
  }
  await refreshPeople()
}

// The House shelf: hide or remove anything, whoever added it.
const { data: houseRows, refresh: refreshHouse } = useFetch('/api/admin/house', { key: 'admin-house', server: false })
async function setHouseHidden(id: string, hidden: boolean) {
  await $fetch(`/api/house/${id}`, { method: 'PATCH', body: { hidden } })
  await refreshHouse()
}
async function removeHouse(id: string) {
  await $fetch(`/api/house/${id}`, { method: 'DELETE' })
  await refreshHouse()
}

async function remove(id: string) {
  await $fetch(`/api/admin/chats/${id}`, { method: 'DELETE' })
  await refresh()
}

useHead({ title: 'Manage · Local Library' })
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <AppHeader title="Manage" />
    </template>
    <template #body>
      <UContainer class="py-6 sm:py-8 space-y-4 lg:max-w-4xl">
        <UAlert
          v-if="error"
          color="neutral"
          variant="subtle"
          icon="i-lucide-lock"
          title="Only on the library computer"
          description="Managing the household list and conversations works from a browser on the desk itself."
        />
        <template v-else>
          <h2 class="section-label">
            Household
          </h2>
          <ul class="divide-y divide-default rounded-lg ring ring-default bg-default">
            <li
              v-for="p in roster?.people"
              :key="p.id"
              class="flex items-center gap-3 px-4 py-2.5"
              :class="p.hidden ? 'opacity-60' : ''"
            >
              <PersonAvatar :name="p.name" :color="p.color" size="sm" />
              <UInput
                :default-value="p.name"
                variant="ghost"
                class="flex-1 min-w-0"
                aria-label="Name"
                maxlength="40"
                @change="editPerson(p.id, { name: ($event.target as HTMLInputElement).value })"
              />
              <USelect
                :model-value="p.color"
                :items="colorItems"
                class="w-28"
                aria-label="Color"
                @update:model-value="editPerson(p.id, { color: String($event) })"
              />
              <UButton
                :label="p.hidden ? 'Show' : 'Hide'"
                color="neutral"
                variant="outline"
                size="sm"
                @click="editPerson(p.id, { hidden: !p.hidden })"
              />
            </li>
            <li v-if="!roster?.people.length" class="px-4 py-3 text-muted">
              No one has added themselves yet.
            </li>
          </ul>
          <h2 class="pt-4 section-label">
            House shelf
          </h2>
          <ul class="divide-y divide-default rounded-lg ring ring-default bg-default">
            <li
              v-for="h in houseRows?.items"
              :key="h.id"
              class="flex items-center gap-3 px-4 py-3"
              :class="h.hidden ? 'opacity-60' : ''"
            >
              <div class="min-w-0 flex-1">
                <NuxtLink :to="`/house/${h.id}`" class="font-medium text-highlighted line-clamp-1">
                  {{ h.title }}
                </NuxtLink>
                <p class="text-sm text-muted">
                  {{ h.asker || 'Someone' }} · {{ timeAgo(h.createdAt) }} · {{ h.files.length }} {{ h.files.length === 1 ? 'file' : 'files' }}<template v-if="h.hidden">
                    · hidden
                  </template>
                </p>
              </div>
              <UButton
                :label="h.hidden ? 'Show' : 'Hide'"
                color="neutral"
                variant="outline"
                size="sm"
                @click="setHouseHidden(h.id, !h.hidden)"
              />
              <UButton
                label="Delete"
                color="error"
                variant="soft"
                size="sm"
                @click="removeHouse(h.id)"
              />
            </li>
            <li v-if="!houseRows?.items.length" class="px-4 py-3 text-muted">
              Nothing added yet.
            </li>
          </ul>
          <h2 class="pt-4 section-label">
            Conversations
          </h2>
          <ul class="divide-y divide-default rounded-lg ring ring-default bg-default">
            <li v-for="row in rows" :key="row.id" class="flex items-center gap-3 px-4 py-3">
              <div class="min-w-0 flex-1">
                <NuxtLink :to="`/q/${row.id}`" class="font-medium text-highlighted line-clamp-1">
                  {{ row.title }}
                </NuxtLink>
                <p class="text-sm text-muted">
                  {{ row.asker || 'Someone' }} · {{ timeAgo(row.updatedAt) }}
                  <template v-if="!row.listed">
                    · not saved to the list
                  </template>
                  <template v-if="row.hidden">
                    · hidden
                  </template>
                </p>
              </div>
              <UButton
                :label="row.hidden ? 'Show' : 'Hide'"
                color="neutral"
                variant="outline"
                size="sm"
                @click="setHidden(row.id, !row.hidden)"
              />
              <UButton
                label="Delete"
                color="error"
                variant="soft"
                size="sm"
                @click="remove(row.id)"
              />
            </li>
            <li v-if="!rows?.length" class="px-4 py-3 text-muted">
              No conversations yet.
            </li>
          </ul>
        </template>
      </UContainer>
    </template>
  </UDashboardPanel>
</template>
