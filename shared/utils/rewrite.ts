// What the House shelf's editor can ask the AI to do with selected text.
export const REWRITE_MODES = ['fix', 'simplify', 'shorter', 'longer', 'summarize'] as const
export type RewriteMode = typeof REWRITE_MODES[number]

/** The most text one rewrite takes: a few paragraphs, so it answers in seconds. */
export const REWRITE_MAX_CHARS = 6000
