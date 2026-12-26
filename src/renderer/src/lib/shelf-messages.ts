// F-057: the words of the reader's own shelves. Pure.
import type { ShelfRefusal } from '../../../shared/ipc'
import type { ShelfNameProblem } from '../../../shared/shelf-names'

export const SHELF_LIMIT_HINT = 'Book Reader can keep up to 30 shelves.'
export const BOOK_NOT_SHELVED = "Couldn't put this book on the shelf. Rescan the library and try again."

export const NAME_PROBLEMS: Record<ShelfNameProblem, string> = {
  empty: 'Give the shelf a name.',
  'too-long': 'Use at most 40 characters.',
  taken: 'You already have a shelf with that name.'
}

export const deletedShelfMessage = (name: string): string => `Deleted the shelf "${name}". Your books are untouched.`

export const shelfNotChangedMessage = (name: string): string =>
  `Couldn't change the shelf "${name}". Book Reader's settings can't be written.`

/** Undo of a delete was refused. */
export function notRestoredMessage(name: string, reason: ShelfRefusal): string {
  if (reason === 'limit') return `Couldn't bring back "${name}": you already have 30 shelves.`
  if (reason === 'name-taken') return `Couldn't bring back "${name}": another shelf has that name now.`
  return shelfNotChangedMessage(name)
}
