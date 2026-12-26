# Plan: F-051 Notebook, step 2: filter box and open the book at a highlight

2026-12-26, planner (Team C). Branch: F-057, F-063, F-064, F-070 and batch-20 are in.

## Spec problems (for the product-owner; the plan follows the proposal)

1. **AC-5, `password.pdf` (needs a decision).** The AC says "F-001's password flow runs and, after
   the right password, the highlight is shown". There is no password flow: F-001 has it out of scope
   and the app answers `"password.pdf" is password-protected. Password-protected PDFs aren't
   supported yet.` **Proposal:** the row does what a Library card does: that message, no book
   opens, the Notebook stays. No password support is added.
2. **Box above or under the count line.** AC-7 and F-064's CSS note: under the count line. The
   drawing `DetailNotebook`: above it. Plan: the AC.
3. **Counts while filtering.** The drawing has `7 of 23 highlights, in 3 books` and, per group,
   `5 of 14 highlights`. AC-1 pins the line to `2 of 3 highlights`; the groups are not named.
   Plan: line as AC-1; group headers as the drawing (`X of Y highlights`) while a filter is applied.
4. **Where the target lives.** The spec puts it in `book-opener.ts`. Plan: a small
   `features/notebook/open-row.ts`, so the opener only gains a counter. No behaviour differs.

**"Check again before the build", done against this branch:** (1) `notebook-view.tsx`: Margin draws
`MarginList` (spacers, measured heights; estimates 53 / 44 / 59 px in `lib/panel-window.ts`), rows
are `[data-testid=notebook-row][data-notebook-line]`. (2) `app-events.ts`: `Ctrl+F` returns early
with no book or the Library shown; the Library's `Escape` skips `defaultPrevented` events. (3)
`show()`/`hide()` reset `tab`: filter and opened row go in `notebook-store`. (4)
`createAllowList(extraPaths)`; its `isAllowed` also serves read, covers, titles, shelves,
`bookNotes` and the Notebook's network test. (5) `book-record.tsx` still calls `showNotebook()`:
unchanged.

## 1. Summary

In Margin, the Notebook gets a filter box over highlight text, notes and titles. Every row is a
button that opens its book at that highlight (selected, Back to the saved page). Main lets
`library:open`, and only it, also accept the paths of the latest `notebook:load` answer. Filter and
opened row are kept in memory. Classic and Japanese are unchanged. No new channel, saved data or token.

## 2. Files

| File | Change |
|---|---|
| `src/main/notebook/openable.ts` (new, pure) | Which answer paths may go on the list |
| `src/main/notebook/notebook.ts`, `index.ts` | Offer those paths after each load |
| `src/main/library/allow-list.ts`, `library.ts` | The Notebook's part, used by `open` only |
| `src/main/index.ts` | Wire `offerPaths` to `library.setNotebookPaths` |
| `src/renderer/src/lib/notebook-filter.ts` (new, pure) | Folding and filtering |
| `src/renderer/src/lib/notebook-messages.ts` (new, pure) | The three toasts, the no-match line |
| `stores/notebook-store.ts` | `filter`, `applied`, `lastOpenedRowId` |
| `features/notebook/open-row.ts` (new), `app-open-row.ts` (new) | Open a row (injected deps), app wiring |
| `features/notebook/notebook-view.tsx`, `notebook-rows.ts`, `index.ts`, `test-hook.ts` | Box, row buttons, no-match, arrows, scroll back |
| `features/open-book/book-opener.ts`, `test-hook.ts`; `shared/e2e.ts`; `main.tsx` | `openCount()`, hook, wiring |
| `app-events.ts` (own lines) | `Ctrl+F` on the Notebook |
| `features/library/library-view.tsx` | Margin Notebook header: only `Back to <title>` (backlog 2026-12-26, "before F-051 or in it") |
| `styles.css` (one block at the end) | Box, button rows, no-match |

