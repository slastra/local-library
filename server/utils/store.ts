import { randomUUID } from 'node:crypto'
import type { UIMessage } from 'ai'
import type { AboutRef, ChatDetail, ChatSummary, DisplayMessage, MessageStatus, PastAnswer, SourceRef } from '../../shared/types/library'
import { ABOUT_PART, answerText, toDisplayParts } from '../../shared/utils/display'
import { getDb } from './db'

type Parts = UIMessage['parts']

interface MessageRow {
  id: string
  chat_id: string
  seq: number
  role: 'user' | 'assistant'
  status: MessageStatus
  parts: string
  sources: string
  token: string
  attempts: number
  gen: number
  error: string | null
  created_at: number
  finished_at: number | null
}

interface ChatRow {
  id: string
  title: string
  asker: string
  person_id: string | null
  listed: number
  hidden: number
  created_at: number
  updated_at: number
}

export interface Job {
  messageId: string
  chatId: string
  gen: number
  /** The conversation before this answer, with full tool outputs. */
  history: UIMessage[]
}

export class StoreError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

const REV_SPAN = 1_000_000
/** rev = gen * span + counter: 0 while queued, 1.. while running, span - 1 once finished. */
export function revFor(gen: number, counter: number): number {
  return gen * REV_SPAN + Math.min(counter, REV_SPAN - 1)
}
const FINAL = REV_SPAN - 1

function all<T>(sql: string, ...args: (string | number | null)[]): T[] {
  return getDb().prepare(sql).all(...args) as T[]
}
function get<T>(sql: string, ...args: (string | number | null)[]): T | undefined {
  return getDb().prepare(sql).get(...args) as T | undefined
}
function run(sql: string, ...args: (string | number | null)[]) {
  return getDb().prepare(sql).run(...args)
}
function tx<T>(fn: () => T): T {
  const d = getDb()
  d.exec('BEGIN IMMEDIATE')
  try {
    const out = fn()
    d.exec('COMMIT')
    return out
  } catch (e) {
    d.exec('ROLLBACK')
    throw e
  }
}

function titleOf(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length > 90 ? `${t.slice(0, 87).trimEnd()}…` : t
}

function insertTurn(chatId: string, text: string, token: string, now: number, about?: AboutRef): string {
  const seq = get<{ n: number }>('SELECT COALESCE(MAX(seq), 0) AS n FROM messages WHERE chat_id = ?', chatId)!.n
  run(
    'INSERT INTO messages (id, chat_id, seq, role, status, parts, token, created_at, finished_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    randomUUID(), chatId, seq + 1, 'user', 'done', JSON.stringify(about ? [{ type: ABOUT_PART, data: about }, { type: 'text', text }] : [{ type: 'text', text }]), token, now, now
  )
  const id = randomUUID()
  run(
    'INSERT INTO messages (id, chat_id, seq, role, status, token, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, chatId, seq + 2, 'assistant', 'queued', token, now
  )
  run('UPDATE chats SET updated_at = ? WHERE id = ?', now, chatId)
  return id
}

export function pendingCount(): number {
  return get<{ n: number }>(`SELECT COUNT(*) AS n FROM messages WHERE status IN ('queued', 'running')`)!.n
}

export function hasPending(token: string): boolean {
  if (!token) return false
  return !!get(`SELECT 1 FROM messages WHERE token = ? AND status IN ('queued', 'running') LIMIT 1`, token)
}

export function createQuestion(q: { text: string, asker?: string, personId?: string, token?: string, listed?: boolean, about?: AboutRef }): { chatId: string, messageId: string } {
  return tx(() => {
    const now = Date.now()
    const chatId = randomUUID()
    run(
      'INSERT INTO chats (id, title, asker, person_id, listed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      chatId, titleOf(q.text), (q.asker ?? '').slice(0, 40), q.personId ?? null, q.listed === false ? 0 : 1, now, now
    )
    return { chatId, messageId: insertTurn(chatId, q.text, q.token ?? '', now, q.about) }
  })
}

