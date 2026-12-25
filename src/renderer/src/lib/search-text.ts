// F-014: search text handling. Pure: no DOM, no I/O.

export interface TextItem {
  str: string
  hasEOL: boolean
}
export interface Normalized {
  text: string
  /** One entry per character of `text`: the item it came from and the offset inside that item. */
  map: Array<{ item: number; offset: number }>
  /**
   * F-049: one entry per character of `text`: that character as the page has it, before
   * lowercasing ('' for the extra units of a character that takes more than one).
   */
  display: string[]
}
/** F-049: a match with the words around it, in the page's own letters. */
export interface Snippet {
  before: string
  match: string
  after: string
}
export const MAX_QUERY_CHARS = 200
export const MAX_MATCHES = 1000

const WHITESPACE = /^\s$/u

/**
 * Items joined in order (a space after `hasEOL`), NFKC, soft hyphens removed, whitespace runs
 * collapsed to one space, lowercased. `map` stays in step with every removal and collapse.
 */
export function normalizeText(items: ReadonlyArray<TextItem>): Normalized {
  const parts: string[] = []
  const map: Array<{ item: number; offset: number }> = []
  const display: string[] = []
  let lastWasSpace = false

  const push = (raw: string, item: number, offset: number): void => {
    for (const source of raw.normalize('NFKC')) {
      let first = true
      for (const ch of source.toLowerCase()) {
        if (ch === '\u00ad') continue
        let out = ch
        if (WHITESPACE.test(ch)) {
          if (lastWasSpace) continue
          lastWasSpace = true
          out = ' '
        } else {
          lastWasSpace = false
        }
        parts.push(out)
        // The text is indexed by UTF-16 units: one map and one display entry per unit.
        for (let i = 0; i < out.length; i++) {
          map.push({ item, offset })
          display.push(first && i === 0 ? (out === ' ' ? ' ' : source) : '')
        }
        first = false
      }
    }
  }

  items.forEach((it, index) => {
    let offset = 0
    for (const ch of it.str) {
      push(ch, index, offset)
      offset += ch.length
    }
    if (it.hasEOL) push(' ', index, it.str.length)
  })
  return { text: parts.join(''), map, display }
}

/** The same steps as the text, trimmed; null when nothing is left. Cut to 200 characters first. */
export function normalizeQuery(query: string): string | null {
  const cut = Array.from(query).slice(0, MAX_QUERY_CHARS).join('')
  const text = normalizeText([{ str: cut, hasEOL: false }]).text.trim()
  return text === '' ? null : text
}

/** Non-overlapping occurrences, left to right, at most `limit`. */
export function findMatches(text: string, query: string, limit: number): Array<{ start: number; end: number }> {
  const found: Array<{ start: number; end: number }> = []
  if (query === '') return found
  let from = 0
  while (found.length < limit) {
    const at = text.indexOf(query, from)
    if (at < 0) break
    found.push({ start: at, end: at + query.length })
    from = at + query.length
  }
  return found
}

const SNIPPET_BEFORE = 30
const SNIPPET_AFTER = 60
const SNIPPET_MATCH = 80

/**
 * F-049: the match `text[start, end)` with up to 30 characters before and 60 after, at most 180 in
 * all. A cut side moves to a word boundary when the window has a space and gets "…"; a match over
 * 80 characters is cut and has no "after". Indexes are on `text`, the output is from `display`.
 */
export function snippetOf(text: string, start: number, end: number, display: readonly string[]): Snippet {
  const cut = (from: number, to: number): string => display.slice(from, to).join('')
  // The page's text without the spaces at its ends: a final line end is not a cut side.
  let first = 0
  while (first < text.length && text[first] === ' ') first++
  let last = text.length
  while (last > first && text[last - 1] === ' ') last--

  let from = Math.max(first, start - SNIPPET_BEFORE)
  const cutBefore = from > first
  if (cutBefore && text[from - 1] !== ' ') {
    const space = text.indexOf(' ', from)
    if (space >= 0 && space < start) from = space + 1
  }
  const before = (cutBefore ? '…' : '') + cut(from, start)

  if (end - start > SNIPPET_MATCH) return { before, match: `${cut(start, start + SNIPPET_MATCH)}…`, after: '' }

  let to = Math.min(last, end + SNIPPET_AFTER)
  const cutAfter = to < last
  if (cutAfter && text[to] !== ' ') {
    const space = text.lastIndexOf(' ', to - 1)
    if (space >= end) to = space
  }
  return { before, match: cut(start, end), after: cut(end, to) + (cutAfter ? '…' : '') }
}

/** Index of the first match on or after `currentPage`; none: 0 (wrap); no matches: -1. */
export function orderFrom(matches: ReadonlyArray<{ page: number }>, currentPage: number): number {
  if (matches.length === 0) return -1
  const index = matches.findIndex((m) => m.page >= currentPage)
  return index < 0 ? 0 : index
}

/** Next or previous index, wrapping both ways; no matches: -1. */
export function stepIndex(current: number, count: number, dir: 1 | -1): number {
  if (count <= 0) return -1
  return (((current + dir) % count) + count) % count
}
