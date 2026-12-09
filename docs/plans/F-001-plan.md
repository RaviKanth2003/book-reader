# Plan: F-001 Open a book

Date: 2026-11-20 · Spec: `docs/features/F-001-open-a-book.md` (`ready`) · Branch:
`feature/F-001-open-book`

## Spec problems

None blocking. Five notes. The learner decided P1 and P4 on 2026-11-21 (recorded in the spec's UI
section, commit 083cbdd); P2, P3 and P5 say how the plan fills a small gap:
- **P1 What the reading area shows once a book is open: decided.** Page 1 on its own, fitted to
  the reading area, with F-002's `PageCanvas`. This is a temporary view; F-003 replaces it with
  spreads. The spec says page 1, so the view doesn't follow `currentPage` (F-003/F-004 bring
  that). See `FirstPageView` in section 3 and step 11.
- **P2 AC-6's `destroy` spy.** `__bookReaderTest` (three methods, fixed by the spec) can't see a
  `PdfDocument`, so an e2e test can't spy on `destroy`. The spy is in the unit tests of the open
  flow (`book-opener.ts`, the real code with a fake `loadDocument`). The e2e tests check what the
  user sees for every route. If the learner wants the spy in e2e, the hook needs a fourth,
  test-only method.
- **P3 `openPath(path)` vs "main reads only paths from the dialog, a drop or a second launch".**
  The test hook's `openPath` is a fourth source. In test mode only, the hook first asks main to
  allow the path through a test-only channel that accepts `.pdf` paths inside `test-fixtures/` or
  the temp folder (section 3). This widens test mode (F-018 backlog item).
- **P4 A file that is too large: decided as planned.** Main refuses files over 512 MiB (IPC
  copies the bytes) with the `unreadable` ("couldn't be read") message; the log gets `too-large`.
- **P5 `%PDF-` at byte 0.** The spec checks the first bytes. PDF.js also accepts a header that
  comes after some leading junk (within 1 KB), so a few real-world PDFs that PDF.js opens would be
  refused as "isn't a PDF file". The plan follows the spec and adds a test that all 17 books pass.

## 1. Summary

After F-001 the app opens one PDF at a time. You can open one with the "Open a book" button, the
toolbar's Open button, `Ctrl+O`, a drop, or a second launch. Main reads only paths the user chose
(an allow-list fed by the dialog, the preload's drop report and second launches), checks `.pdf`,
size and the `%PDF-` header, and sends the bytes to the renderer. The open flow loads them with
F-002's `loadDocument`. It keeps the old book on any failure, and the newest request wins. It puts
`{ path, fileName, pageCount, currentPage: 1 }` in the open-book Zustand store (the only home of
`currentPage`), then destroys the previous document. The reading area shows page 1 alone, fitted
to the area (temporary until F-003). Errors and storage notices show as toasts
that stay until dismissed. The window title follows the open book. Under `BOOK_READER_E2E=1`
only, `window.__bookReaderTest` exposes `getOpenBook`, `setCurrentPage` and `openPath`.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `scripts/lib/test-names.mjs` | changed | check-ac stops counting tests that skip at runtime, and tests in `describe.skipIf`/`runIf` blocks (backlog) |
| `src/shared/ipc.ts` | changed | Channels `bookOpenDialog`, `bookRead`, `bookAllowDropped`, `testAllowOpenPath`; `ReadBookResult`; 3 new `BookReaderApi` functions; comment: subscribe once |
| `src/shared/e2e.ts` | changed | `OpenBookSnapshot`, `OpenOutcome`, `BookReaderTestHook`; `MainTestHook` gains `setReadDelay`, `pushStorageNotice`; `BookReaderE2EApi` gains `allowOpenPath` |
| `src/main/book-access.ts` | new | Pure: the allow-list of user-chosen paths; `allowingOutbox` |
| `src/main/book-files.ts` | new | Pure (fs injected): `checkBookPath`, `hasPdfHeader`, `readBook`, `openDialogOptions`, `chooseBookPath` |
| `src/main/ipc/book-ipc.ts` | new | Electron glue: `book:open-dialog`, `book:read`, `book:allow-dropped` handlers |
| `src/main/ipc/test-allow-open-path.ts` | new | `allowTestPath` (pure), `registerTestAllowOpenPath` (test mode only) |
| `src/main/index.ts` | changed | Book access, the second-launch path allowed, handlers; test mode: read delay, notice push, test allow channel |
| `src/preload/index.ts` | changed | `openBookDialog`, `readBook`, `getDroppedFilePath` (`webUtils`); test mode: `allowOpenPath` |
| `src/renderer/src/env.d.ts` | changed | `__bookReaderTest?: BookReaderTestHook` |
| `src/renderer/src/lib/book-file.ts` | new | Pure: `fileNameOf`, `bookTitle`, `windowTitle`, `normalizeWindowsPath`, `isSameBookPath` |
| `src/renderer/src/lib/open-messages.ts` | new | Pure: `openErrorMessage`, `DROP_MESSAGE` |
| `src/renderer/src/lib/drop.ts` | new | Pure: `DropEntry`, `checkDrop` |
| `src/renderer/src/lib/open-shortcut.ts` | new | Pure: `isOpenShortcut` (F-004 moves it into `keyToAction`) |
| `src/renderer/src/stores/open-book-store.ts` | new | Zustand: `book`, `document`, `loading`; `setOpen`, `setCurrentPage`, `setLoading` |
| `src/renderer/src/stores/notices-store.ts` | new | Zustand: toasts, newest first; `push`, `dismiss` |
| `src/renderer/src/features/open-book/book-opener.ts` | new | `createBookOpener(deps)`: the open flow, latest-wins, loading timer, drops |
| `src/renderer/src/features/open-book/index.ts` | new | The app's `bookOpener` (real deps) |
| `src/renderer/src/features/open-book/test-hook.ts` | new | `installTestHook` → `window.__bookReaderTest` |
| `src/renderer/src/features/open-book/{empty-state,open-book-illustration,toolbar,loading-indicator,drop-overlay}.tsx`, `use-file-drop.ts` | new | UI (section 3, "UI contract") |
| `src/renderer/src/lib/fit-page.ts` | new | Pure: `fitPageInBox` (P1 view size) |
| `src/renderer/src/features/open-book/first-page-view.tsx`, `first-page-size.ts`, `use-element-size.ts` | new | P1: page 1 with `PageCanvas`, fitted to the reading area (temporary; F-003 replaces it) |
| `src/renderer/src/features/notices/notice-stack.tsx` | new | Toast stack (open errors and storage notices) |
| `src/renderer/src/components/ui/button.tsx`, `toast.tsx` | new | Shared `Button` and `Toast` (`ui-design` skill) |
| `src/renderer/src/app-events.ts` | new | `startAppEvents`: the subscriptions (once), the `Ctrl+O` listener, the window title |
| `src/renderer/src/app.tsx` | changed | Toolbar, empty state, overlays, toast stack |
| `src/renderer/src/main.tsx` | changed | Calls `startAppEvents` and (test mode) `installTestHook` before rendering |
| Tests (tester): section 5 files; `e2e/helpers/{launch,open-book,drop,dialog}.ts` | new/changed | Section 5 |

Delete `src/renderer/src/stores/.gitkeep` and `components/ui/.gitkeep` once those folders have
files.

## 3. Interfaces

```ts
// src/shared/ipc.ts (additions)
export const IpcChannel = { /* …existing… */
  bookOpenDialog: 'book:open-dialog',        // invoke, no args → string | null
  bookRead: 'book:read',                     // invoke (path: unknown) → ReadBookResult
  bookAllowDropped: 'book:allow-dropped',    // send (path: unknown); from the preload only
  testAllowOpenPath: 'test:allow-open-path'  // invoke (path: unknown) → boolean; test mode only
} as const
export type ReadBookFailure = 'not-pdf' | 'unreadable'
export type ReadBookResult =
  | { ok: true; path: string; fileName: string; bytes: Uint8Array }
  | { ok: false; path: string; fileName: string; reason: ReadBookFailure }
export interface BookReaderApi {
  /** Subscribe ONCE, at app start (app-events.ts). The returned function only removes the page
   *  listener; main stays attached, so a later message would be lost, not queued. */
  onStorageNotice(callback: (notice: StorageNotice) => void): () => void
  onOpenPath(callback: (path: string) => void): () => void
  openBookDialog(): Promise<string | null>
  readBook(path: string): Promise<ReadBookResult>
  /** The dropped file's path (webUtils.getPathForFile), or '' when it has none. Reports a `.pdf`
   *  path to main, which then allows `readBook` for it. */
  getDroppedFilePath(file: File): string
}
```

```ts
// src/shared/e2e.ts (additions)
export interface OpenBookSnapshot { path: string; fileName: string; pageCount: number; currentPage: number }
export type OpenOutcome = 'opened' | 'unchanged' | 'failed' | 'superseded'
export interface BookReaderTestHook {                // window.__bookReaderTest (renderer, test mode)
  getOpenBook(): OpenBookSnapshot | null
  setCurrentPage(n: number): void                   // the store's rules (RangeError / Error)
  openPath(path: string): Promise<OpenOutcome>      // allowOpenPath, then the normal open flow
}
export interface BookReaderE2EApi {
  readPdf(path: string): Promise<TestReadPdfResult>   // unchanged (F-002)
  allowOpenPath(path: string): Promise<boolean>       // new: test:allow-open-path
}
export interface MainTestHook {
  requests(): RequestLogSnapshot
  setReadDelay(ms: number): void                    // every later book read waits ms first (captured at read start)
  pushStorageNotice(notice: StorageNotice): void    // through the real storageNotices outbox
}
```

```ts
// src/main/book-access.ts (pure)
/** win32.resolve(path).toLowerCase(): the F-001 identity key (full D4 rules come with F-007). */
export function bookPathKey(path: string): string
export interface BookAccess { allow(path: string): void; isAllowed(path: string): boolean }
export function createBookAccess(limit?: number): BookAccess        // default 200; drops the oldest
/** push(p) = access.allow(p) then outbox.push(p); attach/detach pass through. */
export function allowingOutbox(outbox: Outbox<string>, access: BookAccess): Outbox<string>
```

```ts
// src/main/book-files.ts (pure; no electron import)
export const MAX_BOOK_BYTES = 512 * 1024 * 1024
export const MAX_BOOK_PATH_LENGTH = 4096
export type BookPathCheck = { ok: true; path: string } | { ok: false; reason: ReadBookFailure }
/** In order, with no disk access: not a string, '' or longer than MAX, contains '\0', not absolute
 *  (win32.isAbsolute; 'C:book.pdf' and 'book.pdf' fail) → 'unreadable'; doesn't end in .pdf (any
 *  case) → 'not-pdf'; not access.isAllowed → 'unreadable'; else { ok, path: win32.resolve(input) }. */
export function checkBookPath(input: unknown, access: BookAccess): BookPathCheck
/** bytes[0..4] are exactly '%PDF-'. */
export function hasPdfHeader(bytes: Uint8Array): boolean
export interface BookFs {
  stat(path: string): Promise<{ isFile(): boolean; size: number }>
  readFile(path: string): Promise<Uint8Array>
}
export const nodeBookFs: BookFs   // node:fs/promises; readFile returns a view on the Buffer (no copy)
export interface ReadBookOptions {
  fs?: BookFs; log?: (line: string) => void               // app: console.warn
  delayMs?: number; sleep?: (ms: number) => Promise<void> // test seam; 0 in a normal run
}
/** checkBookPath → sleep(delayMs) if > 0 → stat (not a file, or size > MAX → 'unreadable') →
 *  readFile (any error, or length > MAX → 'unreadable') → hasPdfHeader (else 'not-pdf') → ok.
 *  path = resolved path ('' for a non-string); fileName = win32.basename(path) ('' if none).
 *  Every failure logs one line `[open] couldn't open a book: <code>` (an fs error code, or
 *  'not-allowed', 'not-pdf', 'too-large', 'not-a-file', 'invalid-path'); never the path or bytes. */