Not touched (F-065's): `features/book-spread`, `features/highlights`, `features/rail/rail.tsx`,
`settings-store.ts`, `ipc.ts` settings, `src/main/saved`. They are only imported from.

## 3. Interfaces

```ts
// main/notebook/openable.ts
/** Exact strings: isAbsoluteBookPath, length <= MAX_LAST_BOOK_PATH_LENGTH, no NUL, /\.pdf$/i, not /^[\\/]{2}/. */
export function openablePaths(books: readonly { path: string }[]): string[]
// NotebookDeps / createAppNotebook: offerPaths?(paths: string[]): void   (optional: missing = nothing allowed)
// LibraryAllowList
replaceNotebook(paths: readonly string[]): void   // replaces the whole part
mayOpen(path: unknown): path is string            // isAllowed(path) || notebook part has it
// Library
setNotebookPaths(paths: readonly string[]): void
```
`isAllowed` and `isKnownPath` do **not** change: the Notebook's paths reach `library:open` only, so
they never cause a network touch, a read of one book's notes or a shelf change. Paths are taken
from the capped answer, after `capRows`. A load that rejects leaves the list as it was.

```ts
// lib/notebook-filter.ts
export function foldText(s: string): string
//   NFKC, lower case, soft hyphens removed, \s+ -> ' ', and 'ς' -> 'σ' (whole-string, native calls)
export interface FilteredNotebook { books: NotebookBook[]; shown: number; total: number; active: boolean }
export function filterNotebook(books: NotebookBook[], query: string): FilteredNotebook
//   needle = foldText(first 200 code points).trim(); '' -> everything, active false
//   title = book.title ?? file name without .pdf; a title or file-name hit keeps all the book's rows
```
F-014's rules, but not `normalizeText` itself: it builds a per-character map and would miss AC-7's
300 ms on 15,000 rows. Folded row text and note are cached in a `WeakMap` keyed by the row.

```ts
// stores/notebook-store.ts  (clear() keeps these three)
filter: string            // what the box holds
applied: string           // what filters the list
lastOpenedRowId: string | null   // the item key `r:<book>:<row>`
setFilter(text: string): void    // box only; '' also sets applied ''
applyFilter(): void
setLastOpened(key: string): void

// lib/notebook-messages.ts
export function cantOpenMessage(fileName: string, path: string): string   // AC-5 missing form, folder from path
export function networkRowMessage(fileName: string): string
export const HIGHLIGHT_GONE = "That highlight isn't in this book any more."

// features/notebook/open-row.ts
export interface RowTarget { path: string; fileName: string; place: 'ok'|'missing'|'network'; highlightId: string }
export function createRowOpener(deps: {
  openBookPath(): string | null
  allow(path: string): Promise<boolean>          // window.bookReader.libraryOpen
  open(path: string): Promise<OpenOutcome>       // bookOpener.open
  highlightsReady(path: string): Promise<boolean>// resolves when not 'loading'; true when the id can be looked up for path
  has(id: string): boolean                       // rowsOf(...).byId.has
  jump(id: string): void                         // highlightJumper.jump
  hideLibrary(): void
  toast(message: string): void
}): { openRow(target: RowTarget): Promise<void> }

// BookOpener
openCount(): number        // opens that got past the "already open" check
// BookReaderTestHook: bookOpenCount(): number; notebookState() gains filter: string
// app-events AppEventsDeps
notebookFilter?: { focus(): boolean }   // true: the Margin Notebook took Ctrl+F
```

`openRow` order: take a new token, then
1. the row's book is the open one (`isSameBookPath`): wait for highlights; found -> `jump`
   (hides the Library); not found -> `hideLibrary` + `HIGHLIGHT_GONE`.
2. else `place` `missing` / `network`: that toast, nothing else.
3. else `allow(path)`; refused or rejected -> `cantOpenMessage` (no rescan).
4. `open(path)`; anything but `opened`/`unchanged` -> drop (F-001 already spoke).
5. wait for highlights; found -> `jump`, else `HIGHLIGHT_GONE`.

After **every** await: stop if the token is stale or (after step 4) the open book is another one.
A `changed` book has no matching highlight, so it gets the toast without a special case.

## 4. Steps

1. **Main allow part** (AC-5, AC-6): `openable.ts`, allow-list, `library.open` uses `mayOpen`,
   `offerPaths` wired. Check: unit tests, typecheck.
2. **Filter logic** (AC-1, AC-7): `notebook-filter.ts`, messages, store fields.
   `notebookItems(result)` takes the filtered books; the hook's `notebookRows()` uses `applied`.
3. **Box** (AC-1, AC-2, AC-7), Margin only:
   - Order: count line (`aria-live="polite"`), box, list; the box keeps one stable place so it is
     not remounted when the load ends. Shown while loading and when there are books; not for the
     failed or empty states.
   - `type="text"`, `data-testid="notebook-filter"`, name and placeholder `Filter highlights and
     notes`, `dir="auto"`; 36 px, `--control-border`, 4 px radius, lucide `Search`; X named
     `Clear filter` when not empty.
   - 150 ms timer after typing; on mount apply at once; clearing applies at once.
   - No match: the line (with the typed text) and a `Clear` button instead of the list.
   - `Escape` with text: `preventDefault`, clear. Empty: let it bubble (the app's Library step).
     `ArrowDown`: first row (scroll to the list's top first, so it is mounted).
   - `Ctrl+F`: in `app-events`, after the modal test and before the "no book / Library shown"
     returns. `focus()` returns false unless Margin, Library shown, tab `notebook`, box present;
     else focus and select.
4. **Rows as buttons** (AC-3, AC-4, AC-5): Margin `MarginRow` is a `<button type="button">` with
   the same test id and data attributes, the AC-7 `aria-label`, pointer cursor, the existing soft
   hover fill and focus ring; button styles reset so heights stay 44 / 59 px. `ArrowUp`/`Down`
   move to the previous/next row item (skip headers, `preventDefault`). Click: `setLastOpened`,
   `rowOpener.openRow`. Then `openCount` and hooks.
   `highlightsReady`: subscribe to the highlights store until `status !== 'loading'`; true when
   the open book is still `path`.
5. **Coming back** (AC-4): once per mount, when the list is `ok` and `lastOpenedRowId` is among the
   items, set the scroll area to that item's estimated top, then `scrollIntoView({block:'nearest'})`
   the mounted row. Not there: do nothing.
6. **Header** (backlog): in Margin with `notebook`, no `Add folder` and no `Open a file`. `Ctrl+O`
   works as before.
7. **Look and pictures** (AC-7): CSS block; then, after the last code change, app pictures (filter,
   no matches, an opened row; Light/Sepia/Dark for the first) in a temp folder of the builder's,
   compared with `DetailNotebook.dc.html` and F-064's screen; the folder is named in the summary.
   Then typecheck, lint, unit tests, the specs below, regression.

## 5. Tests

E2e, new file `e2e/margin-notebook-filter.spec.ts` (Margin, Light; saved files written before
launch; logs searched never contain the filter or highlight text):

| Test | Asserts |
|---|---|
| `F051_AC1_filterOverTextNotesTitles` | `MARIA` -> 2 rows, `2 of 3 highlights`; S4-only word; `pdf` -> none; `outline` -> that book only; 3 spaces; unchanged before 150 ms. `highlight-text.pdf`, `outline.pdf` |
| `F051_AC2_noMatchClearingAndKeys` | Message, `Clear`, X, `Escape` (full box, empty with and without book), `Ctrl+F` on Notebook (also over a book, `searchState()` unchanged) and Books, `h j b 1` only type |
| `F051_AC3_rowOpensBookAtHighlight` | Click and Enter: page 4, selected (`N`), history `[1]`, Back returns; S1 on saved page 2: no Back. **Regression case** |
| `F051_AC4_openBookAndComingBack` | Same book: `bookOpenCount()` unchanged; other book replaced; rail `Notebook` keeps filter, row in view; `Ctrl+L` -> books; empty after restart. plus `two-pages.pdf` |
| `F051_AC5_booksThatCannotFollow` | Missing toast; changed file; S4 removed on disk; network toast; `password.pdf` message and Notebook stays (spec problem 1) |
| `F051_AC6_onlyHandedOutPaths` | Page-side `libraryOpen`: listed accepted; other case, `..`, earlier answer, `win.ini`, before any load refused; a relative/non-pdf/share row toasts |
| `F051_AC7_lookKeyboardAndSpeed` | Box geometry and name, Tab (rail, header `Back to`, box, X, rows) and arrows across groups, row name, 15,000 rows filtered within 300 ms after the wait (in-page), no text in logs |

Unit:

| Test | File | Asserts |
|---|---|---|
| `F051_AC1_filterTable` | `lib/notebook-filter.test.ts` | text, note, title, file name without `.pdf`, empty/whitespace, NFKC, soft hyphen, spaces, 200-char cut, counts |
| `F051_AC7_fifteenThousandRowsFast` | same | 15,000 rows of 200 chars, first filter under a generous bound |
| `F051_AC6_openablePathsOnly` | `main/notebook/openable.test.ts` | relative, too long, NUL, not `.pdf`, `\\`, `//`, `\/` out; drive `.PDF` in |
| `F051_AC6_latestAnswerForOpenOnly` | `main/library/notebook-allow.test.ts` | latest load only, exact string, empty at start; `open` accepts, `read` and `isKnownPath` do not; a real `createNotebook` load offers only the answer's openable paths |
| `F051_AC3_secondRowClickWins` | `features/notebook/open-row.test.ts` | two quick calls: one jump, the second's; another book opened first: no jump, no toast |

**Merged tests the tester updates** (only these): `e2e/margin-screens.spec.ts` `F064_AC1` ("no
textbox"; `Open a file` visible on the Notebook) and `F064_AC2` ("no buttons");
`e2e/margin-rail.spec.ts` `F061_AC5` (it clicks `Open a file` on the Notebook: use `Ctrl+O`).

**Specs to run:** `margin-notebook-filter`, `margin-screens`, `margin-rail`, `margin-record`,
`notebook`, `notebook-many`, `library-open`, `search`, plus the regression suite. Never the full suite.

## 6. Dependencies

None.

## 7. Risks

- **Timing of the jump.** Highlights usually load after `BookView` has published its spreads. If
  not, the worst is an extra history entry whose Back button stays hidden while its page is shown.
- **Jumper needs the row id main sent.** Both folds use `groupHighlights`, so the id is the same
  (a cross-page pair: its first part). AC-3 and AC-5 cover it.
- **Windowed list and focus.** Arrow moves rely on the neighbour being mounted (the window has
  spare items). AC-7 checks across groups.
- **300 ms:** `foldText` is native string calls only; the unit and e2e tests measure it.
- **Security review (top tier):** `openable.ts`, `mayOpen` only in `open`.
- **Team B (F-065):** `app-events.ts` own lines, `styles.css` block at the end; whoever merges
  second takes `main` first.

## 8. Shared surfaces

| Surface | Change | Existing tests |
|---|---|---|
| Test hook | `bookOpenCount()`, `notebookState().filter` | None assert the whole object shape |
| `library:open` allow rule | also the Notebook's paths | `library` unit and `library-open` e2e: unchanged behaviour before a load |
| `notebookItems` | gets filtered books; header count `X of Y` only while filtering | `notebook-rows.test.ts` |
| Margin Notebook rows / box / header | buttons, textbox, two header buttons gone | `F064_AC1`, `F064_AC2`, `F061_AC5` |
| `Ctrl+F` | taken by the Margin Notebook | `library-open` (line 113, Books screen), `search.spec` "no book": unchanged |
| `e2e/helpers/notebook.ts` | the tester may add filter helpers | adds only |

Backlog: nothing is tagged `→ F-051`. The header item of 2026-12-26 is done here (step 6); the
Recent share-path item stays in the fast lane.

## 9. Accepted gaps

- Filter text only beyond a highlight's first 600 characters: no match (spec).
- A highlights file naming an existing non-`.pdf` file: the toast says it isn't at the folder.
- The highlights load fails after a row opened the book: the toast says the highlight isn't there; reopen.
- The reader goes back to the Library while the highlights load: the jump closes it once.
- The empty or failed Notebook has no box, so `Ctrl+F` does nothing there.
- A row focused and then scrolled far away by the mouse loses the focus.
- A file that returns after the list loaded still answers "Missing" until the Notebook is shown again.
- A `notebook:load` that fails leaves the old openable paths: they were main's own, so nothing new opens.
- The path cap on 600-character rows or the 20,000 cap changing which paths are offered: a row not listed can't be clicked.
- Double click or Enter held on a row: the book opens once more or the second jump wins.
- A filter of emoji past 200 characters cut mid-character: that filter finds nothing.

## Gaps for the QA team

- Sepia and Dark of the box, hover and focus ring (only pictures, no test).
- A row click while the list of the open book's highlights is still loading (slow-load hook).
- A cross-page and an area highlight opened from a row.
- A filter typed while the list still loads; a right-to-left filter text.
