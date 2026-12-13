import type { Person } from '#shared/types/library'

// The household list comes with the page, so names show in their colors at once. Without
// this they are gray until the live stream connects, about a second after every page load.
export default defineNuxtPlugin(async () => {
  const people = useState<Person[]>('live:people', () => [])
  try {
    people.value = (await $fetch('/api/people')).people
  } catch {
    // The live stream brings the list a moment later.
  }
})
