import type { ReadingDirection } from './spreads'

/** The reader's saved choice for the book (F-021) wins, then the book's own hint, then the default. */
export function directionForBook(
  saved: ReadingDirection | null,
  hint: ReadingDirection | null,
  defaultDirection: ReadingDirection
): ReadingDirection {
  return saved ?? hint ?? defaultDirection
}
