# Plan: F-048 Highlights panel by chapter and colour

2026-12-25. Spec: `docs/features/F-048-highlights-by-chapter-and-colour.md` (ready). v0.11 has no
release doc in `docs/releases/`; the release text is `ROADMAP.md` "v0.11 Study".
Backlog: no item is tagged `→ F-048`, so nothing to handle or retag.

## Spec problems (none blocks the work; no learner decision needed)

1. AC-6 puts five colour buttons between Close and the list in the Tab order. The built test
   `F010_AC6_tabOverFirstRowsAndEscapeReturnsFocus` expects the first Tab from Close to reach row 1,
   so it must change (section 8). This follows the spec; it is not a weakening.
2. Header text is `<title> · <n>` ("The rules") and "title left, count right" (UI). Plan reading:
   the header's `textContent` is exactly `Preface · 1`; the `· 1` part sits in its own right-aligned span.
3. AC-4 "focus on row E and `1` pressed": digits act on the *selected* highlight, so the test gets
   there by clicking row E (selects and focuses it).

## 1. Summary

The highlights panel shows one header (title, count) above each chapter's rows, using F-038's chapter
rule. Five colour buttons filter the list, the title reads `Highlights (m of n)` while filtered, and a
`J / K` hint line sits under the buttons. Renderer only: no IPC, saved data, key, token or dependency.

```
highlights ─► usePanelRows (all, sorted) ─► filterRows(pressed) ─► groupRows(chapters) ─► highlightsWindow ─► DOM
                                              colour-filter store     contentsStore (F-013) + chapterList (F-038)
```

## 2. Files

All under `src/renderer/src/` unless said.

| File | Change |
|---|---|
| `lib/highlight-order.ts` (+ test) | `filterRows`, `groupRows`, `PanelItem` |
| `lib/panel-window.ts` (+ test) | new `HIGHLIGHT_HEADER_PX`, `highlightsOffsets`, `highlightsWindow`. `visibleRange` unchanged |
| `stores/colour-filter-store.ts` (new) | pressed colours; cleared when the open document changes |
| `features/highlights-panel/colour-filter-row.tsx` (new) | five buttons and the keys line |
| `features/highlights-panel/highlights-panel.tsx` | title, colour row, chapters, items, no-match state, focus |
| `features/highlights-panel/panel-rows.tsx` | renders headers and rows at item offsets |
| `features/highlights-panel/use-panel-rows.ts` | add `usePanelChapters(doc)` |
| `features/highlights-panel/use-row-focus.ts` | **optional** `topOf(index)`; default `index * rowHeight` (bookmarks and contents panels also use this hook) |
| `features/highlights-panel/index.ts` | the app's filter store; publish headers for the test hook |
| `features/open-book/test-hook.ts`, `main.tsx`, `src/shared/e2e.ts` | `panelHeaders()` |
| `e2e/highlights-chapters.spec.ts` (new), `e2e/helpers/highlights-panel.ts`, `e2e/highlights-panel.spec.ts` | tester |
| `e2e/regression.json` | one F-048 case (through `regression:add`) |

## 3. Interfaces

```ts
// lib/highlight-order.ts
export function filterRows<T extends { color: HighlightColor }>(
  rows: readonly T[], colours: ReadonlySet<HighlightColor>): T[]            // empty set = all
export type PanelItem =
  | { kind: 'header'; title: string; count: number }
  | { kind: 'row'; row: PanelRowData }
export function groupRows(rows: readonly PanelRowData[], chapters: readonly Chapter[]): PanelItem[]
// chapterAt(chapters, row.page) (row.page = first part's page). A new header whenever the Chapter
// *object* changes (two chapters may share a title); null chapter or [] = no header. count = rows under it.

// lib/panel-window.ts
export const HIGHLIGHT_HEADER_PX = 32
export function highlightsOffsets(kinds: readonly ('header' | 'row')[]): { tops: number[]; height: number }
export function highlightsWindow(scrollTop: number, viewportHeight: number,
  kinds: readonly ('header' | 'row')[]): { start: number; end: number }      // end exclusive, OVERSCAN_ROWS
// scrollTop is clamped to [0, height - viewportHeight]: after a filter shrinks the list the stored
// scrollTop is stale for one render and must not give an empty window.

// stores/colour-filter-store.ts
export interface ColourFilterState {
  pressed: ReadonlySet<HighlightColor>
  toggle(colour: HighlightColor): void      // always a new Set
  clear(): void
}
export function createColourFilterStore(books: OpenBookStore): StoreApi<ColourFilterState>
// books.subscribe: state.document !== previous.document -> clear()

// src/shared/e2e.ts (test mode only)
panelHeaders(): Array<{ title: string; count: number }>   // [] while the panel is closed
```

