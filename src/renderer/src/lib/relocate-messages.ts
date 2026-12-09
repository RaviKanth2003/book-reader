// The toasts of F-030's "Relocate book…" (the texts of the spec's ACs, D1 for the failure). Pure.

/** AC-1: the saved data now follows the moved file. */
export function relocatedMessage(newName: string): string {
  return `Reconnected "${newName}" to its highlights and reading position.`
}

/** AC-2: the chosen file isn't the book the saved data was made on. */
export function differentBookMessage(newName: string, oldName: string): string {
  return `"${newName}" isn't the same book as "${oldName}" (its pages or size differ), so nothing was changed.`
}

/** AC-3: the chosen file has highlights of its own (no merge). */
export function hasHighlightsMessage(newName: string): string {
  return `"${newName}" already has highlights of its own, so nothing was changed.`
}

/** AC-4: the old saved data was written by a newer Book Reader. */
export function newerDataMessage(oldName: string): string {
  return `The saved data for "${oldName}" is from a newer version of Book Reader, so it can't be moved.`
}

/** AC-4 (D1): a save failed; nothing is lost and a second try works. */
export function relocateFailedMessage(oldName: string): string {
  return `Couldn't reconnect "${oldName}": a saved file couldn't be written. Its highlights and reading position are safe. Please try again.`
}

/** The old file is back where it was (no relocate needed), or its card left Recent meanwhile. */
function notMissingMessage(oldName: string): string {
  return `"${oldName}" is back where it was, so there is nothing to reconnect.`
}

function notRecentMessage(oldName: string): string {
  return `"${oldName}" is no longer in Recent, so there is nothing to reconnect.`
}

/** The chosen file was deleted or moved before the data moved. */
function notFoundMessage(newName: string): string {
  return `"${newName}" wasn't found any more (it may have been moved or deleted), so nothing was changed.`
}

/** Main's refusal reason in a rejected relocate call, or undefined for any other error. */
export function relocateRefusalReason(error: unknown): string | undefined {
  const text = error instanceof Error ? error.message : ''
  return /was refused: "[^"]*" \(([a-z-]+)\)/.exec(text)?.[1]
}

/** The toast for a rejected `book:relocate`: main's refusal reason when there is one, else the write failure. */
export function relocateRejectionMessage(error: unknown, oldName: string, newName: string): string {
  switch (relocateRefusalReason(error)) {
    case 'not-found':
      return notFoundMessage(newName)
    case 'size-differs':
      return differentBookMessage(newName, oldName)
    case 'not-missing':
      return notMissingMessage(oldName)
    case 'not-recent':
      return notRecentMessage(oldName)
    default:
      return relocateFailedMessage(oldName)
  }
}
