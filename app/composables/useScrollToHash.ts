// Pages scroll inside the dashboard panel, so the router's own scrolling to a #hash does
// not reach them. This scrolls the panel to the element a hash names, on arrival and on
// every change.
export function useScrollToHash() {
  const route = useRoute()

  function go(hash: string) {
    if (!hash) return
    const el = document.getElementById(decodeURIComponent(hash.slice(1)))
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
  }

  watch(() => route.hash, go)
  onMounted(() => nextTick(() => go(route.hash)))
}
