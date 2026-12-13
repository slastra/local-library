// Page changes use a view transition only where it carries something across: the ask box
// on the home and questions pages becomes the follow-up box of the new conversation.
// Everywhere else (the reader's contents list above all) pages change at once.
export default defineNuxtRouteMiddleware((to, from) => {
  if (import.meta.server) return
  const asking = (from.path === '/' || from.path === '/ask') && to.path.startsWith('/q/')
  to.meta.viewTransition = asking
})
