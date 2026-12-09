// F-014: search text handling. Pure: no DOM, no I/O.

export interface TextItem {
  str: string
  hasEOL: boolean
}
export interface Normalized {
  text: string
  /** One entry per character of `text`: the item it came from and the offset inside that item. */
  map: Array<{ item: number; offset: number }>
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
  let lastWasSpace = false

  const push = (raw: string, item: number, offset: number): void => {
    for (const ch of raw.normalize('NFKC').toLowerCase()) {
      if (ch === '­') continue
      let out = ch
      if (WHITESPACE.test(ch)) {
        if (lastWasSpace) continue
        lastWasSpace = true
        out = ' '
      } else {
        lastWasSpace = false
      }
      parts.push(out)
      // The text is indexed by UTF-16 units: one map entry per unit.
      for (let i = 0; i < out.length; i++) map.push({ item, offset })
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
  return { text: parts.join(''), map }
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
