import { describe, expect, it, vi } from 'vitest'
import type { PdfDocument } from '../../pdf'
import { createOpenBookStore } from '../../stores/open-book-store'
import { SAVE_DELAY_MS, startLastBookSaver } from './last-book-saver'

/** One macrotask: every promise that can settle has settled. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

const fakeDoc = (pageCount: number): PdfDocument =>
  ({ pageCount, fingerprint: 'fp', destroy: vi.fn() }) as unknown as PdfDocument

const A = 'C:\\Books\\Secret Title A.pdf'
const B = 'C:\\Books\\Secret Title B.pdf'
const bookInfo = (path: string, pageCount: number) => ({
  path,
  fileName: path.slice(path.lastIndexOf('\\') + 1),
  pageCount,
  fingerprint: `fp:${path}`,
  fileSize: 1000 + pageCount
})
const lastBook = (path: string, pageCount: number, page: number) => ({
  path,
  page,
  pageCount,
  fingerprint: `fp:${path}`,
  fileSize: 1000 + pageCount
})

class RefusedError extends Error {
  override name = 'RefusedError'
}

function makeWorld(syncResult?: () => { ok: true } | { ok: false; error: string }) {
  const books = createOpenBookStore()
  const patchSession = vi.fn<(changes: { lastBook: unknown }) => Promise<unknown>>(() =>
    Promise.resolve({ data: {}, readOnly: false })
  )
  const warn = vi.fn<(message: string) => void>()
  const timers: Array<{ ms: number; callback: () => void; cancelled: boolean }> = []
  const setTimer = (callback: () => void, ms: number) => {
    const timer = { ms, callback, cancelled: false }
    timers.push(timer)
    return () => {
      timer.cancelled = true
    }
  }
  const patchSessionSync = vi.fn<(changes: { lastBook: unknown }) => { ok: true } | { ok: false; error: string }>(
    syncResult ?? (() => ({ ok: true }))
  )
  const saver = startLastBookSaver({
    books,
    patchSession: patchSession as never,
    ...(syncResult === undefined ? {} : { patchSessionSync: patchSessionSync as never }),
    setTimer,
    warn
  })
  return {
    books,
    patchSession,
    patchSessionSync,
    warn,
    timers,
    saver,
    /** Fires every timer that is still pending, as the clock would. */
    fire(): void {
      for (const timer of timers) {
        if (!timer.cancelled) {
          timer.cancelled = true
          timer.callback()
        }
      }
    },
    pending: () => timers.filter((timer) => !timer.cancelled),
    saved: () => patchSession.mock.calls.map((call) => call[0])
  }
}

