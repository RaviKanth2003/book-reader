# Plan: F-062 Book record

2026-12-25. Spec: `docs/features/F-062-book-record.md` (`ready`). No release doc for v0.12 exists;
the spec and `docs/design/margin/` are the sources.

## Spec problems (none needs the learner; product-owner confirms the defaults at Gate 2)

1. **AC-4 cached cover of a missing book** can't work with `library:get-cover` "as it is": it needs a
   fresh stat for the cover's stamp, so a missing file always answers null. Default: when the stat
   fails, `getCover` returns the key's saved cover (`covers.readLatest`). Same channel, same
   allow-list, reads only `covers\`. Classic never asks for a missing book, so it is unchanged.
2. **AC-1 "focus stays on the spine" vs AC-7 "rows are `inert`"** under 900 px (an inert spine can't
   hold focus). Default: under 900 px focus goes to the record's main button, so `Enter` twice still
   opens the book.
3. **AC-6 with the record open:** narrower rows could push the selected spine past line 2. Default:
   a collapsed row always shows at least up to the selected spine.

## 1. Summary

In Margin, one click on a spine selects it and opens a 360 px record (cover, title, page,
`Continue`, latest highlights, `Remove from recent` / `Relocate book…`); a double-click or a second
`Enter` opens the book. Main gets one read-only call for one book's highlights. Long rows get
`Show all <n>`. Classic and Japanese are unchanged. No saved data changes, no new packages.

## 2. Files

| File | Change |
|---|---|
| `src/shared/ipc.ts` | `IpcChannel.notebookBook: 'notebook:book'`, `BookNote`, `BookNotesResult`, `loadBookNotes` on the API |
| `src/preload/index.ts` | `loadBookNotes` |
| `src/main/library/library.ts` | keep the scan's keys; `bookKeyOfKnown`; `getCover` fallback for a missing file |
| `src/main/library/index.ts` | pass `networkKey` (the key without realpath) |
| `src/main/library/covers.ts` | `readLatest(key)` |
| `src/main/notebook/notebook.ts`, `index.ts`, `notebook-rules.ts` | `bookNotes(path)`; pure `latestNotes(rows)`; dep `keyOf` |
| `src/main/ipc/notebook-ipc.ts` | register `notebook:book` (sender and argument-count check) |
| `src/main/index.ts` | `keyOf: (p) => library.bookKeyOfKnown(p)` |
| `src/renderer/src/lib/book-record.ts` (new) | pure: record model, click rule, page texts |
| `src/renderer/src/lib/spine.ts` | pure `spinesInLines` |
| `src/renderer/src/stores/library-store.ts` | `selected`, `select`, `closeRecord`, `tab`, `setTab`, `showNotebook` |
| `features/library/cover-queue.ts` | `request(path)`: to the front, even if seen |
| `features/library/index.ts` | `requestCover(path)`; `enqueueTitle` leaves a requested path alone |
| `features/library/book-record.tsx` (new) | the record: cover, texts, buttons, highlights, Escape, Tab, double-click |
| `features/library/spine.tsx` | click selects; `aria-pressed`; remove and Relocate buttons gone |
| `features/library/shelves.tsx` | `Show all <n>` / `Show fewer`; no `onRemove` |
| `features/library/library-view.tsx` | read `tab` from the store; place the record. Nothing else |
| `src/renderer/src/styles.css` | one `F-062` block at the end |
| `e2e/margin-record.spec.ts` (new), `e2e/margin-library.spec.ts` | tests (tester) |

Not touched (F-061 / F-059): `library-screen.tsx`, the header, `library-button.tsx`,
`back-to-book-button.tsx`, `notebook-tabs.tsx`.

## 3. Interfaces

```ts
// shared/ipc.ts
export interface BookNote { color: HighlightColor; text: string | null; page: number; kind: 'text' | 'area' }
export type BookNotesResult =
  | { status: 'ok'; count: number; latest: BookNote[]; pageOffset: number }
  | { status: 'unavailable' }                       // "Highlights can't be shown."
loadBookNotes(path: string): Promise<BookNotesResult>   // rejects on a refusal

// main
Library.bookKeyOfKnown(path: string): string
  // scanned path: the scan's key; `\\` or `//` path: networkKey(path), no disk; else bookKey(path)
LibraryDeps.networkKey?(path: string): string
  // app: bookKeyFromNormalized(normalizeBookPath(path, noRealpath))
