# Plan: F-010 Highlights panel

Date: 2026-11-21 (planner, Team A; tier ordinary)

## Spec problems
None that block. Gaps the plan settles itself (the spec is silent; tell the learner only if they disagree):
1. **Sort before geometry is known.** `sortHighlights` needs each page's `PageGeometry`, which is read per page, asynchronously. The plan sorts at once with unrotated geometry for pages not yet read (top edge = highest `y2` first, same rule as `linkBox` at rotation 0), then re-sorts as geometries arrive. Only rotated pages can reorder, and only within their page. This keeps AC-6's "first rows within 1 s" independent of the page count.
2. **Row text "ends in …"** (AC-1) is CSS (`line-clamp: 2`), not characters in the DOM. The e2e checks the computed clamp and `scrollHeight > clientHeight` for the long fixture text, not a literal "…".
3. **Library shown over the book** while the panel is open (F-011): not specified. The panel sits beside the reading area, so it stays visible; a row click also hides the library so the jump is seen. Ctrl+Shift+H works as usual.
4. **Title while loading / status `none`:** "Highlights" (no count). In `changed`: "Highlights (0)".

## 1. Summary
After F-010 a "Highlights" toolbar button (Highlighter icon) and `Ctrl+Shift+H` toggle a non-modal 320 px panel on the right of the reading area. It lists the open book's highlights in page order (label + snippet or "Area highlight"), updates live from the highlights store, jumps to a highlight on click or `Enter` (page, selection, scroll into view at zoom), and deletes from a row with F-008's Undo toast. It has empty, "changed file", loading and no-book states, a windowed row list for 5,000 rows, and its part of `Escape`. Nothing new is saved. Also fixes two backlog items tagged `→ F-010` (below).

## 2. Files
Create:
- `src/renderer/src/lib/highlight-order.ts` (+ `.test.ts`): `sortHighlights`, `rowLabel`, `panelRowOf`, `focusAfterDelete`.
- `src/renderer/src/lib/panel-window.ts` (+ test): `visibleRange` (windowing math).
- `src/renderer/src/lib/reveal.ts` (+ test): `scrollDeltaToReveal`.
- `src/renderer/src/stores/panel-store.ts` (+ test): `open`, `toggle`, `close`, `open()`; resets to closed when no book is open.
- `src/renderer/src/features/highlights-panel/` (new feature folder):
  - `index.ts`: `panelStore`, `usePanel`, `highlightsButtonRef`, `togglePanel`, `publishedRows`, re-exports.
  - `highlights-button.tsx`: toolbar button.
  - `highlights-panel.tsx`: docked panel (header, states, list, Escape handling).
  - `panel-rows.tsx`: windowed list and `PanelRow` (row button + Trash button).
  - `use-panel-rows.ts`: labels, geometries, sort, row data (publishes rows for the test hook).
  - `jump-to-highlight.ts` (+ test): sets page, then selection, then reveals; hides the library.
  - `reveal-highlight.ts`: DOM part of the scroll (waits for the shown page element, calls `scrollDeltaToReveal`).
- `e2e/highlights-panel.spec.ts`, `e2e/helpers/highlights-panel.ts`.

