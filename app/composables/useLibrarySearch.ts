import { useDebounceFn } from '@vueuse/core'
import type { LocationQueryRaw } from 'vue-router'
import type { Hit } from '#shared/types/library'
import { mergeHits } from '#shared/utils/hits'
import type { SearchFilters, SortId } from '#shared/utils/search'
import { dropRepeatedPages, listParam, queryTerms, sortHits, sortId } from '#shared/utils/search'

interface SearchState extends SearchFilters {
  q: string
  sort: SortId
}

/**
 * The search page's state. The address is the state (q, shelf, kind, in, sort), so back and
 * forward and shared links work; typing updates it after a pause. Further pages of results
 * add on below the first.
 */
export async function useLibrarySearch() {
  const route = useRoute()
  const router = useRouter()

  const q = computed(() => String(route.query.q ?? '').trim())
  const filters = computed<SearchFilters>(() => ({
    shelves: listParam(route.query.shelf),
    kinds: listParam(route.query.kind),
    collections: listParam(route.query.in)
  }))
  const sort = computed(() => sortId(route.query.sort))
  const filterCount = computed(() => filters.value.shelves.length + filters.value.kinds.length + filters.value.collections.length)

  // Filters and sort each add a step to the history; typing only replaces the current one.
  function update(patch: Partial<SearchState>, push = true) {
    const next: SearchState = { q: q.value, ...filters.value, sort: sort.value, ...patch }
    const query: LocationQueryRaw = {}
    if (next.q) query.q = next.q
    if (next.shelves.length) query.shelf = next.shelves
    if (next.kinds.length) query.kind = next.kinds
    if (next.collections.length) query.in = next.collections
    if (next.sort !== 'best') query.sort = next.sort
    return push ? router.push({ path: '/search', query }) : router.replace({ path: '/search', query })
  }

  // What is typed: searched 350 ms after typing stops, or at once on Enter.
  const input = ref(q.value)
  watch(q, (v) => {
    if (v !== input.value.trim()) input.value = v
  })
  const typed = useDebounceFn(() => update({ q: input.value.trim() }, false), 350)
  watch(input, (v) => {
    if (v.trim() !== q.value) typed()
  })
  const submit = () => update({ q: input.value.trim() })

  const params = computed(() => ({
    q: q.value,
    shelf: filters.value.shelves,
    kind: filters.value.kinds,
    in: filters.value.collections,
    sort: sort.value
  }))
  const { data, status } = await useFetch('/api/search', { query: params, key: 'search' })

  // Further pages (best match only: a sort already has its whole window).
  const more = ref<Hit[]>([])
  const nextOffset = ref<number>()
  const loadingMore = ref(false)
  watch(data, (d) => {
    more.value = []
    nextOffset.value = d?.library?.next_offset
  }, { immediate: true })
  async function loadMore() {
    if (!nextOffset.value || loadingMore.value) return
    loadingMore.value = true
    const at = nextOffset.value
    try {
      const page = await $fetch('/api/search', { query: { ...params.value, offset: at } })
      if (nextOffset.value !== at) return // the search changed meanwhile
      more.value.push(...(page.library?.hits ?? []))
      nextOffset.value = page.library?.next_offset
    } catch {
      nextOffset.value = undefined
    } finally {
      loadingMore.value = false
    }
  }

  const hits = computed(() => {
    const lib = data.value?.library
    if (!lib) return []
    const merged = mergeHits({ ...lib, hits: [...lib.hits, ...more.value] })
    return sortHits(dropRepeatedPages(merged, h => h.kind === 'website'), sort.value)
  })
  const terms = computed(() => queryTerms(q.value))

  return { q, input, filters, sort, filterCount, update, submit, data, status, hits, terms, nextOffset, loadingMore, loadMore }
}
