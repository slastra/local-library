<script setup lang="ts">
import { LOCKUP } from '#shared/utils/lockup'

// The vertical logo, for pages with room for it (the Wi-Fi welcome page). Size and color
// come from the caller's classes.
</script>

<template>
  <svg
    :viewBox="LOCKUP.viewBox"
    fill="currentColor"
    role="img"
    aria-label="Local Library"
  >
    <path fill-rule="evenodd" :transform="LOCKUP.cloud.transform" :d="LOCKUP.cloud.d" />
    <path :transform="LOCKUP.name.transform" :d="LOCKUP.name.d" />
  </svg>
</template>
