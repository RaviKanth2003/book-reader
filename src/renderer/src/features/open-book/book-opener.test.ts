import { win32 } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { BookIdentity, BookStateLoadResult, LastBook, ReadBookResult } from '../../../../shared/ipc'
import type { PdfDocument } from '../../pdf'
import { PdfLoadError } from '../../pdf/errors'
import { createNoticesStore } from '../../stores/notices-store'
import { createOpenBookStore } from '../../stores/open-book-store'
import { createReadingDirectionStore } from '../../stores/reading-direction-store'
import { changedBookMessage, openErrorMessage } from '../../lib/open-messages'
import { createBookOpener, LOADING_DELAY_MS } from './book-opener'

// The fakes: a read and a load that can be held back with a gate, fake documents whose `destroy`
// is a spy, a manual timer, and the real stores.

interface Gate {
  promise: Promise<void>
  open(): void
}
const gate = (): Gate => {
  let open!: () => void
  const promise = new Promise<void>((resolve) => {
    open = resolve
  })
  return { promise, open }
}

/** One macrotask: every promise that can settle has settled. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

interface Plan {
  read?: 'ok' | 'not-pdf' | 'unreadable' | 'reject'
  readGate?: Gate
  load?: 'ok' | 'damaged' | 'password' | 'plain'
  loadGate?: Gate
  pages?: number
  /** The file's byte length (default 1). */
  size?: number
  /** The fake loadDocument detaches the bytes, as PDF.js does with a transferred buffer. */
  detach?: boolean
  /** The document's fingerprint (default `fp:<path>`). */
  fingerprint?: string
  /** The path `readBook` reports (main's resolved path); defaults to the requested path. */
  resultPath?: string
  destroyRejects?: boolean
  /** F-022: the document's own direction hint (default null: none). */
  hint?: 'ltr' | 'rtl' | null
  /** F-022: getDirectionHint() rejects. */
  hintRejects?: boolean
  /** F-022: getDirectionHint() waits for this gate. */
  hintGate?: Gate
  /** F-012: what book-state:load answers (default ok, page 1); 'reject' makes it reject. */
  state?: { status: 'ok' | 'changed'; page: number } | 'reject'
  /** F-012: loadBookState waits for this gate. */
  stateGate?: Gate
  /** F-021: the direction book-state:load answers (default null: never toggled). */
  savedDirection?: 'ltr' | 'rtl' | null
  /** F-027: the document's metadata title (default null: none); 'reject' makes readTitle reject. */
  title?: string | null | 'reject'
  /** F-027: saveBookTitle rejects with an error named SaveTitleError. */
  saveTitleRejects?: boolean
}

/** The `bookKey` the fake book-state:load answers with. */
const BOOK_KEY = 'k'.repeat(32)

interface FakeDoc {
  pageCount: number
  fingerprint: string
  path: string
  destroy: ReturnType<typeof vi.fn<() => Promise<void>>>
  getDirectionHint: ReturnType<typeof vi.fn<() => Promise<'ltr' | 'rtl' | null>>>
}

function makeWorld(options: { starting?: boolean; defaultDirection?: 'ltr' | 'rtl' } = {}) {
  const books = createOpenBookStore({ starting: options.starting })
  // F-022: the real reading-direction store; applyDirection is main.tsx's wiring (hint, else the default).
  const direction = createReadingDirectionStore()
  const defaultDirection = options.defaultDirection ?? 'ltr'
  /** The direction the store had each time the open-book store's book changed. */
  const directionAtSetOpen: Array<{ path: string | null; direction: 'ltr' | 'rtl' }> = []
  books.subscribe((state, previous) => {
    if (state.book !== previous.book) {
      directionAtSetOpen.push({ path: state.book?.path ?? null, direction: direction.getState().direction })
    }
  })
  /** F-012: the page the store had at the moment each book was set. */
  const pageAtSetOpen: Array<{ path: string | null; page: number | null }> = []
  books.subscribe((state, previous) => {
    if (state.book !== previous.book) {
      pageAtSetOpen.push({ path: state.book?.path ?? null, page: state.book?.currentPage ?? null })
    }
  })
  const notices = createNoticesStore()
  const plans = new Map<string, Plan>()
  const paths: string[] = [] // index + 1 is the id carried in the first byte of the "file"
  const docs: FakeDoc[] = []
  /** For every destroy: which doc, and which book the store showed at that moment. */
  const destroyLog: Array<{ doc: string; openBook: string | null }> = []

  const bytesOf = (path: string): Uint8Array => {
    if (!paths.includes(path)) paths.push(path)
    const bytes = new Uint8Array(plans.get(path)?.size ?? 1)
    bytes[0] = paths.indexOf(path) + 1
    return bytes
  }

  const readBook = vi.fn(async (path: string): Promise<ReadBookResult> => {
    const plan = plans.get(path) ?? {}
    await plan.readGate?.promise
    if (plan.read === 'reject') throw new Error('ipc failed')
    const reported = plan.resultPath ?? path
    const fileName = win32.basename(reported)
    if (plan.read === 'not-pdf' || plan.read === 'unreadable') {
      return { ok: false, path: reported, fileName, reason: plan.read }
    }
    return { ok: true, path: reported, fileName, bytes: bytesOf(path) }
  })

  const loadDocument = vi.fn(async (bytes: Uint8Array): Promise<PdfDocument> => {
    const path = paths[(bytes[0] ?? 0) - 1] ?? ''
    const plan = plans.get(path) ?? {}
    await plan.loadGate?.promise
    if (plan.detach === true) structuredClone(bytes.buffer, { transfer: [bytes.buffer] })
    if (plan.load === 'damaged') throw new PdfLoadError('damaged')
    if (plan.load === 'password') throw new PdfLoadError('password')
    if (plan.load === 'plain') throw new Error('something else broke')
    const doc: FakeDoc = {
      getDirectionHint: vi.fn(async () => {
        await plan.hintGate?.promise
        if (plan.hintRejects === true) throw new Error('catalog unreadable')
        return plan.hint ?? null
      }),
      pageCount: plan.pages ?? 65,
      fingerprint: plan.fingerprint ?? `fp:${path}`,
      path,
      destroy: vi.fn(async () => {
        destroyLog.push({ doc: path, openBook: books.getState().book?.path ?? null })
        if (plan.destroyRejects === true) throw new Error('destroy failed')
      })
    }
    docs.push(doc)
    return doc as unknown as PdfDocument
  })

  const timers: Array<{ ms: number; callback: () => void; cancelled: boolean }> = []
  const setTimer = vi.fn((callback: () => void, ms: number) => {
    const timer = { ms, callback, cancelled: false }
    timers.push(timer)
    return () => {
      timer.cancelled = true
    }
  })

  const loadBookState = vi.fn(async (book: BookIdentity): Promise<BookStateLoadResult> => {
    const plan = plans.get(book.path) ?? {}
    await plan.stateGate?.promise
    if (plan.state === 'reject') {
      throw Object.assign(new Error('book-state refused it'), { name: 'RefusedError' })
    }
    const state = plan.state ?? { status: 'ok' as const, page: 1 }
    return {
      bookKey: BOOK_KEY,
      status: state.status,
      page: state.page,
      direction: plan.savedDirection ?? null,
      pageOffset: 0,
      readOnly: false
    }
  })
  const openBookDialog = vi.fn<() => Promise<string | null>>(() => Promise.resolve(null))
  const warn = vi.fn<(message: string) => void>()

  // F-021: main's wiring picks saved, else the hint, else the default (the store's setBook is not used here).
  const applyDirection = vi.fn((hint: 'ltr' | 'rtl' | null, saved?: 'ltr' | 'rtl' | null) => {
    direction.getState().setDirection(saved ?? hint ?? defaultDirection)
  })

  // F-027: readTitle gives the plan's title; saveBookTitle records what the store showed when it ran.
  const readTitle = vi.fn(async (doc: PdfDocument): Promise<string | null> => {
    const plan = plans.get((doc as unknown as FakeDoc).path) ?? {}
    if (plan.title === 'reject') throw new Error('metadata unreadable')
    return plan.title ?? null
  })
  const saveCalls: Array<{ path: string; title: string | null; openBook: string | null; metaTitle: string | null }> = []
  const saveBookTitle = vi.fn(async (path: string, title: string | null): Promise<void> => {
    saveCalls.push({
      path,
      title,
      openBook: books.getState().book?.path ?? null,
      metaTitle: books.getState().metaTitle
    })
    if (plans.get(path)?.saveTitleRejects === true) {
      throw Object.assign(new Error('Secret Title Text'), { name: 'SaveTitleError' })
    }
  })

  const opener = createBookOpener({
    readBook,
    openBookDialog,
    loadDocument,
    books,
    notices,
    setTimer,
    warn,
    applyDirection,
    loadBookState,
    readTitle,
    saveBookTitle
  })

  return {
    books,
    notices,
    plans,
    docs,
    destroyLog,
    readBook,
    loadDocument,
    timers,
    setTimer,
    openBookDialog,
    warn,
    applyDirection,
    loadBookState,
    readTitle,
    saveBookTitle,
    saveCalls,
    pageAtSetOpen,
    direction,
    directionAtSetOpen,
    opener,
    plan(path: string, plan: Plan): void {
      plans.set(path, plan)
    },
    docOf(path: string): FakeDoc {
      const doc = docs.find((candidate) => candidate.path === path)
      if (doc === undefined) throw new Error(`no document was loaded for ${path}`)
      return doc
    },
    state: () => books.getState(),
    messages: () => notices.getState().notices.map((notice) => notice.message)
  }
}

