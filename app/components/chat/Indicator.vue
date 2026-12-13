<script setup lang="ts">
// The dot-grid "working" mark from the Nuxt UI chat template.
const size = 4
const patterns = [
  [[0], [1], [2], [3], [7], [11], [15], [14], [13], [12], [8], [4], [5], [6], [10], [9]],
  [[0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15]],
  [[5, 6, 9, 10], [1, 4, 7, 8, 11, 14], [0, 3, 12, 15], [1, 4, 7, 8, 11, 14], [5, 6, 9, 10]],
  [[0], [1, 4], [2, 5, 8], [3, 6, 9, 12], [7, 10, 13], [11, 14], [15]]
]
const active = ref<Set<number>>(new Set())
let p = 0
let s = 0
let timer: ReturnType<typeof setInterval> | undefined

function next() {
  const pattern = patterns[p]!
  active.value = new Set(pattern[s])
  if (++s >= pattern.length) {
    s = 0
    p = (p + 1) % patterns.length
  }
}

onMounted(() => {
  next()
  timer = setInterval(next, 120)
})
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <div class="shrink-0 grid size-4 gap-0.5" :style="{ gridTemplateColumns: `repeat(${size}, 1fr)` }">
    <span
      v-for="i in size * size"
      :key="i"
      class="rounded-sm bg-current transition-opacity duration-100"
      :class="active.has(i - 1) ? 'opacity-100' : 'opacity-20'"
    />
  </div>
</template>
