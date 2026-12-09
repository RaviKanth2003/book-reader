// F-011: why a card shows an error cover, and the word it shows. Pure.
import type { CoverFailure, ReadBookResult } from '../../../shared/ipc'
import { PageRenderError, PdfLoadError } from '../pdf/errors'

export const COVER_FAILURE_LABEL: Record<CoverFailure, string> = {
  damaged: 'Damaged',
  password: 'Password-protected',
  'not-pdf': 'Not a PDF',
  unreadable: "Can't be read"
}

/** PdfLoadError → its reason; PageRenderError → 'damaged'; anything else (a rejection) → 'unreadable'. */
export function coverFailureOf(error: unknown): CoverFailure {
  if (error instanceof PdfLoadError) return error.reason
  if (error instanceof PageRenderError) return 'damaged'
  return 'unreadable'
}

/** null when the read worked, else its reason ('not-pdf' or 'unreadable'). */
export function coverFailureOfRead(result: ReadBookResult): CoverFailure | null {
  return result.ok ? null : result.reason
}
