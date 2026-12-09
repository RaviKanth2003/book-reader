// The messages shown when a book can't be opened (F-001's message table). Pure.

export type OpenErrorKind = 'not-pdf' | 'damaged' | 'password' | 'unreadable'

/** The spec's message for `kind`, naming the file (with its extension). */
export function openErrorMessage(kind: OpenErrorKind, fileName: string): string {
  const name = `"${fileName}"`
  switch (kind) {
    case 'not-pdf':
      return `${name} isn't a PDF file.`
    case 'damaged':
      return `${name} is damaged and can't be opened.`
    case 'password':
      return `${name} is password-protected. Password-protected PDFs aren't supported yet.`
    case 'unreadable':
      return `${name} couldn't be read. It may have been moved, deleted or opened by another program.`
  }
}

/** F-026 AC-4: the reopened file isn't the one saved last time, so it opened at page 1. */
export function changedBookMessage(fileName: string): string {
  return `"${fileName}" has changed since you last read it, so it opened at the first page.`
}

/** Shown when a drop isn't exactly one PDF file (AC-4). */
export const DROP_MESSAGE = 'Drop one PDF file to open it.'