const A = 'C:\\Books\\A.pdf'
const B = 'C:\\Books\\B.pdf'
const X = 'C:\\Books\\x.pdf'

describe('book opener: opening', () => {
  it('F001_AC2_openSetsBookAtPage1', async () => {
    const w = makeWorld()
    w.plan('c:/books/buddha.pdf', { resultPath: 'C:\\Books\\Buddha.pdf' })

    const outcome = await w.opener.open('c:/books/buddha.pdf')

    expect(outcome).toBe('opened')
    expect(w.state().book).toEqual({
      path: 'C:\\Books\\Buddha.pdf',
      fileName: 'Buddha.pdf',
      pageCount: 65,
      currentPage: 1,
      fingerprint: 'fp:c:/books/buddha.pdf',
      fileSize: 1
    })
    expect(w.state().document).toBe(w.docs[0])
    const read = (await w.readBook.mock.results[0]?.value) as ReadBookResult
    expect(read.ok).toBe(true)
    expect(w.loadDocument).toHaveBeenCalledTimes(1)
    expect(w.loadDocument.mock.calls[0]?.[0]).toBe(read.ok ? read.bytes : undefined)
    expect(w.messages()).toEqual([])
  })

  it('F001_AC2_loadingShownAfter300ms', async () => {
    expect(LOADING_DELAY_MS).toBe(300)
    const w = makeWorld()
    const readGate = gate()
    w.plan(A, { readGate })

    const opening = w.opener.open(A)
    await settle()
    expect(w.timers).toHaveLength(1)
    expect(w.timers[0]?.ms).toBe(300)
    expect(w.state().loading).toBeNull()

    w.timers[0]?.callback()
    expect(w.state().loading).toEqual({ fileName: 'A.pdf' })

    readGate.open()
    expect(await opening).toBe('opened')
    expect(w.state().loading).toBeNull()
    expect(w.timers[0]?.cancelled).toBe(true)
  })

  it('F001_AC2_loadingTimerOfStaleRequestSetsNothing', async () => {
    const w = makeWorld()
    const readA = gate()
    const readB = gate()
    w.plan(A, { readGate: readA })
    w.plan(B, { readGate: readB })

    const first = w.opener.open(A)
    await settle()
    const second = w.opener.open(B)
    await settle()
    expect(w.timers).toHaveLength(2)
    expect(w.timers[0]?.cancelled).toBe(true)

    // Even a timer that still fires does nothing once its request isn't the newest.
    w.timers[0]?.callback()
    expect(w.state().loading).toBeNull()
    // Control: the newest request's timer does show the indicator.
    w.timers[1]?.callback()
    expect(w.state().loading).toEqual({ fileName: 'B.pdf' })

    readB.open()
    expect(await second).toBe('opened')
    expect(w.state().loading).toBeNull()
    readA.open()
    expect(await first).toBe('superseded')
    expect(w.state().loading).toBeNull()
  })

  it.each([
    {
      label: 'read says not-pdf',
      plan: { read: 'not-pdf' } as Plan,
      message: '"x.pdf" isn\'t a PDF file.'
    },
    {
      label: 'read says unreadable',
      plan: { read: 'unreadable' } as Plan,
      message:
        '"x.pdf" couldn\'t be read. It may have been moved, deleted or opened by another program.'
    },
    {
      label: 'readBook rejects',
      plan: { read: 'reject' } as Plan,
      message:
        '"x.pdf" couldn\'t be read. It may have been moved, deleted or opened by another program.'
    },
    {
      label: 'load says damaged',
      plan: { load: 'damaged' } as Plan,
      message: '"x.pdf" is damaged and can\'t be opened.'
    },
    {
      label: 'load says password',
      plan: { load: 'password' } as Plan,
      message:
        '"x.pdf" is password-protected. Password-protected PDFs aren\'t supported yet.'
    },
    {
      label: 'load throws a plain Error',
      plan: { load: 'plain' } as Plan,
      message: '"x.pdf" is damaged and can\'t be opened.'
    }
  ])('F001_AC5_failuresKeepOpenBook: $label', async ({ plan, message }) => {
    const w = makeWorld()
    expect(await w.opener.open(A)).toBe('opened')
    w.state().setCurrentPage(40)
    const bookBefore = w.state().book
    const docBefore = w.state().document

    const readGate = gate()
    w.plan(X, { ...plan, readGate })
    const opening = w.opener.open(X)
    await settle()
    w.timers.at(-1)?.callback() // the indicator shows while the file is read
    expect(w.state().loading).toEqual({ fileName: 'x.pdf' })
    readGate.open()

    expect(await opening).toBe('failed')
    expect(w.state().book).toBe(bookBefore)
    expect(w.state().book?.currentPage).toBe(40)
    expect(w.state().document).toBe(docBefore)
    expect(w.docOf(A).destroy).not.toHaveBeenCalled()
    expect(w.state().loading).toBeNull()
    const shown = w.notices.getState().notices
    expect(shown).toHaveLength(1)
    expect(shown[0]?.tone).toBe('error')
    expect(shown[0]?.message).toBe(message)
  })
})

