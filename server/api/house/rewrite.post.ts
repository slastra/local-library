import { z } from 'zod'
import { REWRITE_MAX_CHARS, REWRITE_MODES } from '../../../shared/utils/rewrite'
import { allow } from '../../utils/rate'
import { rewrite } from '../../utils/rewrite'

const schema = z.object({
  mode: z.enum(REWRITE_MODES),
  text: z.string().min(1).max(REWRITE_MAX_CHARS)
})

// Ask the AI to rewrite a few lines of a note. It waits for an answer that is running, then
// goes ahead of the questions still waiting.
export default defineEventHandler(async (event) => {
  const parsed = schema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: `Select some text, up to ${REWRITE_MAX_CHARS.toLocaleString('en-US')} characters` })
  if (!allow(`rewrite:${getRequestIP(event) ?? 'unknown'}`, 60, 3_600_000)) {
    throw createError({ statusCode: 429, statusMessage: 'That is a lot of rewriting for one hour. Try again later.' })
  }
  const abort = new AbortController()
  event.node.req.on('close', () => abort.abort())
  try {
    return { text: await rewrite(parsed.data.mode, parsed.data.text, abort.signal) }
  } catch (e) {
    if (abort.signal.aborted) return { text: '' }
    console.warn('[rewrite]', e instanceof Error ? e.message : e)
    throw createError({ statusCode: 503, statusMessage: 'The AI could not do that just now. Try again.' })
  }
})