Notes:
- For the window search, move `notebookWindow`'s binary search into a private helper both use;
  `notebookWindow` behaves as before (its F-050 tests prove it).
- Chapters: read `contentsStore` (entries only when `state.document === doc && status === 'ok'`),
  then `chapterList(entries, doc.pageCount)`. **Do not call `requestOutline`**: `navigation.tsx`
  already does, once per book.

**DOM contract** (for the tester):
- Colour row `[data-testid="panel-colours"]`; buttons named `Show only <Colour> highlights`,
  `aria-pressed`, order `HIGHLIGHT_COLORS`.
- Keys line `[data-testid="panel-keys"]`.
- Header `[data-testid="panel-header"]`: `role="heading"`, `aria-level="3"`, `title=<chapter title>`,
  inside a `role="listitem"` wrapper (32 px).
- Rows keep their test ids; `data-row-index`, `aria-posinset` and `aria-setsize` count shown rows only.
- No match `[data-testid="panel-no-match"]` with button `Show all`.

## 4. Steps

1. **Pure grouping and filtering** (AC-1, 2, 3): `filterRows`, `groupRows` and unit tests. Check:
   `npm test`, `npm run typecheck`. `src/main/notebook/` imports `highlight-order.ts`, so the node
   typecheck now also reads `scrubber.ts`: it must still pass without DOM types.
2. **Two-height window** (AC-6): `highlightsOffsets`, `highlightsWindow`, unit test. Check: `npm test`.
3. **Filter store and test hook** (AC-5): the store, its instance in `index.ts`, `panelHeaders`
   published and cleared like `panelRows`. Check: typecheck.
4. **Headers in the list** (AC-1, 2, 6): `usePanelChapters`; `PanelRows` takes `items`, offsets and
   range; arrow keys keep using row indexes (so they skip headers); `useRowFocus` gets
   `topOf = (i) => tops[item index of row i]` (memoised); the delete-focus scroll uses it too.
   Header: `text-xs text-muted`, title `truncate` with `dir="auto"`, count `shrink-0`. No extra border:
   the previous row's `border-b` is the hairline, and the first item has none.
5. **Colour row and states** (AC-3, 4, 5, 7): buttons `size-7`, `gap-2`, the pill row's round fill;
   pressed = `ring-2 ring-accent` plus the Check icon (a ring, so the global `--focus-ring` outline
   stays separate). Rules:
   - `all` = every row; `shown` = `filterRows(all, pressed)`.
   - Title: `(n)` with nothing pressed, else `(shown of all)`.
   - Colour row and keys line only when `status === 'ok' && all.length > 0`.
   - Empty state and **export enabling use `all`**, never `shown` (export always holds every highlight).
   - `panelRows`, focus and the list use `shown`.
   - No match (`all > 0`, `shown = 0`), inside the still-mounted list element:
     `No <Colour> highlights in this book.`, ghost button `Show all` -> `clear()`, then `focusRow(0)`.
     With several pressed, join the names with `or` (for example `No Mint or Pink highlights in this book.`).
6. **Focus when the list changes under it** (AC-2, 4): when the highlights store's `highlights` or
   `contentsStore`'s entries change, record the focused row's id and the current shown ids
   (the DOM is still the old one at that moment). In a layout effect after the items change:
   - row still shown but focus lost -> `focusRow(its index)`;
   - row gone -> `focusAfterDelete(oldIds, id)`; no rows left and a filter on -> `Show all`.
   Nothing recorded (focus on the page or elsewhere) -> do nothing. A row-button delete
   (`pendingFocus`) wins; its `'close'` target also becomes `Show all` when `all.length > 0`.
7. **Finish:** `typecheck`, `lint`, `test`, `check-ac -- F-048`, the specs in section 5,
   `test:regression`, then
   `npm run regression:add -- F-048 F048_AC1_chapterHeadersAndJump "the highlights panel groups by chapter"`.

## 5. Tests

Unit:

| Name | File | Asserts |
|---|---|---|
| `F048_AC1_groupRowsByChapter` | `lib/highlight-order.test.ts` | table: before the first chapter (no header), empty chapter skipped, pair starting on a chapter's last page stays there, equal titles give two headers |
| `F048_AC2_noChaptersRowsOnly` | same | `[]` chapters -> rows only, same order |
| `F048_AC3_filterRows` | same | none, one, two colours; unknown stored colour (through `panelRowOf`) counts as Sunny |
| `F048_AC6_highlightsWindowTwoHeights` | `lib/panel-window.test.ts` | first, last, overscan, 5,000 items, stale scrollTop past the end still returns the last items |