describe('book opener: replacing a book', () => {
  it('F001_AC6_previousDocumentDestroyedOnce', async () => {
    const w = makeWorld()
    await w.opener.open(A)
    expect(await w.opener.open(B)).toBe('opened')

    expect(w.docOf(A).destroy).toHaveBeenCalledTimes(1)
    expect(w.docOf(B).destroy).not.toHaveBeenCalled()
    // Destroyed after the store switched to B.
    expect(w.destroyLog).toEqual([{ doc: A, openBook: B }])
    expect(w.state().book?.fileName).toBe('B.pdf')
    expect(w.state().document).toBe(w.docOf(B))
    expect(w.warn).not.toHaveBeenCalled()

    // A destroy that rejects is only a warning.
    const failing = makeWorld()
    failing.plan(A, { destroyRejects: true })
    await failing.opener.open(A)
    expect(await failing.opener.open(B)).toBe('opened')
    expect(failing.docOf(A).destroy).toHaveBeenCalledTimes(1)
    expect(failing.warn).toHaveBeenCalledTimes(1)
    expect(failing.state().book?.path).toBe(B)
    expect(failing.messages()).toEqual([])
  })

  it('F001_AC6_sameBookChangesNothing', async () => {
    const w = makeWorld()
    await w.opener.open(A)
    w.state().setCurrentPage(7)

    expect(await w.opener.open('c:/books/./A.PDF')).toBe('unchanged')
    expect(w.readBook).toHaveBeenCalledTimes(1)
    expect(w.state().book?.currentPage).toBe(7)
    expect(w.state().loading).toBeNull()
    expect(w.docOf(A).destroy).not.toHaveBeenCalled()
    expect(w.messages()).toEqual([])

    // Control: another book does replace it, at page 1.
    expect(await w.opener.open(B)).toBe('opened')
    expect(w.state().book).toEqual({
      path: B,
      fileName: 'B.pdf',
      pageCount: 65,
      currentPage: 1,
      fingerprint: `fp:${B}`,
      fileSize: 1
    })
  })

  it('F001_AC6_latestWinsEarlierFinishesLast', async () => {
    const w = makeWorld()
    const loadGate = gate()
    w.plan(A, { loadGate })

    const first = w.opener.open(A)
    await settle()
    expect(await w.opener.open(B)).toBe('opened')
    expect(w.state().book?.path).toBe(B)

    loadGate.open()
    expect(await first).toBe('superseded')
    expect(w.docOf(A).destroy).toHaveBeenCalledTimes(1)
    expect(w.docOf(B).destroy).not.toHaveBeenCalled()
    expect(w.state().book?.path).toBe(B)
    expect(w.state().document).toBe(w.docOf(B))
    expect(w.messages()).toEqual([])
    expect(w.state().loading).toBeNull()
  })

  it('F001_AC6_latestWinsEarlierFinishesFirst', async () => {
    const w = makeWorld()
    const loadA = gate()
    const loadB = gate()
    w.plan(A, { loadGate: loadA })
    w.plan(B, { loadGate: loadB })

    const first = w.opener.open(A)
    await settle()
    const second = w.opener.open(B)
    await settle()

    loadA.open()
    expect(await first).toBe('superseded')
    expect(w.state().book).toBeNull()
    expect(w.state().document).toBeNull()
    expect(w.docOf(A).destroy).toHaveBeenCalledTimes(1)
    expect(w.messages()).toEqual([])

    loadB.open()
    expect(await second).toBe('opened')
    expect(w.state().book?.path).toBe(B)
    expect(w.docOf(B).destroy).not.toHaveBeenCalled()
  })

  it('F001_AC6_staleReadResultIsDropped', async () => {
    const w = makeWorld()
    const readA = gate()
    w.plan(A, { readGate: readA })

    const first = w.opener.open(A)
    await settle()
    expect(await w.opener.open(B)).toBe('opened')
    const loadsBefore = w.loadDocument.mock.calls.length

    readA.open()
    expect(await first).toBe('superseded')
    // The stale file isn't even handed to PDF.js.
    expect(w.loadDocument).toHaveBeenCalledTimes(loadsBefore)
    expect(w.state().book?.path).toBe(B)
    expect(w.messages()).toEqual([])
  })

  it('F001_AC6_supersededFailureIsSilent', async () => {
    const scenarios: Array<{ label: string; plan: (g: Gate) => Plan }> = [
      { label: 'read says not-pdf', plan: (g) => ({ readGate: g, read: 'not-pdf' }) },
      { label: 'read rejects', plan: (g) => ({ readGate: g, read: 'reject' }) },
      { label: 'load says damaged', plan: (g) => ({ loadGate: g, load: 'damaged' }) },
      { label: 'load says password', plan: (g) => ({ loadGate: g, load: 'password' }) }
    ]
    for (const { label, plan } of scenarios) {
      const w = makeWorld()
      const held = gate()
      w.plan(A, plan(held))

      const first = w.opener.open(A)
      await settle()
      expect(await w.opener.open(B), label).toBe('opened')

      held.open()
      expect(await first, label).toBe('superseded')
      expect(w.messages(), label).toEqual([])
      expect(w.state().book?.path, label).toBe(B)
      expect(w.state().loading, label).toBeNull()
    }
  })

  it('F001_AC6_sameBookWhileAnotherLoads', async () => {
    const w = makeWorld()
    await w.opener.open(A)
    const loadY = gate()
    w.plan(B, { loadGate: loadY })

    const opening = w.opener.open(B)
    await settle()
    w.timers.at(-1)?.callback()
    expect(w.state().loading).toEqual({ fileName: 'B.pdf' })

    expect(await w.opener.open(A)).toBe('unchanged')
    expect(w.state().loading).toBeNull()

    loadY.open()
    expect(await opening).toBe('superseded')
    expect(w.docOf(B).destroy).toHaveBeenCalledTimes(1)
    expect(w.docOf(A).destroy).not.toHaveBeenCalled()
    expect(w.state().book?.path).toBe(A)
    expect(w.state().document).toBe(w.docOf(A))
    expect(w.messages()).toEqual([])
  })
})