export function readBook(input: unknown, access: BookAccess, options?: ReadBookOptions): Promise<ReadBookResult>
/** A new object each call: { properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }] } */
export function openDialogOptions(): { properties: ['openFile']; filters: [{ name: 'PDF'; extensions: ['pdf'] }] }
/** canceled, no filePaths, or show() rejects (log) → null; else filePaths[0], allowed in access. */
export function chooseBookPath(show: () => Promise<{ canceled: boolean; filePaths: string[] }>,
  access: BookAccess, log: (line: string) => void): Promise<string | null>
```

```ts
// src/main/ipc/book-ipc.ts
/** Every handler ignores a sender other than win.webContents (dialog → null, read → 'unreadable'
 *  result, allow → nothing). Dialog: chooseBookPath(() => dialog.showOpenDialog(win,
 *  openDialogOptions()), …), read through the `dialog` module object at call time so an e2e stub
 *  works. Allow-dropped: a string that passes checkBookPath's text checks and ends in .pdf →
 *  access.allow. Handlers are removed on window 'closed'. */
export function registerBookIpc(win: BrowserWindow, access: BookAccess, options: { readDelayMs(): number }): void
// src/main/ipc/test-allow-open-path.ts
/** True and access.allow(input) when validateTestPdfPath(input, root) passes for any root. */
export function allowTestPath(input: unknown, roots: readonly string[], access: BookAccess): boolean
export function registerTestAllowOpenPath(win: BrowserWindow, access: BookAccess, roots: readonly string[]): void
```
`index.ts`:
- `const bookAccess = createBookAccess()`.
- `second-instance` passes `allowingOutbox(openPaths, bookAccess)` as `openPaths`, so
  `handleSecondInstance` is unchanged.
- In `whenReady`: `registerBookIpc(win, bookAccess, { readDelayMs: () => readDelayMs })`.
- Test mode only:
  - `__bookReaderMainTest` also gets `setReadDelay` (sets `readDelayMs`) and `pushStorageNotice`
    (`storageNotices.push`).
  - `registerTestAllowOpenPath(win, bookAccess, [join(app.getAppPath(), 'test-fixtures'),
    app.getPath('temp')])`.

**How a path becomes readable, and how the bytes travel.**
```
dialog (main) ─────────────┐
second launch (main) ──────┤ bookAccess.allow(path)        renderer
preload drop report ───────┤ (key: resolve + lower case)   readBook(path) ──invoke──► main
test allow (test mode) ────┘                                checkBookPath → stat → readFile
                                                            → %PDF- → { ok, path, fileName, bytes }
