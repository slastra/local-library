// Turning an answer or an article into text worth listening to. Pure, so it is tested.

/** Markdown to plain sentences: no markup, no citation asides, no table bars. */
export function speechText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    // Pictures (the reader's use <…> targets, which may hold brackets) and inline formulas.
    .replace(/!\[[^\]]*\]\(<[^>]*>\)/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/`\$[^`]*\$`/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // "(Source: Wikipedia: Bowline)" is for the eye. One level of inner brackets is allowed.
    .replace(/\s*\(Sources?:(?:[^()]|\([^()]*\))*\)/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^#{1,6}\s+(.*)$/gm, '$1.')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm, ' ')
    .replace(/\s*\|\s*/g, ', ')
    .replace(/(\*\*|__|\*|_|`|~~)/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/([^.!?:;,\n])\n/g, '$1.\n')
    .replace(/\.{2,}\n/g, '.\n')
    .trim()
}

/**
 * Short pieces, split at sentence ends. Phones cut off or refuse long utterances, and short
 * ones make Stop take effect at once.
 */
export function speechChunks(text: string, max = 220): string[] {
  const out: string[] = []
  let cur = ''
  const push = () => {
    if (cur.trim()) out.push(cur.trim())
    cur = ''
  }
  for (const sentence of text.split(/(?<=[.!?;:])\s+|\n+/)) {
    let s = sentence.trim()
    if (!s) continue
    while (s.length > max) {
      push()
      let cut = s.lastIndexOf(', ', max)
      if (cut < max / 2) cut = s.lastIndexOf(' ', max)
      if (cut < 1) cut = max
      out.push(s.slice(0, cut + 1).trim())
      s = s.slice(cut + 1).trim()
    }
    if (cur && cur.length + s.length + 1 > max) push()
    cur = cur ? `${cur} ${s}` : s
  }
  push()
  return out
}
