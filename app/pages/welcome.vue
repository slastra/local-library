<script setup lang="ts">
// The open Wi-Fi's sign-in page: the logo and one button, centered. A phone that joins "Local
// Library" opens it in a small built-in window. The button tells the library this phone has
// signed in, so the phone stops asking (on Android the window closes by itself), then opens
// the library.
definePageMeta({ layout: false })
useSeoMeta({ title: 'Welcome' })

const entering = ref(false)
async function enter() {
  entering.value = true
  await $fetch('/api/portal/done', { method: 'POST' }).catch(() => null)
  await navigateTo('/')
}
</script>

<template>
  <main class="min-h-dvh flex flex-col items-center justify-center gap-12 p-8">
    <LibraryLockup class="w-52 text-highlighted" />
    <UButton
      label="Enter the library"
      size="xl"
      class="w-full max-w-64 justify-center"
      :loading="entering"
      @click="enter"
    />
  </main>
</template>