renderer ◄── structured clone (one copy, ≤ 512 MiB) ────────────────────────────────┘
loadDocument(bytes)  → PDF.js transfers (detaches) them to its worker; nobody keeps the bytes
```
- The page can't make main read a file the user didn't choose. Main world JS can't reach
  `ipcRenderer` (context isolation). `getDroppedFilePath` only takes a `File`, and a `File` built
  in JS has no path (`''`).
- The preload's `ipcRenderer.send(bookAllowDropped)` comes before the page's `invoke(bookRead)` on
  the same IPC pipe, so main processes them in that order (R3).
- **Identity (D4).** The store keeps main's resolved path, in its original case. "Same book" =
  `isSameBookPath` (lower case, after resolving). `document.fingerprint` is available on the
  stored `PdfDocument`. F-007 adds the rest of D4: short-name expansion, and checking the
  fingerprint, page count and file size (`readBook` can add `size` then). F-001 ignores the
  fingerprint, as the spec says. So a file replaced under the same name counts as the same book.

```ts
// src/renderer/src/lib/book-file.ts (pure)
export function fileNameOf(path: string): string        // after the last '\' or '/'
export function bookTitle(fileName: string): string     // drops one trailing .pdf, any case
export function windowTitle(fileName: string | null): string  // 'Book Reader' | `${bookTitle(f)} — Book Reader` (U+2014)
/** For an absolute Windows path (drive 'X:\' / 'X:/' or UNC '\\server\share'): '/'→'\', empty and
 *  '.' segments dropped, '..' applied (never above the root), no trailing '\', lower case.
 *  null for anything else. Equal to path.win32.resolve(p).toLowerCase() for absolute paths. */
export function normalizeWindowsPath(path: string): string | null
export function isSameBookPath(a: string, b: string | null): boolean   // both normalize, non-null, equal
// src/renderer/src/lib/open-messages.ts (pure)
export type OpenErrorKind = 'not-pdf' | 'damaged' | 'password' | 'unreadable'
export function openErrorMessage(kind: OpenErrorKind, fileName: string): string   // the spec's table, exactly
export const DROP_MESSAGE = 'Drop one PDF file to open it.'
// src/renderer/src/lib/drop.ts (pure)
export interface DropEntry { name: string; isDirectory: boolean }
/** ok only for exactly one entry that isn't a directory and whose name ends in .pdf (any case);
 *  so 'x.lnk', 'x.pdf.lnk', 'notes.md', a folder 'Books.pdf' and two files are all rejected. */
export function checkDrop(entries: readonly DropEntry[]): boolean
// src/renderer/src/lib/open-shortcut.ts (pure)
/** ctrlKey && key.toLowerCase() === 'o' && !altKey && !shiftKey && !metaKey && !repeat */
export function isOpenShortcut(e: { key: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean; repeat: boolean }): boolean
```

```ts
// src/renderer/src/stores/open-book-store.ts
export interface OpenBook { readonly path: string; readonly fileName: string; readonly pageCount: number; readonly currentPage: number }
export interface OpenBookState {
  book: OpenBook | null
  document: PdfDocument | null              // F-003 renders from it
  loading: { fileName: string } | null      // set only once the 300 ms have passed
  setOpen(book: Omit<OpenBook, 'currentPage'>, document: PdfDocument): void  // currentPage = 1
  setCurrentPage(page: number): void        // no book → Error; not an integer in 1…pageCount → RangeError
  setLoading(loading: { fileName: string } | null): void
}
export type OpenBookStore = StoreApi<OpenBookState>          // zustand/vanilla createStore
export function createOpenBookStore(): OpenBookStore
export const openBookStore: OpenBookStore
export function useOpenBook<T>(selector: (state: OpenBookState) => T): T
// src/renderer/src/stores/notices-store.ts
export interface Notice { id: number; tone: 'error' | 'storage'; message: string }
export interface NoticesState { notices: Notice[] /* newest first */; push(tone: Notice['tone'], message: string): number; dismiss(id: number): void }
export type NoticesStore = StoreApi<NoticesState>
export function createNoticesStore(): NoticesStore
export const noticesStore: NoticesStore
export function useNotices<T>(selector: (state: NoticesState) => T): T
```

```ts
// src/renderer/src/features/open-book/book-opener.ts
export const LOADING_DELAY_MS = 300
export interface BookOpenerDeps {
  readBook(path: string): Promise<ReadBookResult>
  openBookDialog(): Promise<string | null>
  loadDocument(bytes: Uint8Array): Promise<PdfDocument>
  books: OpenBookStore; notices: NoticesStore
  setTimer(callback: () => void, ms: number): () => void   // returns cancel; app: setTimeout
  warn(message: string): void                              // app: console.warn
}
export interface BookOpener {
  open(path: string): Promise<OpenOutcome>
  openWithDialog(): Promise<OpenOutcome | 'cancelled'>
  openDrop(entries: readonly DropEntry[], pathOf: (index: number) => string): Promise<OpenOutcome | 'rejected'>
}
export function createBookOpener(deps: BookOpenerDeps): BookOpener
```
Behavior (the tester's reference):
- **`open(path)`.**
  - It takes `id = ++latest`, cancels the previous loading timer and calls `setLoading(null)`.
  - **Same book.** If `isSameBookPath(path, book?.path)`, it returns `'unchanged'`. There is no
    read, and the page stays. Any pending open is now stale.
  - It starts a timer of `LOADING_DELAY_MS`. If `id` is still the newest when it fires, it calls
    `setLoading({ fileName: fileNameOf(path) })`.
  - It awaits `readBook(path)`. If that rejects, it uses `{ ok: false, reason: 'unreadable',
    fileName: fileNameOf(path) }`.
    - Stale → `'superseded'`.
    - Not ok → finish, then push the error toast → `'failed'`.
  - It awaits `loadDocument(bytes)`. A `PdfLoadError` maps its `reason`; any other error is
    `'damaged'`.
    - Stale → destroy the new document (errors go to `warn`) → `'superseded'`.
    - Failure → finish, then the toast → `'failed'`.
  - On success:
    - It keeps `previous = document`.
    - It calls `setOpen({ path: result.path, fileName: result.fileName, pageCount }, doc)`,
      then finish.
    - It awaits `previous?.destroy()`. A rejection goes to `warn`, and the outcome is still
      `'opened'`.
  - "Finish" means: cancel the timer and `setLoading(null)`, only if `id` is still the newest.
  - A stale request never touches the store or the toasts.
- **`openWithDialog()`.**
  - While a dialog is pending, a second call returns `'cancelled'` without calling the dialog.
  - `null`, or a rejection (which goes to `warn`), → `'cancelled'` with no toast.
  - Otherwise it returns `open(path)`.
- **`openDrop(entries, pathOf)`.**
  - `!checkDrop` → push `DROP_MESSAGE` → `'rejected'`. `pathOf` is not called.
  - `pathOf(0) === ''` → the same.
  - Otherwise → `open(path)`.

```ts
// src/renderer/src/app-events.ts
/** Once per api object (a WeakSet guard): subscribes onStorageNotice → notices.push('storage',
 *  notice.message) and onOpenPath → opener.open(path); never unsubscribes. Adds a 'keydown'
 *  listener on target: isOpenShortcut → preventDefault, opener.openWithDialog(). Sets
 *  doc.title = windowTitle(book?.fileName ?? null) now and on every store change. */