Covers.readLatest(key: string): Promise<Uint8Array | null>
Notebook.bookNotes(path: unknown): Promise<BookNotesResult>
NotebookDeps.keyOf(path: string): string
latestNotes(rows: NotebookRow[], max = 3): BookNote[]   // newest createdAt first, ties by id

// renderer
type Selection = { path: string; fromRecent: boolean }
LibraryState: selected: Selection | null; tab: 'books' | 'notebook'
  select(s: Selection): void; closeRecord(): void; setTab(t): void; showNotebook(): void
recordOf(selected, scan, recent): RecordBook | null
type RecordBook = { path; fileName; title: BookTitle; page?; pageCount?; inRecent: boolean;
  inFolder: boolean; missing: boolean }      // inFolder: in scan.books and rowOfBook() != null
spineClick(detail: number, isSelected: boolean): 'select' | 'open' | 'none'
  // detail 0 (keyboard): selected ? open : select;  1: select;  2+: none (the window handler opens)
positionTexts(page, pageCount, pageOffset): { line: string; button: string }
spinesInLines(widths: readonly number[], rowWidth: number, gap = 4, lines = 2): number
CoverQueue.request(path: string): void
requestCover(path: string): void
```

## 4. Rules the builder needs

**`bookNotes`** (order matters):
1. Not a string, or `!isKnownPath(path)`: one `[notebook] notebook:book refused: <reason>` warning,
   reject. Nothing read.
2. `key = keyOf(path)`. Never call `exists` or stat the book's own path.
3. Content: `loaded.snapshot(key)` first. Else `stat` `<dir>\<key>.json`: `ENOENT` gives count 0;
   another error or size over `MAX_FILE_BYTES` gives `unavailable`; `peek` null gives `unavailable`.
4. Same validation as `run()` (`highlights` array, `checkBookIdentity`, `splitValid`, `rowsOfFile`,
   so a cross-page pair counts once). Valid items with a bad `book`, or no array: `unavailable`.
5. `pageOffset` through the existing `offsetOf(key)`.
6. One log line with counts only: `[notebook] one book: N highlights` or `... unreadable`.
No `load`, `save`, `keepAside` or `discard`. Independent of `load()`'s shared run.

**Selection** (store): `setScan` and `setRecent` drop `selected` when its path (`isSameBookPath`) is in
neither `scan.books` nor `recent`; `fromRecent` turns false when it left Recent but stays in a folder.
`show`, `hide` and `showNotebook` clear `selected`; `show` and `hide` set `tab: 'books'`.
Ring and `aria-pressed` only on the spine of the same path **and** the same row kind.

**Clicks:** the record component keeps a `window` capture `click` listener while the Library is in
Margin: `detail === 1` or `0` forgets the pending book (a spine's own handler then sets it for
`detail === 1`); `detail === 2` with a pending book calls `openFromLibrary`, `preventDefault` and
`stopPropagation`, whatever the target. The pending book lives outside the record's own state (it
must be set by the first click, before the record mounts).

**Escape:** a `document` keydown listener (runs before the `window` ones) while the record is open:
skip if `defaultPrevented` or `modalStore.isModalOpenExcept('library')`; else `preventDefault`,
`closeRecord`, focus the selected spine.

**Narrow** (`matchMedia('(max-width: 899.98px)')`): record full width over the body below the sticky
header (measure the header's height), rows wrapper `inert`. The record is positioned outside the
scrolling content, so the rows' scroll place never moves. Wide: 360 px at the right, the rows wrapper
gets 360 px of room.

**Tab** (wide): record DOM order is main button, Notebook line, `Remove from recent`, `Close` (CSS
puts `Close` top right). Keydown handling: Tab on the selected spine goes to the main button;
Shift+Tab on the first record control goes back to the spine; Tab on `Close` goes to the next
focusable after the selected spine in the rows; Shift+Tab on that one goes to `Close`.

**Cover:** `madeCover(path)`, else `libraryGetCover(path)`; if null and the book isn't missing and has
no cover error, `requestCover`. Watch `madeCoversStore` for the path; then `dropMadeCover` and keep
the `blob:` URL (revoke it on change). Shimmer only while one can still come; missing: static
placeholder. Error: danger icon and `COVER_FAILURE_LABEL`, no image.
`requestCover` clears `titleOnly` for the path and marks it wanted (cleared in `dropQueue`);
`enqueueTitle` returns for a wanted path, so the item is never turned back into a title item.
`request` removes the path from `seen` and `waiting` and puts it first; only a running **cover** item
of that path is left as it is (a running title item is followed by the cover item).

**Page texts:** no position or `pageCount` 0: `Not started` / `Start reading`. Else
`applyPageOffset(null, pageOffset, pageCount)`: label differs from the number:
`Page <label> (<page> of <count>)` and `Continue on page <label>`; else `Page N of M` /
`Continue on page N`. Highlight rows use `rowLabel` with the same labels. Recent's page wins over
the scan's.

**Focus after `Remove from recent`:** record stays (folder book): main button. Record closes: the
next Recent spine, else the previous, else `LIBRARY_HEADING_ID`.

**Highlights:** fetch keyed on path and `scan`; ignore a stale answer (book switched). A rejection is
the same as `unavailable`. `All <count> highlights in the Notebook` only when `count > 3`, calls
`showNotebook()`. Square: `var(--highlight-<color>)` with `COLOR_LABELS` as its name.

**Missing book:** `Missing` badge, `Relocate book…` calls `relocateBook(recent)` with today's busy
state; no `Continue`.

**Ring (CSS):** an `outline` (2 px, ink) on the spine's wrapper when it holds
`[aria-pressed='true']`, offset far enough that the stitched focus ring shows inside it. No
`box-shadow` (F-058). Tokens only.

## 5. Steps

| # | Do | ACs | Check |
|---|---|---|---|
| 1 | Types, channel, preload; `bookKeyOfKnown`; `bookNotes`, `latestNotes`, IPC, wiring | 3, 5 | unit |
| 2 | `covers.readLatest`, `getCover` fallback; queue `request`, `requestCover` | 2, 4 | unit, typecheck |
| 3 | `lib/book-record.ts`, `spinesInLines`, store fields; `library-view.tsx` reads `tab` | 1, 6 | `notebook.spec.ts` green |
| 4 | `book-record.tsx` (model, cover, texts, highlights, buttons) placed in the view; spine selects, loses its two buttons | 1-4 | AC-2 to AC-4 |
| 5 | Double-click, Escape, Tab, narrow and inert, focus | 1, 7 | AC-1, AC-7 |
| 6 | `Show all` | 6 | AC-6 |
| 7 | CSS block, all themes by token; full checks and regression | all | typecheck, lint, test, e2e list |

## 6. Tests

E2E, new `e2e/margin-record.spec.ts` (Margin, Light):

| Test | Fixture | Asserts |
|---|---|---|
| `F062_AC1_selectThenOpen` | `outline.pdf`, `two-pages.pdf` | click: ring, `aria-pressed`, record 360 px, book not opened; other spine moves both; click on the selected keeps it; `dblclick` opens at the saved page, also at 640 x 480; `Enter` keeps focus, second `Enter` opens; `Escape`/`Close` return focus; over an open book (fullscreen on) `Escape` closes record, then library, then leaves fullscreen; record closed on the next show |
| `F062_AC2_recordShowsTheBook` | `DeepWork.pdf` (page 95), `one-page.pdf` | order and texts; 96 x 136 cover after its title was read; `coverStats().made` 0 before select, 1 after, one `img`; button opens at 95; `Not started` / `Start reading`; the opened book with `pageOffset` uses F-040's form |
| `F062_AC3_latestThreeHighlights` | `highlight-text.pdf` (5, one note, one area), `one-page.pdf` | three newest in order, `Area highlight`, pages; the line shows the Notebook; `No highlights yet.`; a damaged file: `Highlights can't be shown.` with the button still there, bytes unchanged |
| `F062_AC4_recentMissingUnreadable` | two copies of `two-pages.pdf`, `corrupt.pdf` | no remove button on spines; remove (record stays for a folder book, closes for another); deleted file whose cover was made in an earlier run: badge, cached cover, `Relocate book…` works; corrupt: danger reason, no cover, main button toasts today's message |
| `F062_AC6_showAll` | 40 copies of `one-page.pdf`, width 900 | two lines, `Show all 40`, every spine, `Show fewer`, focus stays; a short row has no button |
| `F062_AC7_narrowAndKeyboard` | `outline.pdf` + one more | 640 x 480: full width, `Close` in view, rows `inert`, `Tab` only header and record, scroll place kept; 1280: spine, main button, ..., `Close`, next spine; visible focus rings |

