# Plan: F-012 Reading progress

Date: 2026-11-21 · Spec: `docs/features/F-012-reading-progress.md` (ready) · Release: `docs/releases/v0.3.md` ·
Tier: simple (no risk found that moves it up)

## Spec problems

None blocks the build. The plan applies the proposal in each; the learner can overrule at the
release gate.

1. **"Starting any open first flushes the pending `lastBook` patch" is built differently.** The
   built saver (`last-book-saver.ts`) drops a pending page save when a new document arrives
   (`cancel(); save(new)`), so a page turned less than 300 ms before opening another book is lost
   for the first book (AC-1's 100 ms case). Proposal: fix it in the saver (a new document first
   sends the previous book's pending page, then saves the new book) instead of adding a flush at
   the start of the opener. Same result, no new wiring between opener and saver.
2. **Highlights load after `setOpen`, not "next to" `book-state:load`.** F-007's `watchOpenBook`
   loads highlights when the store gets a new document. The page must be known before the first
   spread, so `book-state:load` goes into the opener before `setOpen`; highlights stay as they are.
3. **The library with Recent books but no library folder.** `LibraryScreen` shows F-001's empty
   state when `scan.folders` is empty; the spec is silent on Recent. Proposal: show the library
   view when there are folders or Recent books (Recent above the "No library folders yet" text over
   a book); the empty state only when both are empty (F-001 AC-1 holds).
4. **`recent()` and a damaged book file.** Reading positions only through `createSavedFile`
   (CLAUDE.md) means `recent()` loads each file the same way an open does, so a damaged file is
   kept aside and its toast shows when the library lists it, not at the book's open. Nothing is
   lost and the book still opens at page 1. Accepted (a raw read would break the convention).
5. **Same text, two messages.** The `changed` toast text equals F-026's `changedBookMessage`; it is
   reused, not copied. On F-026's reopen route only F-026's push runs.
6. **`LibraryScan.recent` stays optional** (release doc), main always sets it.
7. **Gate 2 wording task (main session, docs only):** F-001 AC-6 and F-004 "opening resets
   `currentPage` to 1" gets "for a book never read".

Backlog items tagged `→ F-012` (both from F-011's review), **handled** here:
- Cover bytes kept in renderer memory for cards scrolled out of view: `madeCoversStore` is capped
  at 24 entries, oldest dropped (a dropped cover is read from `covers\` or made again).
- A cached cover that can't be decoded shimmers all session: the card's `<img>` gets `onError`:
  drop the image and ask the queue to make it again once; a second failure gives the `unreadable`
  error cover.

## 1. Summary

Main gets `src/main/book-state/`: one `books\<key>.json` per book (`book`, `page`) on a third
F-000 storage, with a notice wrapper, a per-book queue and `book-state:load`. Main copies every
accepted `lastBook` patch into the book's file (`setPage`, called from `saved:patch` and
`saved:patch-sync`). `session.json` gains the main-only `recentBooks`; `library:scan` returns
`recent`, and `recent:remove` edits the list. Every open route calls `book-state:load` before the
first spread and opens at the saved page (not on F-026's reopen). The library gets a Recent
section (cards with "Page n of N", a progress bar, a Missing badge, "Remove from recent").

## 2. Files

Paths relative to `src/`; tests next to the code.

| File | New/changed | Purpose |
|---|---|---|
| `shared/ipc.ts` | changed | channels `book-state:load`, `recent:remove`; `BookState`, `BookStateLoadResult`, `RecentBook`; `LibraryScan.recent?`; API `loadBookState`, `removeRecent` |
| `shared/e2e.ts` | changed | `MainTestHook.booksDir()`; `libraryState().recent` |
| `preload/index.ts` | changed | the two invokes |
| `main/saved/recent-books.ts` (+test) | new | `RecentEntry`, `recentBooksField`, `pushRecent`, `dropRecent`, `MAX_RECENT_BOOKS = 12` (pure) |
| `main/saved/app-files.ts` | changed | `Session.recentBooks`; field in `session` (not in `rendererFields`) |
| `main/book-state/book-state-notices.ts` (+test) | new | notice wrapper (table in the spec), `save-failed` once per book |
| `main/book-state/book-state.ts` (+test) | new | `createBookStates`: load, setPage, recent, remove, recentPaths, flushAll |
| `main/book-state/index.ts` | new | `createAppBookStates`: names map + wrapper + `createStorage` on `<storage dir>\books` |
| `main/ipc/book-state-ipc.ts` | new | the two handlers, `fromPage` check, returns cleanup |
| `main/ipc/saved-ipc.ts` (+test) | changed | dep `afterPatch(file, changes)`, called after an accepted patch on both channels |
| `main/library/library.ts`, `index.ts` (+test) | changed | dep `recent()`; `scan()` returns `recent`; `extraPaths` = recent paths |
| `main/index.ts` | changed | create book states after `session` loads; IPC; `afterPatch`; `flushAll()` into `quitAfterFlush`; `booksDir` hook |
| `renderer/src/lib/page-on-open.ts` (+test) | new | `pageOnOpen` |
| `renderer/src/lib/recent-progress.ts` (+test) | new | `progressPercent`, `pageOfLabel` |
| `renderer/src/features/open-book/book-opener.ts` (+test) | changed | dep `loadBookState`; page from `pageOnOpen`; toast |
| `renderer/src/features/open-book/index.ts` | changed | wires `loadBookState` |
| `renderer/src/features/reopen/last-book-saver.ts` (+test) | changed | a new document sends the previous pending page first (spec problem 1) |
| `renderer/src/stores/library-store.ts` (+test) | changed | `recent`, `setRecent`; `setScan` fills `recent` |
| `renderer/src/features/library/made-covers.ts` (+test) | new | pure `addMadeCover(made, path, bytes, max = 24)`; `index.ts` uses it |
| `renderer/src/features/library/index.ts` | changed | `removeFromRecent(path)`; capped made covers |
| `renderer/src/features/library/recent-section.tsx`, `recent-card.tsx` | new | section, card wrapper with the X button |
| `renderer/src/features/library/library-card.tsx` | changed | optional `recent` prop (dim, Missing badge, label, bar, no cover work when missing); `onError`; `data-all-books` is on the section in `library-view.tsx` |
| `renderer/src/features/library/library-view.tsx`, `library-screen.tsx` | changed | Recent above "All books"; spec problem 3 |
| `renderer/src/features/open-book/test-hook.ts` | changed | `libraryState().recent` |
| `e2e/helpers/library.ts` | changed | `bookCards`/`bookCard` scoped to `[data-all-books]`; `recentCards`; `callBridge` gains the two calls |
| `e2e/helpers/book-state.ts` | new | `booksDir(app)`, `readBookState(userDataDir, path)`, `writeBookState`, `booksListing` |
| `e2e/book-state.spec.ts`, `e2e/recent.spec.ts` | new | F-012's e2e |

## 3. Interfaces

```ts
// shared/ipc.ts
IpcChannel.bookStateLoad = 'book-state:load'; IpcChannel.recentRemove = 'recent:remove'
/** books\<key>.json fields (F-021 adds `direction`). */
export interface BookState { book: BookIdentity | null; page: number }
export interface BookStateLoadResult {
  bookKey: string; status: 'ok' | 'changed'; page: number
  direction: 'ltr' | 'rtl' | null   // always null until F-021
  readOnly: boolean
}
export interface RecentBook { path: string; fileName: string; page: number; pageCount: number; exists: boolean }
// LibraryScan gains: recent?: RecentBook[]
// BookReaderApi gains:
loadBookState(book: BookIdentity): Promise<BookStateLoadResult>
removeRecent(path: string): Promise<RecentBook[]>
// shared/e2e.ts: MainTestHook.booksDir(): string; libraryState().recent: { fileName; page; pageCount; exists }[]
```

```ts
// main/saved/recent-books.ts
export interface RecentEntry { path: string; openedAt: string }
export const MAX_RECENT_BOOKS = 12
/** Array of <= 12 plain { path, openedAt }: path as lastBook's rules (absolute, .pdf, <= 32,767);
 *  openedAt ISO UTC that round-trips toISOString; no two entries with the same book key
 *  (keyOf defaults to bookKey). Anything else -> not valid (the field resets to []). */
export const recentBooksField: FieldSpec<RecentEntry[]>     // default []
/** `entry` first, any entry with the same key removed, cut to 12. Pure. */
export function pushRecent(list: readonly RecentEntry[], entry: RecentEntry,
  keyOf?: (path: string) => string): RecentEntry[]
export function dropRecent(list: readonly RecentEntry[], path: string,
  keyOf?: (path: string) => string): RecentEntry[]
// main/saved/app-files.ts: Session = { window; lastBook; recentBooks: RecentEntry[] }  (main only)
```

```ts
// main/book-state/book-state.ts
export interface BookStateFile { book: BookIdentity | null; page: number }  // = BookState
export interface BookStateDeps {
  storage: Pick<Storage, 'load' | 'save' | 'keepAside'>
  access: Pick<BookAccess, 'isAllowed'>
  session: Pick<SavedFile<Session>, 'get' | 'patch'>
  log: Pick<Log, 'info' | 'warn'>
  bookNames: Map<string, string>            // key -> file name, set before each load (wrapper)
  exists(path: string): Promise<boolean>    // fs.stat(...).isFile(); app passes the real one
  now?: () => Date; realpath?: Realpath
}
export interface BookStates {
  /** checkBookIdentity (F-007) + access.isAllowed, else refusal (one log line, rejects).
   *  Per-book queue: file created and loaded on first use; compareIdentity (F-007) with the stored
   *  `book` (null -> ok); page = status ok ? stored page : 1, where a stored page above
   *  book.pageCount counts as invalid (1). Then pushRecent into session.recentBooks (also for
   *  `changed`). Never writes the book's file. */
  load(book: unknown): Promise<BookStateLoadResult>
  /** The identity comes from an accepted lastBook patch. Not loaded this session with exactly
   *  that identity (key, fingerprint, pageCount, fileSize) -> one log line, nothing saved.
   *  Queued per book. `changed` and not read-only: keepAside(key,'changed'), fresh file, status
   *  ok (F-007 AC-4 steps); then patch({ book: identity, page }) with F-023's default patch.
   *  Read-only: memory only. Never rejects. */
  setPage(identity: BookIdentity, page: number): Promise<void>
  /** recentBooks entries in order: page/pageCount from the book's file (loaded through the same
   *  entry cache; no file -> page 1, pageCount 0), exists from `exists()`. */
  recent(): Promise<RecentBook[]>
  /** Non-string -> refusal. Drops the entry with that key (unknown path: no change); files
   *  untouched; returns recent(). */
  remove(path: unknown): Promise<RecentBook[]>
  recentPaths(): string[]                   // for the library allow-list
  flushAll(): Record<string, Promise<void>> // 'books\\<key>.json' -> queue tail, then file.flush()
}
export function createBookStates(deps: BookStateDeps): BookStates
// book-state-notices.ts
export function wrapBookStateNotices(sink: (n: StorageNotice) => void,
  fileNameOf: (key: string) => string | undefined): (n: StorageNotice) => void
//   spec table texts; 'this book' for an unknown key; `save-failed` passes once per key.
// ipc/saved-ipc.ts: SavedIpcDeps.afterPatch?(file: SavedFileName, changes: Record<string, unknown>): void
//   called after the change is applied (memory), never throws into the patch (a throw -> one warn).
// library.ts: LibraryDeps.recent(): Promise<RecentBook[]>; extraPaths stays (app: recentPaths)
```

Logs: `[book-state] <key8>: opened (page n)` / `saved (page n)` / `changed book, old file kept aside`
/ `removed from recent`; refusals `[book-state] refused <channel>: "<field>" (<reason>)` and
`[book-state] <key8|unknown book>: ignored setPage (book not loaded)`. Never a path or title (D10).

```ts
// renderer/src/lib/page-on-open.ts
export type OpenRoute = 'reopen' | 'other'
/** reopen -> { page: reopenTarget.page, toast: false } (F-026 shows its own toast);
 *  other: null bookState -> { 1, false }; changed -> { 1, true }; ok -> { bookState.page, false }. */
export function pageOnOpen(route: OpenRoute,
  bookState: Pick<BookStateLoadResult, 'status' | 'page'> | null,
  reopenTarget: { page: number; changed: boolean } | null): { page: number; toast: boolean }
// recent-progress.ts
export const progressPercent = (page: number, pageCount: number): number   // round(page/pageCount*100), clamp 0-100, 0 when pageCount < 1
export const pageOfLabel = (page: number, pageCount: number): string | null // 'Page 120 of 190'; null when pageCount < 1
// book-opener.ts: BookOpenerDeps.loadBookState(book: BookIdentity): Promise<BookStateLoadResult>
// made-covers.ts
export function addMadeCover(made: Record<string, Uint8Array>, path: string, bytes: Uint8Array,
  max?: number): Record<string, Uint8Array>   // insertion order; > max drops the oldest
// library-store.ts: recent: RecentBook[]; setRecent(recent): void (scan untouched)
```

Opener, after `getDirectionHint` and before `setOpen`: `loadBookState({ path, fingerprint, pageCount,
fileSize })` (a rejection: one warn line with the error name, treated as `null`); stale check
(destroy the document, `'superseded'`); `pageOnOpen(saved === undefined ? 'other' : 'reopen', state,
target)`; `setOpen(..., page)`; toast `changedBookMessage` when `toast` (F-026's own toast when
`target.changed`, as built). The reopen route still calls `loadBookState` (recent list, main's
loaded entry) and ignores its page.

## 4. Steps

Each step leaves `npm run typecheck`, `lint`, `npm test` green.

1. **Types and the session field** (AC-2, AC-1). `shared/ipc.ts`, `recent-books.ts`, `app-files.ts`.
   Check: U1, U2; existing `saved-files` unit tests (view unchanged).
2. **Book-state module** (AC-1, 3, 4). Notices, `book-state.ts`, `index.ts`. Check: U3-U18 on real
   F-000 storage in a temp folder (as `highlights.test.ts`).
3. **Main wiring** (AC-1-4). `afterPatch`, IPC, preload, `library.ts` (`recent`, `extraPaths`),
   `main/index.ts`, `booksDir`. Check: U19-U21; `npm run build`.
4. **Renderer logic** (AC-1, 3, 4). `page-on-open.ts`, opener, saver fix, `open-book/index.ts`.
   Check: U22, U24-U28; existing opener and saver tests (default `loadBookState` fake added to their
   setup: compile only).
5. **Library UI** (AC-2, 3; `ui-design` skill). Store, section, cards, remove, Missing, backlog
   items (U29, U30), `LibraryScreen`. Look in three themes and at 640 x 480.
6. **e2e** (all). Helpers (scope `bookCards` first, run `library*.spec.ts`), then the two specs.
   Run the spec problem 1 case (E2) early.
7. **Gates.** `typecheck`, `lint`, `test`, `check-ac -- F-012`, `check-pins`, e2e commands in section 5.

## 5. Tests

Books are copied into a temp folder first (`copyToTemp`); relaunches reuse the `userDataDir`; every
e2e ends with `expectBlocked(app, 0)`. `U#` = unit.

| # | Test name | File | Asserts |
|---|---|---|---|
| U1 | `F012_AC2_recentBooksFieldRules` | `main/saved/recent-books.test.ts` | valid list ok; 13 entries, two spellings of one book, non-ISO `openedAt`, relative path, no `.pdf`, extra key, non-array -> invalid (default `[]`) |
| U2 | `F012_AC2_pushRecentFrontDedupeCap12` | same | front; same key moved to front; the 13th drops the oldest; `dropRecent` removes only that key |
| U3 | `F012_AC4_noticeWrapperTexts` | `main/book-state/book-state-notices.test.ts` | the 5 kinds -> the spec table text with `"Rahula.pdf"`; `unreadable` = `migration-failed`; `kind`, `file` kept |
| U4 | `F012_AC4_saveFailedNoticeOncePerBook` | same | two `save-failed` for one key -> one; another key -> its own |
| U5 | `F012_AC1_loadWithoutFileGivesPageOneWritesNothing` | `main/book-state/book-state.test.ts` | ok, page 1, direction null; no file in the folder |
| U6 | `F012_AC1_setPageWritesIdentityAndPage` | same | file v1, `book` = identity, `page`; a new instance's load returns that page; log line has `key8` and page, no path |
| U7 | `F012_AC1_setPageIgnoredForUnloadedOrOtherIdentity` | same | not loaded, or another fingerprint/size/pageCount -> nothing saved, one log line |
| U8 | `F012_AC1_pageAbovePageCountLoadsAsPageOne` | same | stored `page` 50, `book.pageCount` 40 -> page 1 |
| U9 | `F012_AC3_changedLoadPageOneFirstWriteKeepsAside` | same | `changed`, page 1, file bytes unchanged by load; first `setPage` -> `<key>.changed-<ts>.json` with the old bytes, `<key>.json` holds new identity + page |
| U10 | `F012_AC3_keepAsideFailureLeavesOldFile` | same | rename fails -> nothing written, old file unchanged, still `changed` |
| U11 | `F012_AC4_damagedFileGivesPageOneKeptAside` | same | `{broken` -> page 1, `<key>.corrupt-<ts>.json`, the `recovered` notice; another book's page unaffected |
| U12 | `F012_AC4_newerVersionServesPageNeverWrites` | same | v999 -> saved page, `readOnly`; `setPage` leaves bytes unchanged; v999 + changed identity -> no rename |
| U13 | `F012_AC4_failedSaveKeepsPageNextSetPageRetries` | same | save fails -> `save-failed` notice once; next `setPage` saves the latest page |
| U14 | `F012_AC4_badLoadRefusedOneLogLineNoPath` | same | non-object, unchosen path, bad identity -> rejects, nothing changes, one line with channel + reason, no path |
| U15 | `F012_AC2_loadMovesBookToFrontOfRecentBooks` | same | session patch with the book first; changed book too; same book via another spelling -> one entry |
| U16 | `F012_AC2_recentReadsPagesAndExists` | same | loaded book from memory, unloaded from its file, no file -> page 1 / 0; deleted PDF -> `exists: false` |
| U17 | `F012_AC3_removeDropsEntryOnly` | same | entry gone, file bytes untouched; non-string rejects with one line; unknown path no change |
| U18 | `F012_AC1_flushAllWaitsForPendingSaves` | same | keys `books\<key>.json`; resolves after a slow save |
| U19 | `F012_AC1_acceptedLastBookPatchCallsAfterPatch` | `main/ipc/saved-ipc.test.ts` | both channels call it with the accepted changes; a refused patch does not; a throwing hook doesn't fail the patch |
| U20 | `F012_AC1_recentBooksIsNotWritableOrVisible` | same | `saved:patch('session', { recentBooks })` -> `not-writable`, memory unchanged; view has no `recentBooks` |
| U21 | `F012_AC2_scanCarriesRecentAndRecentPathsOpenable` | `main/library/library.test.ts` | `scan().recent` from the dep; `open(recent path)` ok, another unlisted path refused |
| U22 | `F012_AC1_pageOnOpenTable` | `lib/page-on-open.test.ts` | route x (ok, changed, null) x reopenTarget; reopen never toasts |
| U23 | `F012_AC2_progressPercentAndPageLabel` | `lib/recent-progress.test.ts` | 1/1 -> 100, 120/190 -> 63, 1/2 -> 50; labels; pageCount 0 -> null, 0 |
| U24 | `F012_AC1_openUsesBookStatePageBeforeFirstSpread` | `book-opener.test.ts` | `loadBookState` after `loadDocument`; the store's first state already has the page; reopen route keeps `lastBook`'s page |
| U25 | `F012_AC3_changedOnOpenOneToastReopenOnlyF026s` | same | non-reopen `changed` -> page 1, one `changedBookMessage`; reopen + changed -> exactly one toast |
| U26 | `F012_AC1_staleBookStateResultDropped` | same | newer open wins, stale document destroyed, store untouched |
| U27 | `F012_AC4_bookStateRejectionOpensAtPageOne` | same | rejection -> page 1, no toast, one warn line with the error name |
| U28 | `F012_AC1_newBookSendsPreviousPendingPageFirst` | `last-book-saver.test.ts` | page turn, new document 100 ms later -> patch for the old book's page, then the new book's |
| U29 | `F012_AC2_setScanFillsRecentSetRecentKeepsScan` | `stores/library-store.test.ts` | `setScan` fills `recent`; `setRecent` leaves `scan` and `covers` (same object) |
| U30 | `F012_backlog_madeCoversCapDropsOldest` | `library/made-covers.test.ts` | 25th insert drops the first; re-adding a path doesn't duplicate |

### e2e (owned by F-012: `e2e/book-state.spec.ts`, `e2e/recent.spec.ts`)

| # | Test name | File | Fixture | Asserts |
|---|---|---|---|---|
| E1 | `F012_AC1_everyRouteOpensAtTheSavedPage` | book-state | DeepWork, java precisely (copies) | DeepWork to 120, java to 50; reopen DeepWork by dialog, library card, Recent card, drop, second launch: each shows 120; `books\<key>.json` holds identity and `page` 120 after the open patch |
| E2 | `F012_AC1_turnThenOpenOtherWithin100msKeepsTurnedPage` | same | same | turn and open the other book in one `evaluate`; reopen the first: the turned page |
| E3 | `F012_AC1_killAfterTurnReopensAtPageAndOtherBookKeepsItsPage` | same | same | kill 1 s after a turn, relaunch: F-026 shows the page; opening the other book shows its page |
| E4 | `F012_AC1_v02SessionWithoutBooksFolderWritesBooksFile` | same | DeepWork copy | test writes a v0.2 `session.json` (`lastBook` page 120, no `books\`): reopens at 120; `books\<key>.json` written with it |
| E5 | `F012_AC4_damagedFileKeptAsideToastPageOne` | same | Buddha copy | `{broken` -> page 1, `<key>.corrupt-<ts>.json`, exact toast; another book's position unaffected |
| E6 | `F012_AC4_newerVersionUsesPageNeverWrites` | same | Buddha copy | `schemaVersion` 999 with a page: shown; turning pages leaves the file bytes unchanged |
| E7 | `F012_AC4_saveFailedToastOncePerBook` | same | Buddha copy | `<key>.json.tmp` made a folder; many page turns -> one exact toast; reading continues |
| E8 | `F012_AC4_badCallsRejectNothingChanges` | same | Buddha copy | preload `loadBookState` with an unchosen path / non-object, `removeRecent(5)`: reject, `books\` and `session.json` unchanged, one log line each, no path in `main.log` |
| E9 | `F012_AC2_recentOrderLabelsBarsCapAndClick` | recent | two-pages, DeepWork (page 120), one-page (outside folders) | `libraryState().recent` C, B, A: "Page 1 of 1", "Page 120 of 190", "Page 1 of 2"; bars 100/63/50 (`aria-valuenow`); opening A moves it first; 13 copies -> 12 listed, oldest gone and reopened at its saved page; clicking a Recent card opens at its page |
| E10 | `F012_AC3_missingBadgeMessageAndRemoveKeepsFile` | recent | java precisely copy | deleted copy: "Missing" badge, click -> F-001 message with the file name; "Remove from recent" (reachable by Tab) removes the card, `books\<key>.json` bytes unchanged |
| E11 | `F012_AC3_replacedFileOpensPageOneToastOldFileKept` | recent | java precisely copy, one-page | replaced under the same name, dialog open -> page 1 + exact toast; after the first page save `<key>.changed-<ts>.json` has the old content, `<key>.json` the new identity; reopen route of such a file: only F-026's toast |
| E12 | `F012_backlog_undecodableCachedCoverIsMadeAgain` | recent | two-pages in a library folder | garbage bytes in the cover's file (`expectedCoverName`) -> the card reaches `shown`, the file is a valid WebP again |

Specs covering changed code, run with them: `library.spec.ts`, `library-covers.spec.ts`,
`library-open.spec.ts`, `library-security.spec.ts`, `reopen.spec.ts`, `open-book.spec.ts`,
`open-drop.spec.ts`, `open-second-launch.spec.ts`, `open-ui.spec.ts`, `saved-files.spec.ts`,
`highlights-data.spec.ts`, `logs.spec.ts`, `test-mode-off.spec.ts`.

Commands: `npm run typecheck`, `npm run lint`, `npm test -- --reporter=dot`,
`npm run check-ac -- F-012`, `npm run check-pins`,
`npm run test:e2e -- e2e/book-state.spec.ts e2e/recent.spec.ts <the list above> --reporter=dot`.
AC coverage: AC-1 U5-U8, U18-U20, U22, U24, U26, U28, E1-E4; AC-2 U1, U2, U15, U16, U21, U23, U29, E9;
AC-3 U9, U10, U17, U25, E10, E11; AC-4 U3, U4, U11-U14, U27, E5-E8. Totals: 30 unit, 12 e2e.

## 6. Dependencies

None. Icons from the installed `lucide-react` 1.70.0: the builder confirms `X` and a warning icon
(`TriangleAlert`) exist, else the nearest name.

## 7. Risks and unknowns

- **R1 Existing tests that expect page 1.** Opening a book twice in one user-data folder now
  restores its page. A failing existing test for that reason is a deliberate contract change:
  report it, don't weaken it. Likely in the specs listed in section 5.
- **R2 Recent cards and F-011 locators.** `bookCards`/`bookCard` would match Recent cards as well
  (strict-mode errors for a title). The helper is scoped to `[data-all-books]` (the section's new
  attribute), tests unchanged. Run `library*.spec.ts` first in step 6.
- **R3 Durability on kill.** `setPage` runs through a per-book queue; E3 (kill 1 s after a turn)
  and the quit `flushAll` carry it. If a `beforeunload` sync patch loses its page, report to the
  main session; don't change F-023 unasked.
- **R4 `recent()` loads up to 12 files per scan** (spec problem 4); entries are cached, so only the
  first library view pays. The builder notes the time of E9's 13-book scan in the review.
- **R5 Recent and All-books cards of one book** share `libraryStore.covers` by path; each has its
  own blob URL (revoked on unmount). The cover queue ignores a repeated path.
- **R6 `recentBooks` validity runs `bookKey` (sync `realpath`) on at most 12 paths at start.**
  Negligible; an invalid entry resets the list to `[]` (release doc, accepted).
- **R7 Focus after "Remove from recent":** the removed button leaves the DOM; focus goes to the
  "Recent" heading (`tabIndex -1`), or the "Library" heading when the section is gone.
- Out of scope, kept out: per-book zoom, bookmarks, "last read" display, progress on "All books",
  "Relocate book...", the `direction` field (F-021).