export function addFollowUp(chatId: string, q: { text: string, token?: string }): string {
  return tx(() => {
    const chat = get<ChatRow>('SELECT * FROM chats WHERE id = ?', chatId)
    if (!chat || chat.hidden) throw new StoreError(404, 'Conversation not found')
    if (get(`SELECT 1 FROM messages WHERE chat_id = ? AND status IN ('queued', 'running') LIMIT 1`, chatId)) {
      throw new StoreError(409, 'This conversation is still being answered')
    }
    return insertTurn(chatId, q.text, q.token ?? '', Date.now())
  })
}

function historyBefore(row: MessageRow): UIMessage[] {
  const rows = all<MessageRow>(
    `SELECT * FROM messages WHERE chat_id = ? AND seq < ? AND status IN ('done', 'stopped') ORDER BY seq`, row.chat_id, row.seq
  )
  return rows.map(r => ({ id: r.id, role: r.role, parts: JSON.parse(r.parts) as Parts }))
}

/** Take the oldest waiting answer and mark it running. */
export function claimNext(): Job | null {
  return tx(() => {
    const row = get<MessageRow>(`SELECT * FROM messages WHERE status = 'queued' ORDER BY created_at, rowid LIMIT 1`)
    if (!row) return null
    run(`UPDATE messages SET status = 'running', attempts = attempts + 1, parts = '[]', sources = '[]', error = NULL WHERE id = ?`, row.id)
    return { messageId: row.id, chatId: row.chat_id, gen: row.gen, history: historyBefore(row) }
  })
}

export function queueState(): { running: string | null, waiting: string[] } {
  const rows = all<{ id: string, status: string }>(
    `SELECT id, status FROM messages WHERE status IN ('queued', 'running') ORDER BY created_at, rowid`
  )
  return {
    running: rows.find(r => r.status === 'running')?.id ?? null,
    waiting: rows.filter(r => r.status === 'queued').map(r => r.id)
  }
}

export function saveProgress(id: string, parts: Parts) {
  run('UPDATE messages SET parts = ? WHERE id = ?', JSON.stringify(parts), id)
}

export function finish(id: string, status: MessageStatus, parts: Parts, sources: SourceRef[], error?: string) {
  const now = Date.now()
  tx(() => {
    run(
      'UPDATE messages SET status = ?, parts = ?, sources = ?, error = ?, finished_at = ? WHERE id = ?',
      status, JSON.stringify(parts), JSON.stringify(sources), error ?? null, now, id
    )
    const chatId = get<{ chat_id: string }>('SELECT chat_id FROM messages WHERE id = ?', id)?.chat_id
    if (!chatId) return
    run('UPDATE chats SET updated_at = ? WHERE id = ?', now, chatId)
    indexChat(chatId)
  })
}

/** Stop an answer that is still waiting its turn. False when it is not waiting. */
export function stopQueued(id: string): boolean {
  return Number(run(`UPDATE messages SET status = 'stopped', finished_at = ? WHERE id = ? AND status = 'queued'`, Date.now(), id).changes) > 0
}

/** An answer whose work failed outright keeps what it wrote and shows an error. False when it was not running. */
export function failRunning(id: string, error: string): boolean {
  return Number(run(`UPDATE messages SET status = 'error', error = ?, finished_at = ? WHERE id = ? AND status = 'running'`, error, Date.now(), id).changes) > 0
}

/** After a restart: an answer that was mid-flight gets one more try, then an error. */
export function recoverOnBoot(): number {
  run(`UPDATE messages SET status = 'error', error = 'The server restarted twice while answering. Try again.', finished_at = ?
       WHERE status = 'running' AND attempts >= 2`, Date.now())
  return Number(run(`UPDATE messages SET status = 'queued', gen = gen + 1 WHERE status = 'running'`).changes)
}