Unit (AC-5):

| Test | File | Asserts |
|---|---|---|
| `F062_AC5_answersLatestThreeAndOffset` | `main/notebook/book-notes.test.ts` | count (pair once), three newest, text cut, `pageOffset`; loaded entry wins; log line has no title, path or text |
| `F062_AC5_refusesBadPathWithoutReading` | same | non-string and unknown path reject; no stat, peek or snapshot |
| `F062_AC5_damagedFileUntouched` | same (real temp dir and storage) | `unavailable`; bytes and folder listing unchanged; a missing file is count 0 |
| `F062_AC5_otherSenderRefused` | `main/ipc/notebook-ipc.test.ts` | another sender and extra arguments reject; `bookNotes` not called |
| `F062_AC5_networkBookNeverTouched` | `main/library/library.test.ts` | a share path's key needs no `bookKey`/realpath; a scanned path gives the scan's key |

**Existing tests the tester moves** (`e2e/margin-library.spec.ts`): `F060_AC3` removes through the
record; `F060_AC4` clicks become double-clicks and `Enter` becomes `Enter` twice (regression case:
"a double-click opens the book"); `F060_AC5` reaches `Relocate book…`, `Remove from recent` and the
damaged message through the record. Classic tests stay unedited.

**Specs to run:** `margin-record`, `margin-library`, `margin-look`, `notebook`, `library`,
`library-covers`, `library-open`, `recent`, `relocate`, `fullscreen`, plus the regression suite.
Add `F062_AC1_selectThenOpen` as the regression case. Known timing faults elsewhere:
`F030_AC2_refusesOtherBookAndCancel`, `F039_AC6_relocateAndRestore`.

