# Plan: F-011 Library

Date: 2026-11-21 · Spec: `docs/features/F-011-library.md` (ready) · Release: `docs/releases/v0.3.md` ·
Tier: ordinary (see R1: memory is the one risk)

## Spec problems

None blocks the build. These are gaps or conflicts; the plan applies the proposal in each and the
tester and builder follow it unless the learner says otherwise at the release gate.

1. **"Hidden and system folders are skipped" can't be read in Node.** `fs` doesn't expose the
   Windows hidden/system attributes. Proposal: skip by name: starts with `.`, `$RECYCLE.BIN`,
   `System Volume Information`; a folder that can't be listed (`EPERM`, `EACCES`) is skipped
   without making its root `unreachable`.
2. **`library:read` "rejects" vs "`book:read`'s result shape".** Proposal: a path outside the
   allow-list, a non-string and a file over 128 MiB **reject** (one `[library]` log line); a file
   that can't be read or isn't a PDF returns `{ ok: false, reason }` like `book:read`. The card
   maps both to an error cover (`unreadable` for a rejection and for `unreadable`).
3. **The 21st folder's toast has no channel.** Proposal: main pushes it through the existing
   `appNotices` outbox (storage-tone toast) and `library:add-folder` returns the unchanged scan
   (`null` stays "dialog cancelled").
4. **No label for the `unreadable` error cover.** Proposal: "Can't be read" (the other three are
   in AC-5).
5. **AC-2 "no book file is read" can't be seen through `contextBridge`** (its functions are
   frozen). Proposal: main's test hook gains `libraryReads(): number` (count of `library:read`
   calls that reached the file system) next to the two hooks the spec lists. Test-mode only.
6. **AC-3 "`Ctrl+F` and `Ctrl+Shift+C` open nothing"** is vacuous today (F-013 and F-014 aren't
   built; F-010 isn't either). The test asserts no search box, panel or dialog appears; F-013's
   and F-014's planners must make their keys respect `modalOpen`.
7. **AC-5 "one log line names the channel and the reason"** for `saved:patch`: F-023's existing
   line is `[saved] refused a change to settings.json: "libraryFolders" (not-writable).` (file,
   field, reason). Kept as is; the library channels log `[library] <channel> refused: <reason>`.
8. **Conflicts with built code (handled, not blocking):**
   - `modalOpen` is one boolean set by F-022's dialog on close; a library shown over a book
     would be cleared when Settings closes. And `app-events` blocks `Ctrl+O` whenever it is
     true, but the release doc says `Ctrl+O` works over the library. Fix: `modal-store` keeps a
     set of owners (step 5); F-006's `setModalOpen(open)` keeps working (default owner).
   - `libraryFolders` is main-only, but `createAppSavedFiles` types `settings` as the renderer's
     `Settings`. Fix: a main-side `SettingsFile = Settings & { libraryFolders: string[] }`.
   - `normalizeBookPath` uses sync `realpathSync`; a 5,000-file scan would block the window. Fix:
     realpath each root once (async) and compute every book's key from `root + relative path`
     (step 1 adds `bookKeyFromNormalized`; same key as `bookKey(path)` when no links are inside,
     and links are skipped).

No backlog item is tagged `→ F-011` (checked `docs/backlog.md`). The spec's "Out" items (Recent
section and progress → F-012; live watching, sorting, filtering, searching, metadata titles,
progress on "All books", delete/rename/move; page-image cache) are not in the backlog yet: the
main session adds those lines when it sets the spec to `ready` (release doc "Backlog lines"). The
earlier "thumbnails and cover cache" item (F-024 Out) is handled here (page 1 covers only).

## 1. Summary

