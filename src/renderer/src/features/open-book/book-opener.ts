// The open flow (F-001): read the file through main, load it with PDF.js, put it in the open-book
// store, then destroy the previous document. Every dependency is injected, so the unit tests run
// the real flow with fakes.
//
// Imports PdfLoadError from pdf/errors, not pdf/: pdf/index touches `document` when it loads,
// which would crash the Node unit tests.
import type { OpenOutcome } from '../../../../shared/e2e'
import type { BookIdentity, BookStateLoadResult, LastBook, ReadBookResult } from '../../../../shared/ipc'
import { fileNameOf, isSameBookPath } from '../../lib/book-file'
import { checkDrop, type DropEntry } from '../../lib/drop'
import {
  changedBookMessage,
  DROP_MESSAGE,
  openErrorMessage,
  type OpenErrorKind
} from '../../lib/open-messages'
import { pageOnOpen } from '../../lib/page-on-open'
import { reopenTarget } from '../../lib/reopen-target'
import { PdfLoadError } from '../../pdf/errors'
import type { PdfDocument } from '../../pdf/types'
import type { NoticesStore } from '../../stores/notices-store'
import type { OpenBookStore } from '../../stores/open-book-store'

/** Open errors fade after this long unless hovered or focused. */
const ERROR_TIMEOUT_MS = 8_000
/** An open that takes longer than this shows the loading indicator (AC-2). */
export const LOADING_DELAY_MS = 300

export interface BookOpenerDeps {
  readBook(path: string): Promise<ReadBookResult>
  openBookDialog(): Promise<string | null>
  loadDocument(bytes: Uint8Array): Promise<PdfDocument>
  /**
   * F-012: the book's saved page (and the Recent entry); a rejection opens at page 1. The app always
   * gives it; optional only so start-reopen.test.ts (not changed by F-012's tester) still builds.
   */
  loadBookState?(book: BookIdentity): Promise<BookStateLoadResult>
  books: OpenBookStore
  notices: NoticesStore
  /** F-039: the opened book's saved bookmarks (null: none could be loaded). */
  showBookmarks?(loaded: BookStateLoadResult | null): void
  /** Calls `callback` after `ms`; returns a function that cancels it. The app uses setTimeout. */
  setTimer(callback: () => void, ms: number): () => void
  /** F-022: sets the reading direction for the book about to open: the saved choice, else its own hint, else the settings default (F-021). */
  applyDirection(hint: 'ltr' | 'rtl' | null, saved?: 'ltr' | 'rtl' | null, bookKey?: string | null): void
  /** F-027: the open document's raw title (never rejects in the app; a rejection is no title). The app always gives both; optional only so start-reopen.test.ts still builds. */
  readTitle?(doc: PdfDocument): Promise<string | null>
  /** F-027: library:save-title for the opened book; a failure is a warning (error name only). */
  saveBookTitle?(path: string, title: string | null): Promise<void>
  /** The app uses app-log's warn (console + log file). Never given book text or paths. */
  warn(message: string): void
}

export interface BookOpener {
  /** Opens the book at `path`; the newest request wins (AC-6). */
  open(path: string): Promise<OpenOutcome>
  /** F-051: how many requests got past the "already open" check (read by the test hook). */
  openCount(): number
  /**
   * F-026: the same flow for `saved.path`. After loadDocument, reopenTarget decides the page: the
   * saved one when the file is unchanged, else page 1 plus the "has changed" toast (tone
   * 'storage'). Failures show F-001's messages and leave the store unchanged.
   * For the start flow only: if any open was requested before it (since the page loaded, e.g. a
   * second launch's path), the reader's request is newer than the saved book, so it changes
   * nothing: 'unchanged' if that book is the open one, else 'superseded' (F-001 AC-6).
   */
  reopen(saved: LastBook): Promise<OpenOutcome>
  /** Shows the file dialog, then opens the chosen book. */
  openWithDialog(): Promise<OpenOutcome | 'cancelled'>
  /** Opens a dropped book; anything but exactly one PDF file shows DROP_MESSAGE (AC-4). */
  openDrop(
    entries: readonly DropEntry[],
    pathOf: (index: number) => string
  ): Promise<OpenOutcome | 'rejected'>
}