export function startAppEvents(deps: {
  api: Pick<BookReaderApi, 'onStorageNotice' | 'onOpenPath'>
  opener: Pick<BookOpener, 'open' | 'openWithDialog'>
  books: OpenBookStore; notices: NoticesStore
  target: Pick<Window, 'addEventListener'>; doc: { title: string }
}): void
// src/renderer/src/features/open-book/test-hook.ts
export function installTestHook(target: { __bookReaderTest?: BookReaderTestHook },
  deps: { books: OpenBookStore; opener: Pick<BookOpener, 'open'>; e2e: BookReaderE2EApi }): void
```
```ts
// src/renderer/src/lib/fit-page.ts (pure) — P1's temporary view
export const READING_MARGIN = 24   // px on every side (the same outer margin F-003 uses)
/** The largest size with page's aspect ratio inside box minus `margin` on each side:
 *  scale = min((box.width − 2m) / page.width, (box.height − 2m) / page.height),
 *  cssWidth = floor(page.width·scale), cssHeight = floor(page.height·scale).
 *  { 0, 0 } when the space left is ≤ 0 or any input isn't finite and > 0 (PageCanvas then shows
 *  its loading placeholder and starts no render, so a 0 × 0 first layout never shows an error). */
export function fitPageInBox(page: Size, box: Size, margin?: number): RenderSize
// src/renderer/src/features/open-book/first-page-size.ts
/** (await doc.getPageSizes())[0], or null when that rejects or is empty (warn once:
 *  "[book-view] page 1 size unavailable: <error name>", never page text). */