describe('book opener: dialog and drops', () => {
  it('F001_AC1_dialogCancelChangesNothing', async () => {
    // The dialog is cancelled.
    const cancelled = makeWorld()
    expect(await cancelled.opener.openWithDialog()).toBe('cancelled')
    expect(cancelled.openBookDialog).toHaveBeenCalledTimes(1)
    expect(cancelled.readBook).not.toHaveBeenCalled()
    expect(cancelled.messages()).toEqual([])
    expect(cancelled.warn).not.toHaveBeenCalled()
    expect(cancelled.state().book).toBeNull()

    // The dialog fails.
    const failing = makeWorld()
    failing.openBookDialog.mockRejectedValueOnce(new Error('dialog broke'))
    expect(await failing.opener.openWithDialog()).toBe('cancelled')
    expect(failing.openBookDialog).toHaveBeenCalledTimes(1)
    expect(failing.warn).toHaveBeenCalledTimes(1)
    expect(failing.messages()).toEqual([])
    expect(failing.readBook).not.toHaveBeenCalled()

    // A second call while the first dialog is pending; then the dialog is free again.
    const w = makeWorld()
    let choose!: (path: string | null) => void
    w.openBookDialog.mockImplementationOnce(
      () =>
        new Promise<string | null>((resolve) => {
          choose = resolve
        })
    )
    const firstCall = w.opener.openWithDialog()
    await settle()
    expect(await w.opener.openWithDialog()).toBe('cancelled')
    expect(w.openBookDialog).toHaveBeenCalledTimes(1)
    expect(w.readBook).not.toHaveBeenCalled()

    // Control: the first dialog's choice opens the book.
    choose(A)
    expect(await firstCall).toBe('opened')
    expect(w.state().book?.path).toBe(A)
    expect(w.readBook).toHaveBeenCalledTimes(1)

    expect(await w.opener.openWithDialog()).toBe('cancelled')
    expect(w.openBookDialog).toHaveBeenCalledTimes(2)
  })

  it('F001_AC4_rejectedDropShowsMessage', async () => {
    const w = makeWorld()
    await w.opener.open(A)
    w.state().setCurrentPage(40)
    const bookBefore = w.state().book
    const pathOf = vi.fn((index: number) => `C:\\Books\\${index}.pdf`)

    const outcome = await w.opener.openDrop(
      [
        { name: 'a.pdf', isDirectory: false },
        { name: 'b.pdf', isDirectory: false }
      ],
      pathOf
    )

    expect(outcome).toBe('rejected')
    expect(w.messages()).toEqual(['Drop one PDF file to open it.'])
    expect(pathOf).not.toHaveBeenCalled()
    expect(w.state().book).toBe(bookBefore)
    expect(w.state().book?.currentPage).toBe(40)

    // Not a PDF, and a folder: the same.
    expect(
      await w.opener.openDrop([{ name: 'notes.md', isDirectory: false }], pathOf)
    ).toBe('rejected')
    expect(await w.opener.openDrop([{ name: 'Books.pdf', isDirectory: true }], pathOf)).toBe(
      'rejected'
    )
    // Batch-6: a repeat refreshes the one toast instead of adding another.
    expect(w.messages()).toEqual(['Drop one PDF file to open it.'])
    expect(pathOf).not.toHaveBeenCalled()
  })

  it('F001_AC4_dropWithoutPathShowsMessage', async () => {
    const w = makeWorld()
    const entries = [{ name: 'a.pdf', isDirectory: false }]

    expect(await w.opener.openDrop(entries, () => '')).toBe('rejected')
    expect(w.messages()).toEqual(['Drop one PDF file to open it.'])
    expect(w.readBook).not.toHaveBeenCalled()
    expect(w.state().book).toBeNull()

    // Control: with a path, the same drop opens the book.
    const pathOf = vi.fn(() => A)
    expect(await w.opener.openDrop(entries, pathOf)).toBe('opened')
    expect(pathOf).toHaveBeenCalledWith(0)
    expect(w.state().book?.path).toBe(A)
    expect(w.messages()).toEqual(['Drop one PDF file to open it.'])
  })
})

// F-026: reopening the last book.
const savedFor = (path: string, changes: Partial<LastBook> = {}): LastBook => ({
  path,
  page: 40,
  pageCount: 65,
  fingerprint: `fp:${path}`,
  fileSize: 1234,
  ...changes
})

