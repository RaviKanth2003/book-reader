import { describe, expect, it, vi } from 'vitest'
import type { LastBook, SavedResult, SessionView } from '../../../../shared/ipc'
import type { PdfDocument } from '../../pdf'
import { createNoticesStore } from '../../stores/notices-store'
import { createOpenBookStore } from '../../stores/open-book-store'
import { createBookOpener } from '../open-book/book-opener'
import { startReopen } from './start-reopen'

const LAST: LastBook = {
  path: 'C:\\Books\\Secret Title.pdf',
  page: 120,
  pageCount: 190,
  fingerprint: 'fp',
  fileSize: 5000
}

function makeDeps(getSession: () => Promise<SavedResult<SessionView>>) {
  const books = createOpenBookStore({ starting: true })
  const warn = vi.fn<(message: string) => void>()
  const deps = { getSession: vi.fn(getSession), books, warn }
  return { deps, books, warn }
}

describe('start flow', () => {
  it('F026_AC5_noLastBookShowsEmptyState', async () => {
    const none = makeDeps(() => Promise.resolve({ data: { lastBook: null }, readOnly: false }))
    expect(await startReopen(none.deps)).toBe('none')
    expect(none.books.getState().book).toBeNull()
    expect(none.books.getState().starting).toBe(false)
    expect(none.warn).not.toHaveBeenCalled()

    const failing = makeDeps(() => Promise.reject(new TypeError(`no session ${LAST.path}`)))
    expect(await startReopen(failing.deps)).toBe('none')
    expect(failing.books.getState().book).toBeNull()
    expect(failing.books.getState().starting).toBe(false)
    expect(failing.warn).toHaveBeenCalledTimes(1)
    const line = String(failing.warn.mock.calls[0]?.[0])
    expect(line).not.toContain('Secret Title')
    expect(line).not.toContain('Books')
  })

  it('F026_AC1_startWithASavedBookOpensTheLibraryNotTheBook', async () => {
    for (const readOnly of [false, true]) {
      const w = makeDeps(() => Promise.resolve({ data: { lastBook: LAST }, readOnly }))

      expect(await startReopen(w.deps)).toBe('none')

      expect(w.books.getState().book).toBeNull()
      expect(w.books.getState().starting).toBe(false)
      expect(w.warn).not.toHaveBeenCalled()
    }
  })
})

// A path opened while the start flow waits for session.json (a second launch, F-001 AC-6): the
// newer open wins, so the last book must not replace it. Uses the real opener and stores.
describe('start flow and an open requested during start-up', () => {
  const A = 'C:/Books/A.pdf'
  const B = 'C:/Books/B.pdf'
  const lastA: LastBook = { path: A, page: 40, pageCount: 65, fingerprint: 'fp:A', fileSize: 1 }

  function world() {
    const books = createOpenBookStore({ starting: true })
    const notices = createNoticesStore()
    const readGates = new Map<string, Promise<void>>()
    const readBook = vi.fn(async (path: string) => {
      await readGates.get(path)
      const fileName = path.slice(path.lastIndexOf('/') + 1)
      return { ok: true as const, path, fileName, bytes: new Uint8Array(1) }
    })
    const loadDocument = vi.fn(
      (): Promise<PdfDocument> =>
        Promise.resolve({
          pageCount: 65,
          fingerprint: 'fp:A',
          destroy: vi.fn(),
          getDirectionHint: () => Promise.resolve(null)
        } as unknown as PdfDocument)
    )
    const opener = createBookOpener({
      readBook,
      openBookDialog: () => Promise.resolve(null),
      loadDocument,
      books,
      notices,
      setTimer: () => () => undefined,
      applyDirection: vi.fn(),
      loadBookState: () =>
        Promise.resolve({
          bookKey: 'k'.repeat(32),
          status: 'ok' as const,
          page: 1,
          direction: null,
          pageOffset: 0,
          readOnly: false
        }),
      warn: vi.fn()
    })
    let sessionArrives!: () => void
    const sessionGate = new Promise<void>((resolve) => {
      sessionArrives = resolve
    })
    const getSession = () =>
      sessionGate.then(() => ({ data: { lastBook: lastA }, readOnly: false as const }))
    const start = () => startReopen({ getSession, books, warn: vi.fn() })
    return { books, notices, readBook, readGates, opener, sessionArrives, start }
  }
  const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

  it('F026_secondLaunchDuringStartupWinsOverLastBook_stillLoading', async () => {
    const w = world()
    let releaseB!: () => void
    w.readGates.set(B, new Promise<void>((resolve) => (releaseB = resolve)))

    const starting = w.start()
    const opening = w.opener.open(B) // the held path from a second launch
    await settle()
    w.sessionArrives() // session.json arrives while B is still being read
    await starting
    releaseB()
    expect(await opening).toBe('opened')
    await settle()

    expect(w.readBook.mock.calls.map((call) => call[0])).toEqual([B])
    expect(w.books.getState().book?.path).toBe(B)
    expect(w.books.getState().book?.currentPage).toBe(1)
    expect(w.notices.getState().notices).toHaveLength(0)
    expect(w.books.getState().starting).toBe(false)
  })

  it('F026_secondLaunchDuringStartupWinsOverLastBook_alreadyOpen', async () => {
    const w = world()
    const starting = w.start()
    expect(await w.opener.open(B)).toBe('opened')
    w.sessionArrives()
    await starting
    await settle()

    expect(w.readBook.mock.calls.map((call) => call[0])).toEqual([B])
    expect(w.books.getState().book?.path).toBe(B)
    expect(w.books.getState().starting).toBe(false)
  })

  it('F026_noOpenRequestedDuringStartupOpensNothing', async () => {
    const w = world()
    const starting = w.start()
    w.sessionArrives()
    expect(await starting).toBe('none')

    expect(w.readBook).not.toHaveBeenCalled()
    expect(w.books.getState().book).toBeNull()
    expect(w.books.getState().starting).toBe(false)
  })
})
