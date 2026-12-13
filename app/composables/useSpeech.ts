import { speechChunks, speechText } from '#shared/utils/speech'

// Reading aloud with the device's own voice (the Web Speech API). Nothing is sent anywhere
// and the server does no work. A browser with no installed voice gets no button at all.

// Chrome drops an utterance's events if nothing else holds on to it.
let held: SpeechSynthesisUtterance[] = []

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith('en'))
  if (!voices.length) return null
  const mine = navigator.language.toLowerCase()
  const score = (v: SpeechSynthesisVoice) =>
    // A voice on the device works with no internet; a "network" voice does not.
    (v.localService ? 8 : 0) + (v.lang.toLowerCase() === mine ? 4 : 0) + (v.default ? 2 : 0) + (v.lang === 'en-US' ? 1 : 0)
  return voices.sort((a, b) => score(b) - score(a))[0] ?? null
}

export function useSpeech() {
  const speaking = useState<string | null>('speech:id', () => null)
  const available = useState('speech:available', () => false)

  /** Call once from a mounted component. Voices load late on some phones. */
  function init() {
    if (!import.meta.client || !('speechSynthesis' in window)) return
    const check = () => {
      available.value = speechSynthesis.getVoices().length > 0
    }
    check()
    speechSynthesis.addEventListener('voiceschanged', check)
    setTimeout(check, 1000)
  }

  function stop() {
    if (!import.meta.client || !('speechSynthesis' in window)) return
    held = []
    speechSynthesis.cancel()
    speaking.value = null
  }

  function speak(id: string, markdown: string) {
    stop()
    const chunks = speechChunks(speechText(markdown))
    if (!chunks.length) return
    const voice = pickVoice()
    speaking.value = id
    held = chunks.map((text, i) => {
      const u = new SpeechSynthesisUtterance(text)
      if (voice) u.voice = voice
      u.lang = voice?.lang ?? 'en-US'
      const done = () => {
        if (speaking.value === id && held.includes(u)) stop()
      }
      if (i === chunks.length - 1) u.onend = done
      u.onerror = (e) => {
        if (e.error !== 'interrupted' && e.error !== 'canceled') done()
      }
      return u
    })
    for (const u of held) speechSynthesis.speak(u)
  }

  function toggle(id: string, markdown: string) {
    if (speaking.value === id) stop()
    else speak(id, markdown)
  }

  return { available, speaking, init, speak, stop, toggle }
}