## 7. Dependencies

None.

## 8. Risks and unknowns

- Double-click relies on Chromium keeping the click count when the element under the pointer
  changes. Playwright's `dblclick` sends the count itself; the reviewer tries it once by hand
  in the click-through.
- The queue change is where a cover could silently never appear (title item first, then request);
  AC-2 covers it.

## 9. Shared surfaces

| Surface | Change | Tests that assert it |
|---|---|---|
| Margin spine click and its two buttons | select; buttons move to the record | `margin-library.spec.ts`: `F060_AC3`, `AC4`, `AC5` (above) |
| `Books / Notebook` state into the store | same behaviour; F-061 builds on it | `notebook.spec.ts`, `notebook-many.spec.ts` |
| Cover queue (`request`) | new method; `enqueue` unchanged | `cover-queue.test.ts`, `library-covers.spec.ts` |
| `getCover` for a missing file | cached cover, not null | `library.test.ts` (get-cover cases) |
| Input map | `Escape` closes the record first; `Enter`/double-click on a spine | `fullscreen.spec.ts` Escape order |
| Test hook, e2e helpers, start-up, session | None | |

Backlog: no item is tagged `→ F-062`. The two QA lines from F-060 about the cross over a Recent
spine and the wide `Relocate book…` button are gone with this feature (QA can close them).

## Accepted gaps

- Holding `Enter` on a spine selects and then opens: the book opens, one `Ctrl+L` returns.
- Clicking through several spines quickly makes a cover for each: a little extra work.
- A cached cover that can't be decoded stays a placeholder in the record until a rescan.
- `Show fewer` or a resize hides the selected spine: the record stays, `Escape` leaves focus on the page.
- Tab from the last control of the rows enters the record and `Close` returns into the rows: `Shift+Tab` reaches the header.
- A file replaced under the same name while its record is open: old cover until a rescan.
- Sepia, Dark and the title over three lines are not tested: a looks fault, seen in the click-through.
- Over 3 highlights with equal times: which three show is by id, not by page.
- The loading shimmers (cover, highlights) are not asserted while they show: a blank spot for a moment.
- The record after a restart is not tested (it is store state only): a record open at start, one Escape closes it.
- The full title on hover in the record is not tested: a long title stays cut.
- `Continue` on the book that is already open is not tested apart (same call as a spine today): one `Ctrl+L` returns.
- A highlights answer that arrives after another book was selected is only tested by switching books in order: wrong rows until the next click.
- The busy state of `Relocate book…` in the record is not tested: a second click opens a second dialog.

## Gaps for the QA team

- `Rescan` with a record open (stays if listed, else closes): the record may linger or close.
- Read-only storage with `Remove from recent`: the book stays listed, as today.
- A book open in this session: the record may show the page from the last scan.
- `Remove from recent` focus on the previous spine when the last one is removed: focus lands on the page.
- The app's own `networkKey` wiring (`src/main/library/index.ts`) is not tested, only the choice of it: a share could be contacted by looking at its record (a wait, nothing written).
