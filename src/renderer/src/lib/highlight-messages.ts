// The highlights toasts (F-007). They name the book's file, never the key.

/** AC-4: the book's file changed since its highlights were made; they are hidden, not lost. */
export function changedHighlightsMessage(fileName: string, hiddenCount: number): string {
  const hidden = hiddenCount === 1 ? 'its 1 old highlight is hidden' : `its ${hiddenCount} old highlights are hidden`
  return `"${fileName}" has changed since you highlighted it, so ${hidden}. They stay saved; new highlights start a fresh list.`
}

/** AC-5: the book already has the most highlights Book Reader keeps (5,000). */
export function highlightLimitMessage(fileName: string): string {
  return `"${fileName}" already has 5,000 highlights, the most Book Reader keeps for one book.`
}

/** F-010: the highlights panel's line when the book's highlights failed to load. */
export function panelLoadFailedMessage(fileName: string): string {
  return `Couldn't load the highlights of "${fileName}". Close the book and open it again to try once more.`
}

/** F-010 AC-4: the highlights panel's line for a changed file (the toast is changedHighlightsMessage). */
export function panelChangedMessage(hiddenCount: number): string {
  const hidden = hiddenCount === 1 ? 'its 1 old highlight is hidden' : `its ${hiddenCount} old highlights are hidden`
  return `This file has changed since you highlighted it, so ${hidden}.`
}

/** F-047: the toasts of J and K. */
export const LAST_HIGHLIGHT_MESSAGE = 'This is the last highlight.'
export const FIRST_HIGHLIGHT_MESSAGE = 'This is the first highlight.'
export const NO_HIGHLIGHTS_MESSAGE = 'This book has no highlights yet.'
