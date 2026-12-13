import type { UIMessage } from 'ai'

export type MessageStatus = 'queued' | 'running' | 'done' | 'error' | 'stopped'

/** An article the model opened while answering. */
export interface SourceRef {
  library: string
  path: string
  title: string
  /** The library's display name, e.g. "WikiMed". */
  source: string
}

/** What clients get for one message: the UI parts with tool outputs cut down to a summary. */
/** The article a question was asked about, from the reader's ask panel. */
export interface AboutRef {
  library: string
  path: string
  title: string
  source: string
}

export interface DisplayMessage extends UIMessage {
  chatId: string
  status: MessageStatus
  /** Rises with every published change; a client ignores anything older than what it holds. */
  rev: number
  sources: SourceRef[]
  createdAt: number
  error?: string
}

export interface ChatSummary {
  id: string
  title: string
  asker: string
  /** The household member who asked, when they picked themselves. */
  personId?: string
  createdAt: number
  updatedAt: number
  /** Status of the newest answer in the conversation. */
  status: MessageStatus
  answers: number
}

export interface ChatDetail {
  chat: ChatSummary & { listed: boolean }
  messages: DisplayMessage[]
}

/** asleep: model unloaded; waking: loading for a question; down: llama-server is not running. */
export type ModelState = 'asleep' | 'waking' | 'ready' | 'answering' | 'down'

export interface QueueState {
  running: string | null
  waiting: string[]
}

/** Someone in the household. */
export interface Person {
  id: string
  name: string
  color: string
}

/** Where someone is in the library, as the "Here now" list shows it. */
export interface Where {
  kind: 'home' | 'questions' | 'chat' | 'read' | 'search' | 'shelves' | 'guide' | 'house' | 'other' | 'private'
  label: string
  path?: string
  /** The conversation, when kind is chat. */
  chatId?: string
}

/** Someone from the household who has the library open, and where. */
export interface Present {
  id: string
  name: string
  color: string
  /** Each place they have open, most recently used first. Empty when they keep that to themselves. */
  places: Where[]
  /** A conversation id while they type a follow-up there, or "new" for a new question. */
  typing?: string
}

export interface PresenceState {
  people: Present[]
  /** Devices with the library open whose person is not picked. */
  guests: number
}

export interface Snapshot {
  presence: PresenceState
  people: Person[]
  feed: ChatSummary[]
  queue: QueueState
  model: ModelState
  chat: ChatDetail | null
}

/** Tool output summaries, as toDisplay() writes them into tool parts. */
export interface SearchSummary {
  kind: 'search'
  total: number
  hits: Array<Pick<SourceRef, 'library' | 'path' | 'title' | 'source'>>
}
export interface ReadSummary {
  kind: 'read'
  library: string
  path: string
  title: string
  source: string
  section?: string
}
export interface TitleSummary {
  kind: 'titles'
  library: string
  titles: Array<{ title: string, path: string }>
}
export interface OtherSummary {
  kind: 'other'
}
export type ToolSummary = SearchSummary | ReadSummary | TitleSummary | OtherSummary

export interface Hit {
  library: string
  source: string
  title: string
  path: string
  snippet?: string
  words?: number
  title_match?: boolean
  /** Added by the app's search: the shelf and kind of the hit's collection. */
  shelf?: string
  kind?: string
}

export interface SearchResults {
  query: string
  total: number
  hits: Hit[]
  titles?: Hit[]
  documents?: Hit[]
  next_offset?: number
}

export interface Section {
  n: number
  level: number
  title: string
  start: number
  end: number
}

export interface Page {
  library: string
  source: string
  path: string
  title: string
  text: string
  offset: number
  next_offset: number
  total_chars: number
  outline?: Section[]
  section?: Section
  /** Set when the entry is more than text: a PDF, videos, or a small app of its own. */
  media?: PageMedia
}

/** A video from a YouTube-channel collection, with its files as addresses under /kiwix. */
export interface Video {
  slug: string
  title: string
  description: string
  src: string
  poster?: string
  /** Seconds. */
  duration?: number
  subtitles: Array<{ src: string, lang: string, label: string }>
  chapters: Array<{ start: number, title: string }>
}

export type PageMedia
  /** The PDF itself; `text` is false when it has no text layer (scanned pages). */
  = | { kind: 'pdf', src: string, text: boolean }
  /** One video, or a playlist of them (the first one plays). */
    | { kind: 'video', videos: Video[], playlist?: string }
  /** A page that only works as its own little app (a simulation, a file library). */
    | { kind: 'app', src: string }

export interface PastAnswer {
  chatId: string
  question: string
  excerpt: string
}

/** A file in something the household added. */
export interface HouseFile {
  id: string
  name: string
  mime: string
  size: number
  /** Where the page loads it from. */
  url: string
  inline: boolean
}

/** Something the household added to the House shelf. */
export interface HouseItem {
  id: string
  title: string
  note: string
  /** A shelf it also belongs on, or empty for the House shelf only. */
  shelf: string
  kind: import('../utils/house').HouseKind
  /** processing: its text is still being read. scanned: a PDF without a text layer. */
  status: 'processing' | 'ready' | 'scanned'
  words: number
  asker: string
  personId?: string
  hidden?: boolean
  /** Written in the library's editor: its text is note.md, and its pictures sit inside it. */
  written?: boolean
  /** The start of its text, as plain words, for its card. */
  excerpt?: string
  createdAt: number
  updatedAt: number
  files: HouseFile[]
}

export interface HouseDetail extends HouseItem {
  /** The text of each note file, by file id, for showing it in the page. */
  texts: Record<string, string>
}

/** A House shelf match in search. */
export interface HouseHit {
  id: string
  title: string
  snippet: string
  shelf: string
  kind: import('../utils/house').HouseKind
  words: number
  asker: string
}