describe('book opener: reopen', () => {
  it('F026_AC1_reopenOpensAtSavedPage', async () => {
    const w = makeWorld({ starting: true })
    w.plan(A, { size: 1234, detach: true })

    const outcome = await w.opener.reopen(savedFor(A))

    expect(outcome).toBe('opened')
    expect(w.state().book).toEqual({
      path: A,
      fileName: 'A.pdf',
      pageCount: 65,
      currentPage: 40,
      fingerprint: `fp:${A}`,
      // Read before loadDocument: the fake detached the bytes, so their length is 0 by now.
      fileSize: 1234
    })
    expect(w.state().document).toBe(w.docOf(A))
    expect(w.messages()).toEqual([])
    expect(w.state().starting).toBe(false)
    expect(w.state().loading).toBeNull()
  })

  it('F026_AC1_reopenOfTheOpenBookChangesNothing', async () => {
    const w = makeWorld({ starting: true })
    await w.opener.open(A)
    w.state().setCurrentPage(7)

    expect(await w.opener.reopen(savedFor(A, { fileSize: 1 }))).toBe('unchanged')
    expect(w.state().book?.currentPage).toBe(7)
    expect(w.messages()).toEqual([])
  })

  it.each([
    { label: 'pageCount', plan: { pages: 99 } as Plan },
    { label: 'fingerprint', plan: { fingerprint: 'fp:other' } as Plan },
    { label: 'fileSize', plan: { size: 4321 } as Plan }
  ])(
    'F026_AC4_reopenChangedFileOpensPageOneWithToast: $label differs',
    async ({ plan }) => {
      const w = makeWorld({ starting: true })
      w.plan(A, { size: 1234, ...plan })

      const outcome = await w.opener.reopen(savedFor(A))

      expect(outcome).toBe('opened')
      expect(w.state().book?.currentPage).toBe(1)
      expect(w.state().book?.pageCount).toBe(plan.pages ?? 65)
      expect(w.state().book?.fingerprint).toBe(plan.fingerprint ?? `fp:${A}`)
      expect(w.state().book?.fileSize).toBe(plan.size ?? 1234)
      const shown = w.notices.getState().notices
      expect(shown).toHaveLength(1)
      expect(shown[0]?.tone).toBe('storage')
      expect(shown[0]?.message).toBe(
        '"A.pdf" has changed since you last read it, so it opened at the first page.'
      )
      expect(w.state().starting).toBe(false)
    }
  )

  it.each([
    { label: 'unreadable', plan: { read: 'unreadable' } as Plan, kind: 'unreadable' as const },
    { label: 'not-pdf', plan: { read: 'not-pdf' } as Plan, kind: 'not-pdf' as const },
    { label: 'damaged', plan: { load: 'damaged' } as Plan, kind: 'damaged' as const },
    { label: 'password', plan: { load: 'password' } as Plan, kind: 'password' as const }
  ])('F026_AC3_reopenFailuresShowF001Messages: $label', async ({ plan, kind }) => {
    const w = makeWorld({ starting: true })
    w.plan(A, plan)

    const outcome = await w.opener.reopen(savedFor(A))

    expect(outcome).toBe('failed')
    expect(w.state().book).toBeNull()
    expect(w.state().document).toBeNull()
    const shown = w.notices.getState().notices
    expect(shown).toHaveLength(1)
    expect(shown[0]?.tone).toBe('error')
    expect(shown[0]?.message).toBe(openErrorMessage(kind, 'A.pdf'))
    expect(w.state().starting).toBe(false)
    expect(w.state().loading).toBeNull()
  })

  it('F026_AC3_reopenReadRejectionShowsUnreadableMessage', async () => {
    const w = makeWorld({ starting: true })
    w.plan(A, { read: 'reject' })

    expect(await w.opener.reopen(savedFor(A))).toBe('failed')

    expect(w.messages()).toEqual([openErrorMessage('unreadable', 'A.pdf')])
    expect(w.state().book).toBeNull()
    expect(w.state().starting).toBe(false)
  })

  it('F026_AC2_startingStaysUntilReopenEnds', async () => {
    const w = makeWorld({ starting: true })
    const readA = gate()
    const readB = gate()
    w.plan(A, { readGate: readA })
    w.plan(B, { readGate: readB })

    const reopening = w.opener.reopen(savedFor(A))
    await settle()
    // The reading area stays plain until 300 ms; the empty state never shows (starting).
    expect(w.state().starting).toBe(true)
    expect(w.state().loading).toBeNull()
    expect(w.timers.at(-1)?.ms).toBe(300)
    w.timers.at(-1)?.callback()
    expect(w.state().loading).toEqual({ fileName: 'A.pdf' })
    expect(w.state().starting).toBe(true)

    // A newer open takes over; the superseded reopen must not clear `starting`.
    const opening = w.opener.open(B)
    await settle()
    readA.open()
    expect(await reopening).toBe('superseded')
    expect(w.state().starting).toBe(true)

    readB.open()
    expect(await opening).toBe('opened')
    expect(w.state().starting).toBe(false)
    expect(w.state().loading).toBeNull()
    expect(w.state().book?.path).toBe(B)
  })

  it('F026_reopenSupersededShowsNoChangedToast', async () => {
    const w = makeWorld({ starting: true })
    const loadA = gate()
    w.plan(A, { loadGate: loadA })

    // The saved file looks changed (65 pages now, 99 saved), but a newer open wins.
    const reopening = w.opener.reopen(savedFor(A, { pageCount: 99 }))
    await settle()
    expect(await w.opener.open(B)).toBe('opened')

    loadA.open()
    expect(await reopening).toBe('superseded')
    expect(w.messages()).toEqual([])
    expect(w.state().book?.path).toBe(B)
    expect(w.state().book?.currentPage).toBe(1)
    expect(w.docOf(A).destroy).toHaveBeenCalledTimes(1)
    expect(w.docOf(B).destroy).not.toHaveBeenCalled()
    expect(w.state().starting).toBe(false)
  })

  it('F026_polish2_secondOpenSwitchesIndicatorAtOnce', async () => {
    const w = makeWorld()
    const readA = gate()
    const readB = gate()
    w.plan(A, { readGate: readA })
    w.plan(B, { readGate: readB })

    const first = w.opener.open(A)
    await settle()
    w.timers.at(-1)?.callback()
    expect(w.state().loading).toEqual({ fileName: 'A.pdf' })

    const seen: Array<{ fileName: string } | null> = []
    const unsubscribe = w.books.subscribe((state) => seen.push(state.loading))
    const second = w.opener.open(B)
    // At once: no await, no timer fired. The indicator never went away in between.
    expect(w.state().loading).toEqual({ fileName: 'B.pdf' })
    expect(seen).not.toContain(null)
    await settle()
    expect(w.state().loading).toEqual({ fileName: 'B.pdf' })
    expect(seen).not.toContain(null)
    unsubscribe()

    readB.open()
    expect(await second).toBe('opened')
    expect(w.state().loading).toBeNull()
    readA.open()
    expect(await first).toBe('superseded')
    expect(w.state().loading).toBeNull()
    expect(w.state().book?.path).toBe(B)
  })
})

