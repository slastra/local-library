import { z } from 'zod'
import { reportPresence } from '../utils/hub'

const schema = z.object({
  tab: z.string().regex(/^[\w-]{8,64}$/),
  personId: z.string().max(64).nullable().optional(),
  device: z.string().max(64).optional(),
  show: z.boolean().optional(),
  where: z.object({
    kind: z.string().max(20),
    label: z.string().max(300).optional(),
    path: z.string().max(1000).optional(),
    chatId: z.string().max(64).optional()
  }).nullable().optional(),
  typing: z.string().max(64).nullable().optional()
})

// A tab reports who it is, which page it shows, or that it is typing. Presence is kept in
// memory and goes out over the live stream; nothing here is saved.
export default defineEventHandler(async (event) => {
  const parsed = schema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400 })
  const { tab, where, ...rest } = parsed.data
  reportPresence(tab, { ...rest, where: where as Parameters<typeof reportPresence>[1]['where'] })
  return { ok: true }
})
