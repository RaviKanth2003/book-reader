// Where a reopened book opens (F-026). Pure.

/** The §8.1 fingerprint of a book file: PDF.js's fingerprint, the page count and the byte size. */
export interface BookIdentity {
  pageCount: number
  fingerprint: string
  fileSize: number
}

/**
 * The saved page when the file is the one saved (all three of `fingerprint`, `pageCount` and
 * `fileSize` equal); otherwise page 1 and `changed: true` (AC-4), since the saved page may not
 * exist or mean the same in another file.
 */
export function reopenTarget(
  saved: BookIdentity & { page: number },
  opened: BookIdentity
): { page: number; changed: boolean } {
  const same =
    saved.fingerprint === opened.fingerprint &&
    saved.pageCount === opened.pageCount &&
    saved.fileSize === opened.fileSize
  return same ? { page: saved.page, changed: false } : { page: 1, changed: true }
}
