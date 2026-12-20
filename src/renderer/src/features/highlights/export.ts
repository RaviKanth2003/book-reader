// F-017: the Export button's flow.
//
//   click ─► highlights (status ok, >= 1) ─► geometries + page labels ─► Markdown ─► main (dialog, write)
//            toast: "Saved n highlights to ..." / "Couldn't save ..." (cancel: nothing)
//            n counts a cross-page highlight once (F-029), as the file does
//            the saved toast's "Show in folder" asks main to show that file (ADV-13)
// One export at a time: a click while one runs does nothing.
import { useSyncExternalStore } from 'react'
import { warn } from '../../app-log'
import {
  SHOW_IN_FOLDER_LABEL,
  exportFailedMessage,
  exportSavedMessage,
  parseExportError
} from '../../lib/export-messages'
import { exportNames, highlightsToMarkdown, localDateString } from '../../lib/highlights-markdown'
import type { PageGeometry, PdfDocument } from '../../pdf'
import { noticesStore } from '../../stores/notices-store'
import { openBookStore } from '../../stores/open-book-store'
import { loadLabelsWithOffset } from '../navigation/load-page-labels'
import { highlightsStore } from './app-highlights'
import { rowsOf } from './highlight-rows'
import { knownGeometry } from './use-page-geometry'

const SUCCESS_TIMEOUT_MS = 10_000
const MAX_REQUESTS = 4

let running = false
const listeners = new Set<() => void>()
const setRunning = (value: boolean): void => {
  running = value
  for (const listener of listeners) listener()
}

/** True while an export (including its save dialog) is running. */
export function useExporting(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => running
  )
}

/** The geometries of `pages`: the known ones at once, the rest read a few at a time (an unreadable page counts as unrotated). */
async function readGeometries(doc: PdfDocument, pages: readonly number[]): Promise<Map<number, PageGeometry>> {
  const found = new Map<number, PageGeometry>()
  const waiting: number[] = []
  for (const page of pages) {
    const known = knownGeometry(doc, page)
    if (known === undefined) waiting.push(page)
    else found.set(page, known)
  }
  const worker = async (): Promise<void> => {
    for (let page = waiting.shift(); page !== undefined; page = waiting.shift()) {
      try {
        found.set(page, await doc.getPageGeometry(page))
      } catch {
        // pdf/ logs why; the page counts as unrotated.
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_REQUESTS, waiting.length) }, worker))
  return found
}

/** ADV-13: Explorer shows the saved file; main refuses anything it didn't write this session. */
async function showInFolder(fileId: number): Promise<void> {
  try {
    if (!(await window.bookReader.showExportInFolder(fileId))) warn('[export] show in folder: main refused')
  } catch {
    warn('[export] show in folder failed')
  }
}

/** Exports the open book's highlights; resolves when the toast (if any) is shown. */
export async function exportHighlightsFlow(): Promise<void> {
  if (running) return
  const { book, document: doc, metaTitle, pageOffset } = openBookStore.getState()
  const { status, highlights } = highlightsStore.getState()
  if (book === null || doc === null || status !== 'ok' || highlights.length === 0) return
  setRunning(true)
  const { title, fileName } = exportNames(metaTitle, book.fileName)
  try {
    const pages = [...new Set(highlights.map((h) => h.page))]
    const [labels, geometries] = await Promise.all([loadLabelsWithOffset(doc, pageOffset, warn), readGeometries(doc, pages)])
    const markdown = highlightsToMarkdown({
      title,
      highlights,
      labels,
      geometries,
      exportedOn: localDateString(new Date())
    })
    try {
      const result = await window.bookReader.exportHighlights(fileName, markdown)
      if (result.saved) {
        const { fileId } = result
        noticesStore
          .getState()
          .push('info', exportSavedMessage(rowsOf(highlights).rows.length, result.fileName), {
            timeoutMs: SUCCESS_TIMEOUT_MS,
            group: 'export-saved',
            action: { label: SHOW_IN_FOLDER_LABEL, run: () => void showInFolder(fileId) }
          })
      }
    } catch (error) {
      const failure = error instanceof Error ? parseExportError(error.name, error.message) : parseExportError(null, null)
      noticesStore.getState().push('error', exportFailedMessage(failure.fileName ?? fileName, failure.reason))
    }
  } finally {
    setRunning(false)
  }
}
