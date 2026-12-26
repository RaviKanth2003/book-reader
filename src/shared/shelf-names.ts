// F-057 AC-7: the rules of a shelf's name, pure. The page uses them for its inline messages; main
// checks every name again with the same functions and saves its own cleaned form.

export const MAX_SHELVES = 30
/** In code points. */
export const MAX_SHELF_NAME = 40

export type ShelfNameProblem = 'empty' | 'too-long' | 'taken'

/** Control characters, and the bidirectional overrides and isolates (U+202A–202E, U+2066–2069). */
const HIDDEN = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu

/** White space becomes one space, hidden characters go, the ends are trimmed. Cleaning twice changes nothing. */
export function cleanShelfName(name: string): string {
  return name.replace(/\s/g, ' ').replace(HIDDEN, '').replace(/ +/g, ' ').trim()
}

const sameForm = (name: string): string => name.normalize('NFC').toLowerCase()

/** What is wrong with a cleaned name; `others` are the names of the other shelves. */
export function checkShelfName(name: string, others: readonly string[]): ShelfNameProblem | null {
  const cleaned = cleanShelfName(name)
  if (cleaned === '') return 'empty'
  if ([...cleaned].length > MAX_SHELF_NAME) return 'too-long'
  const form = sameForm(cleaned)
  return others.some((other) => sameForm(other) === form) ? 'taken' : null
}