After this feature `settings.json` holds a main-only `libraryFolders` list, filled only through
main's own folder dialog. Main scans those folders (async, subfolders to 5 levels, links
skipped, 5,000 books) and keeps the scan's paths as the allow-list for the `library:*` channels.
The renderer shows the library instead of the empty state when no book is open, and over the
reading area with a toolbar button or `Ctrl+L`. Cards show page 1, made one book at a time by a
cover queue (`pdf/renderCover`) and cached in `covers\` as WebP keyed by size and mtime. A card
click runs F-001's normal open flow. Files that can't open get an error cover.

## 2. Files

Paths relative to `src/`; tests sit next to the code.

| File | New/changed | Purpose |
|---|---|---|
| `shared/ipc.ts` | changed | 7 `library*` channels, `LibraryScan`, `LibraryFolder`, `LibraryBook`, `CoverFailure`, `BookReaderApi` additions |
| `shared/e2e.ts` | changed | `BookReaderTestHook.libraryState()`, `coverStats()`; `MainTestHook.coversDir()`, `setFolderDialogResult()`, `libraryReads()` |
| `preload/index.ts` | changed | the 7 named functions (never `ipcRenderer`) |
| `main/highlights/book-key.ts` (+test) | changed | `bookKeyFromNormalized(normalized)`; `bookKey` uses it |
| `main/saved/library-folders.ts` (+test) | new | `libraryFoldersField` (validator), `folderKey(path)`, `MAX_LIBRARY_FOLDERS = 20` |
| `main/saved/app-files.ts` | changed | `SettingsFile`; `libraryFolders` field, NOT in `rendererFields` (both the test-mode and normal variants) |
| `main/library/library-scan.ts` (+test) | new | `scanLibrary` over an injected `ScanFs`; `sortBooks`; limits; dedupe |
| `main/library/covers.ts` (+test) | new | stamp, file names, `isWebp`, `createCovers` (list, get, save, delete old stamps) over an injected fs |
| `main/library/allow-list.ts` (+test) | new | scan part plus `extraPaths()` (F-012's `recentBooks` later); exact-string membership |
| `main/library/library.ts` (+test) | new | the service: scan, add/remove folder, read, open, get/save cover; refusals and log lines |
| `main/library/index.ts` | new | wires the service to Electron `fs`, the app's saved files, `covers\`, `bookKey` |
| `main/ipc/library-ipc.ts` | new | handlers; `fromPage` check on every one; returns its cleanup |
| `main/book-files.ts` (+test) | changed | `ReadBookOptions.maxBytes` (default `MAX_BOOK_BYTES`) |
| `main/index.ts` | changed | create the library, register its IPC, folder-dialog stub, 3 main test hooks |
| `renderer/src/pdf/pdf-api.ts`, `index.ts`, `types.ts` (+tests) | changed | `renderCover`, `coverStats`, `CoverBox`, `CoverCanvas` dep |
| `renderer/src/stores/modal-store.ts` (+test) | changed | owners: `setModalOpen(open, owner?)`, `isModalOpenExcept(owner)` |
| `renderer/src/stores/library-store.ts` (+test) | new | `{ shown, scan, scanning, covers }` and actions |
| `renderer/src/lib/library-keys.ts` (+test) | new | `isLibraryKey` (`Ctrl+L`) |
| `renderer/src/lib/cover-failure.ts` (+test) | new | `coverFailureOf(error \| ReadBookResult)` and the label table |
| `renderer/src/features/library/cover-queue.ts` (+test) | new | one-at-a-time queue with abort |
| `renderer/src/features/library/index.ts` | new | `libraryStore`, `startLibrary()` wiring (sync with the open book, modal owner, first scan) |
| `renderer/src/features/library/library-screen.tsx` | new | what the reading area shows: library, or F-001's empty state with no folders |
| `renderer/src/features/library/library-view.tsx`, `library-card.tsx`, `folder-pills.tsx` | new | header, pills, grid, cards, states |
| `renderer/src/features/library/use-near-view.ts` | new | IntersectionObserver hook (card in or next to the view) |
| `renderer/src/features/open-book/toolbar.tsx` | changed | the "Library" button right after Open |
| `renderer/src/features/open-book/empty-state.tsx` | changed | optional `onAddFolder` secondary button |
| `renderer/src/app.tsx` | changed | `LibraryScreen` placement; book area `inert` while covered |
| `renderer/src/app-events.ts` (+test) | changed | `Ctrl+L`, `Escape` over a book, `Ctrl+O` rule |
| `renderer/src/main.tsx`, `features/open-book/test-hook.ts` | changed | `startLibrary()`, the two test hooks |
| `e2e/helpers/library.ts` | new | folder builders, card locators, `libraryState`, `readSettings`, memory sampler |
| `e2e/library.spec.ts`, `library-covers.spec.ts`, `library-open.spec.ts`, `library-security.spec.ts` | new | F-011's e2e (section 5) |

Not changed: `book-ipc.ts` (F-001 channels stay as they are), `saved-ipc.ts` (`libraryFolders`
is refused by the existing `not-writable` rule), F-007's highlights module.

## 3. Interfaces

```ts
// shared/ipc.ts
export const IpcChannel = { /* …existing… */
  libraryScan: 'library:scan', libraryAddFolder: 'library:add-folder',
  libraryRemoveFolder: 'library:remove-folder', libraryRead: 'library:read',
  libraryOpen: 'library:open', libraryGetCover: 'library:get-cover',
  librarySaveCover: 'library:save-cover' } as const
