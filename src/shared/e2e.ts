// Test-only contracts for the render harness (F-002). Types plus one constant.
// Created by the tester verbatim from docs/plans/F-002-plan.md so the e2e tests compile.

import type { Highlight, HighlightColor, HighlightChanges, NewHighlight, OcrPage, StorageNotice } from './ipc'

export const E2E_RENDERER_ARGUMENT = '--book-reader-e2e'
export type TestReadPdfResult =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; reason: 'invalid-path' | 'unreadable' }
export interface BookReaderE2EApi {
  readPdf(path: string): Promise<TestReadPdfResult>
  /** F-001: test:allow-open-path (a .pdf inside test-fixtures/ or the temp folder). */
  allowOpenPath(path: string): Promise<boolean>
}
// F-001: the open-book test hook, window.__bookReaderTest (renderer, test mode only).
export interface OpenBookSnapshot {
  path: string
  fileName: string
  pageCount: number
  currentPage: number
}
export type OpenOutcome = 'opened' | 'unchanged' | 'failed' | 'superseded'
export interface BookReaderTestHook {
  /** F-069: the Margin Library's shelves as drawn: file stems, a pile top to bottom (Reading now: the open book first). */
  libraryShelves(): { name: string; boards: number; piles: string[][] }[]
  /** F-070: what lies on the Margin Library's open book; `pages` is in reading order. */
  openBookPages(): {
    pages: number[]
    direction: 'ltr' | 'rtl'
    chapter: string | null
    renders: number
    state: 'none' | 'waiting' | 'ready' | 'failed'
  }
  /** F-070: while held, the pictures' job waits before reading the book. */
  holdOpenPages(hold: boolean): void
  /** F-041: whether the page is fullscreen. */
  fullscreen(): boolean
  /** F-041: which controls are shown; arrowStart is the previous-page arrow, arrowEnd the next-page one. */
  controls(): { toolbar: boolean; indicator: boolean; arrowStart: boolean; arrowEnd: boolean }
  getOpenBook(): OpenBookSnapshot | null
  /** The store's rules (RangeError / Error). */
  setCurrentPage(n: number): void
  /** allowOpenPath, then the normal open flow. */
  openPath(path: string): Promise<OpenOutcome>
  /** F-007: the highlights store's state (the renderer's view). */
  getHighlights(): {
    status: 'none' | 'loading' | 'ok' | 'changed'
    bookKey: string | null
    highlights: Highlight[]
    hiddenCount: number
    readOnly: boolean
  }
  /** F-007: delays the NEXT highlights:load result by `ms` (like setReadDelay). */
  setHighlightsLoadDelay(ms: number): void
  /** F-010: the NEXT highlights:load rejects with an error named LoadFailed. */
  failNextHighlightsLoad(): void
  /** F-007 (learner decision 1): adds through the renderer store, as F-008's UI will. */
  addHighlightViaStore(input: NewHighlight): Promise<Highlight>
  /** F-016: the store's `update`; rejects when main refuses or can't save. */
  updateHighlightViaStore(id: string, changes: HighlightChanges): Promise<Highlight[]>
  /** F-024: the open book's page kind; rejects with no book open or a page outside the book. */
  getPageKind(n: number): Promise<'text' | 'scanned'>
  /** F-024: renderedPagesIn(document). */
  renderedPages(): number[]
  /**
   * F-032: how page n is drawn above fit: the backdrop's pixels and the part of the box it covers,
   * the detail's region (CSS px of the page box) and pixel size. At or below fit both are null.
   */
  pageDrawing(n: number): {
    placeholder: boolean
    backdrop: { pixels: number; covers: HookBox } | null
    detail: { region: HookBox; pixelWidth: number; pixelHeight: number } | null
  }
  /** F-006: the zoom state; `percent` is the effective percent, rounded; null while no book is shown. */
  getZoom(): { mode: 'fit-spread' | 'fit-width' | 'percent'; percent: number | null }
  /** F-006: the spec's modalOpen stub (F-022's panel sets the real flag). */
  setModalOpen(open: boolean): void
  /** F-008: the highlights drawn on a page of the window (shown or hidden), CSS px relative to the page box. */
  highlightBoxes(page: number): Array<{ id: string; rects: HookBox[]; color: string; hasNote: boolean }>
  /** F-008: the text layer's boxes (merged per line, top to bottom) for the first occurrence of `text` on the page; [] when there is none. */
  textRangeBoxes(page: number, text: string): HookBox[]
  /** F-020: the OCR text layer's boxes for `text` on the page, as textRangeBoxes; [] when the page has no OCR layer. */
  ocrLayerBoxes(page: number, text: string): HookBox[]
  /** F-008: what is selected: a text or area selection, and the selected highlight's id. */
  getHighlightSelection(): { selection: 'text' | 'area' | null; selectedId: string | null }
  /** F-009: the pending area selection (page and box in CSS px relative to the page box), or null. */
  areaSelection(): { page: number; box: HookBox } | null
  /** F-050: the Notebook store as counts: books, rows listed, files unreadable, the cap's `truncated`. */
  notebookState(): {
    status: 'idle' | 'loading' | 'ok' | 'failed'
    books: number
    rows: number
    unreadable: number
    truncated: { shown: number; total: number } | null
    /** F-051: what the filter box holds. */
    filter: string
  }
  /** F-050: the listed rows in display order (`bookTitle` is the group's title as shown). */
  notebookRows(): Array<{
    bookTitle: string
    pageText: string
    text: string | null
    note: string | null
    color: string
  }>
  /** F-050: delays the NEXT `notebook:load` result by `ms` (like setHighlightsLoadDelay). */
  setNotebookDelay(ms: number): void
  /** F-051: how many opens got past the opener's "already open" check. */
  bookOpenCount(): number
  /** F-050: the NEXT `notebook:load` rejects with an Error whose message is `reason`. */
  failNextNotebookLoad(reason?: string): void
  /**
   * F-011: the library store as the page sees it. `folders` are the scan's folder paths in list
   * order; `books` are the cards in order; `cover` is the card's `data-cover` ('loading' while its
   * cover is being made, 'shown', or the error cover's reason).
   */
  libraryState(): {
    shown: boolean
    folders: string[]
    /** F-027: `title` is the text the card shows (the display title). */
    books: Array<{ fileName: string; cover: LibraryCoverState; title: string }>
    /** F-012: the Recent list as the page has it (newest first). */
    /** F-027: `title` is the text the Recent card shows. */
    recent: Array<{ fileName: string; page: number; pageCount: number; exists: boolean; title: string }>
  }
  /** F-011: the `pdf/` module's cover counters (`made` covers; the most documents loaded at once). */
  coverStats(): { made: number; maxLoadedAtOnce: number }
  /**
   * F-010: every row of the highlights panel in order (not only the mounted ones); `label` is the
   * row's page text ("xii · page 13", "Page 13"), `text` the snippet or "Area highlight". `[]`
   * while the panel is closed.
   */
  panelRows(): Array<{ id: string; ids: string[]; label: string; text: string; color: string; note: string | null }>
  /** F-048: the highlights panel's chapter headers in order; `[]` while the panel is closed. */
  panelHeaders(): Array<{ title: string; count: number }>
  /**
   * F-013: every visible row of the contents panel in order (collapsed descendants are not listed);
   * `label` is the page label text ('' for a broken or web entry), `current` the marked entry,
   * `disabled` an entry that points to no page. `[]` while the panel is closed or has no rows.
   */
  contentsRows(): Array<{ title: string; level: number; label: string; current: boolean; disabled: boolean }>
  /** F-049: the result list: one entry per match while its panel is open, [] while it is closed. */
  searchRows(): Array<{ page: number; pageText: string; before: string; match: string; after: string; current: boolean }>
  /** F-014: the search: matches found so far, the current one (1-based, 0 when none), and the pass's counters. */
  searchState(): {
    count: number
    current: number
    running: boolean
    /** F-020: the total of unreadSkipped and offSkipped. */
    scannedSkipped: number
    /** F-020: scanned pages skipped because OCR hasn't read them yet. */
    unreadSkipped: number
    /** F-020: scanned pages skipped because `ocr` is 'off'. */
    offSkipped: number
    failedPages: number
    capped: boolean
  }
  /** F-014: the drawn search marks, in CSS px relative to their page box. */
  searchMarkBoxes(): Array<{ page: number; current: boolean; x: number; y: number; width: number; height: number }>
  /** F-014: calls to getPageText made by searches so far. */
  pageTextRequests(): number
  /** F-019: the OCR queue as the page sees it; `recognitions` counts pages recognized this session. */
  ocrState(): {
    running: boolean
    done: number
    total: number
    failed: number
    recognitions: number
    workerAlive: boolean
    ocrRenderActive: boolean
  }
  /** F-019: queues the given pages even if they are `text` or already cached. */
  forceOcr(pages: number[]): void
  /** F-019: the open book's OCR result for a page (memory first, then `ocr:get`). */
  getOcrPage(page: number): Promise<OcrPage | null>
  /** F-019: `engine`: the core path points at a missing file; `page`: that page's recognition rejects. */
  setOcrFailure(failure: { engine?: boolean; page?: number }): void
  /** F-019: while true, the queue does not start. */
  holdOcr(on: boolean): void
  /** F-036: the meaning popup: open, its box in window coordinates, and ms from the press to it being in the page. */
  meaning: {
    state(): { open: boolean; rect: { x: number; y: number; width: number; height: number } | null; shownMs: number | null }
  }
  /** F-037: the jump history: the origin pages Back walks through, newest last. */
  getJumpHistory(): number[]
  /** F-045: the link preview: open, its target page, live canvases, pages released, drawings cancelled. */
  peek(): { open: boolean; page: number | null; canvases: number; released: number; cancelled: number }
  /** F-045: holds every preview drawing back by `ms` (0: none). */
  setPeekDelay(ms: number): void
  /**
   * F-038: the page scrubber: trackBox in window CSS px; marks' x and `position` (the knob) in CSS
   * px from the track's left edge; `preview` is the hovered, dragged or keyboard-chosen page.
   */
  scrubber(): {
    visible: boolean
    trackBox: HookBox | null
    marks: { kind: string; page: number; x: number; color?: HighlightColor }[]
    position: number
    preview: { page: number; label: string } | null
  }
  /** F-039: the open book's bookmarks as the page has them. */
  getBookmarks(): { status: 'none' | 'loading' | 'ok'; readOnly: boolean; pages: number[] }
  /** F-039: delays the NEXT book's bookmarks by `ms` (like setHighlightsLoadDelay). */
  setBookStateLoadDelay(ms: number): void
  /** F-039: the bookmarks panel's rows; [] while it is closed. */
  bookmarksRows(): Array<{ page: number; label: string; current: boolean }>
  /** F-013: delays the NEXT outline load by `ms` (like setHighlightsLoadDelay). */
  setOutlineDelay(ms: number): void
  /** F-013: the NEXT outline load rejects with an error named FormatError. */
  failNextOutline(): void
  /**
   * The app's own clocks (performance.now() of the page) for the shimmer ACs: when the highlights
   * store last went to 'loading' (F-010 AC-4) and when the current outline load was requested
   * (F-013 AC-3). 0 while nothing has loaded. Lets a test compare the shimmer's first frame with the
   * moment the app started waiting, instead of a clock read from the test process.
   */
  loadingSince(): { highlights: number; contents: number }
}
/** F-008: a box in CSS px (the shape of the renderer's lib Box). */
export interface HookBox {
  x: number
  y: number
  width: number
  height: number
}
/** F-011: `libraryState().books[].cover` (the `data-cover` values of a card). */
export type LibraryCoverState = 'loading' | 'shown' | 'plain' | 'damaged' | 'password' | 'not-pdf' | 'unreadable'
/** F-023: the test-mode fields `settings` also registers under BOOK_READER_E2E=1 (strings, default ''). */
export interface TestSettings {
  testA: string
  testB: string
}
export interface RequestLogSnapshot {
  blocked: string[]
  allowed: string[]
}
/** F-030: the relocate write that the test hook makes fail once. */
export type RelocateFailStep = 'new-books' | 'session'

