# Plan: F-050 Notebook, step 1 - every book's highlights and notes in one list

Date: 2026-12-21. Spec: `docs/features/F-050-notebook.md` (status `ready`). Release: v0.11 (there is no
`docs/releases/v0.11.md`; the release is described in `ROADMAP.md` and `docs/reviews/po-decisions-v0.11.md`).
Depends on F-000, F-007, F-010, F-011, F-012, F-016, F-023, F-027, F-029, F-030, F-031, F-040 (all built).

## Spec problems (for the product-owner; the plan goes ahead with the proposal shown)

1. **`NotebookBook` has no `pageCount`.** The page text rule needs "F-040's `applyPageOffset` with the saved
   `pageCount`" (`applyPageOffset(null, offset, pageCount)` returns null, so plain `Page n`, when
   `offset >= pageCount`), and the renderer builds the text (the row has no `pageText`). Proposal: add
   `pageCount: number` (the saved `book.pageCount`) to `NotebookBook`; AC-4's "only the fields listed" test
   uses the list with it. Please add the field to the spec's interface.
2. **Unreadable vs. empty, for a parsed file with no valid `book` and no valid item.** "No valid `book`" is
   unreadable, but "`highlights: []` or only invalid items" is neither listed nor unreadable. Proposal: a file
   that parses as a saved file at the app's version or newer and has no valid item is skipped silently
   (nothing to show or lose); unreadable = cannot be parsed, not a saved file, older `schemaVersion`, or has
   valid items but no valid `book`.
3. **`storage.peek` returns `null` for "damaged", "older version" and "file vanished" alike.** The reader can't
   tell them apart, and doesn't need to: a listed name whose `peek` is `null` counts as unreadable (a file
   that vanished between listing and reading is rare and counted once, accepted).
4. **A group whose rows were all cut by a cap** (20,000 rows or 5,000,000 characters) has no rows; it is
   left out of `books` (the cut is reported by `truncated`). Spec silent; proposal as stated.