// F-022: the reading direction is set on every open (the book's own hint, else the default).
describe('book opener: reading direction', () => {
  it('F022_AC3_openAppliesDirectionBeforeFirstSpread', async () => {
    const w = makeWorld()
    w.plan(A, { hint: 'rtl' })

    expect(await w.opener.open(A)).toBe('opened')

    expect(w.applyDirection).toHaveBeenCalledExactlyOnceWith('rtl', null, BOOK_KEY)
    // After loadDocument, before the book is put in the store.
    expect(w.loadDocument.mock.invocationCallOrder[0]).toBeLessThan(
      w.applyDirection.mock.invocationCallOrder[0] ?? 0
    )
    expect(w.directionAtSetOpen).toEqual([{ path: A, direction: 'rtl' }])

    // No hint: applyDirection gets null, and the settings default is used.
    const other = makeWorld({ defaultDirection: 'rtl' })
    expect(await other.opener.open(B)).toBe('opened')
    expect(other.applyDirection).toHaveBeenCalledExactlyOnceWith(null, null, BOOK_KEY)
    expect(other.directionAtSetOpen).toEqual([{ path: B, direction: 'rtl' }])
  })

  it('F021_AC1_openFlowPassesSavedAndKey', async () => {
    // hint rtl, saved ltr: the saved choice wins (the fake applies saved ?? hint ?? default)
    const w = makeWorld()
    w.plan(A, { hint: 'rtl', savedDirection: 'ltr' })

    expect(await w.opener.open(A)).toBe('opened')

    expect(w.applyDirection).toHaveBeenCalledExactlyOnceWith('rtl', 'ltr', BOOK_KEY)
    expect(w.directionAtSetOpen).toEqual([{ path: A, direction: 'ltr' }])
    // after the document and the book state have loaded, before the book is put in the store
    expect(w.loadBookState.mock.invocationCallOrder[0]).toBeLessThan(
      w.applyDirection.mock.invocationCallOrder[0] ?? 0
    )

    // saved rtl without a hint, default ltr
    const other = makeWorld({ defaultDirection: 'ltr' })
    other.plan(B, { savedDirection: 'rtl' })
    expect(await other.opener.open(B)).toBe('opened')
    expect(other.applyDirection).toHaveBeenCalledExactlyOnceWith(null, 'rtl', BOOK_KEY)
    expect(other.directionAtSetOpen).toEqual([{ path: B, direction: 'rtl' }])
  })

  it('F021_AC1_reopenPassesSavedAndKey', async () => {
    const w = makeWorld({ starting: true })
    w.plan(A, { size: 1234, hint: 'ltr', savedDirection: 'rtl' })

    expect(await w.opener.reopen(savedFor(A))).toBe('opened')

    expect(w.applyDirection).toHaveBeenCalledExactlyOnceWith('ltr', 'rtl', BOOK_KEY)
    expect(w.directionAtSetOpen).toEqual([{ path: A, direction: 'rtl' }])
  })

  it('F021_AC1_failedBookStateIsNoSavedDirectionAndNoKey', async () => {
    const w = makeWorld({ defaultDirection: 'rtl' })
    w.plan(A, { hint: 'ltr', state: 'reject' })

    expect(await w.opener.open(A)).toBe('opened')

    expect(w.applyDirection).toHaveBeenCalledExactlyOnceWith('ltr', null, null)
    expect(w.directionAtSetOpen).toEqual([{ path: A, direction: 'ltr' }])
    // no hint either: the default
    const other = makeWorld({ defaultDirection: 'rtl' })
    other.plan(B, { state: 'reject' })
    expect(await other.opener.open(B)).toBe('opened')
    expect(other.applyDirection).toHaveBeenCalledExactlyOnceWith(null, null, null)
    expect(other.directionAtSetOpen).toEqual([{ path: B, direction: 'rtl' }])
  })

  it('F022_AC4_toggleChoiceDoesNotSurviveNextOpen', async () => {
    const w = makeWorld({ defaultDirection: 'ltr' })
    w.plan(A, { hint: 'rtl' })

    await w.opener.open(A)
    expect(w.direction.getState().direction).toBe('rtl')

    // The reader sets the toolbar toggle by hand; a book without a hint opens in the default.
    w.direction.getState().setDirection('ltr')
    w.direction.getState().setDirection('rtl')
    expect(await w.opener.open(B)).toBe('opened')
    expect(w.direction.getState().direction).toBe('ltr')

    // And the hinted book again gives its own direction.
    expect(await w.opener.open(A)).toBe('opened')
    expect(w.direction.getState().direction).toBe('rtl')
    expect(w.directionAtSetOpen.map((entry) => entry.direction)).toEqual(['rtl', 'ltr', 'rtl'])
  })

  it('F022_AC4_reopenAppliesDirection', async () => {
    const w = makeWorld({ starting: true })
    w.plan(A, { size: 1234, hint: 'rtl' })

    expect(await w.opener.reopen(savedFor(A))).toBe('opened')

    expect(w.applyDirection).toHaveBeenCalledExactlyOnceWith('rtl', null, BOOK_KEY)
    expect(w.loadDocument.mock.invocationCallOrder[0]).toBeLessThan(
      w.applyDirection.mock.invocationCallOrder[0] ?? 0
    )
    expect(w.directionAtSetOpen).toEqual([{ path: A, direction: 'rtl' }])
  })

  it('F022_AC4_supersededOpenLeavesDirectionAlone', async () => {
    const w = makeWorld()
    const loadA = gate()
    w.plan(A, { loadGate: loadA, hint: 'rtl' })

    const first = w.opener.open(A)
    await settle()
    expect(await w.opener.open(B)).toBe('opened') // B has no hint: left to right
    expect(w.direction.getState().direction).toBe('ltr')

    loadA.open()
    expect(await first).toBe('superseded')
    expect(w.docOf(A).destroy).toHaveBeenCalledTimes(1)
    expect(w.applyDirection).toHaveBeenCalledExactlyOnceWith(null, null, BOOK_KEY)
    expect(w.direction.getState().direction).toBe('ltr')
    expect(w.state().book?.path).toBe(B)
  })

  it('F022_AC4_openSupersededWhileReadingHintLeavesDirectionAlone', async () => {
    const w = makeWorld()
    const hintA = gate()
    w.plan(A, { hintGate: hintA, hint: 'rtl' })

    const first = w.opener.open(A)
    await settle() // A is loaded and waits for its hint
    expect(w.docOf(A).getDirectionHint).toHaveBeenCalledTimes(1)
    expect(await w.opener.open(B)).toBe('opened')

    hintA.open()
    expect(await first).toBe('superseded')
    expect(w.docOf(A).destroy).toHaveBeenCalledTimes(1)
    expect(w.applyDirection).toHaveBeenCalledExactlyOnceWith(null, null, BOOK_KEY)
    expect(w.direction.getState().direction).toBe('ltr')
    expect(w.state().book?.path).toBe(B)
  })

  it('F022_AC4_unreadableHintIsNoHintAndTheBookOpens', async () => {
    const w = makeWorld({ defaultDirection: 'rtl' })
    w.plan(A, { hintRejects: true })

    expect(await w.opener.open(A)).toBe('opened')

    expect(w.applyDirection).toHaveBeenCalledExactlyOnceWith(null, null, BOOK_KEY)
    expect(w.directionAtSetOpen).toEqual([{ path: A, direction: 'rtl' }])
    expect(w.state().book?.path).toBe(A)
    expect(w.messages()).toEqual([])
  })

  it('F022_AC4_failedOpenLeavesDirectionAlone', async () => {
    const w = makeWorld()
    await w.opener.open(A)
    w.direction.getState().setDirection('rtl') // the reader's toggle on the open book
    w.applyDirection.mockClear()

    w.plan(X, { load: 'damaged', hint: 'ltr' })
    expect(await w.opener.open(X)).toBe('failed')
    const Y = 'C:\\Books\\y.pdf'
    w.plan(Y, { read: 'unreadable' })
    expect(await w.opener.open(Y)).toBe('failed')

    expect(w.applyDirection).not.toHaveBeenCalled()
    expect(w.direction.getState().direction).toBe('rtl')
    expect(w.state().book?.path).toBe(A)
  })
})

