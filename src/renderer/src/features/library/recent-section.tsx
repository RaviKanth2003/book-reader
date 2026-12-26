// ADV-12 (F-012): the Library's first focus, on the book Enter should open.
import { useEffect } from 'react'

export const LIBRARY_HEADING_ID = 'library-heading'

/** The element the Library last focused by itself (not the reader). */
let ownFocus: Element | null = null

/** ADV-12: puts the focus on the first Recent card (so Enter opens it). False when there is none. */
export function focusFirstRecentCard(): boolean {
  // F-069: Margin's first focus is Continue reading, else the first book on the shelves.
  const card =
    document.querySelector<HTMLElement>('[data-continue]') ??
    document.querySelector<HTMLElement>('[data-shelf-rows] [data-book-card]') ??
    document.querySelector<HTMLElement>('[data-recent-card] [data-book-card]')
  card?.focus()
  ownFocus = card
  return card !== null
}

const focusUnmoved = (): boolean => {
  const active = document.activeElement
  return active === null || active === document.body || active.id === LIBRARY_HEADING_ID
}

/**
 * ADV-12: when Recent appears, its first card gets the focus (unless the reader moved it). F-069:
 * Continue reading can come later than the books (the list read before a book was opened); the
 * focus follows to it if it is still where the Library put it.
 */
export function useFocusFirstRecent(focusOnShow: boolean, present: boolean, hasContinue = false): void {
  useEffect(() => {
    if (focusOnShow && present && focusUnmoved()) focusFirstRecentCard()
  }, [focusOnShow, present])
  useEffect(() => {
    if (!focusOnShow || !hasContinue) return
    if (focusUnmoved() || document.activeElement === ownFocus) focusFirstRecentCard()
  }, [focusOnShow, hasContinue])
}

