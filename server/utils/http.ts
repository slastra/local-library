import type { H3Event } from 'h3'
import { createError, getRequestIP, readBody } from 'h3'
import { z } from 'zod'
import type { AboutRef, Page } from '../../shared/types/library'
import { callLibrary, probeModel } from './llm'
import { getPerson } from './people'
import { limits } from './settings'
import { StoreError, hasPending, pendingCount } from './store'
import { isWorking } from './worker'

const askSchema = z.object({
  text: z.string().trim().min(1, 'Type a question first').max(limits.questionChars, `Keep it under ${limits.questionChars} characters`),
  asker: z.string().trim().max(40).optional(),
  personId: z.string().max(64).optional(),
  token: z.string().max(64).optional(),
  listed: z.boolean().optional(),
  /** The article the reader has open, when the question comes from the reader's ask panel. */
  about: z.object({ library: z.string().min(1).max(200), path: z.string().min(1).max(1000) }).optional()
})

export type Ask = Omit<z.infer<typeof askSchema>, 'about'> & { token: string, about?: AboutRef }

/** Validate a question and apply the limits that keep one device from filling the queue. */
export async function readAsk(event: H3Event): Promise<Ask> {
  const parsed = askSchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.issues[0]?.message ?? 'Bad request' })
  // Without a device token, fall back to the address so the limit still holds.
  const token = parsed.data.token || `ip:${getRequestIP(event) ?? 'unknown'}`
  if (hasPending(token)) throw createError({ statusCode: 429, statusMessage: 'Your last question is still being answered. Wait for it to finish.' })
  if (pendingCount() >= limits.queue) throw createError({ statusCode: 429, statusMessage: 'Too many questions are waiting. Try again in a few minutes.' })
  // While the model is being restarted for another question it looks switched off; it is not.
  if (!isWorking() && await probeModel() === 'down') throw createError({ statusCode: 503, statusMessage: 'The AI is switched off right now. Search and the reader still work.' })
  // A picked person's name is the household list's, not whatever the device sent.
  const person = getPerson(parsed.data.personId)
  const who = person ? { personId: person.id, asker: person.name } : { personId: undefined, asker: parsed.data.asker }
  return { ...parsed.data, ...who, token, about: parsed.data.about && await articleRef(parsed.data.about) }
}

/** Look the article up, so its title and source are the library's words and not the client's. */
async function articleRef(ref: { library: string, path: string }): Promise<AboutRef> {
  try {
    const page = await callLibrary<Page>('read_article', { ...ref, max_chars: 1000 })
    return { library: page.library ?? ref.library, path: page.path ?? ref.path, title: page.title, source: page.source }
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'That article could not be opened' })
  }
}

/** True only for requests made on the machine itself. Uses the socket, never a header. */
export function isLocal(event: H3Event): boolean {
  const addr = event.node.req.socket.remoteAddress ?? ''
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1'
}

export function requireLocal(event: H3Event) {
  if (!isLocal(event)) throw createError({ statusCode: 403, statusMessage: 'Only available on the library computer itself' })
}

export function storeError(e: unknown): never {
  if (e instanceof StoreError) throw createError({ statusCode: e.status, statusMessage: e.message })
  throw e
}