const errorName = (error: unknown): string => (error instanceof Error ? error.name : 'unknown')

/**
 * Latest wins: every `open` (or `reopen`) takes a new id. Once a newer request has started (or the same book
 * was chosen again), an older one is stale: it never touches the store or the toasts, and a
 * document it loaded anyway is destroyed.
 *
 * ```
 * open(A) ──read──────────load────────► stale → destroy A's doc, 'superseded'
 *      open(B) ──read──load──► store = B, destroy the previous doc, 'opened'
 * ```
 *
 * The newest request clears the store's `starting` flag (F-026) when it ends, opened or failed;
 * a superseded one leaves it to the newer request.
 */
export function createBookOpener(deps: BookOpenerDeps): BookOpener {
  const { books, notices } = deps
  let latest = 0
  let cancelLoadingTimer: (() => void) | null = null
  let dialogPending = false
  let opens = 0

  /** Stops the loading timer and hides the indicator. */
  const stopLoading = (): void => {
    cancelLoadingTimer?.()
    cancelLoadingTimer = null
    books.getState().setLoading(null)
  }

  const destroyQuietly = async (doc: PdfDocument, what: string): Promise<void> => {
    try {
      await doc.destroy()
    } catch (error) {
      deps.warn(`[open] couldn't destroy the ${what} document: ${errorName(error)}`)
    }
  }

  /** Ids of the open-error toasts this opener pushed. */
  const errorIds = new Set<number>()

  /** The open flow for `path`; with `saved` (a reopen), the page comes from reopenTarget. */
  async function run(path: string, saved?: LastBook): Promise<OpenOutcome> {
    const id = ++latest
    const isLatest = (): boolean => id === latest
    cancelLoadingTimer?.()
    cancelLoadingTimer = null

    // The book that is already open: nothing changes, it stays on its page. Any pending open is
    // stale now (the reader's last choice was this book).
    if (isSameBookPath(path, books.getState().book?.path ?? null)) {
      stopLoading()
      books.getState().setStarting(false)
      return 'unchanged'
    }
    opens += 1

    if (books.getState().loading !== null) {
      // An indicator is already showing for an older open: it switches to this file at once
      // instead of going away first (which would flash the empty state).
      books.getState().setLoading({ fileName: fileNameOf(path) })
    } else {
      cancelLoadingTimer = deps.setTimer(() => {
        if (isLatest()) books.getState().setLoading({ fileName: fileNameOf(path) })
      }, LOADING_DELAY_MS)
    }

    /** Hides the indicator and ends `starting`, if this is still the newest request. */
    const finish = (): void => {
      if (!isLatest()) return
      stopLoading()
      books.getState().setStarting(false)
    }
    const fail = (kind: OpenErrorKind, fileName: string): OpenOutcome => {
      finish()
      errorIds.add(notices.getState().push('error', openErrorMessage(kind, fileName || fileNameOf(path)), { timeoutMs: ERROR_TIMEOUT_MS }))
      return 'failed'
    }

    let result: ReadBookResult
    try {
      result = await deps.readBook(path)
    } catch {
      result = { ok: false, path, fileName: fileNameOf(path), reason: 'unreadable' }
    }
    if (!isLatest()) return 'superseded'
    if (!result.ok) return fail(result.reason, result.fileName)

    // Read before PDF.js takes the bytes: a transferred buffer's length is 0 afterwards.
    const fileSize = result.bytes.byteLength
    let doc: PdfDocument
    try {
      doc = await deps.loadDocument(result.bytes)
    } catch (error) {
      if (!isLatest()) return 'superseded'
      // F-023: the file name and the error's name only; never the path or the error's message.
      deps.warn(`[open] couldn't open ${result.fileName}: ${errorName(error)}`)
      return fail(error instanceof PdfLoadError ? error.reason : 'damaged', result.fileName)
    }
    if (!isLatest()) {
      await destroyQuietly(doc, 'superseded')
      return 'superseded'
    }

    // F-022: the book's own direction hint (a failed read is no hint), read before the first spread.
    const hint = await doc.getDirectionHint().catch(() => null)
    if (!isLatest()) {
      await destroyQuietly(doc, 'superseded')
      return 'superseded'
    }

    // F-027: the book's title, for the toolbar, the window title and the cache (a failed read is no title).
    const metaTitle = await (deps.readTitle?.(doc) ?? Promise.resolve(null)).catch(() => null)
    if (!isLatest()) {
      await destroyQuietly(doc, 'superseded')
      return 'superseded'
    }

    const identity = { pageCount: doc.pageCount, fingerprint: doc.fingerprint, fileSize }
    // F-012: the saved page, known before the first spread. The reopen route calls it too (main's
    // loaded entry and the Recent list) but keeps F-026's page.
    const bookState = await (deps.loadBookState?.({ path: result.path, ...identity }) ?? Promise.resolve(null))
      .catch((error: unknown) => {
        deps.warn(`[open] couldn't load the reading position: ${errorName(error)}`)
        return null
      })
    if (!isLatest()) {
      await destroyQuietly(doc, 'superseded')
      return 'superseded'
    }

    const target = saved === undefined ? { page: 1, changed: false } : reopenTarget(saved, identity)
    const start = pageOnOpen(saved === undefined ? 'other' : 'reopen', bookState, saved === undefined ? null : target)
    const previous = books.getState().document
    deps.applyDirection(hint, bookState?.direction ?? null, bookState?.bookKey ?? null)
    books
      .getState()
      .setOpen({ path: result.path, fileName: result.fileName, ...identity }, doc, start.page, bookState?.bookKey ?? null, metaTitle, bookState?.pageOffset ?? 0)
    deps.showBookmarks?.(bookState)
    // F-027: after setOpen, so main already knows the book (book-state:load put it in Recent). Never awaited.
    void deps.saveBookTitle?.(result.path, metaTitle)?.catch((error: unknown) => {
      deps.warn(`[open] couldn't save the title: ${errorName(error)}`)
    })
    finish()
    // A successful open clears the open errors still showing.
    for (const errorId of errorIds) notices.getState().dismiss(errorId)
    errorIds.clear()
    if (target.changed || start.toast) notices.getState().push('storage', changedBookMessage(result.fileName))
    // Only after the store has switched, so nothing still shows the old document.
    if (previous !== null) await destroyQuietly(previous, 'previous')
    return 'opened'
  }

  const open = (path: string): Promise<OpenOutcome> => run(path)
  const reopen = (saved: LastBook): Promise<OpenOutcome> => {
    // An earlier request (opened, failed or still loading) wins and ends `starting` itself; taking
    // a new id here would supersede it.
    if (latest > 0) {
      const same = isSameBookPath(saved.path, books.getState().book?.path ?? null)
      return Promise.resolve(same ? 'unchanged' : 'superseded')
    }
    return run(saved.path, saved)
  }

  async function openWithDialog(): Promise<OpenOutcome | 'cancelled'> {
    if (dialogPending) return 'cancelled'
    dialogPending = true
    let path: string | null
    try {
      path = await deps.openBookDialog()
    } catch (error) {
      deps.warn(`[open] the file dialog failed: ${errorName(error)}`)
      return 'cancelled'
    } finally {
      dialogPending = false
    }
    return path === null ? 'cancelled' : open(path)
  }

  async function openDrop(
    entries: readonly DropEntry[],
    pathOf: (index: number) => string
  ): Promise<OpenOutcome | 'rejected'> {
    // pathOf is called only for an accepted drop: it reports the path to main.
    const path = checkDrop(entries) ? pathOf(0) : ''
    if (path === '') {
      notices.getState().push('error', DROP_MESSAGE)
      return 'rejected'
    }
    return open(path)
  }

  return { open, openCount: () => opens, reopen, openWithDialog, openDrop }
}