describe('book opener: reading progress (F-012)', () => {
  it('F012_AC1_openUsesBookStatePageBeforeFirstSpread', async () => {
    const w = makeWorld()
    w.plan(A, { pages: 190, size: 1234, state: { status: 'ok', page: 120 } })

    expect(await w.opener.open(A)).toBe('opened')

    expect(w.state().book?.currentPage).toBe(120)
    // the store's very first state for the book already had the page
    expect(w.pageAtSetOpen).toEqual([{ path: A, page: 120 }])
    expect(w.loadBookState).toHaveBeenCalledTimes(1)
    expect(w.loadBookState).toHaveBeenCalledWith({
      path: A,
      fingerprint: `fp:${A}`,
      pageCount: 190,
      fileSize: 1234
    })
    // after loadDocument
    const loadOrder = w.loadDocument.mock.invocationCallOrder[0] ?? 0
    const stateOrder = w.loadBookState.mock.invocationCallOrder[0] ?? 0
    expect(stateOrder).toBeGreaterThan(loadOrder)
    expect(w.messages()).toEqual([])
  })

  it('F012_AC1_openUsesBookStatePageOnEveryNonReopenRoute', async () => {
    const w = makeWorld()
    w.plan(A, { pages: 190, state: { status: 'ok', page: 120 } })
    w.plan(B, { pages: 100, state: { status: 'ok', page: 50 } })
    w.openBookDialog.mockResolvedValueOnce(A)
    expect(await w.opener.openWithDialog()).toBe('opened')
    expect(w.state().book?.currentPage).toBe(120)
    expect(await w.opener.openDrop([{ name: 'B.pdf', isDirectory: false }], () => B)).toBe('opened')
    expect(w.state().book?.currentPage).toBe(50)
  })

  it('F012_AC1_reopenRouteKeepsLastBookPageButStillLoadsBookState', async () => {
    const w = makeWorld({ starting: true })
    w.plan(A, { size: 1234, state: { status: 'ok', page: 5 } })

    expect(await w.opener.reopen(savedFor(A))).toBe('opened')

    expect(w.state().book?.currentPage).toBe(40)
    expect(w.pageAtSetOpen).toEqual([{ path: A, page: 40 }])
    expect(w.loadBookState).toHaveBeenCalledTimes(1)
    expect(w.messages()).toEqual([])
  })

  it('F012_AC3_changedOnOpenOneToastReopenOnlyF026s', async () => {
    // not the reopen route: page 1 and one toast
    const w = makeWorld()
    w.plan(A, { state: { status: 'changed', page: 1 } })
    expect(await w.opener.open(A)).toBe('opened')
    expect(w.state().book?.currentPage).toBe(1)
    const shown = w.notices.getState().notices
    expect(shown).toHaveLength(1)
    expect(shown[0]?.tone).toBe('storage')
    expect(shown[0]?.message).toBe(changedBookMessage('A.pdf'))
    expect(shown[0]?.message).toBe('"A.pdf" has changed since you last read it, so it opened at the first page.')

    // the reopen route: F-026's own toast only, though book-state also says `changed`
    const r = makeWorld({ starting: true })
    r.plan(A, { size: 1234, pages: 99, state: { status: 'changed', page: 1 } })
    expect(await r.opener.reopen(savedFor(A))).toBe('opened')
    expect(r.state().book?.currentPage).toBe(1)
    const reopenShown = r.notices.getState().notices
    expect(reopenShown).toHaveLength(1)
    expect(reopenShown[0]?.message).toBe(changedBookMessage('A.pdf'))

    // an unchanged book on another route: no toast
    const ok = makeWorld()
    ok.plan(A, { state: { status: 'ok', page: 9 } })
    await ok.opener.open(A)
    expect(ok.messages()).toEqual([])
  })

  it('F012_AC1_staleBookStateResultDropped', async () => {
    const w = makeWorld()
    const stateA = gate()
    w.plan(A, { stateGate: stateA, state: { status: 'changed', page: 1 } })
    w.plan(B, { state: { status: 'ok', page: 7 } })

    const opening = w.opener.open(A)
    await settle()
    expect(w.loadBookState).toHaveBeenCalledTimes(1)
    expect(await w.opener.open(B)).toBe('opened')

    stateA.open()
    expect(await opening).toBe('superseded')

    // the newer book is untouched; the stale document is destroyed once; no toast from the stale result
    expect(w.state().book?.path).toBe(B)
    expect(w.state().book?.currentPage).toBe(7)
    expect(w.pageAtSetOpen).toEqual([{ path: B, page: 7 }])
    expect(w.docOf(A).destroy).toHaveBeenCalledTimes(1)
    expect(w.docOf(B).destroy).not.toHaveBeenCalled()
    expect(w.state().document).toBe(w.docOf(B))
    expect(w.messages()).toEqual([])
  })

  it('F012_AC4_bookStateRejectionOpensAtPageOne', async () => {
    const w = makeWorld()
    w.plan(A, { state: 'reject' })

    expect(await w.opener.open(A)).toBe('opened')

    expect(w.state().book?.currentPage).toBe(1)
    expect(w.messages()).toEqual([])
    const lines = w.warn.mock.calls.map(([line]) => String(line))
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('RefusedError')
    expect(lines[0]).not.toContain('refused it')
    expect(lines[0]).not.toContain('Books')
    expect(w.state().loading).toBeNull()
  })
})