export interface LibraryFolder { path: string; status: 'ok' | 'unreachable' }
export interface LibraryBook { path: string; fileName: string; cover: 'cached' | 'missing' }
/** F-012 adds `recent?: RecentBook[]` (release doc). */
export interface LibraryScan { folders: LibraryFolder[]; books: LibraryBook[]; truncated: boolean }
export type CoverFailure = 'damaged' | 'password' | 'not-pdf' | 'unreadable'
// BookReaderApi additions:
libraryScan(): Promise<LibraryScan>
libraryAddFolder(): Promise<LibraryScan | null>        // null: dialog cancelled
libraryRemoveFolder(path: string): Promise<LibraryScan>
libraryRead(path: string): Promise<ReadBookResult>     // rejects: not allowed / non-string / > 128 MiB
libraryOpen(path: string): Promise<boolean>
libraryGetCover(path: string): Promise<Uint8Array | null>
librarySaveCover(path: string, bytes: Uint8Array): Promise<void>
```

```ts
// main/saved/app-files.ts
export type SettingsFile = Settings & { libraryFolders: string[] }   // libraryFolders: main only
export interface AppSavedFiles { settings: SavedFile<SettingsFile>; session: SavedFile<Session> }
// main/saved/library-folders.ts
export const MAX_LIBRARY_FOLDERS = 20
/** win32.resolve, no trailing '\' (except a root), NFC, lower case. Pure: no realpath. */
export function folderKey(path: string): string
/** Array of ≤ 20 absolute (drive or UNC), NUL-free strings ≤ 32,767 chars, no two with equal folderKey. */
export const libraryFoldersField: FieldSpec<string[]>        // default []
```

```ts
// main/library/library-scan.ts
export interface ScanEntryStat { isFile(): boolean; isDirectory(): boolean; isSymbolicLink(): boolean }
export interface ScanFs {
  realpath(path: string): Promise<string>                    // roots only
  readdir(path: string): Promise<string[]>                   // names
  lstat(path: string): Promise<ScanEntryStat>
}
export interface ScannedBook { path: string; fileName: string }
export interface ScanResult { folders: LibraryFolder[]; books: ScannedBook[]; truncated: boolean }
export const SCAN_LIMITS = { maxDepth: 5, maxBooks: 5000 } as const
export function scanLibrary(
  roots: readonly string[], fs: ScanFs,
  options?: { maxDepth?: number; maxBooks?: number; keyOf?: (realPath: string) => string }
): Promise<ScanResult>
/** Title = file name without .pdf; Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }); ties by full path. */
export function sortBooks<T extends { fileName: string; path: string }>(books: readonly T[]): T[]
export function isSkippedFolder(name: string): boolean
```
Scan rules: roots in list order; entries of a folder visited in collator order (a stable cut at
5,000); only `.pdf` (any case) that are regular files and folders, both by `lstat` (a link or
junction is skipped; a root itself may be a link, the reader chose it); depth 0 = the root,
folders deeper than 5 are not entered; the 5,001st PDF sets `truncated`. `book.path` is
`join(root as stored, relative)`. The dedupe key is `keyOf(join(realRoot, relative))`, default
`bookKeyFromNormalized(normalizeBookPath(p, identity))`; the first spelling found wins. A root
whose `realpath` or `readdir` fails is `unreachable`. Result is then `sortBooks`-ed.

```ts
// main/library/covers.ts
export const MAX_COVER_BYTES = 512 * 1024
export const coverStamp = (stat: { size: number; mtimeMs: number }): string => `${stat.size}-${Math.floor(stat.mtimeMs)}`
export const coverFileName = (key: string, stamp: string): string => `${key}.${stamp}.webp`
export function isWebp(bytes: unknown): bytes is Uint8Array   // Uint8Array, ≤ MAX_COVER_BYTES, 'RIFF' at 0, 'WEBP' at 8
export interface CoversFs { mkdir; readdir; readFile; writeFile; rename; rm }   // node:fs/promises subset
export interface Covers {
  cached(): Promise<Set<string>>                                // file names present
  read(key: string, stamp: string): Promise<Uint8Array | null>
  save(key: string, stamp: string, bytes: Uint8Array): Promise<void>  // mkdir, <name>.tmp, rename, rm other <key>.*.webp and *.tmp
}
export function createCovers(deps: { dir: string; fs: CoversFs; log: (line: string) => void }): Covers
```
`save` never throws for I/O: the first failure per session logs `[library] covers can't be
written: <code>`, later ones are silent (edge case "disk full"). It is only called after the
service validated path and bytes.

```ts
// main/library/allow-list.ts
export interface LibraryAllowList {
  replaceScan(paths: readonly string[]): void   // a scan replaces only its own part
  isAllowed(path: unknown): path is string      // scan paths + extraPaths(); exact string equality
}
export function createAllowList(extraPaths: () => readonly string[]): LibraryAllowList
```
Exact strings, not normalized: main only accepts the strings it returned, so `..` spellings,
look-alikes and a path through a junction never match (stricter than the spec needs, and the page
never builds a path itself).

```ts
// main/library/library.ts
export type RefusalReason = 'not-a-string' | 'not-allowed' | 'too-large' | 'not-webp' | 'unknown-folder'
export class LibraryRefusal extends Error { readonly channel: string; readonly reason: RefusalReason }
export const MAX_LIBRARY_READ_BYTES = 128 * 1024 * 1024
export interface LibraryDeps {
  settings: Pick<SavedFile<SettingsFile>, 'get' | 'patch'>
  covers: Covers
  scanFs: ScanFs
  bookFs: BookFs                         // book-files.ts: stat + readFile
  access: Pick<BookAccess, 'allow'>      // F-001's list, for library:open
  bookKey(path: string): string
  extraPaths(): readonly string[]        // () => [] until F-012
  chooseFolder(): Promise<string | null> // real dialog, or the test stub
  notify(message: string): void          // appNotices.push({ message })
  log: Pick<Log, 'info' | 'warn'>
  now(): number
}
export interface Library {
  scan(): Promise<LibraryScan>
  addFolder(): Promise<LibraryScan | null>
  removeFolder(path: unknown): Promise<LibraryScan>
  read(path: unknown): Promise<ReadBookResult>
  open(path: unknown): boolean
  getCover(path: unknown): Promise<Uint8Array | null>
  saveCover(path: unknown, bytes: unknown): Promise<void>
  readsDone(): number                     // test hook: library:read calls that reached the fs
}
export function createLibrary(deps: LibraryDeps): Library
```
Behavior: `scan` runs `scanLibrary(libraryFolders)`, stats each book (concurrency 32) for its
stamp, lists `covers\` once, sets `cover` to `'cached'` when `<key>.<stamp>.webp` is listed, and
only the newest scan (a sequence number) replaces the allow-list; logs
`[library] scan: <n> books, <m> folders unreachable (<ms> ms)`. `addFolder`: dialog → null when
cancelled; ignores a folder whose `normalizeBookPath` equals a listed one (the real realpath
form, so `D:\Books` and `d:/books/` are one); at the 20th limit calls `notify("Book Reader can
show up to 20 library folders.")` and changes nothing; else `settings.patch({ libraryFolders })`
with `win32.resolve(chosen)`, then returns a fresh scan. `removeFolder`: a string equal by
`folderKey` to a listed entry, else refusal `unknown-folder`; patches settings, scans; touches no
other file. `read`: not-a-string / not allowed → refusal; `bookFs.stat` size over 128 MiB →
refusal `too-large`; else `readBook(path, adapter, { fs, maxBytes: MAX_LIBRARY_READ_BYTES })`
(the adapter's `isAllowed` is the allow-list). `open`: allowed → `access.allow(path)` → `true`.
`getCover`/`saveCover`: allowed; `saveCover` also needs `isWebp(bytes)`; stamp from a fresh
`bookFs.stat`, key from `bookKey(path)`; name never from the page. Every refusal: one log line
`[library] <channel> refused: <reason>` (never a path), no state change, then `throw` the
`LibraryRefusal` (IPC turns it into a rejection).

```ts
// pdf/types.ts and pdf-api.ts
export interface CoverBox { maxWidth: number; maxHeight: number; signal?: AbortSignal }
/** The slice of a canvas renderCover needs; the app passes a detached <canvas>. */
export interface CoverCanvas extends RenderCanvas {
  toBlob(type: 'image/webp', quality: number): Promise<Blob | null>
}
// PdfApi additions (PdfApiDeps gains createCanvas(): CoverCanvas):
renderCover(bytes: Uint8Array, box: CoverBox): Promise<Blob>
coverStats(): { made: number; maxLoadedAtOnce: number }
```
`renderCover`: `loadDocument(bytes)` (the usual safe options) → page 1's size through the
document's internal `readPage` (not `getPageSizes`, which would load all 1,313 pages of
`javabook.pdf`) → fit into the box (never enlarge past the page's own size is NOT required; fit
only) → `renderPage` on a new canvas with `{ cssWidth, cssHeight, maxPixels: cssWidth*cssHeight }`
so a high `devicePixelRatio` can't push the canvas over 320 × 480 device pixels → `toBlob('image/webp',
0.8)` (a null blob throws `PageRenderError(1)`) → in `finally`: canvas `width = height = 0`,
`doc.destroy()`. `signal` is checked after every await; aborting cancels the render handle,
destroys the document and rejects with an `AbortError` (never logged as a failure). The loaded
count goes up after `loadDocument` and down after `destroy`; `maxLoadedAtOnce` is its peak.
Rejects with `PdfLoadError` or `PageRenderError`.

```ts
// renderer/src/stores/modal-store.ts
setModalOpen(open: boolean, owner?: string): void   // owner default 'dialog' (F-006's hook, F-022)
isModalOpenExcept(owner: string): boolean           // true when any other owner holds it
// modalOpen stays a boolean field: owners.size > 0
// renderer/src/stores/library-store.ts
export type CoverState = 'loading' | 'shown' | { error: CoverFailure }
export interface LibraryState {
  shown: boolean; scan: LibraryScan | null; scanning: boolean
  covers: Record<string, CoverState>              // keyed by book path
  show(): void; hide(): void
  setScan(scan: LibraryScan): void                // also resets `covers` (errors are retried per scan)
  setScanning(scanning: boolean): void
  setCover(path: string, state: CoverState): void
}
export function createLibraryStore(): StoreApi<LibraryState>   // initial: shown true, scan null
// renderer/src/lib/library-keys.ts
export function isLibraryKey(e: { key: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey?: boolean }): boolean
// renderer/src/lib/cover-failure.ts
export function coverFailureOf(error: unknown): CoverFailure   // PdfLoadError.reason, PageRenderError → damaged, else unreadable
export function coverFailureOfRead(result: ReadBookResult): CoverFailure | null  // null when ok
export const COVER_FAILURE_LABEL: Record<CoverFailure, string> // 'Damaged' | 'Password-protected' | 'Not a PDF' | "Can't be read"
// features/library/cover-queue.ts
export interface CoverQueueDeps {
  read(path: string): Promise<ReadBookResult>
  render(bytes: Uint8Array, signal: AbortSignal): Promise<Blob>
  save(path: string, bytes: Uint8Array): Promise<void>
  setState(path: string, state: CoverState): void
  warn(message: string): void                     // file name + error name only
}
export interface CoverQueue { enqueue(path: string): void; cancel(): void; idle(): Promise<void> }
export function createCoverQueue(deps: CoverQueueDeps): CoverQueue
```
`enqueue` ignores a path already queued, running or done this scan; items run strictly one after
another; `cancel()` clears the waiting items, aborts the running one (its `setState` is not
called) and leaves `loading` entries for the store's next `setScan` to reset. Success:
`setState(path, 'shown')`; any failure: `setState(path, { error })` and the queue carries on.
Visible text: `Rescan`, `Add folder`, `Open a book`, `All books (N)`, "No PDF files in these
folders yet.", the unreachable message and "Showing the first 5,000 books." exactly as in the
spec. Library test hooks: `libraryState(): { shown: boolean; folders: string[]; books: { fileName:
string; cover: 'loading' | 'shown' | CoverFailure }[] }`, `coverStats()` from `pdf/`.

Card markup for tests: a `<button data-book-card data-cover="loading|shown|damaged|password|not-pdf|unreadable">`;
accessible name = title (+ the reason word on an error cover).

## 4. Steps

Each step leaves `npm run typecheck`, `lint` and `npm test` green.

1. **Contracts and the saved field** (AC-1, AC-5). `shared/ipc.ts` types, channels and API;
   `bookKeyFromNormalized`; `library-folders.ts`; `SettingsFile` and the main-only field in
   `app-files.ts` (keep the test-mode variant compiling). Check: U-1…U-3 pass; existing
   `saved-ipc` and `saved-files` tests still pass (`saved:get` view unchanged).
2. **Pure main modules** (AC-1, AC-2, AC-4, AC-5). `library-scan.ts`, `covers.ts`,
   `allow-list.ts` and their tests with fake file systems. Check: U-4…U-15.
3. **Service, IPC, preload, main wiring** (AC-1, AC-2, AC-4, AC-5). `maxBytes` in `readBook`;
   `library.ts`, `main/library/index.ts`, `library-ipc.ts` (every handler first checks
   `event.sender === win.webContents`, otherwise rejects), preload functions, `index.ts`
   (`covers\` under `appStorageDir()`, `chooseFolder` honoring `setFolderDialogResult`,
   `coversDir`, `libraryReads`). The scan runs only when the
   renderer asks. Check: U-16…U-23; `npm run build`.
4. **`renderCover`** (AC-2). Add to `pdf-api.ts` (+ `readPage` kept on the document state),
   `createCanvas` in `pdf/index.ts` (a detached `document.createElement('canvas')`), export
   `renderCover` and `coverStats`. Early memory probe (R1): render covers of `javabook.pdf` and
   the alla-prima PDF through the e2e render harness path or a throwaway run and note the working
   set. Check: U-24…U-26.
5. **Renderer logic** (AC-2, AC-3, AC-5). `modal-store` owners, `library-store`,
   `library-keys`, `cover-failure`, `cover-queue`. Check: U-27…U-34.
6. **Wiring** (AC-3). `features/library/index.ts` `startLibrary()` (called in `main.tsx` before
   `startLastBook`, so a reopened book hides the library): subscribe to `openBookStore`: no book
   → `shown = true`; the open book's path changes → `shown = false`; subscribe both stores →
   `modal.setModalOpen(shown && book !== null, 'library')`. `app-events.ts`: `Ctrl+L` (any focus,
   none with no book, none while `isModalOpenExcept('library')`), `Escape` over a book (only when
   not `defaultPrevented` and no other modal owner; builder: confirm go-to-page's `Escape`
   handler calls `preventDefault`, else add it), `Ctrl+O` blocked only by `isModalOpenExcept('library')`.
   Test hooks. Check: U-35.
7. **UI** (AC-1…AC-5; `ui-design` skill). `LibraryScreen` rules: no book and `starting` → plain
   (as today); no book, first scan not back yet → plain `--reading-bg`; no book and no folders →
   `EmptyState` plus "Add a library folder"; over a book with no folders → the library page with
   "No library folders yet. Add a folder to see your books here."; else the library. The library
   over a book is `absolute inset-0 bg-reading-bg overflow-auto`, `BookView` stays mounted and is
   wrapped in `inert` while covered, focus goes to the "Library" heading on show and back to the
   toolbar button on close. Shimmer: 6 cards before the first scan (only reachable over a book).
   Toolbar: `Library` icon button (`aria-pressed`, label/tooltip "Library (Ctrl+L)", icon only
   below 800 px like Open). Card: opens via `libraryOpen` → `bookOpener.open(path)`; a result of
   `'opened'` or `'unchanged'` hides the library; `'failed'` leaves it (F-001's toast shows the
   message). A card loads its image (`libraryGetCover` → `blob:` URL, revoked on unmount or when
   it leaves the near zone) only while in or next to the view; a `missing` near card is
   `enqueue`d; the view's unmount calls `queue.cancel()`. The library refreshes (scan) on mount,
   after add/remove and on Rescan; the last result shows at once. Check: build, look in the
   three themes, 640 × 480 toolbar.
8. **e2e and gates.** `e2e/helpers/library.ts`, the four specs (section 5); run `typecheck`,
   `lint`, `test`, `check-ac -- F-011`, `check-pins`, then
   `npm run test:e2e -- e2e/library.spec.ts e2e/library-covers.spec.ts e2e/library-open.spec.ts e2e/library-security.spec.ts`
   plus the specs covering code this feature changes (list in section 5). The `@slow` memory test
   runs only at the release gate.

## 5. Tests

Unit tests (Vitest, `*.test.ts` next to the code). Fixtures are in-memory fakes unless named.

| # | Test name | File | Asserts |
|---|---|---|---|
| U-1 | `F011_AC1_libraryFoldersFieldRules` | `main/saved/library-folders.test.ts` | valid list ok; 21 entries, relative path, NUL, > 32,767 chars, non-string, two spellings of one folder (`D:\Books`, `d:/books/`) → invalid (default `[]` through `createSavedFile`, `invalid` names the field) |
| U-2 | `F011_AC5_libraryFoldersNotWritableByThePage` | same | `savedPatch(deps,'settings',{ libraryFolders:[…] })` rejects `not-writable`, memory and disk unchanged, one `[saved]` line with the field and reason; `savedGet('settings')` has no `libraryFolders` |
| U-3 | `F011_AC1_bookKeyFromNormalizedMatchesBookKey` | `main/highlights/book-key.test.ts` | same 32 hex as `bookKey` for an injected realpath |
| U-4 | `F011_AC1_scanKeepsPdfsOfAnyCaseInSubfolders` | `main/library/library-scan.test.ts` | `a.pdf`, `B.PDF`, `sub\c.pdf` found; `notes.txt`, `shortcut.lnk` not |
| U-5 | `F011_AC1_sortBooksNaturalCaseInsensitive` | same | `a, B, c`; `book 2` before `book 10`; ties by path |
| U-6 | `F011_AC1_scanStopsAtDepth5AndAt5000Books` | same | folder at level 6 not entered; with `maxBooks: 3` the 4th sets `truncated`, the first 3 are the stable ones |
| U-7 | `F011_AC1_scanSkipsHiddenAndSystemFolderNames` | same | `.git`, `$RECYCLE.BIN`, `System Volume Information` skipped; an unlistable subfolder doesn't make the root unreachable |
| U-8 | `F011_AC4_nestedFoldersGiveOneBookPerKey` | same | root `D:\Books` and `D:\Books\sub`: each file once, first spelling kept |
| U-9 | `F011_AC4_unreachableRootIsMarkedOthersListed` | same | failing `realpath`/`readdir` → `unreachable`; other root's books still returned |
| U-10 | `F011_AC5_linksAndJunctionsAreSkipped` | same | injected `lstat` returning `isSymbolicLink` for a folder and a `.pdf`: neither listed or entered |
| U-11 | `F011_AC2_stampIsSizeAndWholeMilliseconds` | `main/library/covers.test.ts` | `1234-1700000000123` from `mtimeMs 1700000000123.9`; file name `<key>.<stamp>.webp` |
| U-12 | `F011_AC2_saveWritesTmpThenRenamesAndDeletesOldStamps` | same | order mkdir → tmp → rename → rm of other `<key>.*.webp` and `*.tmp` only; another key's files stay |
| U-13 | `F011_AC5_isWebpChecksMagicAndSize` | same | `RIFF….WEBP` ok; PNG, empty, 513 KB, non-Uint8Array → false |
| U-14 | `F011_AC2_saveFailureLogsOncePerSession` | same | two failing saves → one log line (error code only), no throw |
| U-15 | `F011_AC5_allowListIsScanPartPlusExtraPaths` | `main/library/allow-list.test.ts` | a new scan replaces only its part; `extraPaths()` paths stay allowed; `..` spelling, look-alike, relative, non-string refused |
| U-16 | `F011_AC5_everyChannelRefusesUnlistedPaths` | `main/library/library.test.ts` | table over read, open, get-cover, save-cover, remove-folder × (unlisted, `..`, junction-style path, non-string): rejects, state and fs untouched, exactly one `[library] <channel> refused: <reason>` line, no path in it |
| U-17 | `F011_AC5_saveCoverRejectsNonWebpAndOversize` | same | nothing written to `covers\` |
| U-18 | `F011_AC5_readOver128MiBRejectsWithInjectedStat` | same | `stat` size 128 MiB + 1 → refusal `too-large`, no `readFile` call; ≤ limit reads; header not `%PDF-` → `{ ok:false, reason:'not-pdf' }` |
| U-19 | `F011_AC1_addFolderIgnoresSameFolderTwiceAndStopsAtTwenty` | same | duplicate spelling → list unchanged; 21st → `notify` text exact, list unchanged; cancelled dialog → `null` |
| U-20 | `F011_AC4_removeFolderPatchesOnlyTheList` | same | listed folder removed; injected fs saw no `rm`/`writeFile` (books, highlights, PDFs untouched); unlisted → refusal |
| U-21 | `F011_AC2_scanMarksCachedOnlyForTheSameStamp` | same | `cached` when `<key>.<stamp>.webp` is listed; old stamp → `missing`; only the newest of two overlapping scans sets the allow-list |
| U-22 | `F011_AC5_scanLogLineHasCountsNeverPaths` | same | `[library] scan: 3 books, 1 folders unreachable (12 ms)` and no path |
| U-23 | `F011_AC5_readBookMaxBytesOption` | `main/book-files.test.ts` | `maxBytes` smaller than `MAX_BOOK_BYTES` gives `unreadable`; default unchanged |
| U-24 | `F011_AC2_renderCoverFitsTheBoxAndFreesCanvas` | `renderer/src/pdf/pdf-api.test.ts` | portrait and landscape page fit 320 × 480, `toBlob('image/webp', 0.8)`, canvas ends 0 × 0, document destroyed |
| U-25 | `F011_AC2_renderCoverDestroysDocumentOnFailure` | same | failed render / null blob → `PageRenderError`, canvas freed, doc destroyed; load failure → `PdfLoadError` |
| U-26 | `F011_AC2_renderCoverAbortAndLoadedCount` | same | abort cancels render, destroys doc, rejects `AbortError`; `maxLoadedAtOnce` is 1 for sequential calls and 2 for two overlapping ones |
| U-27 | `F011_AC2_queueRunsOneAtATime` | `features/library/cover-queue.test.ts` | 5 enqueued, never 2 `read`/`render` in flight; each ends `shown` |
| U-28 | `F011_AC2_queueCancelAbortsRunningAndDropsWaiting` | same | `cancel()` aborts the signal, no `setState` from the aborted item, waiting items never start |
| U-29 | `F011_AC5_queueFailureGivesErrorCoverAndContinues` | same | read `not-pdf`, `PdfLoadError('password')`, rejection → `not-pdf`, `password`, `unreadable`; next item still made; warn has file name + error name only |
| U-30 | `F011_AC2_queueIgnoresRepeatedPaths` | same | an enqueued/running/done path isn't made twice in one scan |
| U-31 | `F011_AC5_coverFailureMapping` | `lib/cover-failure.test.ts` | `PdfLoadError` reasons, `PageRenderError` → `damaged`, other → `unreadable`; labels exact |
| U-32 | `F011_AC3_libraryShownWithNoBookAndToggledOverABook` | `stores/library-store.test.ts` | initial shown; opening a book hides; `show`/`hide`; `setScan` resets `covers` |
| U-33 | `F011_AC3_modalOwnersAreIndependent` | `stores/modal-store.test.ts` | settings closing doesn't clear the library's flag; `isModalOpenExcept` right; default owner keeps F-006 behavior |
| U-34 | `F011_AC3_ctrlLIsTheLibraryKey` | `lib/library-keys.test.ts` | `l`/`L` with Ctrl only; not with Alt, Shift, Meta |
| U-35 | `F011_AC3_ctrlLEscapeAndCtrlOOverTheLibrary` | `app-events.test.ts` | Ctrl+L toggles with a book, nothing without one, also with a text input focused, nothing while Settings is open; Escape hides only over a book and not when `defaultPrevented`; Ctrl+O still opens the dialog over the library but not under Settings |

e2e (Playwright; `test-fixtures` copies in a temp folder per test; the folder dialog stubbed with
`setFolderDialogResult`; each test ends with `expectBlocked(app, 0)`; the rows run in both
reading directions where noted). Specs this feature owns: `e2e/library.spec.ts`,
`e2e/library-covers.spec.ts`, `e2e/library-open.spec.ts`, `e2e/library-security.spec.ts`. Specs
covering code it changes, to re-run: `e2e/open-ui.spec.ts`, `e2e/open-book.spec.ts`,
`e2e/reopen.spec.ts`, `e2e/settings.spec.ts`, `e2e/saved-files.spec.ts`, `e2e/navigation.spec.ts`,
`e2e/zoom-input.spec.ts`.

| # | Test name | File | Fixture | Asserts |
|---|---|---|---|---|
| E-1 | `F011_AC1_noFoldersEmptyStateWithAddFolderButton` | `library.spec.ts` | none | F-001's heading, "Open a book" (primary), "or drop a PDF here" and "Add a library folder" (secondary) |
| E-2 | `F011_AC1_addFolderListsSortedCards` | same | `a.pdf`, `B.PDF`, `sub\c.pdf`, `notes.txt`, `shortcut.lnk` (copies of one-page, two-pages, rtl; text files) | folder path shown; "All books (3)"; cards "a", "B", "c" in order; `settings.json` `libraryFolders` holds the folder |
| E-3 | `F011_AC1_libraryReturnsAfterRestart` | same | same | relaunch (same user-data dir, no book opened): library with the same 3 cards |
| E-4 | `F011_AC2_shimmerThenCoversOneAtATime` | `library-covers.spec.ts` | `DeepWork.pdf`, `java precisely.pdf`, `two-pages.pdf` | cards within 1 s with `data-cover="loading"`, then `shown`; `coverStats().maxLoadedAtOnce` is 1; `coversDir()` holds `<bookKey>.<size>-<floor mtime>.webp` for each (key from `bookKey`) |
| E-5 | `F011_AC2_secondShowAndRestartReadNoBooks` | same | same | show again and after relaunch: every cover `shown` within 1 s; main's `libraryReads()` unchanged |
| E-6 | `F011_AC2_replacedBookGetsNewCoverOldFileGone` | same | `two-pages.pdf` then replaced by a copy of `one-page.pdf` under the same name | cover made again; exactly one file for that key in `covers\` |
| E-7 | `F011_AC2_workingSetBelow1GBWhileAllCoversAreMade` `@slow` | same | folder with every book of `test-fixtures/books/`, `javabook.pdf` open behind | `app.getAppMetrics()` summed working set every 2 s < 1 GB; `BOOK_READER_FULL=1`; release gate only |
| E-8 | `F011_AC3_clickAndEnterOpenABookFromTheLibrary` | `library-open.spec.ts` | `DeepWork.pdf`, `java precisely.pdf` | click card: title "DeepWork — Book Reader", page 1 painted ≤ 3 s; a second launch, focus the card, `Enter`: same |
| E-9 | `F011_AC3_ctrlLCoversReadingAreaAndBlocksInput` | same | same | both directions: `Ctrl+L` shows it; `→`, `PageDown`, wheel leave the page; `Ctrl+F`, `Ctrl+Shift+C` open nothing; `Escape`, `Ctrl+L` and the button each return to the same page; button `aria-pressed` follows |
| E-10 | `F011_AC3_cardOverABookOpensItAndClosesLibrary` | same | same | with `DeepWork.pdf` open, click `java precisely.pdf`: it opens, library gone |
| E-11 | `F011_AC3_toolbarOneRowAt640x480` | same | same | 640 × 480, library shown with and without a book: one row, no clipped control (`toolbarLayout` helper) |
| E-12 | `F011_AC4_addedPdfAppearsAfterRescanAndWhenShownAgain` | `library.spec.ts` | `two-pages.pdf` + later `one-page.pdf` | after the file appears: "Rescan" adds its card; a second file appears on hide/show |
| E-13 | `F011_AC4_removeFolderLeavesFilesAndSavedDataUntouched` | same | two folders; a `highlights\` file present | "Remove folder" drops that folder's cards, keeps the other's; PDFs, `highlights\` and any `books\` content byte-identical |
| E-14 | `F011_AC4_missingFolderShowsMessageOthersListed` | same | two folders, one deleted before relaunch | pill with the exact message; the other folder's books listed |
| E-15 | `F011_AC4_nestedFoldersOneCardPerBook` | same | `D\Books` and `D\Books\sub` both added | each book once |
| E-16 | `F011_AC5_errorCoversNameTheReasonAndClickShowsF001Message` | `library-security.spec.ts` | `corrupt.pdf`, `password.pdf`, `not-a-pdf.pdf`, `two-pages.pdf` | "Damaged", "Password-protected", "Not a PDF"; `two-pages` has a cover; clicking an error card shows F-001's toast for that file |
| E-17 | `F011_AC5_badLibraryCallsRejectAndChangeNothing` | same | `two-pages.pdf` | through `window.bookReader` (cast to `never`): read/open/get-cover/save-cover/remove-folder with unlisted, `..`, non-string; save-cover with PNG bytes and 513 KB; `patchSaved('settings', { libraryFolders })` — all reject; `settings.json` and `covers\` unchanged |
| E-18 | `F011_AC5_junctionOutsideTheFolderIsSkippedAndUnreadable` | same | `fs.symlink(outside, link, 'junction')` | no card for files behind the junction; `libraryRead` of that path rejects |
| E-19 | `F011_AC5_mainLogHoldsNoFolderOrBookPath` | same | runs after E-16…E-18's steps in one launch | `main.log` has refusal lines but no library folder path and no full book path |
| E-20 | `F011_UI_libraryInThreeThemesWithStates` | `library.spec.ts` | an empty folder; a folder with `corrupt.pdf` | Light, Sepia, Dark: "No PDF files in these folders yet." with "Rescan"; an error cover; card and pill colors come from tokens (reading background applied) |

`check-ac -- F-011` needs every AC-1…AC-5 to have a named, non-skipped test: AC-1 (U-1, U-3…U-8,
U-19, E-1…E-3), AC-2 (U-11…U-14, U-21, U-24…U-30, E-4…E-7), AC-3 (U-32…U-35, E-8…E-11), AC-4
(U-8, U-9, U-20, E-12…E-15), AC-5 (U-2, U-10, U-13, U-15…U-18, U-22, U-23, U-29, U-31, E-16…E-19).
Counts: 35 unit tests, 20 e2e tests (one `@slow`).

## 6. Dependencies

None. Covers use Chromium's `canvas.toBlob('image/webp')`, folders use Electron's `dialog`,
scanning uses `node:fs/promises`. Icons come from the installed `lucide-react` 1.70.0: the
builder confirms `Library`, `FolderPlus`, `RefreshCw`, `FileWarning`, `BookOpen` and `X` exist in
that version (else the nearest existing name) and adds no package.

## 7. Risks and unknowns

- **R1 Memory (AC-2, E2, exit criterion 2).** F-024's E3 peaked 15 MB under 1 GB on `javabook.pdf`
  (backlog "→ F-007 memory margin"). Covers add a 61 MB file read in main, a copy over IPC, a
  PDF.js document in the renderer and a canvas. Check early (step 4 probe, then E-7 at the
  release gate): cover work happens one at a time, bytes are dropped after `renderCover`, the
  canvas is zeroed, blob URLs are revoked, and images only decode near the view. If the margin
  is gone: render covers with `useWasm` as usual but call the document's `cleanup()` before
  `destroy()`, then lower the near-view margin; report the numbers in the review. Moves the
  feature toward the hard tier if the probe fails.
- **R2 WebP encoding.** `toBlob('image/webp')` falls back to PNG when unsupported. Electron 45's
  Chromium supports it; the builder checks the first blob's `type` and the `RIFF…WEBP` header in
  the probe. A PNG would be refused by `library:save-cover`, so it would show as an error.
- **R3 Page background.** The cover must have an opaque white page so it reads on dark cards.
  `renderPage`'s PDF.js default paints white; verify with `rtl.pdf` and a scan in Dark.
- **R4 Junctions on Windows.** `readdir` types may report a junction as a directory; the plan
  uses `lstat` on every folder and `.pdf` entry (cost: one `lstat` each, fine at 5,000). E-18
  uses a real junction to prove it.
- **R5 Overlapping state.** Rapid add/remove/rescan: scans carry a sequence number (newest wins
  in main and in the renderer); folder add/remove run one after another in the service so two
  patches can't interleave their reads of `libraryFolders`.
- **R6 Toolbar width at 640 px.** One more icon button next to Open, zoom, theme, direction and
  Settings. E-11 checks; if it overflows, tighten the gap or shorten a label below 800 px rather
  than hiding a control.
- **R7 `inert` and focus.** `BookView` under the library uses `inert` so `Tab` can't reach page
  arrows or the indicator. If `BookView` measures itself with a `ResizeObserver`, `inert` doesn't
  change layout; the builder confirms the page doesn't re-render on show/hide (`renderedPages()`
  unchanged by E-9).
- **R8 Escape order.** Go-to-page's own `Escape` runs first; the library's handler must not close
  in the same press (the `defaultPrevented` check in step 6).
- **R9 Slow open behind the library.** A slow open over a book shows F-001's loading indicator
  under the library layer. Accepted: the library hides when the open ends. If it looks wrong at
  the release click-through, hide it when the open starts instead.
- **R10 Shared files with other features.** `toolbar.tsx`, `app-events.ts`, `app.tsx`, `main.tsx`
  and the test hook change here; F-013 and F-014 change the same files later, which is why the
  release doc keeps them off the same clock.