/**
 * Put a failed or stopped answer back in the queue, owned by the device that asked again.
 * Returns false when it is not retryable.
 */
export function requeue(id: string, token = ''): boolean {
  return Number(run(
    `UPDATE messages SET status = 'queued', gen = gen + 1, attempts = 0, parts = '[]', sources = '[]', error = NULL, finished_at = NULL,
     token = CASE WHEN ? = '' THEN token ELSE ? END
     WHERE id = ? AND role = 'assistant' AND status IN ('error', 'stopped')`, token, token, id
  ).changes) > 0
}

export function messageOwner(id: string): { chatId: string, token: string, status: MessageStatus } | null {
  const r = get<MessageRow>('SELECT * FROM messages WHERE id = ?', id)
  return r ? { chatId: r.chat_id, token: r.token, status: r.status } : null
}

function toDisplay(r: MessageRow): DisplayMessage {
  const counter = r.status === 'queued' ? 0 : r.status === 'running' ? 1 : FINAL
  const m: DisplayMessage = {
    id: r.id,
    role: r.role,
    parts: toDisplayParts(JSON.parse(r.parts) as Parts),
    chatId: r.chat_id,
    status: r.status,
    rev: revFor(r.gen, counter),
    sources: JSON.parse(r.sources) as SourceRef[],
    createdAt: r.created_at
  }
  if (r.error) m.error = r.error
  return m
}

const SUMMARY = `
SELECT c.*, (SELECT status FROM messages m WHERE m.chat_id = c.id AND m.role = 'assistant' ORDER BY seq DESC LIMIT 1) AS status,
       (SELECT COUNT(*) FROM messages m WHERE m.chat_id = c.id AND m.role = 'assistant' AND m.status = 'done') AS answers
FROM chats c`

function toSummary(c: ChatRow & { status: MessageStatus | null, answers: number }): ChatSummary {
  const summary: ChatSummary = { id: c.id, title: c.title, asker: c.asker, createdAt: c.created_at, updatedAt: c.updated_at, status: c.status ?? 'done', answers: c.answers }
  if (c.person_id) summary.personId = c.person_id
  return summary
}

export function getChat(id: string, opts: { includeHidden?: boolean } = {}): ChatDetail | null {
  const c = get<ChatRow & { status: MessageStatus | null, answers: number }>(`${SUMMARY} WHERE c.id = ?`, id)
  if (!c || (c.hidden && !opts.includeHidden)) return null
  const rows = all<MessageRow>('SELECT * FROM messages WHERE chat_id = ? ORDER BY seq', id)
  return { chat: { ...toSummary(c), listed: !!c.listed }, messages: rows.map(toDisplay) }
}

/** A conversation's title and whether it is shared; null when it is gone or hidden. */
export function chatInfo(id: string): { title: string, listed: boolean } | null {
  const c = get<{ title: string, listed: number, hidden: number }>('SELECT title, listed, hidden FROM chats WHERE id = ?', id)
  return c && !c.hidden ? { title: c.title, listed: !!c.listed } : null
}

export function getDisplayMessage(id: string): DisplayMessage | null {
  const r = get<MessageRow>('SELECT * FROM messages WHERE id = ?', id)
  return r ? toDisplay(r) : null
}

export interface AdminChatRow {
  id: string
  title: string
  asker: string
  personId: string | null
  listed: number
  hidden: number
  createdAt: number
  updatedAt: number
}

export interface AnswerRecord {
  status: MessageStatus
  parts: Parts
  sources: SourceRef[]
  error: string | null
  createdAt: number
  finishedAt: number | null
}

/** How many conversations the shared list shows, wherever it is read from. */
export const FEED_SIZE = 50