5. **"Test hook makes `notebook:load` reject / delays it".** Plan: both switches live in the renderer's hook
   (like F-007's highlights delay in `app-highlights.ts`), wrapping the preload call; main gets no test
   hook. The refusal/argument checks (AC-4) are unit-tested on the handler, because the preload API
   cannot send an argument.
6. **The `Library` heading.** Tabs "in the heading's place" would remove `h2#library-heading`, which
   `recent-section.tsx` (`LIBRARY_HEADING_ID`, the focus target over a book) and
   `e2e/helpers/library.ts` (`libraryHeading`) rely on. Proposal: keep the `h2` as `sr-only` text
   `Library` beside the tabs, so focus and existing tests are unchanged.

No learner decision is needed.

## Summary

After F-050 the Library has a `Books | Notebook` tablist in the heading's place. `Notebook` calls one new
read-only IPC (`notebook:load`). Main lists `highlights\` (exact names only), `stat`s each file (2,000 newest;
over 16 MB is not parsed), reads each with `storage.peek` (the open book's loaded entry instead, so a new
highlight is there), builds capped rows, checks where each book's file is (`ok` / `missing` / `network`,
network paths never touched) and answers. The renderer shows groups and rows in a windowed list, with
loading, empty, failed, unreadable and too-many states. Nothing is ever written.

## Files

New (main)
- `src/main/notebook/notebook-rules.ts`: pure parts: `isHighlightsFileName`, `capRows`, `rowOfPart`, `compareBooks`,
  `titleOf`, constants. Unit tests next to it.
- `src/main/notebook/notebook.ts`: `createNotebook(deps)` returning `{ load() }`: the reader (one load at a time).
- `src/main/notebook/place.ts`: `checkPlaces(...)`: 8 at a time, 1 s cut-off, network rule.
- `src/main/notebook/index.ts`: `createAppNotebook(...)` wires real `fs`, `stat`, storages, `highlights`,
  `bookStates`, allow-list.
- `src/main/ipc/notebook-ipc.ts`: `registerNotebookIpc(win, notebook)` (sender check, no argument).

New (renderer)
- `src/renderer/src/features/notebook/`: `notebook-tabs.tsx` (the tablist), `notebook-view.tsx` (states, count
  line, windowed list), `notebook-list.tsx` (headers + rows), `notebook-rows.ts` (flatten result into header/row
  items, count text), `notebook-rows.test.ts`, `index.ts`, `test-hook.ts`.
- `src/renderer/src/stores/notebook-store.ts` (+ test): `{ status, result }`, `load()`, `clear()`, `retry`.
- `e2e/notebook.spec.ts` (AC-1..AC-6), `e2e/notebook-many.spec.ts` (AC-7, `@slow @serial`),
  `e2e/helpers/notebook.ts` (locators, file writers for many highlights).

Changed
- `src/shared/ipc.ts`: channel `notebook:load`, the interfaces (with `pageCount`, see Spec problem 1).
- `src/shared/e2e.ts`: `notebookState()`, `notebookRows()`, `setNotebookDelay(ms)`, `failNextNotebookLoad()`.
- `src/preload/index.ts`: `loadNotebook()` (a new block, as F-043 has).
- `src/main/index.ts`: create the notebook, `registerNotebookIpc` in the window's `closed` cleanup list.
- `src/main/highlights/highlights.ts` (+ `index.ts` type): new `snapshot(key)` (below). Read-only addition.
- `src/main/book-state/book-state.ts`: new `offsetOf(key)` (read-only addition, below).
- `src/main/library/library.ts`: expose `isKnownPath(path)` (scan or Recent; wraps `allowList.isAllowed`).
- `src/renderer/src/lib/panel-window.ts`: add `notebookWindow(...)` only; `visibleRange` untouched.
- `src/renderer/src/features/library/library-view.tsx`: tabs, `Rescan` hidden on Notebook, body switch.
- `src/renderer/src/features/open-book/test-hook.ts`: install the two new hook functions.

Main reuses pure renderer `lib/` modules by relative import (`highlight-groups`, `highlight-order`,
`highlight-color`, `book-title`; all pure, no DOM; type-only import of `pdf/types`). No `main` file imports
`renderer/` yet, and the e2e helpers already do; moving them to `shared/` would edit files Team A's F-048
also touches. If the builder finds the bundle or lint refuses it, move only the needed functions to
`src/shared/` and report it.

## Interfaces

```ts
// src/shared/ipc.ts  (IpcChannel.notebookLoad = 'notebook:load')
export interface NotebookLoadResult { books: NotebookBook[]; unreadable: number; filesLeftOut: number;
  truncated: { shown: number; total: number } | null }
export interface NotebookBook { key: string; path: string; fileName: string; title: string | null;
  place: 'ok' | 'missing' | 'network'; pageOffset: number; pageCount: number; rows: NotebookRow[] }
export interface NotebookRow { id: string; page: number; lastPage: number; kind: 'text' | 'area';
  text: string | null; color: HighlightColor; note: string | null; createdAt: string }
// Api (preload): loadNotebook(): Promise<NotebookLoadResult>

// src/main/notebook/notebook-rules.ts
export const MAX_FILES = 2_000, MAX_FILE_BYTES = 16 * 1024 * 1024, MAX_ROWS = 20_000,
  MAX_TEXT_CHARS = 600, MAX_TOTAL_CHARS = 5_000_000
export function isHighlightsFileName(name: string): string | null           // key or null: /^[0-9a-f]{32}\.json$/
export function cutText(text: string): string                               // collapse whitespace, 600 code points + '…'
export function rowsOfFile(highlights: Highlight[]): NotebookRow[]           // groupHighlights + sortHighlights(empty geometry) -> rows
export function newestCreatedAt(rows: readonly NotebookRow[]): string
export function compareBooks(a: BookSort, b: BookSort): number               // newest first, then file name, then key
export function capRows(books: NotebookBook[]): { books: NotebookBook[]; truncated: { shown: number; total: number } | null }

// src/main/notebook/place.ts
export function checkPlaces(paths: string[], deps: { exists(p: string): Promise<boolean>;
  isKnownPath(p: string): boolean; timeoutMs?: number; concurrency?: number }): Promise<Map<string, 'ok'|'missing'|'network'>>
// network: p.startsWith('\\\\') && !isKnownPath(p) -> 'network', exists never called.

// src/main/notebook/notebook.ts
export interface NotebookDeps {
  fs: { readdir(dir: string): Promise<string[]>; stat(path: string): Promise<{ size: number; mtimeMs: number }> }
  dir: string                                   // <storage>\highlights
  peek(name: string, version: number): Promise<StoredObject | null>      // highlights storage
  peekBook(name: string, version: number): Promise<StoredObject | null>  // books storage
  peekTitles(): Promise<StoredObject | null>                             // titles storage, 'titles'
  loaded: { snapshot(key: string): Promise<HighlightsFile | null>; offsetOf(key: string): Promise<number | null> }
  exists(path: string): Promise<boolean>; isKnownPath(path: string): boolean
  log: Pick<Log, 'info' | 'warn'>
}
export interface Notebook { load(): Promise<NotebookLoadResult> }   // concurrent calls share one promise

// Highlights (highlights.ts), added: the loaded entry as it is now, after its queue; null if not loaded.
snapshot(key: string): Promise<HighlightsFile | null>
// BookStates (book-state.ts), added: the loaded entry's saved offset (0 unless status 'ok'), null if not loaded.
offsetOf(key: string): Promise<number | null>

// src/renderer/src/lib/panel-window.ts
export const NOTEBOOK_HEADER_PX = 48
export function notebookWindow(scrollTop: number, viewportHeight: number, kinds: readonly ('header'|'row')[]): { start: number; end: number }
// heights 48 / 76; kinds is walked once per call over a prefix-sum built by notebookOffsets(kinds) so it is O(log n).
export function notebookOffsets(kinds: readonly ('header'|'row')[]): number[]
```

`rowOfPart`/`displayColor`/`displayNote` come from `highlight-color`; items are first filtered with `splitValid`
(F-007's checks; `groupHighlights` pairs by `shared/highlight-pairs`). Page text (renderer):
`rowLabel(page, applyPageOffset(null, pageOffset, pageCount), lastPage)` from `lib/highlight-order` and
`lib/page-labels` (F-040's own forms). Group title: `displayTitle(cachedTitle, fileName)` from `lib/book-title`,
applied in main so `NotebookBook.title` is already the sensible title or null (null = use `fileName` without `.pdf`).

## Steps

Each step leaves typecheck and unit tests passing.

1. **Shared types and channel.** `shared/ipc.ts` (channel, interfaces, Api), `shared/e2e.ts`, preload
   `loadNotebook`. Serves all ACs. Check: `npm run typecheck`.
2. **Pure rules.** `notebook-rules.ts` + tests: name rule, `cutText`, rows (pair as one row, area, colour/note
   narrowing, page order), `compareBooks`, `capRows`. Serves AC-1, AC-2, AC-3, AC-7. Check: unit tests.
3. **Places.** `place.ts` + test (network never touched, 20 never-answering checks within 4 s, 8 at a time).
   AC-3.
4. **Loaded-entry reads.** `Highlights.snapshot`, `BookStates.offsetOf` (read through each queue, no write,
   no `onLoaded`) + tests in the existing `highlights.test.ts` / `book-state.test.ts`. AC-5.
5. **The reader.** `notebook.ts`: list (exact names), `stat` each, newest 2,000 (`filesLeftOut`), over 16 MB
   unreadable without parsing, `peek` (or the loaded snapshot), apply rule from Spec problem 2, `splitValid`,
   titles via one `peek('titles')` + `displayTitle`, offset via `peekBook`/`offsetOf` (damaged or missing = 0),
   `checkPlaces`, order, `capRows`, one log line `[notebook] <b> books, <r> highlights, <u> unreadable`
   (counts only). One load at a time. Never calls `load`, `save`, `keepAside`, `discard`. AC-1..AC-4, AC-7.
6. **IPC and wiring.** `notebook-ipc.ts` (refuses a sender that is not the window's page and any argument,
   reading nothing), `createAppNotebook` in `index.ts`, `Library.isKnownPath`, cleanup. AC-4.
7. **Store and rows.** `notebook-store.ts` (idle/loading/ok/failed; `clear()` on leaving; a load that finishes
   after leaving is dropped, no error, no toast), `notebook-rows.ts` (items, count line `3 highlights in 2
   books`, `1 highlight`, `Showing 20,000 of 25,000 highlights.`, `Some books were left out.`,
   `1 book's` / `<n> books' highlights couldn't be read.`). AC-1, AC-4, AC-6, AC-7.
8. **Windowing.** `notebookWindow` / `notebookOffsets` in `panel-window.ts` + test (40 items at most mounted,
   last row reachable). AC-7.
9. **UI.** Tabs (`role="tablist"`, ArrowLeft/Right, `--focus-ring`, sticky), `Rescan` hidden on Notebook,
   sr-only `Library` h2 kept, count line, group header (title, count, `Missing` badge in F-012's look, or
   `Network drive`), row (colour dot, page text, two-line text or one line with note, `StickyNote` icon),
   states (empty text, 300 ms shimmer, failed + `Try again`), 720 px column. Over a book (`Ctrl+L`) it is the
   same `LibraryView`, so the switch is there. Test hook (`notebookState`, `notebookRows`, delay, fail-next).
   AC-1, AC-2, AC-3, AC-6.
10. **e2e.** Write the specs; run them with the unit suite.

## Tests

Unit (Vitest)
| Name | File | Asserts |
|---|---|---|
| `F050_AC1_booksNewestFirstRowsInPageOrder` | `src/main/notebook/notebook-rules.test.ts` | book order by newest `createdAt`, ties by file name then key; rows by page, top, `createdAt`, `id` |
| `F050_AC1_countLineAndGroupCounts` | `features/notebook/notebook-rows.test.ts` | `3 highlights in 2 books`, `1 highlight`, group counts, header/row items |
| `F050_AC2_rowMapping` | `notebook-rules.test.ts` | pair is one row with both pages; area has `text: null`; unknown colour is Sunny; non-string note is null; text cut to 600 with `…`, note whole |
| `F050_AC2_pageTextWithOffset` | `notebook-rows.test.ts` | `Page 2`, `Pages 2–3`, with offset 2: `1 · page 3`, `ii–1 · pages 2–3` |
| `F050_AC3_onlyExactFileNamesAreRead` | `notebook-rules.test.ts` | `.corrupt-…`, `.changed-…`, `.json.tmp`, `.bak`, wrong length, upper case are refused |
| `F050_AC3_networkPathNeverTouched` | `place.test.ts` | `\\nas\books\far.pdf` gives `network`, fake fs records no call; known path (scan/Recent) is checked |
| `F050_AC3_checksThatNeverAnswerGiveMissing` | `place.test.ts` | 20 never-answering checks: all `missing` within 4 s, at most 8 at once |
| `F050_AC3_relocatedBookListedOnceUnderNewPath` | `notebook.test.ts` | old key's file only as a `.changed-` name plus new key's file: one group, new path |
| `F050_AC4_readerNeverWritesAndCountsUnreadable` | `notebook.test.ts` | fake storage: `load`/`save`/`keepAside`/`discard` never called; bad JSON + `schemaVersion` 0 unreadable (2), 999 read; Spec problem 2 cases; empty and all-invalid not counted |
| `F050_AC4_bigFileNotParsedAndFileCap` | `notebook.test.ts` | 16 MB + 1 file never read or parsed (unreadable); 2,001 names: 2,000 newest read, `filesLeftOut` 1 |
| `F050_AC4_handlerRefusesArgumentAndOtherSender` | `notebook-ipc.test.ts` | any argument or foreign sender rejected, no read; answer has only the listed fields |
| `F050_AC5_loadedEntryBeatsTheFile` | `highlights.test.ts`, `book-state.test.ts` | `snapshot`/`offsetOf` show an item added/offset set a moment ago; not-loaded gives null; nothing written |
| `F050_AC7_caps` | `notebook-rules.test.ts` | 25,000 rows give 20,000 and `truncated {20000, 25000}`; 5,000,000 characters cut in display order; emptied groups dropped |
| `F050_AC7_notebookWindowMountsAFewItems` | `lib/panel-window.test.ts` | mixed 48/76 px items: at most 40 mounted, last item reachable, `visibleRange` unchanged |
| `F050_AC6_storeLeaveDropsLateAnswer` | `stores/notebook-store.test.ts` | leaving while loading: no error state, next visit loads anew; `clear()` empties rows |

e2e `e2e/notebook.spec.ts` (all themes/looks inside the AC-6 test)
| Name | Fixture | Asserts |
|---|---|---|
| `F050_AC1_notebookListsBooksNewestFirst` | `highlight-text.pdf`, `outline.pdf` | groups `outline` (1 highlight) then `highlight-text` (2), rows in page order, count line; `Books` shows the Library as before; with a book open and `Ctrl+L` the same switch and list |
| `F050_AC2_rowShowsColourPageTextNote` | `highlight-text.pdf`, `scanned.pdf` | Mint dot, `Page 2`, text, note line with icon; pair `Pages 2–3` one row; `Area highlight`; offset 2 forms; unknown colour is Sunny; non-string note shows none |
| `F050_AC3_missingNetworkAndKeptAsideFiles` | synthetic files | `old-book` with `Missing`; `\\nas\books\far.pdf` with `Network drive`; kept-aside names add nothing; relocated book listed once (uses `e2e/helpers/relocate.ts`) |
| `F050_AC4_lookingChangesNoFile` | synthetic files | damaged, v999, v0 and two good files: list holds 3 books, line `2 books' highlights couldn't be read.`; data folder byte-identical, nothing added (`snapshotSaved`, `storageListing`); no toast; opening the damaged book still runs F-007's handling |
| `F050_AC5_listIsFreshEveryTime` | `highlight-text.pdf` | add on page 3, `Ctrl+L` + `Notebook` within a second: there; delete, again: gone; backup with five, one deleted, restore: five again (`e2e/helpers/backup.ts`) |
| `F050_AC6_statesSwitchLookAndLogs` | `two-pages.pdf`, `highlight-text.pdf` | empty text; shimmer only after 300 ms; failure text + `Try again`; leave while loading; tablist keys, pinned switch, `Rescan` hidden; starts on `Books`; 640 x 480 in Light, Sepia, Dark and Japanese look: header on one line; log search finds no text, note, title or path |

e2e `e2e/notebook-many.spec.ts` (`@slow @serial`, one full run at a time)
| Name | Asserts |
|---|---|
| `F050_AC7_manyHighlightsWindowedAndCapped` | 3 x 5,000 highlights: first rows within 3 s, at most 40 elements mounted at any scroll, last row reachable, renderer memory within 100 MB of the Library's (`memory-rule.ts`), `rows` 0 after `Books`; 5 x 5,000: 20,000 rows and `Showing 20,000 of 25,000 highlights.` |

e2e specs to run for this feature: `e2e/notebook.spec.ts`, plus covering changed code `e2e/library.spec.ts`,
`e2e/recent.spec.ts`, `e2e/library-open.spec.ts`, `e2e/highlights-data.spec.ts`, `e2e/page-offset.spec.ts`,
`e2e/backup-restore.spec.ts`. `notebook-many.spec.ts` runs only with `BOOK_READER_FULL=1`, alone.

## Dependencies

None.

## Risks and unknowns

- **Size and speed (spike):** 25,000 rows x 600 characters is about 12 MB through IPC and one 20,000-item
  list; first rows within 3 s and 100 MB renderer memory must be measured before building the UI.
- **Reading cost in main:** `storage.peek` reads and parses each file; 2,000 files of kilobytes is fine, but
  five 5,000-highlight files parse in memory at once; read files one at a time (no parallel peeks) and drop
  each after its rows are built.
- **Main importing renderer `lib/`** (see Files): builder checks bundling and lint early in step 2.
- **`sortHighlights` with no geometry** orders by the stored rect's top edge; a rotated page may differ from
  the panel (accepted by the spec).
- **Cap order:** rows are counted in display order across books (books in order, rows in order); test it.
- **Library overlay focus:** over a book the first Recent card gets focus; the tab switch must not steal it
  (`recent-section.tsx` keys off `LIBRARY_HEADING_ID`, kept; Spec problem 6).
- **Highlight in flight:** `snapshot` waits for the book's queue; a stuck queue would stall the load; the
  1 s cut-off applies only to place checks, so give `snapshot` no extra timeout but test an add then load.

## Shared surfaces

- `window.__bookReaderTest`: two new members (`notebookState`, `notebookRows`) and two switches; existing
  tests don't enumerate it, nothing asserts its member list (checked: Grep for `Object.keys(...__bookReaderTest`).
- `features/library/library-view.tsx` (header, body switch, sr-only heading kept): asserted by
  `e2e/library.spec.ts` (`F011_*` tests, heading via `libraryHeading`), `e2e/recent.spec.ts`,
  `e2e/library-open.spec.ts`, `e2e/library-covers.spec.ts` (Rescan, cards), `e2e/look.spec.ts` (Japanese
  library). The Books tab must render exactly today's body.
- `src/shared/ipc.ts` and `src/preload/index.ts`: new block only.
- `src/main/highlights/highlights.ts`, `src/main/book-state/book-state.ts`: one read-only method each;
  `highlights.test.ts`, `book-state.test.ts` and the e2e specs above cover regressions.
- `lib/panel-window.ts`: one new function; `visibleRange` (used by F-010's panel, F-048) untouched;
  `panel-window.test.ts` keeps its tests.
- Start-up and `session.json`: unchanged (no saved file, no setting; the tab is not remembered).

## Backlog items tagged `→ F-050`

`docs/backlog.md` has no item tagged `→ F-050` (line 37 is `→ (unassigned)`, line 40 is `→ fast lane after
F-048 and F-050 merge`, a link in Team A's panel file). Nothing to handle or retag; both stay as they are.
