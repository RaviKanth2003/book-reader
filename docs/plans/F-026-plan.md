# Plan: F-026 Reopen the last book at the last page

Date: 2026-11-21 · Spec: `docs/features/F-026-reopen-last-book.md` (ready) · Branch:
`feature/F-026-reopen-last-book`

## Spec problems

> **Decided by the learner 2026-11-21:** use the suggested fix (the End/Home run checks the page
> End, then Home, actually reached). The spec's AC-1 is updated; row E3 is no longer held.

1. **AC-1 "after reaching page 120 by … `End`/`Home` routes" can't happen as written.**
   `DeepWork.pdf` has 190 pages: `End` goes to the last spread and `Home` to page 1, so neither
   reaches page 120. Suggested reading (for the learner to confirm): the `End`/`Home` run checks
   that the page those keys reach is the one reopened (`End` → the last page; then `Home` → page 1),
   using the same relaunch as the other runs. Until it is decided, the tester writes the `→` and
   go-to runs and holds the `End`/`Home` run (test row E3).

Nothing else conflicts with the built code. Two planned contract updates (not spec problems):
the renderer's `session` view changes from `{}` to `{ lastBook }` (release doc), so three
F-023 assertions that expect `{}` are updated (see Files); and the AC-4 toast uses the existing
`storage` toast tone (warning icon, `role="status"`), since F-001 has only `error` and `storage`.

## 1. Summary