describe('last book saver', () => {
  it('F026_AC1_savesOnOpenThenOnceAfterPageBurst', async () => {
    expect(SAVE_DELAY_MS).toBe(300)
    const w = makeWorld()
    // Nothing is open yet: nothing is saved.
    await settle()
    expect(w.patchSession).not.toHaveBeenCalled()

    // A book opens: saved now, page 1, with the book's identity.
    w.books.getState().setOpen(bookInfo(A, 65), fakeDoc(65))
    await settle()
    expect(w.saved()).toEqual([{ lastBook: lastBook(A, 65, 1) }])

    // A burst of page turns, 100 ms apart: one save, 300 ms after the last, with the last page.
    w.books.getState().setCurrentPage(2)
    w.books.getState().setCurrentPage(3)
    w.books.getState().setCurrentPage(4)
    await settle()
    expect(w.patchSession).toHaveBeenCalledTimes(1) // nothing yet: the timer hasn't fired
    expect(w.pending()).toHaveLength(1)
    expect(w.pending()[0]?.ms).toBe(300)
    w.fire()
    await settle()
    expect(w.saved()).toEqual([
      { lastBook: lastBook(A, 65, 1) },
      { lastBook: lastBook(A, 65, 4) }
    ])

    // A book reopened at its saved page: that page is saved on open.
    w.books.getState().setOpen(bookInfo(B, 190), fakeDoc(190), 120)
    await settle()
    expect(w.saved().at(-1)).toEqual({ lastBook: lastBook(B, 190, 120) })
    expect(w.patchSession).toHaveBeenCalledTimes(3)
  })

  it('F012_AC1_newBookSendsPreviousPendingPageFirst', async () => {
    // F-012 changes F-026's rule (spec problem 1): a page turned less than 300 ms before another
    // book opens was dropped; now it is sent first, so the first book keeps its page.
    const w = makeWorld()
    w.books.getState().setOpen(bookInfo(A, 65), fakeDoc(65))
    w.books.getState().setCurrentPage(30)
    expect(w.pending()).toHaveLength(1)

    w.books.getState().setOpen(bookInfo(B, 106), fakeDoc(106))
    await settle()
    expect(w.pending()).toHaveLength(0)
    w.fire()
    await settle()

    // A's page 30 first, then B at page 1; the old timer sends nothing more.
    expect(w.saved()).toEqual([
      { lastBook: lastBook(A, 65, 1) },
      { lastBook: lastBook(A, 65, 30) },
      { lastBook: lastBook(B, 106, 1) }
    ])
  })

  it('F012_AC1_newBookWithNothingPendingSendsOnlyItself', async () => {
    const w = makeWorld()
    w.books.getState().setOpen(bookInfo(A, 65), fakeDoc(65))
    w.books.getState().setCurrentPage(30)
    w.fire()
    await settle()
    w.books.getState().setOpen(bookInfo(B, 106), fakeDoc(106))
    await settle()
    expect(w.saved()).toEqual([
      { lastBook: lastBook(A, 65, 1) },
      { lastBook: lastBook(A, 65, 30) },
      { lastBook: lastBook(B, 106, 1) }
    ])
  })

  it('F026_AC1_flushSendsPendingSaveOnce', async () => {
    const w = makeWorld()
    // Nothing pending before any book: flush sends nothing.
    w.saver.flush()
    await settle()
    expect(w.patchSession).not.toHaveBeenCalled()

    w.books.getState().setOpen(bookInfo(A, 65), fakeDoc(65))
    await settle()
    // The open save is not pending: flush sends nothing more.
    w.saver.flush()
    await settle()
    expect(w.patchSession).toHaveBeenCalledTimes(1)

    w.books.getState().setCurrentPage(9)
    expect(w.patchSession).toHaveBeenCalledTimes(1)
    w.saver.flush()
    await settle()
    expect(w.saved().at(-1)).toEqual({ lastBook: lastBook(A, 65, 9) })
    expect(w.patchSession).toHaveBeenCalledTimes(2)

    // The timer then sends nothing, and a second flush neither.
    w.fire()
    w.saver.flush()
    await settle()
    expect(w.patchSession).toHaveBeenCalledTimes(2)
  })

  it('F026_saveFailureIsLogged', async () => {
    const w = makeWorld()
    w.patchSession.mockRejectedValueOnce(new RefusedError(`refused ${A}`))

    w.books.getState().setOpen(bookInfo(A, 65), fakeDoc(65))
    await settle()

    expect(w.warn).toHaveBeenCalledTimes(1)
    const line = String(w.warn.mock.calls[0]?.[0])
    expect(line).toContain('RefusedError')
    expect(line).not.toContain('Secret Title')
    expect(line).not.toContain('Books')
    expect(line).not.toContain('refused')

    // The next change saves again.
    w.books.getState().setCurrentPage(5)
    w.fire()
    await settle()
    expect(w.patchSession).toHaveBeenCalledTimes(2)
    expect(w.saved().at(-1)).toEqual({ lastBook: lastBook(A, 65, 5) })
    expect(w.warn).toHaveBeenCalledTimes(1)
  })

  it('F026_flushUsesSyncPatchAndCancelsTimer', async () => {
    const w = makeWorld()
    const synced = makeWorld(() => ({ ok: true }))
    expect(w.patchSessionSync).not.toHaveBeenCalled() // control: the plain saver never uses it

    synced.books.getState().setOpen(bookInfo(A, 65), fakeDoc(65))
    await settle()
    synced.books.getState().setCurrentPage(9)
    expect(synced.pending()).toHaveLength(1)
    synced.saver.flush()

    expect(synced.patchSessionSync).toHaveBeenCalledTimes(1)
    expect(synced.patchSessionSync).toHaveBeenCalledWith({ lastBook: lastBook(A, 65, 9) })
    expect(synced.patchSession).toHaveBeenCalledTimes(1) // only the save made when the book opened
    expect(synced.pending()).toHaveLength(0)
    synced.fire()
    synced.saver.flush() // nothing pending any more
    await settle()
    expect(synced.patchSessionSync).toHaveBeenCalledTimes(1)
    expect(synced.patchSession).toHaveBeenCalledTimes(1)
    expect(synced.warn).not.toHaveBeenCalled()
  })

  it('F026_flushSyncRefusalOrThrowIsLoggedOnce', async () => {
    const refused = makeWorld(() => ({ ok: false, error: 'RefusedError' }))
    refused.books.getState().setOpen(bookInfo(A, 65), fakeDoc(65))
    refused.books.getState().setCurrentPage(9)
    refused.saver.flush()
    expect(refused.warn).toHaveBeenCalledTimes(1)
    expect(String(refused.warn.mock.calls[0]?.[0])).toContain('RefusedError')
    expect(String(refused.warn.mock.calls[0]?.[0])).not.toContain('Books')

    const throwing = makeWorld(() => {
      throw new RefusedError(`refused ${A}`)
    })
    throwing.books.getState().setOpen(bookInfo(A, 65), fakeDoc(65))
    throwing.books.getState().setCurrentPage(9)
    expect(() => throwing.saver.flush()).not.toThrow()
    expect(throwing.warn).toHaveBeenCalledTimes(1)
    const line = String(throwing.warn.mock.calls[0]?.[0])
    expect(line).toContain('RefusedError')
    expect(line).not.toContain('Secret Title')
    expect(line).not.toContain('refused')
  })
})