/** globalThis.__bookReaderMainTest (main process). */
export interface MainTestHook {
  requests(): RequestLogSnapshot
  /** F-001: every later book read waits `ms` first (captured when the read starts). */
  setReadDelay(ms: number): void
  /** F-001: through the real storageNotices outbox. */
  pushStorageNotice(notice: StorageNotice): void
  /** F-007: `<storage dir>\highlights`. */
  highlightsDir(): string
  /** F-011: `<storage dir>\covers`. */
  coversDir(): string
  /** F-011: stubs main's folder dialog: the next and every later answer is this folder (null: cancelled). */
  setFolderDialogResult(path: string | null): void
  /** F-011: how many `library:read` calls reached the file system (a refused call doesn't count). */
  libraryReads(): number
  /** F-012: `<storage dir>/books`. */
  booksDir(): string
  /**
   * F-018: that reg.exe call (1-based, counted from the next register/unregister) returns exit code 1
   * without running; the others run for real. null: no failure.
   */
  setRegFailure(step: number | null): void
  /** F-030: the next relocate's write of that step fails once (null: no failure). */
  setRelocateFailure(step: RelocateFailStep | null): void
  /** F-018: the registry root test mode uses: `HKCU\Software\BookReaderTest\Classes`. */
  regRoot(): string
  /** F-017: answers the NEXT save dialog without showing it (null: cancelled). One answer, then the real dialog again. */
  setNextSavePath(path: string | null): void
  /** F-017: the `defaultPath` the last save dialog was given (null while none was shown). */
  lastSaveDialog(): { defaultPath: string } | null
  /** F-028: whether the link question is open, its address, and which of its buttons has focus. */
  linkDialogState(): Promise<{ open: boolean; url: string | null; focusedButton: 'cancel' | 'open' | null }>
  /** F-028: waits for the view's page to be ready, then sends real input to the view (sendInputEvent). */
  sendLinkDialogInput(
    input: 'tab' | 'enter' | 'escape' | 'click-backdrop' | 'click-open' | 'click-cancel'
  ): Promise<void>
  /** F-028: executeJavaScript on the dialog view (computed styles, CSP meta); rejects when no view exists. */
  linkDialogRun(expression: string): Promise<unknown>
  /** F-028: one shot: in the same tick main next shows a question, sends keyDown+keyUp `key` into the main window. */
  linkDialogKeyOnShow(key: string | null): void
  /** F-036: how many times the dictionary index file was opened (0 until the first lookup). */
  meaningOpens(): number
  /** F-036: from now on a lookup finds the index unreadable (false: readable again). */
  setMeaningUnreadable(on: boolean): void
}
export interface HarnessPage {
  pageNumber: number
  cssWidth: number
  cssHeight: number
}
export interface HarnessError {
  name: string
  message: string
  reason?: 'damaged' | 'password'
  pageNumber?: number
}
export type HarnessOpenResult =
  | { ok: true; pageCount: number; fingerprint: string }
  | { ok: false; error: HarnessError }