`session.json` gains `lastBook` (main validates it whole; the renderer may write it only with a
path in F-001's book-access list; main adds the saved path to that list at startup). The renderer
saves `lastBook` when a book opens and 300 ms after the last page change, and flushes a pending
save from `beforeunload` (before main removes the `saved:*` handlers). On start, after
`getSaved('session')`, it calls `opener.reopen(lastBook)`: the F-001 open flow, then
`reopenTarget` decides the saved page or page 1 plus a toast. While the start flow is pending the
reading area shows only `--reading-bg`, then F-001's loading indicator, never the empty state.
The four F-001 polish items are done.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `src/shared/ipc.ts` | changed | `LastBook`; `SessionView = { lastBook: LastBook \| null }` |
| `src/main/saved/last-book.ts` | new | `isLastBook`, `lastBookField` (FieldSpec), `lastBookPathCheck` (the `checkValue` rule) |
| `src/main/saved/last-book.test.ts` | new | Unit tests U1–U3 |
| `src/main/saved/app-files.ts` | changed | `Session.lastBook`; session `fields` + `rendererFields: ['lastBook']` |
| `src/main/index.ts` | changed | After loading: allow a saved `lastBook.path`; pass `checkValue: lastBookPathCheck(bookAccess)` to `registerSavedIpc` |
| `src/main/ipc/saved-ipc.test.ts` | changed | U4; `F023_AC3_ipcViewsHideMainOnlyAndUnknownFields` now expects `{ lastBook: null }` for `session` |
| `src/main/book-files.ts` | changed | Polish (4): `checkBookPath` doc comment lists the rooted-without-drive rule |
| `src/renderer/src/lib/reopen-target.ts` (+ `.test.ts`) | new | `reopenTarget` (pure) |
| `src/renderer/src/lib/open-messages.ts` (+ test) | changed | `changedBookMessage(fileName)` |
| `src/renderer/src/stores/open-book-store.ts` | changed | `OpenBook.fingerprint`, `OpenBook.fileSize`; `setOpen(book, doc, page = 1)`; `starting` + `setStarting` |
| `src/renderer/src/stores/open-book-store.test.ts`, `src/renderer/src/app-events.test.ts` | changed | Existing `setOpen` literals gain `fingerprint`/`fileSize` (compile only; no assertion changes) |
| `src/renderer/src/features/open-book/book-opener.ts` | changed | `reopen`; captures `fileSize`; clears `starting` when the newest open ends; polish (2) |
| `src/renderer/src/features/open-book/book-opener.test.ts` | changed | U6–U10 |
| `src/renderer/src/features/reopen/last-book-saver.ts` (+ `.test.ts`) | new | Saves `lastBook` on open and 300 ms after page changes; `flush()` |
| `src/renderer/src/features/reopen/start-reopen.ts` (+ `.test.ts`) | new | The start flow: `getSaved('session')` → `reopen` or empty state |
| `src/renderer/src/features/reopen/index.ts` | new | Wires both to `window.bookReader`, the stores, `bookOpener`, `setTimeout`, `warn` |
| `src/renderer/src/main.tsx` | changed | Starts the saver, `beforeunload` → `saver.flush()`, then `startReopen` (module level, once) |
| `src/renderer/src/app.tsx` | changed | No empty state while `starting`; polish (3) focus |
| `src/renderer/src/features/open-book/empty-state.tsx` | changed | `focusOnMount?: boolean` prop |
| `e2e/reopen.spec.ts` | new | F-026's e2e (E1–E9) |
| `e2e/helpers/reopen.ts` | new | `killApp`, `readSession(userDataDir)`, `copyToTemp(src, name)`, `watchEmptyStateFromStart(window)` |
| `e2e/open-ui.spec.ts` | changed | Polish (1)–(3) (E10–E12) |
| `e2e/saved-files.spec.ts` | changed | Lines 39 and 49: `session` view is `{ lastBook: null }` |

## 3. Interfaces

```ts
// src/shared/ipc.ts
/** session.json → lastBook (release doc rules). `page` is a PDF page number (D16). */
export interface LastBook {
  path: string
  page: number
  pageCount: number
  fingerprint: string
  fileSize: number
}
export interface SessionView { lastBook: LastBook | null }

// src/main/saved/last-book.ts
/** A plain object with exactly the 5 keys; path: string, absolute as F-001 defines it (drive or
 *  UNC, so `\book.pdf` fails), ends in .pdf (any case), length ≤ 32,767; page, pageCount:
 *  integers with 1 ≤ page ≤ pageCount; fingerprint: string ≤ 256 chars ('' ok); fileSize:
 *  safe integer ≥ 0. Anything else → false. */
export function isLastBook(value: unknown): value is LastBook
export const lastBookField: FieldSpec<LastBook | null> // default null; valid: null or isLastBook
/** The saved-ipc `checkValue` rule: session.lastBook with a path not in `access` →
 *  'not-chosen'; every other file/field/value (and null) → null. */
export function lastBookPathCheck(
  access: Pick<BookAccess, 'isAllowed'>
): (file: SavedFileName, field: string, value: unknown) => string | null

// src/main/saved/app-files.ts
export interface Session { window: WindowState | null; lastBook: LastBook | null }

// src/renderer/src/lib/reopen-target.ts
export interface BookIdentity { pageCount: number; fingerprint: string; fileSize: number }
/** All three equal → { page: saved.page, changed: false }; any differs → { page: 1, changed: true }. */
export function reopenTarget(
  saved: BookIdentity & { page: number },
  opened: BookIdentity
): { page: number; changed: boolean }

// src/renderer/src/lib/open-messages.ts
/** `"<file name>" has changed since you last read it, so it opened at the first page.` */
export function changedBookMessage(fileName: string): string

// src/renderer/src/stores/open-book-store.ts
export interface OpenBook {
  readonly path: string; readonly fileName: string; readonly pageCount: number
  readonly currentPage: number
  /** PDF.js fingerprint and the file's byte length: with pageCount, the §8.1 fingerprint. */
  readonly fingerprint: string
  readonly fileSize: number
}
// in OpenBookState:
/** true from page load until the start flow found nothing to reopen or the newest open ended;
 *  while true (and no book), the reading area shows no empty state. */
starting: boolean
setStarting(starting: boolean): void
/** Opens at `page` (default 1); same rules as setCurrentPage (RangeError, nothing changes). */
setOpen(book: Omit<OpenBook, 'currentPage'>, document: PdfDocument, page?: number): void
export function createOpenBookStore(initial?: { starting?: boolean }): OpenBookStore // default false
export const openBookStore: OpenBookStore // created with { starting: true }

// src/renderer/src/features/open-book/book-opener.ts (BookOpener gains)
/** F-026: the open flow for saved.path (newest wins, F-001 AC-6). After loadDocument:
 *  reopenTarget(saved, { pageCount, fingerprint, fileSize }) → setOpen at its page; changed →
 *  toast changedBookMessage (tone 'storage'). fileSize = bytes.byteLength read before
 *  loadDocument. Failures: F-001's messages; the store is unchanged. */
reopen(saved: LastBook): Promise<OpenOutcome>

// src/renderer/src/features/reopen/last-book-saver.ts
export const SAVE_DELAY_MS = 300
export interface LastBookSaverDeps {
  books: OpenBookStore
  patchSession(changes: { lastBook: LastBook }): Promise<unknown>
  setTimer(callback: () => void, ms: number): () => void
  warn(message: string): void // error name only; never the path
}
export interface LastBookSaver {
  /** Sends a pending page save now (called from beforeunload). No pending save → nothing. */
  flush(): void
}
/** Subscribes to `books`. A new `document` (a book opened) → cancel any pending save, save now.
 *  Same document, new currentPage → (re)start a SAVE_DELAY_MS timer, then save. A rejected
 *  patch → one warn line. No book / failed open → nothing. */
export function startLastBookSaver(deps: LastBookSaverDeps): LastBookSaver

// src/renderer/src/features/reopen/start-reopen.ts
export interface StartReopenDeps {
  getSession(): Promise<SavedResult<SessionView>>
  opener: Pick<BookOpener, 'reopen'>
  books: OpenBookStore
  warn(message: string): void
}
/** getSession rejects → warn, setStarting(false), 'none'. lastBook null → setStarting(false),
 *  'none'. Else → opener.reopen(lastBook) (the opener clears `starting`). */
export function startReopen(deps: StartReopenDeps): Promise<OpenOutcome | 'none'>
```

Opener details (one private `run(path, saved?)` behind `open` and `reopen`):
- **`starting`:** `finish()` (newest request ended: opened or failed) also calls
  `setStarting(false)`. A superseded request doesn't; the newer one clears it.
- **Polish (2):** at the start of a request, cancel the timer; if the indicator is showing, set it
  to the new file name at once (no timer); else start the 300 ms timer. The `unchanged` branch
  still hides the indicator.
- App: `EmptyState` renders only when `doc === null && loading === null && !starting`.
- **Polish (3):** App keeps a ref set when the loading indicator replaced the empty state; the
  next `EmptyState` mount gets `focusOnMount` (focuses "Open a book"), then the ref is cleared.
  The first start doesn't focus (Space would click it).

## 4. Steps

1. **Shared type + main field.** `LastBook`/`SessionView`; `last-book.ts`; `app-files.ts`
   session field; update the three F-023 `{}` assertions. ACs: 5, 3. Check: typecheck, U1–U2,
   `saved-ipc.test.ts`.
2. **Main path rule.** `lastBookPathCheck` passed as `checkValue`; after `load()`, allow a non-null
   `lastBook.path` in `bookAccess` before the window is created. ACs: 1, 3, security. Check: U3, U4.
3. **Pure renderer logic.** `reopenTarget`, `changedBookMessage`. AC-4. Check: U5, U5b.
4. **Store.** `fingerprint`/`fileSize`, `setOpen(…, page)`, `starting`; fix existing literals.
   Check: typecheck, existing store tests.
5. **Opener.** `reopen`, `fileSize` capture, `fingerprint` from `doc.fingerprint`, `starting`,
   polish (2). ACs: 1–4. Check: U6–U10, existing `book-opener.test.ts`.
6. **App.** Empty state hidden while `starting`; `focusOnMount`. ACs: 2, 3; polish (3).
7. **Saver + start flow + wiring.** `last-book-saver.ts`, `start-reopen.ts`, `reopen/index.ts`,
   `main.tsx` (saver first, then `addEventListener('beforeunload', () => saver.flush())`, then
   `void startReopen(…)`). ACs: 1, 5. Check: U11–U15; then run E1b (close right after a page
   turn) **first** to settle risk R1.
8. **Polish (4) + e2e.** Doc comment; `open-ui.spec.ts` changes; `reopen.spec.ts`. Check: the
   commands in §5.

## 5. Tests

Fixtures: `test-fixtures/books/` (DeepWork 190 p., Buddha 65 p., java precisely 119 p.,
Build+Your+API 106 p.), `test-fixtures/generated/` (`one-page.pdf`, `corrupt.pdf`,
`not-a-pdf.pdf`, `password.pdf`). Copies go in a fresh `mkdtemp(os.tmpdir())` folder (the test
hook allows `.pdf` files under the temp folder). Relaunches use the same `userDataDir` and
`reload: false` (so the reopen runs once). Every e2e ends with `expectBlocked(app)`.

### Unit

| # | Test | File | Asserts |
|---|---|---|---|
| U1 | `F026_AC5_lastBookValidationRules` (table) | `src/main/saved/last-book.test.ts` | Valid object → true; false for: relative path, `\book.pdf`, no `.pdf`, path of 32,768 chars, page 0, page > pageCount, page 1.5, fingerprint of 257 chars, fileSize −1, a missing key, an extra key, an array, a string. `lastBookField.isValid(null)` true |
| U2 | `F026_AC5_invalidStoredLastBookLoadsAsNull` | same | `createAppSavedFiles` on fake storage `{ window: valid, lastBook: { …, page: 0 } }`: `lastBook` null, `window` kept, one warn line naming `lastBook`, not the path |
| U3 | `F026_lastBookPathMustBeChosen` | same | `lastBookPathCheck`: path not allowed → `'not-chosen'`; allowed (other letter case too) → null; `null` value, other field, `settings` → null |
| U4 | `F026_patchRejectsUnchosenLastBookPath` | `src/main/ipc/saved-ipc.test.ts` | `savedPatch(session, { lastBook })` with the check: not chosen → rejects, `session.get()` unchanged, `save` not called, one log line with `lastBook`, without the path; chosen → saved, view `{ lastBook }` |
| U5 | `F026_AC4_reopenTargetTable` | `src/renderer/src/lib/reopen-target.test.ts` | Equal → saved page, `changed: false`; fingerprint, pageCount or fileSize differs (each) → page 1, `changed: true` |
| U5b | `F026_AC4_changedBookMessageText` | `src/renderer/src/lib/open-messages.test.ts` | Exact text with the file name |
| U6 | `F026_AC1_reopenOpensAtSavedPage` | `src/renderer/src/features/open-book/book-opener.test.ts` | Same identity → `currentPage` = saved page, no toast; `fileSize` = byteLength even though the fake `loadDocument` detaches the bytes; `starting` false |
| U7 | `F026_AC4_reopenChangedFileOpensPageOneWithToast` | same | Different pageCount → page 1, one `storage` toast with `changedBookMessage` |
| U8 | `F026_AC3_reopenFailuresShowF001Messages` (table) | same | readBook `unreadable`, `not-pdf`; `PdfLoadError` `damaged`, `password` → one error toast = `openErrorMessage(kind, fileName)`; book null; `starting` false |
| U9 | `F026_AC2_startingStaysUntilReopenEnds` | same | During a slow reopen: `starting` true, `loading` null before 300 ms, `{ fileName }` after; superseded reopen doesn't clear `starting`; the newer open does |
| U10 | `F026_reopenSupersededShowsNoChangedToast` | same | `reopen(changed)` then `open(B)` resolving first → B open, no AC-4 toast, the reopen's document destroyed |
| U10b | `F026_polish2_secondOpenSwitchesIndicatorAtOnce` | same | Indicator showing A; `open(B)` → `loading` = B immediately, never null in between |
| U11 | `F026_AC1_savesOnOpenThenOnceAfterPageBurst` | `src/renderer/src/features/reopen/last-book-saver.test.ts` | Open → one patch now with page 1 (or the reopened page) and the book's identity; 3 page changes 100 ms apart → one patch 300 ms after the last, with the last page |
| U12 | `F026_AC1_flushSendsPendingSaveOnce` | same | Page change, `flush()` → patch now; the timer then sends nothing; `flush()` with nothing pending → no patch |
| U13 | `F026_saveFailureIsLogged` | same | Rejected patch → one warn line with the error name, no path; next change saves again |
| U14 | `F026_AC5_noLastBookShowsEmptyState` | `src/renderer/src/features/reopen/start-reopen.test.ts` | `lastBook` null → `reopen` not called, `starting` false, `'none'`; `getSession` rejects → same plus one warn |
| U15 | `F026_AC1_startReopensSavedBook` | same | `lastBook` set → `reopen` called once with it |

### e2e: `e2e/reopen.spec.ts` (owned by F-026)

| # | Test | Fixture | Asserts |
|---|---|---|---|
| E1 | `F026_AC1_reopenAfterKill_goTo` | DeepWork | Open, go-to box `120` + Enter, wait 1 s, `app.process().kill()`, relaunch: open book DeepWork, `currentPage` 120, the spread containing 120 shown (`expectShown`), native title "DeepWork — Book Reader" |
| E1b | `F026_AC1_closeRightAfterPageTurn` | DeepWork | At 120, press `→`, close at once (`close({ keepUserData: true })`), relaunch: the new page (122) |
| E2 | `F026_AC1_reopenAfterNormalClose_arrow` | DeepWork | Hook page 118, press `→` (→ 120), wait 1 s, normal close, relaunch: as E1 |
| E3 | `F026_AC1_reopenAfterEndHome` | DeepWork | **Held until Spec problem 1 is decided** |
| E4 | `F026_AC2_slowReopenNeverShowsEmptyState` | Buddha | Open, close; relaunch (`reload: false`), `setReadDelay(app, 1500)`, `watchEmptyStateFromStart` (`window.addInitScript` MutationObserver), `window.reload()`: loading indicator with the file name appears; the book opens at its page; "Pick a book to start reading" was never seen |
| E5 | `F026_AC3_missingFileShowsMessageKeepsLastBook` | Buddha copy | Open copy, close, delete copy, relaunch: empty state, one toast = F-001 "couldn't be read" text with the file name; `session.json` `lastBook` deep-equals the value before |
| E6 | `F026_AC4_replacedFileOpensFirstPageWithToast` | java precisely copy, one-page.pdf | Open copy, page 40, wait 1 s, close; overwrite copy with `one-page.pdf` bytes (same name); relaunch: open at page 1, toast = `changedBookMessage`; after 1 s, `session.json` `lastBook` = `{ page: 1, pageCount: 1, fileSize: <one-page size>, fingerprint: <new> }` |
| E7 | `F026_AC5_switchBooksReopensNewest` | java precisely, Build+Your+API | Open java, open Build, go-to 50, wait 1 s, close, relaunch: Build at 50 |
| E8 | `F026_AC5_noOrEmptyOrInvalidLastBookShowsEmptyState` (3 cases) | none | No `session.json`; `{ schemaVersion: 1, lastBook: null }`; `{ schemaVersion: 1, lastBook: { …, page: 0 } }` → empty state, no toast, no book |

### e2e: `e2e/open-ui.spec.ts` (F-001 polish)

| # | Test | Fixture | Asserts |
|---|---|---|---|
| E10 | `F001_ui_loadingDoesNotCoverHeading` (changed) | Buddha | Heading visible before the slow open starts; rest unchanged |
| E11 | `F026_polish2_secondOpenSwitchesIndicatorAtOnce` | Buddha, java precisely | Delay 1500; open A, indicator shows A; open B → indicator shows B; the heading never appeared after the first indicator |
| E12 | `F026_polish3_focusReturnsAfterFailedSlowOpen` | not-a-pdf.pdf | Delay 1000; `stubOpenDialog` → not-a-pdf; focus "Open a book", Enter; indicator shows; after the error toast the empty state is back and "Open a book" is focused |

### Commands

`npm run typecheck`, `npm run lint`, `npm test`, `npm run check-ac -- F-026`, and
`npm run test:e2e -- e2e/reopen.spec.ts e2e/open-ui.spec.ts e2e/open-book.spec.ts
e2e/open-errors.spec.ts e2e/open-second-launch.spec.ts e2e/saved-files.spec.ts
e2e/renderer-crash.spec.ts e2e/logs.spec.ts` (code they cover changes: opener, App, store,
session view, a reload now reopens the book, no paths in logs).

## 6. Dependencies

None.

## 7. Risks and unknowns

- **R1, final save on close.** `registerSavedIpc` removes the handlers on the window's `closed`;
  the `beforeunload` invoke must reach main first. Expected to work (it is sent before the page
  unloads, and `patch` changes memory synchronously, so `will-quit`'s `flush()` writes it). Check
  with E1b in step 7. If it fails, stop and report to the main session (options: a sync IPC from
  `beforeunload`, or removing the handlers later); don't change F-023's code unasked.
- **R2, e2e start-up timing (AC-2).** `setReadDelay` can only be set after launch, so E4 reloads
  the page after setting it. `window.addInitScript` must run before the app script; if it doesn't
  under Electron, poll the heading every 20 ms from the reload instead and report it.
- **R3, existing tests.** Three F-023 assertions change from `{}` to `{ lastBook: null }`, and
  `setOpen` literals gain two fields: contract updates, not weakened tests. A crash reload
  (F-023 AC-6) now reopens the book; `renderer-crash.spec.ts` should still pass.
- **R4, path length.** `lastBook.path` may be up to 32,767 chars, F-001 reads ≤ 4,096; a longer
  saved path just fails as "couldn't be read". No change.
- Out of scope, kept out: recent books, per-book direction/zoom (reopen is left to right, fit
  spread), "Relocate book…", first-launch command-line PDF.
