import { clientCount, ping } from '../utils/hub'
import { limits } from '../utils/settings'
import { purgeUnlisted, recoverOnBoot } from '../utils/store'
import { pump, refreshModelState } from '../utils/worker'

export default defineNitroPlugin((nitro) => {
  const requeued = recoverOnBoot()
  if (requeued) console.log(`[library] ${requeued} interrupted answer(s) back in the queue`)
  pump()
  void refreshModelState()

  const timers = [
    setInterval(ping, 20_000),
    // Follow the model closely while someone has a page open, loosely otherwise.
    setInterval(() => { if (clientCount()) void refreshModelState() }, 5_000),
    setInterval(() => { if (!clientCount()) void refreshModelState() }, 60_000),
    setInterval(() => purgeUnlisted(limits.unlistedTtlMs), 3600_000)
  ]
  purgeUnlisted(limits.unlistedTtlMs)
  nitro.hooks.hook('close', () => timers.forEach(clearInterval))
})
