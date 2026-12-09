// Where an opened book starts (F-012). Pure.
import type { BookStateLoadResult } from '../../../shared/ipc'

/** F-026's reopen at start, or any other way to open a book (dialog, drop, library, second launch). */
export type OpenRoute = 'reopen' | 'other'

/**
 * The reopen route keeps F-026's page (and F-026 shows its own "changed" toast, so `toast` is
 * false). Any other route uses the book's saved page; a changed file opens at page 1 with the
 * toast; no answer (book-state failed) opens at page 1 without one.
 */
export function pageOnOpen(
  route: OpenRoute,
  bookState: Pick<BookStateLoadResult, 'status' | 'page'> | null,
  reopenTarget: { page: number; changed: boolean } | null
): { page: number; toast: boolean } {
  if (route === 'reopen') return { page: reopenTarget?.page ?? 1, toast: false }
  if (bookState === null) return { page: 1, toast: false }
  return bookState.status === 'changed' ? { page: 1, toast: true } : { page: bookState.page, toast: false }
}
