// One answer at a time: the model takes a single request, and a visible queue is fairer
// than hidden waiting. Answers belong to the server, not to the browser that asked.
import type { UIMessage } from 'ai'
import type { DisplayMessage } from '../../shared/types/library'
import { collectSources, toDisplayParts } from '../../shared/utils/display'
import { runAnswer } from './answer'
import type { AnswerDeps } from './answer'
import { forgetMessage, publishFeed, publishMessage, publishModel } from './hub'
import { answerDeps, probeModel, restartModel } from './llm'
import { claimNext, failRunning, finish, getDisplayMessage, revFor, saveProgress, stopQueued } from './store'
import type { Job } from './store'

type Parts = UIMessage['parts']

const PUBLISH_EVERY_MS = 150

let current: { job: Job, abort: AbortController } | null = null
let phase: 'idle' | 'waking' | 'answering' = 'idle'
let depsOverride: (() => Promise<AnswerDeps>) | null = null
let idle: Promise<void> = Promise.resolve()

interface ModelControl {
  /** What the model's status says. */
  probe: typeof probeModel
  /** Start the model fresh; false when that is not set up. */
  restart: typeof restartModel
  /** How long to wait for a restarted model. */
  waitMs: number
}
const realModel: ModelControl = { probe: probeModel, restart: restartModel, waitMs: 90_000 }
let control = realModel

/** A model that is always ready: a scripted model must never look at, or restart, the real one. */
const scriptedModel: ModelControl = { probe: async () => 'ready', restart: async () => false, waitMs: 50 }

/** Tests supply a scripted model, and can script the model's status and restarts. */
export function setAnswerDeps(fn: (() => Promise<AnswerDeps>) | null, scripted: Partial<ModelControl> = {}) {
  depsOverride = fn
  control = { ...(fn ? scriptedModel : realModel), ...scripted }
}

/** Wait for a model that was just started (by us, or by systemd after it died) to load. */
async function modelReturns(signal: AbortSignal): Promise<boolean> {
  const until = Date.now() + control.waitMs
  while (!signal.aborted && Date.now() < until) {
    if (await control.probe() === 'ready') return true
    await new Promise(r => setTimeout(r, Math.min(2000, control.waitMs / 10)))
  }
  return false
}

/** Resolves when the queue is empty. */
export function whenIdle(): Promise<void> {
  return idle
}

/** True while an answer is being worked on, which includes restarting the model for it. */
export function isWorking(): boolean {
  return current !== null
}

export function runningMessageId(): string | null {
  return current?.job.messageId ?? null
}

export async function refreshModelState() {
  const probe = await probeModel()
  // While the model loads, its status endpoint can be too slow to answer: trust the job.
  if (phase !== 'idle') publishModel(phase)
  else publishModel(probe)
}

// Short jobs that need the model between answers, such as rewriting a few lines of a note.
// They wait for the answer running now and go before the questions still waiting: they
// take seconds, and someone is watching their own text.
const borrowers: Array<() => void> = []
let lending = false

/** Run fn with the model to itself: after the running answer, before the next one. */
export function borrowModel<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const go = () => {
      lending = true
      ;(async () => {
        if (signal?.aborted) throw new Error('aborted')
        // A sleeping model is started fresh, as for an answer.
        if ((await control.probe()) === 'asleep') {
          publishModel('waking')
          if (await control.restart()) await modelReturns(signal ?? new AbortController().signal)
        }
        return fn()
      })().then(resolve, reject).finally(() => {
        lending = false
        void refreshModelState()
        const next = borrowers.shift()
        if (next) next()
        else pump()
      })
    }
    if (!current && !lending) go()
    else borrowers.push(go)
  })
}

/** Start working through the queue if nothing is running. */
export function pump() {
  if (current || lending) return
  const borrower = borrowers.shift()
  if (borrower) {
    borrower()
    return
  }
  const job = claimNext()
  if (!job) return
  const abort = new AbortController()
  current = { job, abort }
  idle = work(job, abort).catch((e) => {
    console.error('[worker]', e)
    // Whatever failed, the answer must not stay "running": it would block its conversation.
    failRunning(job.messageId, 'Something went wrong while answering. Try again.')
    publishSaved(job.messageId)
  }).finally(() => {
    current = null
    phase = 'idle'
    void refreshModelState()
    publishFeed()
    pump()
  })
}

/** Stop an answer: the running one is cut short; a waiting one never starts. */
export function stopMessage(id: string): boolean {
  if (current?.job.messageId === id) {
    current.abort.abort()
    return true
  }
  if (!stopQueued(id)) return false
  publishSaved(id)
  publishFeed()
  return true
}

/** Send a message's saved state to the tabs showing it, or forget it if its conversation is gone. */
function publishSaved(id: string) {
  const m = getDisplayMessage(id)
  if (m) publishMessage(m)
  else forgetMessage(id)
}

async function work(job: Job, abort: AbortController) {
  const base = getDisplayMessage(job.messageId)
  if (!base) return
  let counter = 1
  let steps = 0
  let lastSent = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  let latest: Parts = []

  const publish = () => {
    timer = null
    lastSent = Date.now()
    const parts = toDisplayParts(latest)
    const m: DisplayMessage = { ...base, parts, status: 'running', rev: revFor(job.gen, ++counter), sources: collectSources(parts) }
    publishMessage(m)
  }

  const wasAsleep = (await control.probe()) === 'asleep'
  phase = wasAsleep ? 'waking' : 'answering'
  publishModel(phase)
  publishMessage({ ...base, status: 'running', rev: revFor(job.gen, counter) })
  publishFeed()

  const attempt = async () => runAnswer(job, abort.signal, (parts) => {
    latest = parts
    if (phase === 'waking') {
      phase = 'answering'
      publishModel(phase)
    }
    // Save at each step boundary: a restart then loses one step at most.
    const n = parts.filter(p => p.type === 'step-start').length
    if (n !== steps) {
      steps = n
      saveProgress(job.messageId, parts)
    }
    if (timer) return
    const wait = lastSent + PUBLISH_EVERY_MS - Date.now()
    if (wait <= 0) publish()
    else timer = setTimeout(publish, wait)
  }, await (depsOverride ?? answerDeps)())

  // A sleeping model is started fresh, so it is sized to the video memory free now.
  if (wasAsleep && await control.restart()) await modelReturns(abort.signal)

  // Where that is not set up the model wakes in place, which can kill it; systemd then
  // starts it again, and the question gets one more try.
  let result = await attempt()
  const wrote = result.parts.some(p => p.type === 'text' || p.type === 'dynamic-tool')
  if (wasAsleep && result.outcome === 'error' && !wrote && await modelReturns(abort.signal)) {
    console.warn('[worker] the model did not survive waking; trying the question again')
    phase = 'waking'
    publishModel(phase)
    result = await attempt()
  }

  if (timer) clearTimeout(timer)
  finish(job.messageId, result.outcome, result.parts, result.sources, result.error)
  publishSaved(job.messageId)
}