export function firstPageSize(doc: PdfDocument, warn: (message: string) => void): Promise<Size | null>
// src/renderer/src/features/open-book/use-element-size.ts
/** The element's content box from a ResizeObserver; { 0, 0 } until the first measurement. */
export function useElementSize<T extends HTMLElement>(): [ref: React.RefObject<T | null>, size: Size]
// src/renderer/src/features/open-book/first-page-view.tsx
export function FirstPageView(props: { doc: PdfDocument }): React.JSX.Element
```
`FirstPageView` (rendered by `App` inside the reading area whenever `document !== null`):
- A `div[data-testid="book-view"]` that fills the reading area (`absolute inset-0`, flex,
  centered). `useElementSize` measures it.
- It keeps `{ doc, size: Size | null | 'pending' }` in state and uses it only while `state.doc ===
  doc` ("adjust state when props change"), so a late answer for the previous book is ignored.
- Size pending or area 0 × 0 → `PageCanvas` with `cssWidth = cssHeight = 0` (loading placeholder,
  no render). Size known → `PageCanvas doc pageNumber={1}` with `fitPageInBox(size, area)`.
  `null` → a `role="alert"` box with `TriangleAlert` (`text-danger`) and "Page 1 couldn't be
  displayed", the same text as `PageCanvas`'s error.
- The page sits on `--reading-bg` with `shadow-page`. A new book gives a new `doc`, so
  `PageCanvas` renders the new page 1. The old document is destroyed only after the store
  switched (open flow), and its unfinished render resolves `'cancelled'` (F-002).

`main.tsx` calls `startAppEvents` at module level, outside React, so StrictMode's double effects
can't subscribe twice (the backlog item). It calls `installTestHook(window, …)` only when
`window.bookReaderE2E !== undefined`, then renders. Electron's window title follows
`document.title`.

**UI contract** (the tests rely on it; only tokens; `ui-design` skill):
- **Toolbar** (`header`, `h-toolbar`, `bg-surface`):
  - `Button variant="secondary"` with the lucide `FolderOpen` icon and the label "Open". It has
    `aria-keyshortcuts="Control+O"` and `title="Open a book (Ctrl+O)"`. It is always there.
  - Then an `h1`: "Book Reader", or `bookTitle(fileName)` when a book is open (`truncate`).
- **Empty state** (no book, centered in `main[aria-label="Reading area"]`):
  - An inline SVG open book, `aria-hidden`, filled with `fill-accent-soft`, `fill-accent` and
    `fill-coral`.
  - `h2` "Pick a book to start reading".
  - `Button variant="primary" size="lg"` "Open a book".
  - `<p class="text-muted">or drop a PDF here</p>`.
- **Book open:** the reading area shows `FirstPageView` (above) instead of the empty state.
- **Drop zone** (`use-file-drop.ts`, listeners on `window`):
  - For a drag whose `dataTransfer.types` includes `'Files'`: `dragover` and `drop` call
    `preventDefault`, and an enter/leave counter shows `div[data-testid="drop-zone"]`. That is a
    dashed `border-accent` box on `bg-accent-soft` with "Drop a PDF to open it",
    `pointer-events-none`, fading in over 150 ms.
  - On drop, the hook builds `DropEntry` from `dataTransfer.items` (`webkitGetAsEntry()
    ?.isDirectory`) and calls `bookOpener.openDrop(entries, i => bookReader.getDroppedFilePath(file_i))`.
  - A drag without files (text, links) is ignored.
- **Loading** (`loading !== null`): `div[data-testid="loading-indicator"][role="status"]`,
  centered over the reading area, on `bg-surface-raised rounded-md shadow-page`. It holds
  `LoaderCircle` (`animate-spin text-accent`, `aria-hidden`) and the text "Opening
  <fileName>…".
- **Toasts** (`notice-stack.tsx`):
  - The stack is `section[aria-label="Notifications"]`, fixed `bottom-4 right-4`, a column with
    `gap-2`. Newest first in the DOM, so the newest is on top.
  - Each toast is `div[data-testid="toast"][data-tone=error|storage]`. An error toast has
    `role="alert"` and `CircleAlert` in `text-danger`. A storage toast has `role="status"` and
    `TriangleAlert` in `text-warning`.
  - It shows `<p>` with the message and a `Button variant="ghost" size="sm"` "Dismiss" (a text
    button, so no tooltip is needed). There are no timers.
- **`Button`**: variants `primary` / `secondary` / `ghost`, sizes `sm` (h-8) / `md` (h-10) /
  `lg` (h-12), `rounded-md font-semibold`, focus ring from the global `:focus-visible`.

## 4. Steps

Each step ends with `npm run typecheck` and `npm run lint` passing.

| # | Do | ACs | Check |
|---|---|---|---|
| 1 | `test-names.mjs`: a test whose call body (strings and comments blanked) contains `skip(` or `fixme(`, bare or after `ident.`, isn't counted; nor are tests in `describe.skipIf(…)`/`describe.runIf(…)` blocks | – | `test-names.test.mjs` passes; `check-ac -- F-002` and `-- F-000` still pass |
| 2 | Shared contracts (`ipc.ts`, `e2e.ts`, `env.d.ts`); preload functions; empty `registerBookIpc` | – | typecheck; smoke and F-000 e2e pass |
| 3 | `book-access.ts`, `book-files.ts` | 1, 5 | their unit tests pass |
| 4 | `book-ipc.ts`, `test-allow-open-path.ts`, `index.ts` wiring | 1, 3, 5, 6 | unit tests; `testMode_offInNormalRun` passes |
| 5 | **Early checks, before any UI (R1–R3).** A throwaway check in an e2e scratch test: (a) `webUtils.getPathForFile` works in the sandboxed preload; (b) CDP `Input.dispatchDragEvent` with `data.files` delivers a `File` with a path, and a folder as a directory entry; (c) `send(bookAllowDropped)` then `invoke(bookRead)` is accepted. **Stop and report** if (a) or (c) fails; for (b) use the fallback in R1 | 3, 4 | the three checks; delete the scratch test |
| 6 | Renderer `lib/` files | 1, 2, 4, 5, 6 | lib unit tests pass |
| 7 | Stores | 2, 7 | store unit tests pass |
| 8 | `book-opener.ts` | 1, 2, 4, 5, 6 | opener unit tests pass |
| 9 | `app-events.ts`, `test-hook.ts`, `features/open-book/index.ts`, `main.tsx` | 1, 2, 7 | app-events unit tests; `testHook_presentInTestMode` |
| 10 | `Button`, `Toast`, empty state, illustration, toolbar, loading indicator, notice stack, drop zone; `app.tsx` | all | all F-001 e2e except `bookView_*` pass; smoke test still passes ("Book Reader" heading and title) |
| 11 | P1 view: `lib/fit-page.ts`, `first-page-size.ts`, `use-element-size.ts`, `first-page-view.tsx`; `App` shows it when a document is open | 2, 6 (view) | `fit-page.test.ts`, `first-page-size.test.ts`, the three `bookView_*` e2e tests |
| 12 | Final: `typecheck`, `lint`, `test`, `test:e2e`, `check-pins`, `check-ac -- F-001` | all | all green; check-ac 7 of 7 |

## 5. Tests

**Rules for all tests** (F-002 lessons):
- **Error branches.** Every failure branch in section 3 has a test, not only every AC row; see
  the branch table at the end.
- **Fail first.**
  - The tester runs every new test on the branch before the builder starts. Each one must fail
    on an assertion about the feature, not on a typo or a missing helper. The tester's report
    lists the failing assertion per test.
  - A unit test may fail only because its new module doesn't exist yet. The tester may create
    `src/shared/*` contract additions verbatim, so e2e tests compile.
  - A test that asserts "nothing happens" also has a positive control in the same test, so it
    can't pass on code that does nothing.
  - For the change to `testMode_offInNormalRun`: the new `testHook_presentInTestMode` is its
    positive control.
- **No runtime skips.** A missing real book fails and names the file (`book()` helper).
- **e2e setup.**
  - `launchApp()` as in F-002. Every test that starts with no book open launches its own app;
    the others share one launch per file, opening books with `openPath`.
  - Open-book state is read with `expect.poll(() => getOpenBook())`.
  - The native title is read with `BrowserWindow.getAllWindows()[0].getTitle()`.

**Unit: `scripts/lib/test-names.test.mjs`** (added `it`s, sentence names like the file's others)

| Test | Asserts |
|---|---|
| `does not count a test that skips itself at runtime` | Bodies with `test.skip(cond)`, `test.fixme()`, `ctx.skip()`, `testInfo.skip()`, destructured `skip()` → not counted; a sibling plain test is counted |
| `does not count tests inside describe.skipIf or describe.runIf blocks` | Both forms, nested tests not counted |
| `still counts a test that only mentions skip in a string or comment` | `expect(x).toBe('skip(')` and `// test.skip(` in the body → counted |

**Unit: `src/main/book-access.test.ts`**

| Test | Asserts |
|---|---|
| `bookAccess_allowsOnlyChosenPaths` | Allow `C:\Books\A.pdf` → `c:/books/a.PDF` and `C:\Books\x\..\A.pdf` allowed; `C:\Books\B.pdf` not |
| `bookAccess_keepsNewestEntries` | Limit 2, allow 3 → the first is no longer allowed |
| `bookAccess_secondLaunchPathAllowed` | `allowingOutbox(stubOutbox, access).push(p)` → `isAllowed(p)` and the stub got `push(p)`; attach/detach forwarded |

**Unit: `src/main/book-files.test.ts`** (fake `BookFs`, recording `log` and `sleep`)

| Test | Asserts |
|---|---|
| `F001_AC1_dialogOptionsHaveSinglePdfFilter` | `openDialogOptions()` deep-equals `{ properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }] }`; two calls give different objects |
| `chooseBookPath_cancelOrFailureReturnsNull` | `{canceled:true}`, `{canceled:false, filePaths:[]}`, a rejecting `show` → `null`; nothing allowed; the rejection logs once |
| `chooseBookPath_allowsChosenPath` | → the path; `access.isAllowed(path)` |
| `bookPath_checkRules` (`it.each`) | `42`, `null`, `''`, a 5000-char path, `'C:\\a\0.pdf'`, `'book.pdf'`, `'C:book.pdf'` → `unreadable`; `'C:\\Books\\a.txt'` → `not-pdf`; allowed `C:\Books\A.PDF` → ok and resolved; same path not allowed → `unreadable`; `C:/Books/a.pdf` with `C:\Books\a.pdf` allowed → ok. Fake fs never called |
| `F001_AC5_pdfHeaderCheck` | `%PDF-1.7…` true; `''`, `%PDF` (4 bytes), ` %PDF-`, `%pdf-`, UTF-8 text false |
| `F001_AC5_readBookResults` (`it.each`) | stat `ENOENT`/`EACCES`, readFile `EBUSY`/`EISDIR`, `isFile()` false, size `MAX+1`, read length `MAX+1` → `unreadable`; 0 bytes and text → `not-pdf`; `%PDF-` bytes → ok with the same bytes, `fileName` = basename, `path` resolved. Each failure logs exactly one line that contains the code, and not the path; no result contains a code |
| `readBook_waitsForTestDelay` | `delayMs: 50` → `sleep(50)` before `stat`; `0` → no sleep |
| `pdfHeader_allRealBooksPass` | The first 8 bytes of each of the 17 books in FIXTURES.md pass `hasPdfHeader` (P5); a missing book fails naming it |

**Unit: `src/main/ipc/test-allow-open-path.test.ts`**

| Test | Asserts |
|---|---|
| `testAllowOpenPath_onlyFixturesAndTemp` | Roots `[C:\app\test-fixtures, <tmp>]`: a fixture `.pdf` and a (missing) `<tmp>\x\gone.pdf` → true and allowed; `C:\other\a.pdf`, `..` escape, `.txt`, `42` → false, nothing allowed |

**Unit: `src/renderer/src/lib/*.test.ts`**

| File | Test | Asserts |
|---|---|---|
| `book-file.test.ts` | `F001_AC2_windowTitle` | `null` → `Book Reader`; `Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf` → `Dr_Walpola_Rahula_What_the_Buddha_Taught — Book Reader`; `A.PDF`, `A.Pdf` → `A — …`; `Effective Java (2017, Addison-Wesley).pdf` → `Effective Java (2017, Addison-Wesley) — …`; `a.pdf.pdf` → `a.pdf — …` |
| ″ | `F001_AC2_fileNameOf` | `C:\Books\x y.pdf` → `x y.pdf`; `C:/Books/a.pdf` → `a.pdf`; `\\srv\share\b.PDF` → `b.PDF` |
| ″ | `F001_AC6_sameBookPathRules` | For a table of absolute paths (case, `/`, `.`, `..`, `\\`, UNC, `..` above the root) `normalizeWindowsPath(p) === path.win32.resolve(p).toLowerCase()`; `isSameBookPath('C:\\Books\\A.pdf', 'c:/books/./x/../a.PDF')` true |
| ″ | `F001_AC6_differentBooksNotSame` | other folder, other drive, `a.pdf` vs `a.pdf.pdf`, a relative path, `b === null` → false |
| `open-messages.test.ts` | `F001_AC5_openErrorMessages` | For `Effective Java (2017, Addison-Wesley).pdf`, the four messages exactly as the spec's table, with straight quotes |
| ″ | `F001_AC4_dropMessage` | `DROP_MESSAGE === 'Drop one PDF file to open it.'` |
| `drop.test.ts` | `F001_AC4_checkDropRules` (`it.each`) | `[]`, two PDFs, `notes.md`, `FIXTURES.md`, `Book.lnk`, `Book.pdf.lnk`, folder `Books.pdf`, folder `Books` → false; `Book.pdf`, `Book.PDF` → true |
| `open-shortcut.test.ts` | `F001_AC1_openShortcutIsCtrlO` | Ctrl+`o`, Ctrl+`O` (caps lock) → true; Ctrl+Shift+O, Ctrl+Alt+O, Meta+O, `o`, repeat → false |

**Unit: P1 view** (no AC id: the view is a UI decision, not an AC)

| File | Test | Asserts |
|---|---|---|
| `lib/fit-page.test.ts` | `bookView_fitPageInBox` | Portrait 432×648 in 1200×700 (height-limited) and landscape 864×648 in 1000×900 (width-limited): fits inside box − 48 on both axes, the limiting side is within 1 px of its available length, the ratio within 1% of the page's. Box 0×0, 40×40 (≤ margins), `NaN`, `Infinity`, a 0-wide page → `{ 0, 0 }` |
| `features/open-book/first-page-size.test.ts` | `bookView_firstPageSizeOrNull` | Fake doc sizes `[a, b]` → `a`; `getPageSizes` rejects → `null`, `warn` once with the error name; `[]` → `null` |

**Unit: stores**

| File | Test | Asserts |
|---|---|---|
| `stores/open-book-store.test.ts` | `F001_AC2_setOpenStartsAtPage1` | After `setCurrentPage(40)`, a new `setOpen` → `currentPage` 1 and the new `document` |
| ″ | `openBookStore_setCurrentPageValidates` | No book → `Error`; `0`, `66`, `1.5`, `NaN` on a 65-page book → `RangeError`, page unchanged; `40` → 40 |
| `stores/notices-store.test.ts` | `F001_AC7_noticesNewestFirstUntilDismissed` | push A, B → `[B, A]`, unique ids; `dismiss(B.id)` → `[A]`; unknown id → unchanged |

**Unit: `src/renderer/src/features/open-book/book-opener.test.ts`** (fake deps with deferred
promises; fake docs `{ pageCount, fingerprint, destroy: vi.fn() }`; a manual timer)

| Test | Asserts |
|---|---|
| `F001_AC2_openSetsBookAtPage1` | `open(p)` → `'opened'`; store book = `{ path: result.path, fileName, pageCount: 65, currentPage: 1 }`; `loadDocument` got the read bytes |
| `F001_AC2_loadingShownAfter300ms` | The timer is set with 300; before it fires `loading` null; after → `{ fileName }`; after the open → null. A stale request's timer firing sets nothing |
| `F001_AC5_failuresKeepOpenBook` (`it.each`) | Book open at page 40, then: read `not-pdf`, read `unreadable`, `readBook` rejects, load `damaged`, load `password`, load throws a plain `Error` (→ damaged) → `'failed'`; book, page 40 and `document` unchanged; current doc not destroyed; exactly one `error` notice with the exact message; `loading` null |
| `F001_AC6_previousDocumentDestroyedOnce` | Open A then B → A's `destroy` called once, after the store shows B; B's not called. Second case: A's `destroy` rejects → `warn` once, still `'opened'` |
| `F001_AC6_sameBookChangesNothing` | A open at page 7; `open` with A's path in other case and `/` → `'unchanged'`; `readBook` not called again; page 7. Control: `open(B)` → page 1 |
| `F001_AC6_latestWinsEarlierFinishesLast` | `open(A)` pending, `open(B)` resolves → B open; then A resolves → `'superseded'`, A's new doc destroyed once, store still B, no notice |
| `F001_AC6_latestWinsEarlierFinishesFirst` | A resolves while B pending → A `'superseded'`, store unchanged, A's doc destroyed; then B → `'opened'` |
| `F001_AC6_supersededFailureIsSilent` | A's read fails after `open(B)` started → no notice; B opens |
| `F001_AC6_sameBookWhileAnotherLoads` | X open; `open(Y)` pending; `open(X)` → `'unchanged'`, `loading` null; Y then resolves → `'superseded'`, Y's doc destroyed, X still open |
| `F001_AC1_dialogCancelChangesNothing` | dialog → `null` → `'cancelled'`, no read, no notice; dialog rejects → `'cancelled'`, `warn` once; a second `openWithDialog` while the first is pending → `'cancelled'`, dialog called once. Control: dialog → path → `'opened'` |
| `F001_AC4_rejectedDropShowsMessage` | `openDrop([two entries], pathOf)` → `'rejected'`, one notice `DROP_MESSAGE`, `pathOf` not called, book unchanged |
| `F001_AC4_dropWithoutPathShowsMessage` | One `a.pdf` entry, `pathOf` → `''` → `'rejected'` + `DROP_MESSAGE`; control: `pathOf` → path → `'opened'` |

**Unit: `src/renderer/src/app-events.test.ts`**

| Test | Asserts |
|---|---|
| `F001_AC7_subscribesOnceAtStartup` | `startAppEvents` twice with the same api → each `on…` called once; the returned unsubscribe functions never called; a notice → top notice `{ tone: 'storage', message }`; an open path → `opener.open(path)` |
| `F001_AC1_ctrlOListenerOpensDialog` | Fake target: Ctrl+O keydown → `preventDefault` and `openWithDialog` once; `o` alone → neither |
| `F001_AC2_titleFollowsStore` | `doc.title` is `Book Reader` at start; after `setOpen` of `x.PDF` → `x — Book Reader` |

**e2e helpers** (`e2e/helpers/`):
- `launch.ts`: `LaunchedApp` also returns `userDataDir`. `secondLaunch(launched, args)` spawns
  Electron with the same `--user-data-dir` and `BOOK_READER_E2E=1` (as in F-000), and expects
  exit 0 within 10 s.
- `dialog.ts`: `stubOpenDialog(app, result: string | null)` replaces `dialog.showOpenDialog` in
  main. The stub records a JSON copy of the options (the 2nd argument when the 1st is a window)
  and returns `{ canceled, filePaths }`. `dialogCalls(app)` returns them.
- `open-book.ts`: `getOpenBook(window)`, `openPath(window, path)`, `setCurrentPage(window, n)`,
  `setReadDelay(app, ms)`, `pushStorageNotice(app, notice)`, `nativeTitle(app)`.
- `drop.ts`: `dropFiles(launched, paths)` uses a CDP session and `Input.dispatchDragEvent`
  `dragEnter`, `dragOver`, `drop` at the window center, with `data: { items: [], files: paths,
  dragOperationsMask: 1 }`. `dragFiles(launched, paths)` does only enter and over;
  `cancelDrag` sends `dragCancel`.

**`e2e/open-book.spec.ts`**

| Test | Asserts |
|---|---|
| `F001_AC1_emptyStateAndTitle` | Native title and `document.title` `Book Reader`; buttons "Open a book" and "Open" (exact) visible; text `or drop a PDF here`; `getOpenBook()` null |
| `F001_AC1_buttonsAndCtrlOUsePdfFilter` | Stub → `null`. Click "Open a book", press `Control+O` (focus on body), click "Open" → 3 calls, each `filters` deep-equal `[{ name: 'PDF', extensions: ['pdf'] }]`; then no toast, `getOpenBook()` null, title unchanged |
| `F001_AC2_dialogOpensBook` | Stub → Buddha path; click "Open a book" → `getOpenBook()` = `{ path: <abs path>, fileName: 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf', pageCount: 65, currentPage: 1 }`; native title `Dr_Walpola_Rahula_What_the_Buddha_Taught — Book Reader`; toolbar "Open" visible, "Open a book" gone; `requests().blocked` `[]`; no `error` message |
| `F001_AC2_loadingIndicator` | `setReadDelay(1500)`; `openPath(Buddha)` not awaited → `loading-indicator` visible within 1200 ms, text contains `Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf`; after the open resolves (`'opened'`) it's gone |
| `F001_AC2_largeFileShowsLoadingIndicator` | No stub: a `MutationObserver` installed before `openPath(ALLA_PRIMA)` records that `loading-indicator` appeared with the file name; then `pageCount` 329. If it opens in under 300 ms on this PC, report it; don't add a stub |
| `F001_AC2_namesWithSpacesAndUpperCase` | `Effective Java (2017, Addison-Wesley).pdf` → title `Effective Java (2017, Addison-Wesley) — Book Reader`, 413 pages; `one-page.pdf` copied to `<tmp>\Upper Case.PDF` → title `Upper Case — Book Reader`, 1 page |
| `F001_AC6_replaceViaButton` | `java precisely.pdf` via `openPath`, page 5; stub → `Build+Your+API+with+Spring.pdf`; click "Open" → 106 pages, page 1, title `Build+Your+API+with+Spring — Book Reader` |
| `F001_AC6_replaceViaCtrlO` | Same, with `Control+O` while the book is open |
| `F001_AC6_sameBookChangesNothing` | java precisely at page 7; `openPath` of the same path → `'unchanged'`; then the stub returns the path in upper case, click "Open" → still page 7, no toast. Control: `openPath(Build…)` → page 1 |
| `F001_AC6_latestOpenWins` | (1) `setReadDelay(1500)`, `openPath(java)` not awaited, `setReadDelay(0)`, `openPath(Build)` → `'opened'`; the first → `'superseded'`; final book Build, title Build. (2) Delays 1000 then 2000: the first finishes first → `'superseded'`, final book the second |
| `testHook_presentInTestMode` | `__bookReaderTest` has functions `getOpenBook`, `setCurrentPage`, `openPath`; `setCurrentPage(1)` with no book rejects (positive control for `testMode_offInNormalRun`) |
| `bookView_showsPage1AfterOpen` | A `MutationObserver` installed before `openPath(Buddha)` records every `page-canvas` `data-state` and any `page-error` node. Then: exactly one `page-canvas`, `data-page-number=1`, `rendered`; its box lies inside `main[aria-label="Reading area"]` with 24 px margins, one side within 2 px of the available length; recorded states never include `error` and no `page-error` appeared (the 0 × 0 first layout shows `loading` only). `setCurrentPage(40)` → still page 1 (spec) |
| `bookView_replacedWhenAnotherBookOpens` | Buddha's `page-canvas` marked with a `data-old` attribute; `openPath(java precisely)` → the marked element is gone, one new `page-canvas` (page 1) `rendered` with `inkShare > 0` read from its canvas; `getOpenBook()` is java at page 1; no `error` state recorded; no `error` console message |
| `bookView_refitsOnResize` | Book open; `BrowserWindow.setContentSize(1000, 700)`, then `(1400, 1000)` → the `page-canvas` CSS height changes each time and stays inside the area; ends `rendered` |
| `readBook_refusesPathsNotChosenByUser` | `window.bookReader.readBook(<fixture path never chosen>)` → `{ ok: false, reason: 'unreadable' }`; a `.txt` path → `not-pdf`; control: after `allowOpenPath` the same `.pdf` → ok |

**`e2e/open-drop.spec.ts`**

| Test | Asserts |
|---|---|
| `F001_AC3_dropOpensBook` | `dropFiles([Buddha])` → same state and title as AC-2; `window.url()` unchanged; 1 window; `requests().blocked` `[]` |
| `F001_AC4_dropNonPdfShowsMessage` | Drop `test-fixtures/FIXTURES.md` → toast `Drop one PDF file to open it.`; `getOpenBook()` null. Then open Buddha, page 40, drop again → page 40 kept. Control: drop Buddha works |
| `F001_AC4_dropShortcutShowsMessage` | A `<tmp>\Book.pdf.lnk` file → the message; nothing opens |
| `F001_AC4_dropFolderShowsMessage` | Folders `<tmp>\Books` and `<tmp>\Books.pdf` → the message each time |
| `F001_AC4_dropSeveralFilesShowsMessage` | Buddha + java precisely → the message; nothing opens |
| `F001_AC6_replaceViaDrop` | java at page 5; drop Build → 106 pages, page 1, title |
| `dropZone_highlightedWhileDragging` | `dragFiles` → `drop-zone` visible; `cancelDrag` → hidden |

**`e2e/open-errors.spec.ts`** (each: Buddha open, `setCurrentPage(40)`, then `openPath(x)` →
`'failed'`, one toast with the exact text, `getOpenBook()` still Buddha at 40, title unchanged)

| Test | File → message |
|---|---|
| `F001_AC5_notPdfKeepsOpenBook` | `not-a-pdf.pdf` → `"not-a-pdf.pdf" isn't a PDF file.` |
| `F001_AC5_damagedKeepsOpenBook` | `corrupt.pdf` → `"corrupt.pdf" is damaged and can't be opened.` |
| `F001_AC5_passwordKeepsOpenBook` | `password.pdf` → `"password.pdf" is password-protected. Password-protected PDFs aren't supported yet.` |
| `F001_AC5_unreadableKeepsOpenBook` | A temp `gone.pdf`, created then deleted → `"gone.pdf" couldn't be read. It may have been moved, deleted or opened by another program.` |
| `F001_AC5_ownerPasswordOpens` | `owner-password.pdf` → `'opened'`, 3 pages, page 1, no toast |

**`e2e/open-second-launch.spec.ts`**

| Test | Asserts |
|---|---|
| `F001_AC6_replaceViaSecondLaunch` | java at page 5; `secondLaunch(launched, [Build path])` exits 0 → 106 pages, page 1, title |

**`e2e/notices.spec.ts`**

| Test | Asserts |
|---|---|
| `F001_AC7_storageNoticesStackNewestFirst` | `pushStorageNotice` A (`recovered`), then B (`save-failed`) → 2 storage toasts, the first in the DOM is B's message; both still visible after 2 s; "Dismiss" on B → only A left |
| `F001_AC7_noticeSentDuringReloadIsShown` | Start `window.reload()`, push a notice from main before `load` → after the reload the toast is shown exactly once |

**`e2e/open-ui.spec.ts`**

| Test | Asserts |
|---|---|
| `F001_ui_statesInThemes` | For `light`, `sepia`, `dark`: the empty state; a book open (page 1 view); the drop zone (dragging); the loading indicator (`setReadDelay`); an error toast and a storage toast. The error icon's computed `color` equals `--danger`. Screenshots go to `test-results/f001-ui/<theme>-<state>.png` for the reviewer |

**`e2e/test-mode-off.spec.ts` — `testMode_offInNormalRun` (changed)**
- New: `typeof window.__bookReaderTest === 'undefined'`.
- New: a `test:allow-open-path` handler can be registered.
- New: `window.bookReader.readBook(<fixture path>)` → `unreadable`, so the allow-list is active
  in a normal run.
- New: `__bookReaderMainTest` is undefined (this check already exists).

**Error branches → tests**

| Branch | Test |
|---|---|
| Bad path input (type, length, NUL, relative, drive-relative) | `bookPath_checkRules` |
| Not `.pdf` | `bookPath_checkRules`, `readBook_refusesPathsNotChosenByUser` |
| Not allowed | `bookPath_checkRules`, `readBook_refusesPathsNotChosenByUser`, `testMode_offInNormalRun` |
| stat/read errors, folder, too large, short or wrong header | `F001_AC5_readBookResults`, `F001_AC5_pdfHeaderCheck` |
| Dialog cancel / empty / rejects / re-entered | `chooseBookPath_cancelOrFailureReturnsNull`, `F001_AC1_dialogCancelChangesNothing` |
| `readBook` IPC rejects; load damaged / password / other | `F001_AC5_failuresKeepOpenBook` |
| Previous `destroy` rejects | `F001_AC6_previousDocumentDestroyedOnce` |
| Stale success or failure | `F001_AC6_latestWins…`, `F001_AC6_supersededFailureIsSilent` |
| Drop rejected; no path | `F001_AC4_checkDropRules`, `F001_AC4_rejectedDropShowsMessage`, `F001_AC4_dropWithoutPathShowsMessage` |
| `setCurrentPage` invalid / no book | `openBookStore_setCurrentPageValidates`, `testHook_presentInTestMode` |
| Test allow outside the roots | `testAllowOpenPath_onlyFixturesAndTemp` |
| View: size unknown / area 0 × 0 / sizes fail / stale size | `bookView_fitPageInBox`, `bookView_firstPageSizeOrNull`, `bookView_showsPage1AfterOpen`, `bookView_replacedWhenAnotherBookOpens` |

**Totals:** 43 unit tests (3 tooling, 12 main, 28 renderer) and 32 e2e tests (31 new, 1
changed): 75 in all. 52 are named with an F-001 AC id. Every AC has unit and e2e tests.

## 6. Dependencies

None. `zustand` 5.1.0 and `lucide-react` 1.70.0 are already pinned. The builder confirms that
`FolderOpen`, `CircleAlert`, `TriangleAlert` and `LoaderCircle` exist in lucide-react 1.70.0.

## 7. Risks and unknowns

- **R1 Synthetic drops (step 5).**
  - CDP `Input.dispatchDragEvent` with `data.files` should make a real drag. With it, `File`s
    have paths and a folder is a directory entry.
  - Fallback if it doesn't:
    - Files: the test fills a hidden `<input type=file>`, created by the test, with Playwright's
      `setInputFiles`, so the `File`s have real paths. Then it dispatches a `DragEvent('drop')`
      whose `DataTransfer` holds those files.
    - Folders: only `F001_AC4_checkDropRules` covers them, plus a manual check at Gate 2.
      Report it.
- **R2 `webUtils` in a sandboxed preload.** It is available since Electron 29. If it isn't, stop
  and report: the drop route needs it.
- **R3 Order of `send` then `invoke`.** Both travel on the same IPC pipe from one frame, so main
  sees them in order. `F001_AC3_dropOpensBook` would fail with `unreadable` if not. Fallback:
  `getDroppedFilePath` stays synchronous, and `readBook` in the preload awaits a
  `bookAllowDropped` invoke that it started for that path.
- **R4 Dialog stub.** `book-ipc.ts` must call `dialog.showOpenDialog` on the module object at
  call time. A destructured or saved reference makes the e2e stub useless.
- **R5 Large payloads.** Bytes are copied once into the renderer through IPC, about 61 MB for the
  largest book. The 512 MiB cap (P4) keeps a huge file from exhausting memory. Neither the
  renderer nor the store keeps the bytes after `loadDocument`. Speed of big books is F-024.
- **R6 Network shares: decided (learner, 2026-11-21).** A `\\server\share\x.pdf` that the user
  picks in the dialog or drops is read like any other file; the spec's UI section records it. The
  allow-list stops the page from asking for other shares.
- **R7 Timing tests.** The 300 ms threshold is proven in a unit test with a manual timer. The e2e
  tests only check that the indicator appears with a 1500 ms delay, and for the 61 MB file
  (report it if that file is faster than 300 ms).
- **R8 Choices left to the implementation** (all in section 3):
  - Same book is checked only against the open book, not the pending one.
  - A drag without files is ignored.
  - The toolbar `h1` shows the book's name.
  - The empty state heading is "Pick a book to start reading".
  - Toast icons: `--danger` for errors, `--warning` for storage notices.
  - Main logs only error codes, never paths.
  - The P1 view uses `getPageSizes()[0]` (all pages; F-002 measured 1313 pages under 2 s, and
    F-003 needs them anyway), floors the fitted size, and a 24 px margin.
- **Backlog → Technical (each item):**
  - *Subscribe once at the app root:* done. `startAppEvents` runs once at module level with a
    guard, and the `BookReaderApi` comment says so. Tested by
    `F001_AC7_subscribesOnceAtStartup` and `F001_AC7_noticeSentDuringReloadIsShown`. Remove the
    item.
  - *check-ac and runtime skips:* step 1, included (learner, 2026-11-21). The `check-ac` row in
    `CLAUDE.md` already describes the stricter rule. Remove the item after the step.
  - *Record blocked network requests:* F-002's `src/main/request-log.ts` already covers the test
    half (`__bookReaderMainTest.requests()`). F-001's AC-2 and AC-3 tests assert `blocked` is
    `[]`. Writing to a log file stays with F-023. Suggest rewording the item to "log file only
    (F-023)".
  - *Test mode in an installed copy (F-018):* F-001 widens what `BOOK_READER_E2E=1` unlocks:
    - `window.__bookReaderTest`
    - the `test:allow-open-path` channel, which lets the page allow any `.pdf` inside
      `test-fixtures/` or the temp folder
    - `setReadDelay` and `pushStorageNotice` on `__bookReaderMainTest`

    Append this to the item.
  - *CLAUDE.md wording R2 and R4 (doc follow-ups only, for the main session and learner):*
    - R2 is the PDF.js rules text (no change from F-001).
    - For R4, the Tests line could read: "e2e tests use `window.__bookReaderTest` (F-001) for the
      app. F-002's harness page has its own `window.__renderHarness`. Main exposes
      `globalThis.__bookReaderMainTest`, and the preload `window.bookReaderE2E`. All of them
      exist only when `BOOK_READER_E2E=1`."
  - *Not affected:* `web-contents-created` hardening (no new webContents); `@napi-rs/canvas`
    packaging; F-000 test gaps.