export type HarnessRenderResult = 'rendered' | 'cancelled' | { error: HarnessError }
export interface CanvasReport {
  pixelWidth: number
  pixelHeight: number
  /** From getBoundingClientRect. */
  cssWidth: number
  cssHeight: number
  /** Distinct RGBA values; counting stops at 256. */
  distinctColors: number
  /** Share of pixels with any channel more than 32 away from white. */
  inkShare: number
}
export interface SlotReport {
  pageNumber: number
  /** PageCanvas's data-state. */
  state: 'loading' | 'rendered' | 'error'
  /** Every data-state seen (MutationObserver), in order. */
  states: string[]
  placeholderSeenWhileLoading: boolean
  /** Times the state became 'rendered'. */
  renders: number
  /** The slot's visible text. */
  text: string
  /** Null unless rendered. */
  canvas: CanvasReport | null
}
export interface RenderHarnessApi {
  /** Destroys any previous document first. */
  open(path: string): Promise<HarnessOpenResult>
  pageLabels(): Promise<string[] | null>
  /** `ms` is timed in the page. */
  pageSizes(): Promise<{ sizes: Array<{ width: number; height: number }>; ms: number }>
  /** The app's pdfDocumentOptions. */
  documentOptions(): Record<string, unknown>
  /** Mounts one PageCanvas per entry; resolves when none is 'loading'. */
  show(pages: HarnessPage[]): Promise<SlotReport[]>
  /**
   * Gives the PageCanvases mounted by the last `show` new props, without remounting them (same
   * number of entries; the slot logs carry on). Resolves when none is 'loading'.
   */
  update(pages: HarnessPage[]): Promise<SlotReport[]>
  slots(): SlotReport[]
  /** Raw renderPage on a harness canvas; returns a handle id. */
  startRender(canvasKey: string, page: HarnessPage): number
  result(handleId: number): Promise<HarnessRenderResult>
  destroy(): Promise<void>
  compareCanvas(
    target: { slot: number } | { canvasKey: string },
    pngBase64: string,
    tolerance: number
  ): Promise<{
    width: number
    height: number
    refWidth: number
    refHeight: number
    differingShare: number
  }>
  devicePixelRatio(): number
}