Change:
- `src/renderer/src/app.tsx`: `<HighlightsButton />` first child of the toolbar (before `ZoomControl`); the reading area and the panel sit side by side in a `flex min-h-0 flex-1` row (`main` becomes `min-w-0 flex-1`).
- `src/renderer/src/app-events.ts` + `main.tsx`: `Ctrl+Shift+H` (any focus, needs a book, not while a dialog other than the library holds `modalOpen`) calls `togglePanel` (new dep).
- `src/renderer/src/lib/input-map.ts`: `isPanelKey`.
- `src/renderer/src/lib/highlight-messages.ts`: `panelChangedMessage(hiddenCount)`.
- `src/shared/e2e.ts`, `features/open-book/test-hook.ts`, `main.tsx`: `panelRows()`.
- `src/renderer/src/features/highlights/area-tool.tsx`: backlog fix (below).
- `src/renderer/src/features/highlights/text-layer.tsx`: use `usePageKind` (backlog).
- `docs/backlog.md`, `docs/click-through.md`, the Input map section (rows `Ctrl+Shift+H` and the panel's `Escape` step, per release doc "Input map additions").

Not touched: `modal-store` (the panel never sets `modalOpen`), F-007/F-008 stores and IPC, main process.

## 3. Interfaces
```ts
// lib/highlight-order.ts
import type { Highlight } from '../../../shared/ipc'
import type { PageGeometry } from '../pdf/types'
export function sortHighlights(
  highlights: readonly Highlight[],
  geometries: ReadonlyMap<number, PageGeometry>
): Highlight[]
// by page, then top edge of the first rect as shown (linkBox at scale 1 with the page's geometry;
// missing geometry = unrotated, origin 0), then createdAt, then id (stable). Pure; input untouched.
export function rowLabel(page: number, labels: readonly string[] | null): string
// `${label} · page ${n}` when labels exist and labels[n-1] !== String(n), else `Page ${n}`
export interface PanelRowData { id: string; page: number; kind: 'text' | 'area'; label: string; text: string }
export function panelRowOf(h: Highlight, labels: readonly string[] | null): PanelRowData
// text = h.text for 'text' (whitespace collapsed for display only), 'Area highlight' for 'area'
export function focusAfterDelete(ids: readonly string[], deletedId: string): string | 'close'
// next id, else previous id, else 'close'

// lib/panel-window.ts
export const ROW_HEIGHT_PX = 76
export function visibleRange(
  scrollTop: number, viewportHeight: number, rowCount: number, rowHeight?: number, overscan?: number
): { start: number; end: number } // end exclusive; clamped to 0..rowCount; first rows when scrollTop 0

// lib/reveal.ts
export function scrollDeltaToReveal(
  box: Box,                       // highlight's first rect, px relative to the scroll content's top-left
  scroll: { left: number; top: number },
  client: { width: number; height: number },
  margin?: number                 // default 16
): { dx: number; dy: number }     // 0 when fully visible; else the smallest move that shows it (box larger than client: align its top-left)

// lib/input-map.ts
export function isPanelKey(e: Pick<NavKey, 'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>): boolean
// ctrl + shift + h/H, no alt, no meta

// stores/panel-store.ts (vanilla, like settings-panel-store)
export interface PanelState { open: boolean; toggle(): void; setOpen(open: boolean): void }
export function createPanelStore(books: OpenBookStore): StoreApi<PanelState>
// subscribes to `books`: book === null -> open false. toggle() with no book does nothing.

// features/highlights-panel/jump-to-highlight.ts
export function createHighlightJumper(deps: {
  books: OpenBookStore; highlights: HighlightsStore; reveal(h: Highlight): void; hideLibrary(): void
}): { jump(id: string): void }
// no such highlight / no book: nothing. Else hideLibrary(); books.setCurrentPage(h.page) (skip if equal);
// then highlights.select(id) (F-008 clears the selection on a page change, so select comes second); reveal(h).

// lib/highlight-messages.ts
export function panelChangedMessage(hiddenCount: number): string
// "This file has changed since you highlighted it, so its 3 old highlights are hidden." ("its 1 old highlight is hidden")

// test hook (shared/e2e.ts BookReaderTestHook)
panelRows(): Array<{ id: string; label: string; text: string }> // all rows in order; [] when the panel is closed
```
`use-panel-rows.ts`: `usePanelRows(doc) → { rows: PanelRowData[]; count: number }`. Labels via `loadPageLabels(doc, warn)`; geometries via `doc.getPageGeometry` for each distinct highlight page (start from `knownGeometry`, at most 4 requests at once, results applied in one state update per 50 ms; a failure leaves that page unrotated). Publishes its rows to a module variable for `panelRows()`; clears it on unmount.

## 4. Steps
1. **Pure logic.** `highlight-order.ts`, `panel-window.ts`, `reveal.ts`, `isPanelKey`, `panelChangedMessage`. Check: unit tests (rows 1-12). Serves AC-1, 2, 4, 6.
2. **Panel store.** `panel-store.ts` and `features/highlights-panel/index.ts` (store instance on `openBookStore`). Check: unit. AC-1, AC-4.
3. **Layout and shell.** App row layout; empty `HighlightsPanel` (320 px, header "Highlights (n)", close X) with a 200 ms slide of the inner content only (the wrapper takes its 320 px at once so the spread refits once, not per frame; no slide under `prefers-reduced-motion`); toolbar button (`IconButton`, label `Highlights (Ctrl+Shift+H)`, `aria-keyshortcuts`, `aria-pressed`, disabled with no book, `aria-controls`); `Ctrl+Shift+H` in `app-events`. Check: typecheck; run `library-open`, `settings`, `book-spread`, `navigation` specs (layout and toolbar regressions). AC-1, AC-4.
4. **Rows.** `usePanelRows`, `PanelRow`, windowed list (spacer of `count × ROW_HEIGHT_PX`, mount `visibleRange` only, `dir="auto"` on snippets, Square-dashed icon for area rows), selected-row style, states (empty with Highlighter icon; changed with `--warning` icon and `panelChangedMessage`; 3 shimmer rows only after 300 ms of `loading`, reusing the library's shimmer style; none for `none`). Check: manual run with a written highlights file. AC-1, 4, 5, 6.
5. **Jump.** `jump-to-highlight.ts`, `reveal-highlight.ts` (after the page change, wait with `requestAnimationFrame` (up to about 1 s) for the shown `[data-testid="spread-page"][data-page]` and the `book-view` element, then `scrollBy` the delta; skipped when the spread doesn't overflow). BookView's own scroll-reset runs in a layout effect of the same commit, so the reveal always comes after it. Row click and `Enter`. Check: unit (jumper), e2e at 200 %. AC-2.
6. **Delete.** Trash button per row calls `highlightDeleter.deleteHighlight(id)`; on success focus `focusAfterDelete(...)` (scroll that row into mount range first; close button when `'close'`); on rejection nothing moves. Read-only: disabled with tooltip "Highlights for this book can't be changed". Shown on hover and focus, always in the Tab order (opacity, not `display: none`). Check: e2e. AC-3.
7. **Escape and focus.** Panel `onKeyDown` (React, runs before the window listener of `use-highlight-input`): on `Escape`, if a highlight or selection is held, do nothing (F-008 deselects or clears); else `preventDefault`, close, focus `highlightsButtonRef`. Opening doesn't move focus. Check: e2e. AC-2, AC-6.
8. **Test hook.** `panelRows()` through `installTestHook` deps. Check: typecheck. All e2e.
9. **Backlog fixes.** (a) `area-tool.tsx` `onPointerDown`: clear any area selection (`selection?.kind === 'area'`), not only this page's. (b) `TextLayer` uses `usePageKind`. Check: failing e2e first (row 38), then `text-highlighter`, `area-highlighter`. 
10. **Docs.** Add the `Ctrl+Shift+H` row and the panel's `Escape` step to the Input map; `docs/click-through.md` items (slide animation, three themes, hover/focus look, real-book feel); move the spec's "Out" items to `docs/backlog.md`; tick F-010.

## 5. Tests
Unit tests sit next to the code. Fixtures are the ones in the spec's test plan; highlight files are written with `writeHighlightsFile` before launch.

| # | Test name | File | Type | Asserts |
|---|---|---|---|---|
| 1 | `F010_AC1_sortByPageThenTopThenCreatedAt` | `lib/highlight-order.test.ts` | unit | page order; same page by top edge; equal position by `createdAt`; input not mutated |
| 2 | `F010_AC1_sortRotatedPageUsesShownTopEdge` | same | unit | rotations 90/180/270 and a non-zero box origin order by the top as shown |
| 3 | `F010_AC1_sortWithoutGeometryFallsBackToUnrotated` | same | unit | missing geometry = unrotated order, no throw |
| 4 | `F010_AC1_rowLabelDiffersFromNumber` | same | unit | `"xii · page 13"`, `"1 · page 22"` |
| 5 | `F010_AC1_rowLabelNoLabelsOrEqual` | same | unit | null labels and labels equal to numbers give `"Page 13"` |
| 6 | `F010_AC3_focusAfterDeleteNextPreviousClose` | same | unit | middle, last, only row |
| 7 | `F010_AC6_visibleRangeFirstRowsAndLast` | `lib/panel-window.test.ts` | unit | scrollTop 0 gives first rows only; last row reachable; clamped; 0 rows |
| 8 | `F010_AC2_revealDeltaZeroWhenVisible` | `lib/reveal.test.ts` | unit | fully inside gives 0, 0 |
| 9 | `F010_AC2_revealDeltaScrollsToFitBox` | same | unit | box right/below/left/above the view; larger than view aligns top-left |
| 10 | `F010_AC1_panelKeyIsCtrlShiftH` | `lib/input-map.test.ts` | unit | accepts `H` and `h` with ctrl+shift; rejects Ctrl+H, Shift+H, with Alt or Meta |
| 11 | `F010_AC4_panelClosedWithNoBook` | `stores/panel-store.test.ts` | unit | starts closed; toggle with no book does nothing; closing the book resets it; a new book keeps it open |
| 12 | `F010_AC4_changedMessageSingularAndPlural` | `lib/highlight-messages.test.ts` | unit | the AC-4 sentence for 3 and for 1 |
| 13 | `F010_AC2_jumpSetsPageThenSelects` | `jump-to-highlight.test.ts` | unit | `selectedId` is the highlight after the page change (not cleared), reveal called, library hidden; same-page jump selects; unknown id does nothing |
| 14 | `F010_AC3_jumpOnReadOnlyStillSelects` | same | unit | read-only does not stop selection |
| 15 | `F010_AC1_buttonOpensPanelRowsInPageOrder` | `e2e/highlights-panel.spec.ts` | e2e | Effective Java, 3 files written: title "Highlights (3)", `panelRows()` = [xii · page 13, 1 · page 22 "Area highlight", 9 · page 30]; DOM rows match; long text has computed `line-clamp: 2` and overflows; button `aria-pressed`; second click closes |
| 16 | `F010_AC1_shortcutTogglesAlsoFromGoToInput` | same | e2e | `Ctrl+Shift+H` opens/closes, also with focus in the go-to input |
| 17 | `F010_AC1_readingAreaNarrowsBy320AndRefits` | same | e2e | `main`/book-view width drops by 320 and the spread refits; restored on close |
| 18 | `F010_AC1_rowReadsPageNWithoutOrEqualLabels` | same | e2e | DeepWork and java precisely: "Page 13" |
| 19 | `F010_AC1_toolbarOneRowAt640x480WithPanel` | same | e2e | `toolbarLayout`: every control inside one row; width left of the panel is 320 px |
| 20 | `F010_AC2_clickRowJumpsAndSelects` | same | e2e | both directions and 800 px window: page 30 shown, current page 30, selected outline and "Delete highlight" pill |
| 21 | `F010_AC2_enterOnFocusedRowJumps` | same | e2e | focus a row, `Enter` |
| 22 | `F010_AC2_zoom200ScrollsFirstRectIntoView` | same | e2e | at 200 % the first rect lies fully inside the reading area after the jump |
| 23 | `F010_AC2_escapeDeselectsThenClosesPanel` | same | e2e | focus in panel: first `Escape` deselects, second closes |
| 24 | `F010_AC3_deleteFromRowUpdatesPageFileTitleToast` | same | e2e | row gone, page highlight gone, saved file lacks it, "Highlights (2)", toast "Highlight deleted." |
| 25 | `F010_AC3_focusMovesToNextPreviousOrClose` | same | e2e | middle row, last row, only row |
| 26 | `F010_AC3_undoRestoresRowInOrder` | same | e2e | Undo within 10 s: row back in order, "Highlights (3)", page and file restored |
| 27 | `F010_AC4_emptyState` | same | e2e | DeepWork with no highlights: the sentence and icon |
| 28 | `F010_AC4_changedFileState` | same | e2e | copy of java precisely replaced as in F-007 AC-4: message, no rows |
| 29 | `F010_AC4_loadingShimmerAfter300ms` | same | e2e | `setHighlightsLoadDelay`: 3 shimmer rows after 300 ms, none before |
| 30 | `F010_AC4_noBookButtonDisabledShortcutNothing` | same | e2e | no book open: disabled, shortcut no-op |
| 31 | `F010_AC5_liveUpdateOnHighlightAndDelete` | same | e2e | DeepWork p.20: highlight a sentence, row appears in order; delete on the page, row goes |
| 32 | `F010_AC5_keysWheelGoToWorkWhileOpen` | same | e2e | `→`, wheel, `Ctrl+G` act; `modalOpen` stays false |
| 33 | `F010_AC6_5000HighlightsFirstRowsWithin1s` | same | e2e | 5,000 written; first rows within 1 s of the key; "Highlights (5000)"; only a few rows mounted; last row scrolled to and opened |
| 34 | `F010_AC6_tabOverFirstRowsAndEscapeReturnsFocus` | same | e2e | Tab from close button over first rows' buttons; `Escape` closes, focus on the toolbar button |
| 35 | `F010_Edge_readOnlyDeleteDisabledWithTooltip` | same | e2e | newer-schema file: rows listed, delete buttons disabled, tooltip text |
| 36 | `F010_Edge_panelStaysOpenOnNewBook` | same | e2e | open another book: panel stays, shows its rows |
| 37 | `F010_Edge_splitHighlightGivesTwoRows` | same | e2e | a text highlight on pages 2 and 3 saved as two: two rows |
| 38 | `F010_Backlog_areaPointerDownClearsOtherPagesSelection` | `e2e/area-highlighter.spec.ts` | e2e | scanned pair: a pending box on the facing page is cleared on a new drag |

(Tests 13-14 are the only extras beyond ACs and edge cases that could lose data; the rest map to ACs.)

**e2e specs this feature owns:** `e2e/highlights-panel.spec.ts`. **Also run (code it changes):** `e2e/area-highlighter.spec.ts`, `e2e/text-highlighter.spec.ts`, `e2e/navigation.spec.ts`, `e2e/library-open.spec.ts`, `e2e/settings.spec.ts`, `e2e/book-spread.spec.ts`, `e2e/zoom.spec.ts`.

## 6. Dependencies
None. (Highlighter, X, Trash2 and SquareDashed icons are in the pinned `lucide-react` 1.70.0; the builder checks the exact icon names exist.)

## 7. Risks and unknowns
- **R1 Toolbar width at 640 px (spike).** A 40 px button plus gap is added to a row that already holds Open, Library, title, zoom, theme, direction, Settings. The title shrinks, so it should fit, but it is measured before any build.
- **R2 Layout change touches every spec that measures the reading area.** `main` goes from full width to a flex child; the `book-view` strips (`left-20`/`right-20`) are unchanged. Covered by running the specs named above after step 3.
- **R3 Reveal timing.** After a page change the new spread mounts a render later; the reveal waits for the shown page element. If the geometry or the page isn't ready within about 1 s it gives up silently (selection still works).
- **R4 Escape order.** The panel's React handler runs before the window listener; it must leave `Escape` alone while a selection or selected highlight exists. A press with focus elsewhere never closes the panel (spec: "with focus in the panel").
- **R5 5,000 rows.** Sorting 5,000 items and `linkBox` is cheap; the cost is mounting, so only the windowed rows exist. `panelRows()` reads the published array, not the DOM.
- **R6 Slide animation vs refit.** Animating the panel's width would refit the spread every frame; the plan animates only the inner `transform` and snaps the wrapper width.
- **R7 Third `loadPageLabels` call** (BookView, Navigation, now the panel); cheap per document, left as is.

## Backlog items tagged `→ F-010`
- Area tool pointerdown clears only its own page (code-review-F-009, round 2): **handled**, step 9a, test 38.
- `use-page-kind.ts` duplicates TextLayer's page-kind effect (round 1): **handled**, step 9b (TextLayer uses `usePageKind`; covered by the text-highlighter spec).
- Move the settings `<dialog>` shell into a shared `components/ui/dialog.tsx` when the second dialog arrives: **deferred**. The panel is not a dialog (non-modal, no `showModal`), so no second dialog arrives with F-010. The note stays in the backlog, retagged to the next feature that adds a modal dialog.

## Spike checks
1. **Toolbar fit at 640 x 480** with the new button: in the built app with a book open, sum the widths of all toolbar children except the title, plus the 6 px gaps and 16 px padding, plus 46 px for the new button. Limit: the sum must be at most 640 px minus 40 px (a title of at least 40 px). If not, a learner decision (smaller buttons or moving a control) comes before the build.

## Spike result and decision (2026-11-21)
R1 failed: 669 px needed vs 600 px limit (today's toolbar is already 623 px in a 622 px page). Learner decision: below 800 px window width, every 40 px toolbar icon button (zoom, theme, direction, Settings, Highlights) is 32 px; nothing is hidden. Expected total about 573 px, title about 49 px. Tests: `F010_AC1_toolbarOneRowAt640x480WithPanel` also checks the icon buttons are 32 px below 800 px and 40 px at 1280 px; re-run the existing 640 px toolbar specs (settings, library-open).
