// The go-to panel's "Set printed page number" and "Use PDF page numbers" (F-040): checks the typed
// number (the rule lives in lib/page-labels.ts), asks main to save the offset, then updates the
// store. Holds no rule of its own. Mirrors book-spread/set-book-direction.ts.
import type { BookPageOffsetResult } from '../../../../shared/ipc'
import { checkPrintedPage } from '../../lib/page-labels'

export type SetOffsetOutcome = { ok: true } | { ok: false; message: string }

export interface SetOffsetDeps {
  bookKey: string | null
  setBookPageOffset(bookKey: string, offset: number): Promise<BookPageOffsetResult>
  setStoreOffset(offset: number): void
  /** Never a path or text: the field and the error name. */
  warn(message: string): void
}

const FAILED = "Couldn't set the page numbers."

/**
 * `input`: the typed printed number of `pdfPage`; null clears the offset ("Use PDF page numbers").
 * The store takes the number main answered, also for a read-only file (it holds for the session).
 */
export async function setPageOffsetFlow(
  input: string | null,
  pdfPage: number,
  deps: SetOffsetDeps
): Promise<SetOffsetOutcome> {
  let offset = 0
  if (input !== null) {
    const checked = checkPrintedPage(input, pdfPage)
    if (!checked.ok) return checked
    offset = checked.offset
  }
  if (deps.bookKey === null) return { ok: false, message: FAILED }
  try {
    const result = await deps.setBookPageOffset(deps.bookKey, offset)
    deps.setStoreOffset(result.pageOffset)
    return { ok: true }
  } catch (error) {
    deps.warn(`[navigation] couldn't save the page offset: ${error instanceof Error ? error.name : 'unknown'}`)
    return { ok: false, message: FAILED }
  }
}
