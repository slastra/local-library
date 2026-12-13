import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { settings } from './settings'

let db: DatabaseSync | null = null

const SCHEMA = `
CREATE TABLE IF NOT EXISTS chats (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  asker TEXT NOT NULL DEFAULT '',
  listed INTEGER NOT NULL DEFAULT 1,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  role TEXT NOT NULL,
  status TEXT NOT NULL,
  parts TEXT NOT NULL DEFAULT '[]',
  sources TEXT NOT NULL DEFAULT '[]',
  token TEXT NOT NULL DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 0,
  gen INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  created_at INTEGER NOT NULL,
  finished_at INTEGER
);
CREATE INDEX IF NOT EXISTS messages_chat ON messages(chat_id, seq);
CREATE INDEX IF NOT EXISTS messages_status ON messages(status, created_at);
CREATE INDEX IF NOT EXISTS chats_feed ON chats(listed, hidden, updated_at);
-- The feed counts each conversation's answers; without this it scans every answer per row.
CREATE INDEX IF NOT EXISTS messages_chat_role ON messages(chat_id, role, status, seq);
CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  color TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS house_items (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  shelf TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing',
  text TEXT NOT NULL DEFAULT '',
  words INTEGER NOT NULL DEFAULT 0,
  asker TEXT NOT NULL DEFAULT '',
  person_id TEXT,
  token TEXT NOT NULL DEFAULT '',
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS house_items_new ON house_items(hidden, created_at);
CREATE TABLE IF NOT EXISTS house_files (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES house_items(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  path TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS house_files_item ON house_files(item_id, seq);
CREATE VIRTUAL TABLE IF NOT EXISTS house_fts USING fts5(
  title, note, text, item_id UNINDEXED, tokenize = 'porter unicode61'
);
CREATE VIRTUAL TABLE IF NOT EXISTS qa_fts USING fts5(
  question, answer, chat_id UNINDEXED, tokenize = 'porter unicode61'
);
`

export function openDb(path: string = settings.dbPath): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const d = new DatabaseSync(path)
  d.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;')
  d.exec(SCHEMA)
  addColumn(d, 'chats', 'person_id', 'TEXT')
  // 1 for a note written in the library's editor rather than uploaded.
  addColumn(d, 'house_items', 'written', 'INTEGER NOT NULL DEFAULT 0')
  // Written notes were first saved with a kind the shelf does not have.
  d.exec('UPDATE house_items SET kind = \'text\' WHERE kind = \'note\'')
  // Keeps the query planner's statistics current; cheap when nothing changed.
  d.exec('PRAGMA optimize = 0x10002')
  return d
}

/** Add a column to a table made before it existed; nothing when it is already there. */
function addColumn(d: DatabaseSync, table: string, column: string, type: string) {
  const have = d.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
  if (!have.some(c => c.name === column)) d.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`)
}

export function getDb(): DatabaseSync {
  if (!db) db = openDb()
  return db
}

/** Tests point the store at their own database. */
export function useDb(d: DatabaseSync | null) {
  if (db && db !== d) db.close()
  db = d
}