// F-018: a PDF passed on the first launch wins over F-026's reopen, in either order. Main pushes
// the launch path into the outbox, so the page may see `open(launch)` before or after `reopen`.
describe('book opener: launch path and reopen', () => {
  it('F018_AC2_launchPathWinsOverReopen: open then reopen', async () => {
    const w = makeWorld({ starting: true })
    expect(await w.opener.open(A)).toBe('opened')

    expect(await w.opener.reopen(savedFor(B))).toBe('superseded')

    expect(w.readBook).not.toHaveBeenCalledWith(B)
    expect(w.state().book?.path).toBe(A)
    expect(w.state().book?.currentPage).toBe(1)
    expect(w.messages()).toEqual([])
  })

  it('F018_AC2_launchPathWinsOverReopen: reopen then open', async () => {
    const w = makeWorld({ starting: true })
    const readB = gate()
    w.plan(B, { readGate: readB })

    const reopening = w.opener.reopen(savedFor(B))
    await settle()
    expect(await w.opener.open(A)).toBe('opened')
    readB.open()

    expect(await reopening).toBe('superseded')
    expect(w.state().book?.path).toBe(A)
    expect(w.state().starting).toBe(false)
    expect(w.messages()).toEqual([])
  })

  it('F018_AC2_launchPathMissingShowsMessageAndNoReopen', async () => {
    const w = makeWorld({ starting: true })
    w.plan(X, { read: 'unreadable' })

    expect(await w.opener.open(X)).toBe('failed')
    expect(await w.opener.reopen(savedFor(B))).toBe('superseded')

    expect(w.readBook).not.toHaveBeenCalledWith(B)
    expect(w.state().book).toBeNull()
    expect(w.messages()).toEqual([openErrorMessage('unreadable', 'x.pdf')])
  })
})

describe('book opener: titles (F-027)', () => {
  it('F027_AC9_openFlowKeepsAndSavesTitle', async () => {
    const w = makeWorld()
    w.plan(A, { title: 'ספר בדיקה' })
    w.plan(B, { title: null })

    expect(await w.opener.open(A)).toBe('opened')
    expect(w.state().metaTitle).toBe('ספר בדיקה')
    expect(w.readTitle).toHaveBeenCalledWith(w.docOf(A))
    // saved with the book's own path, after setOpen (main knows the book from book-state:load by then)
    expect(w.saveBookTitle).toHaveBeenCalledExactlyOnceWith(A, 'ספר בדיקה')
    expect(w.saveCalls[0]).toMatchObject({ openBook: A, metaTitle: 'ספר בדיקה' })

    // no title: null in the store, and "read, none" is saved
    expect(await w.opener.open(B)).toBe('opened')
    expect(w.state().metaTitle).toBeNull()
    expect(w.saveBookTitle).toHaveBeenLastCalledWith(B, null)
    expect(w.saveBookTitle).toHaveBeenCalledTimes(2)

    // the same book again changes nothing: no second read, no second save
    expect(await w.opener.open(B)).toBe('unchanged')
    expect(w.saveBookTitle).toHaveBeenCalledTimes(2)

    // reopening at start (F-026) reads and saves the title too
    const r = makeWorld({ starting: true })
    r.plan(A, { title: 'Reopened title' })
    expect(await r.opener.reopen(savedFor(A))).toBe('opened')
    expect(r.state().metaTitle).toBe('Reopened title')
    expect(r.saveBookTitle).toHaveBeenCalledExactlyOnceWith(A, 'Reopened title')
  })

  it('F027_AC9_aFailedOpenSavesNoTitleAndKeepsTheOldOne', async () => {
    const w = makeWorld()
    w.plan(A, { title: 'First' })
    w.plan(B, { load: 'damaged', title: 'Never read' })
    await w.opener.open(A)
    expect(await w.opener.open(B)).toBe('failed')
    expect(w.state().metaTitle).toBe('First')
    expect(w.readTitle).not.toHaveBeenCalledWith(expect.objectContaining({ path: B }))
    expect(w.saveBookTitle).toHaveBeenCalledTimes(1)
  })

  it('F027_AC9_aTitleReadFailureOpensTheBookWithNoTitle', async () => {
    const w = makeWorld()
    w.plan(A, { title: 'reject' })
    expect(await w.opener.open(A)).toBe('opened')
    expect(w.state().book?.path).toBe(A)
    expect(w.state().metaTitle).toBeNull()
    expect(w.messages()).toEqual([])
  })

  it('F027_AC5_aSaveTitleRejectionWarnsWithTheErrorNameOnlyAndTheOpenSucceeds', async () => {
    const w = makeWorld()
    w.plan(A, { title: 'Secret Title Text', saveTitleRejects: true })
    expect(await w.opener.open(A)).toBe('opened')
    await settle()
    expect(w.state().book?.path).toBe(A)
    expect(w.state().metaTitle).toBe('Secret Title Text')
    expect(w.messages()).toEqual([])
    const lines = w.warn.mock.calls.map((call) => call[0])
    expect(lines.join('\n')).toContain('SaveTitleError')
    expect(lines.join('\n')).not.toContain('Secret')
  })
})