E2e, `e2e/highlights-chapters.spec.ts` (the feature's own spec). "Fixture" = the spec's five
highlights X, A, C, E, D written for `outline.pdf` before launch.

| Name | Fixtures | Asserts |
|---|---|---|
| `F048_AC1_chapterHeadersAndJump` | fixture; both reading directions | DOM order of headers and rows, `panelHeaders()`, `(5)`, row page texts, heading role and level, click E jumps and selects |
| `F048_AC2_noChaptersLateOrFailedOutline` | `highlight-text.pdf`, `java precisely.pdf`, `outline.pdf` | flat lists; with `setOutlineDelay` (set **before** opening the book) rows first, one focused, then headers, same order and focus; `failNextOutline` (same) flat, no toast or dialog |
| `F048_AC3_colourFilter` | fixture | all steps of AC-3 |
| `F048_AC4_listStaysTrue` | fixture; `addHighlightViaStore`; export helpers | all of AC-4: recolour from page (focus unchanged, E still selected) and from the row (focus to `Show all`), add, delete and Undo, page click on C, `highlightBoxes` count, export holds five |
| `F048_AC5_filterLifetime` | fixture, `two-pages.pdf` | close/open keeps it; other book and back, and restart, clear it; `highlights`, `books`, `settings.json` bytes unchanged |
| `F048_AC6_longListAndKeys` | `outline.pdf`, 5,000 items (625 per page, mixed colours) | at most 40 row + header elements at several scroll stops, last row reachable, `Mint` shown within 300 ms (timed in the page, `SERIAL`), arrows never land on a header, Tab order |
| `F048_AC7_lookStatesAndLogs` | fixture, `two-pages.pdf`; Light, Sepia, Dark at 640 x 480 | button size, names, `aria-pressed`, accent ring, focus ring; heading tokens; colour row absent when empty, loading, changed, load failed; read-only file filters; exact keys line; one line of buttons; no header overlap (include one long title if the fixture has none: check the ellipsis CSS and `title`); logs hold no chapter title or highlight text |

Builder runs: `e2e/highlights-chapters.spec.ts`, `highlights-panel`, `highlight-keys`,
`highlight-colors`, `highlight-notes`, `cross-page-highlights`, `highlights-export`, `page-offset`,
`bookmarks`, `contents-panel` (shared focus hook), `notebook` (shared libs), then `test:regression`.

## 6. Dependencies

None.

## 7. Risks and unknowns

- **Books with outlines now show headers in older specs.** `DeepWork.pdf` and Effective Java are used
  by F-010's e2e. Those tests read rows by test id and id, so headers should not affect them; step 7
  runs them.
- **A late outline in a very long list** shifts rows down by the headers above; step 6 restores a
  focused row that left the window. The view may move by a few rows: accepted.
- **AC-6's 300 ms** is a timing assertion: if it fails only while another team's tests run, report it
  as timing, don't raise the limit.
- A filter may leave the selected highlight out of the list while `J`/`K` still walk it (spec: intended).

## 8. Shared surfaces

| Surface | Change | Existing tests affected |
|---|---|---|
| Test hook (`shared/e2e.ts`, `test-hook.ts`) | new `panelHeaders()`; `panelRows()` now = shown rows | every `panelRows` user is unfiltered, so unchanged |
| `e2e/helpers/highlights-panel.ts` | `panelTitle` regex becomes `/^Highlights( \(\d+( of \d+)?\))?$/`; header comment | users (`highlights-panel`, `cross-page-highlights`) keep passing |
| Panel Tab order | five buttons after Close | `e2e/highlights-panel.spec.ts` `F010_AC6_tabOverFirstRowsAndEscapeReturnsFocus`: tester adds the five colour-button Tabs (asserted by name) before row 1; the rest stays |
| Panel list DOM | header items among rows | `highlights-panel.spec.ts` F010_AC6 and ADV03: by row test id, expected unchanged |
| `use-row-focus.ts` | optional `topOf` | `bookmarks.spec.ts`, `contents-panel.spec.ts`: default behaviour unchanged |
| `lib/panel-window.ts` | private search helper shared with `notebookWindow` | `panel-window.test.ts` (F010, F050), `notebook.spec.ts`, `notebook-many.spec.ts` |
| Input map, session, start-up | None | none |
