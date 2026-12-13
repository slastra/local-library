<script setup lang="ts">
import { CLOUD } from '#shared/utils/cloud'

// A card to print and stick on the fridge: where the library is and how to open it.
const { data } = await useFetch<{ address: string }>('/api/address', { key: 'address' })
const address = computed(() => data.value?.address ?? '')
const shown = computed(() => address.value.replace(/^https?:\/\//, ''))
// The server draws the code (server/routes/qr.svg.ts). Bound rather than written out, so the
// build does not look for a file by that name.
const qrSrc = '/qr.svg'
const qr = ref(true)

function print() {
  window.print()
}

useHead({ title: 'Address card · Local Library' })
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <AppHeader title="Address card" class="print:hidden" />
    </template>
    <template #body>
      <UContainer class="py-8 space-y-4">
        <UButton
          label="Print this card"
          icon="i-lucide-printer"
          class="print:hidden"
          @click="print"
        />
        <article class="mx-auto max-w-md rounded-2xl border-2 border-default bg-white text-neutral-900 p-8 space-y-5 print:border-neutral-400">
          <header class="flex items-center gap-3">
            <svg
              class="h-10 w-auto text-neutral-900"
              :viewBox="CLOUD.viewBox"
              fill="currentColor"
              aria-hidden="true"
            >
              <path fill-rule="evenodd" :d="CLOUD.d" />
            </svg>
            <h1 class="text-3xl font-bold tracking-[-0.035em]">
              Local Library
            </h1>
          </header>
          <p class="text-lg">
            Works with <strong>no internet</strong>. Join the home Wi-Fi, then open this in any browser:
          </p>
          <p class="text-3xl font-semibold text-neutral-950 break-all">
            {{ shown }}
          </p>
          <img
            v-if="qr"
            :src="qrSrc"
            alt="QR code for the library's address"
            class="size-44 mx-auto"
            @error="qr = false"
          >
          <ul class="space-y-2 text-base list-disc ps-5">
            <li><strong>Emergency guides</strong> are at the top of the first page. They open at once.</li>
            <li><strong>Ask</strong> a question and the AI answers from the library in about a minute.</li>
            <li><strong>Search</strong> is instant and needs no AI.</li>
          </ul>
          <p class="text-sm text-neutral-600">
            Keep it handy: on an iPhone tap Share, then “Add to Home Screen”. On Android tap the ⋮ menu, then “Add to Home screen”.
          </p>
        </article>
      </UContainer>
    </template>
  </UDashboardPanel>
</template>
