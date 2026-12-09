// The start flow (F-026, changed by learner decision D20): once session.json's view has arrived,
// the start ends and the Library shows; the last book is never reopened on its own (it stays
// first in Recent). Pure wiring with injected dependencies.
import type { OpenOutcome } from '../../../../shared/e2e'
import type { SavedResult, SessionView } from '../../../../shared/ipc'
import type { OpenBookStore } from '../../stores/open-book-store'

export interface StartReopenDeps {
  getSession(): Promise<SavedResult<SessionView>>
  books: OpenBookStore
  /** Gets the error's name only; never a path. */
  warn(message: string): void
}

const errorName = (error: unknown): string => (error instanceof Error ? error.name : 'unknown')

/**
 * Always ends `starting` (the Library shows) and returns 'none'. A getSession that rejects → one
 * warn line. The saved `lastBook` is not opened: the reader opens it from Recent, at its saved page.
 * A book opened meanwhile (a PDF from the command line, a second launch) is not touched.
 */
export async function startReopen(deps: StartReopenDeps): Promise<OpenOutcome | 'none'> {
  try {
    await deps.getSession()
  } catch (error) {
    deps.warn(`[reopen] couldn't read the session: ${errorName(error)}`)
  }
  deps.books.getState().setStarting(false)
  return 'none'
}
