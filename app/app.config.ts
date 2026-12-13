// The Mono theme from Nuxt UI's theme studio. Its tokens are in assets/css/main.css.
const subtle = { defaultVariants: { variant: 'subtle' as const } }

export default defineAppConfig({
  ui: {
    colors: { neutral: 'neutral' },
    // With a black primary a link is only bolder than its sentence: underline it.
    prose: { a: { base: 'border-b-0 underline decoration-accented underline-offset-4 hover:decoration-primary' } },
    // Every field takes the quiet filled look.
    // The text beside a switch flips it too, so it gets the hand as well.
    switch: { slots: { label: 'cursor-pointer' } },
    // A page's side margins come from its UContainer alone, so every page has the same ones
    // (16 px on a phone). The panel adds none of its own.
    dashboardPanel: { slots: { body: 'p-0 sm:p-0' } },
    input: subtle,
    select: subtle,
    textarea: subtle,
    selectMenu: subtle,
    inputMenu: subtle,
    inputNumber: subtle,
    inputTags: subtle,
    inputDate: subtle,
    inputTime: subtle,
    pinInput: subtle
  }
})
