// F-030: the renderer's side of "Relocate book…" on a Missing Recent card.
//
//   relocateDialog(old) ─► null: stop, no toast
//        │ chosen
//        ▼
//   the open book is the old or the chosen file ─► close it (its last page is sent first)
//        ▼
//   readBook(chosen) ─► pdf/ ─► fingerprint, page count (document destroyed at once)
//        ▼
//   relocateBook(old, identity) ─► toast; done ─► a fresh scan redraws the cards
import type { RecentBook, RelocateResult } from '../../../../shared/ipc'
import { warn } from '../../app-log'
import { fileNameOf, isSameBookPath } from '../../lib/book-file'
import { openErrorMessage } from '../../lib/open-messages'
import {
  differentBookMessage,
  hasHighlightsMessage,
  newerDataMessage,
  relocatedMessage,
  relocateRefusalReason,
  relocateRejectionMessage
} from '../../lib/relocate-messages'
import { loadDocument } from '../../pdf'
import { PdfLoadError } from '../../pdf/errors'
import type { PdfDocument } from '../../pdf/types'
import { noticesStore } from '../../stores/notices-store'
import { openBookStore } from '../../stores/open-book-store'
import { refreshLibrary } from './index'

const errorName = (error: unknown): string => (error instanceof Error ? error.name : 'unknown')

async function destroyQuietly(doc: PdfDocument): Promise<void> {
  try {
    await doc.destroy()
  } catch (error) {
    warn(`[relocate] couldn't destroy a document: ${errorName(error)}`)
  }
}

/** Closes the open book when it is `oldPath` or `chosen`: its data is about to move. */
async function closeIfAffected(oldPath: string, chosen: string): Promise<void> {
  const { book, document } = openBookStore.getState()
  if (book === null || (!isSameBookPath(oldPath, book.path) && !isSameBookPath(chosen, book.path))) return
  openBookStore.getState().close()
  if (document !== null) await destroyQuietly(document)
}

function toastFor(result: RelocateResult, oldName: string, newName: string): void {
  const notices = noticesStore.getState()
  switch (result.status) {
    case 'done':
      notices.push('info', relocatedMessage(newName))
      return
    case 'different-book':
      notices.push('storage', differentBookMessage(newName, oldName))
      return
    case 'has-highlights':
      notices.push('storage', hasHighlightsMessage(newName))
      return
    case 'read-only':
      notices.push('storage', newerDataMessage(oldName))
  }
}

/** The whole flow for one Missing Recent card. Never rejects. */
export async function relocateBook(recent: RecentBook): Promise<void> {
  const api = window.bookReader
  const oldName = recent.fileName
  let chosen: string | null
  try {
    chosen = await api.relocateDialog(recent.path)
  } catch (error) {
    // Refused (the file is back, or no longer in Recent): the cards are out of date.
    warn(`[relocate] the dialog was refused: ${errorName(error)}`)
    await refreshLibrary()
    return
  }
  if (chosen === null) return

  await closeIfAffected(recent.path, chosen)

  const notices = noticesStore.getState()
  const read = await api.readBook(chosen).catch(() => null)
  if (read === null || !read.ok) {
    notices.push('error', openErrorMessage(read?.reason ?? 'unreadable', read?.fileName ?? fileNameOf(chosen)))
    return
  }
  // Read before PDF.js takes the bytes: a transferred buffer's length is 0 afterwards.
  const fileSize = read.bytes.byteLength
  let doc: PdfDocument
  try {
    doc = await loadDocument(read.bytes)
  } catch (error) {
    warn(`[relocate] couldn't load the chosen file: ${errorName(error)}`)
    notices.push('error', openErrorMessage(error instanceof PdfLoadError ? error.reason : 'damaged', read.fileName))
    return
  }
  const identity = { path: read.path, fingerprint: doc.fingerprint, pageCount: doc.pageCount, fileSize }
  await destroyQuietly(doc)

  let result: RelocateResult
  try {
    result = await api.relocateBook(recent.path, identity)
  } catch (error) {
    warn(`[relocate] the move failed: ${errorName(error)}`)
    notices.push('error', relocateRejectionMessage(error, oldName, read.fileName))
    // Refused because the old file is back or left Recent: the cards are out of date.
    const reason = relocateRefusalReason(error)
    if (reason === 'not-missing' || reason === 'not-recent') await refreshLibrary()
    return
  }
  toastFor(result, oldName, read.fileName)
  if (result.status === 'done') await refreshLibrary()
}
