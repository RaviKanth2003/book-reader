// Typed failures of the pdf/ module. Callers check `instanceof` or `name`.
import { errorName } from './engine'

export type PdfLoadErrorReason = 'damaged' | 'password'

const LOAD_MESSAGES: Record<PdfLoadErrorReason, string> = {
  damaged: "The file is damaged or isn't a PDF",
  password: 'The file is protected with a password'
}

/** A document couldn't be opened. */
export class PdfLoadError extends Error {
  readonly reason: PdfLoadErrorReason

  constructor(reason: PdfLoadErrorReason, options?: { cause?: unknown }) {
    super(LOAD_MESSAGES[reason], options)
    this.name = 'PdfLoadError'
    this.reason = reason
  }
}

/** One page couldn't be drawn; the rest of the book is fine. */
export class PageRenderError extends Error {
  readonly pageNumber: number

  constructor(pageNumber: number, options?: { cause?: unknown }) {
    super(`Page ${pageNumber} couldn't be displayed`, options)
    this.name = 'PageRenderError'
    this.pageNumber = pageNumber
  }
}

/** PDF.js's PasswordException → 'password'; anything else (InvalidPDFException, unknown) → 'damaged'. */
export function toPdfLoadError(error: unknown): PdfLoadError {
  const reason: PdfLoadErrorReason = errorName(error) === 'PasswordException' ? 'password' : 'damaged'
  return new PdfLoadError(reason, { cause: error })
}
