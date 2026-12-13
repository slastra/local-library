import { isLocal } from '../../../utils/http'
import { getLastAnswer } from '../../../utils/store'
import { answerText, libraryToolName } from '../../../../shared/utils/display'

// The last answer in the shape kiwix-mcp's eval/run.py scores. Local only: it is a test hook.
export default defineEventHandler((event) => {
  if (!isLocal(event)) throw createError({ statusCode: 403 })
  const row = getLastAnswer(getRouterParam(event, 'id')!)
  if (!row) throw createError({ statusCode: 404 })
  const calls = row.parts.filter(p => libraryToolName(p)).map((p) => {
    const t = p as unknown as { state: string, input: unknown, output?: { content?: Array<{ text?: string }>, isError?: boolean } }
    const text = t.output?.content?.map(c => c.text ?? '').join('\n') ?? ''
    return { tool: libraryToolName(p), args: t.input, error: t.state !== 'output-available' || !!t.output?.isError, chars: text.length, head: text.split('\n')[0]?.slice(0, 80) }
  })
  return {
    status: row.status,
    answer: answerText(row.parts),
    calls,
    read: row.sources.map(s => ({ title: s.title, source: s.source })),
    seconds: row.finishedAt ? Math.round((row.finishedAt - row.createdAt) / 100) / 10 : null,
    error: row.error
  }
})