export function listFeed(limit = FEED_SIZE, opts: { all?: boolean } = {}): ChatSummary[] {
  const where = opts.all ? '' : 'WHERE c.listed = 1 AND c.hidden = 0'
  return all<ChatRow & { status: MessageStatus | null, answers: number }>(
    `${SUMMARY} ${where} ORDER BY c.updated_at DESC LIMIT ?`, limit
  ).map(toSummary)
}

/** All conversations for the local admin page, including unlisted and hidden ones. */
export function listAdminChats(limit = 500): AdminChatRow[] {
  return all<AdminChatRow>(
    'SELECT id, title, asker, person_id AS personId, listed, hidden, created_at AS createdAt, updated_at AS updatedAt FROM chats ORDER BY updated_at DESC LIMIT ?', limit
  )
}

/** The latest assistant answer for a conversation, with full unstripped tool parts. */
export function getLastAnswer(chatId: string): AnswerRecord | null {
  const r = get<MessageRow>(
    `SELECT * FROM messages WHERE chat_id = ? AND role = 'assistant' ORDER BY seq DESC LIMIT 1`, chatId
  )
  if (!r) return null
  return {
    status: r.status,
    parts: JSON.parse(r.parts) as Parts,
    sources: JSON.parse(r.sources) as SourceRef[],
    error: r.error,
    createdAt: r.created_at,
    finishedAt: r.finished_at
  }
}

/** Rebuild the search rows for one conversation: each answered question with its answer. */
export function indexChat(chatId: string) {
  run('DELETE FROM qa_fts WHERE chat_id = ?', chatId)
  const c = get<ChatRow>('SELECT * FROM chats WHERE id = ?', chatId)
  if (!c || !c.listed || c.hidden) return
  const rows = all<MessageRow>('SELECT * FROM messages WHERE chat_id = ? ORDER BY seq', chatId)
  let question = ''
  for (const r of rows) {
    const text = answerText(JSON.parse(r.parts) as Parts)
    if (r.role === 'user') question = text
    else if (r.status === 'done' && text) run('INSERT INTO qa_fts (question, answer, chat_id) VALUES (?, ?, ?)', question, text, chatId)
  }
}

export function ftsQuery(q: string, joiner: string): string {
  const words = q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
  return words.filter(w => w.length > 1).slice(0, 12).map(w => `"${w}"`).join(joiner)
}

/** Past answers matching the words: all of them first, any of them as a fallback. */
export function searchAnswers(q: string, limit = 5): PastAnswer[] {
  for (const joiner of [' AND ', ' OR ']) {
    const match = ftsQuery(q, joiner)
    if (!match) return []
    const rows = all<{ chat_id: string, question: string, excerpt: string }>(
      `SELECT chat_id, question, snippet(qa_fts, 1, '', '', '…', 28) AS excerpt
       FROM qa_fts WHERE qa_fts MATCH ? ORDER BY bm25(qa_fts, 4.0, 1.0) LIMIT ?`, match, limit
    )
    if (rows.length) return rows.map(r => ({ chatId: r.chat_id, question: r.question, excerpt: r.excerpt }))
  }
  return []
}

export function setHidden(chatId: string, hidden: boolean): boolean {
  const ok = Number(run('UPDATE chats SET hidden = ? WHERE id = ?', hidden ? 1 : 0, chatId).changes) > 0
  if (ok) indexChat(chatId)
  return ok
}

export function deleteChat(chatId: string): boolean {
  run('DELETE FROM qa_fts WHERE chat_id = ?', chatId)
  return Number(run('DELETE FROM chats WHERE id = ?', chatId).changes) > 0
}

/** "Don't save this one" conversations go away a day after their last activity. */
export function purgeUnlisted(olderThanMs: number): number {
  const cutoff = Date.now() - olderThanMs
  return Number(run(
    `DELETE FROM chats WHERE listed = 0 AND updated_at < ?
     AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.chat_id = chats.id AND m.status IN ('queued', 'running'))`, cutoff
  ).changes)
}
