# Plan: F-013 Table of contents

Date: 2026-11-22. Spec: `docs/features/F-013-table-of-contents.md` (ready). Release: `docs/releases/v0.3.md`.

## Spec problems
1. **Panel error state and the 5,000-entry limits cannot be reached in e2e with the hooks the spec lists.** `contentsRows()` and `setOutlineDelay` only; the spec says failures and limits use "F-002's fake engine", which exists in unit tests only (vitest runs in `node`, no component tests). Plan: the limits (5,000 entries, 16 levels, 300 characters, counts-only log line) and the failure (rejects, not cached, logs the error name) are unit-tested at `getOutline`; the panel's error state is e2e-tested through **one extra test hook `failNextOutline()`** (test-only like `setHighlightsLoadDelay`: the next outline load rejects with an error named `FormatError`). The 5,000-row panel open time is not tested separately: the panel reuses F-010's `visibleRange` (already tested, AC-6) with a 5,000-row unit check of `flattenOutline`. This narrows AC-4's "the panel shows the first 5,000 entries" to the data layer; the main session should tell the learner.
2. **Collapsed entries when the panel closes or the book changes** are unspecified. Plan: collapsed ids are kept while the panel is closed (same book), cleared when another book opens; nothing is saved (spec: out).
3. **Default state** is all expanded (AC-1 lists nested entries without a click).
4. **Page label for a `none` entry**: none shown; a `web` entry shows the ExternalLink icon (spec UI).
5. **Row height**: `panel-window.ts` defaults to F-010's 76 px; the contents panel passes its own fixed 36 px to `visibleRange`.

## 1. Summary
After this feature a book with an outline has a "Contents" toolbar button (ListTree, `Ctrl+Shift+C`) that opens a 320 px panel in F-010's dock. It lists the outline, indented per level, with each entry's page label, collapsible, the current chapter marked, and a click or `Enter` jumps there (page entries), asks F-025's confirmation (web entries) or does nothing (broken entries). Highlights and contents share one dock: `sidePanel: 'none' | 'highlights' | 'contents'`. `PdfDocument.getOutline()` builds the data from PDF.js and F-025's destination resolver, with limits and a cache. The generated `outline.pdf` fixture is added.

## 2. Files
Create:
- `src/renderer/src/pdf/outline.ts`: pure `buildOutline(raw, resolve, warn)`: titles, limits, targets from PDF.js items (no PDF.js types).
- `src/renderer/src/pdf/outline.test.ts`: unit tests 3-5.
- `src/renderer/src/lib/outline.ts` + `outline.test.ts`: `flattenOutline`, `currentEntryId`, row label helper.
- `src/renderer/src/features/contents-panel/index.ts`: `contentsButtonRef`, outline loader state (per book, newest wins, delay and failure hooks), collapsed set, `publishedContentsRows`, jump wiring.
- `.../contents-panel/contents-button.tsx`, `contents-panel.tsx`, `contents-rows.tsx`: toolbar button, panel shell (states, windowing, Escape), rows.
- `e2e/contents-panel.spec.ts`, `e2e/helpers/contents-panel.ts`: e2e and helpers.
- `test-fixtures/outline.pdf` (generated; follow how other generated fixtures are stored).

Change:
- `pdf/engine.ts` (+ `getOutline(): Promise<ReadonlyArray<unknown> | null>` on `EngineDocument`), `pdf/pdfjs.ts` (adapter `pdf.getOutline()`), `pdf/test-support/fake-engine.ts` and `node-engine.ts` (outline option, call counter, failure), `pdf/types.ts` (`OutlineEntry`, `getOutline` on `PdfDocument`), `pdf/pdf-api.ts` (cache `outline?: Promise<OutlineEntry[]>` in `DocumentState`, `getOutline`), `pdf/index.ts` (export type), `pdf/page-links.ts` (extract `resolveDestination(dest, pageCount, doc)` from `resolveTarget` for string and array destinations; `resolveTarget` calls it; behaviour unchanged).
- `stores/panel-store.ts` + `panel-store.test.ts`: `open: boolean` becomes `sidePanel`.
- `features/highlights-panel/index.ts`, `highlights-button.tsx`, `highlights-panel.tsx`: read `sidePanel === 'highlights'`; `togglePanel` renamed `toggleHighlights`.
- `lib/input-map.ts` + test: `isContentsKey`.
- `app-events.ts` + test deps: `toggleContents`, same guards as the highlights key.
- `app.tsx`: `<ContentsPanel />` beside `<HighlightsPanel />`; `features/open-book/toolbar.tsx`: `<ContentsButton />` next to Highlights (32 px below 800 px, as F-010).
- `main.tsx`, `features/open-book/test-hook.ts`, `src/shared/e2e.ts`: hooks `contentsRows()`, `setOutlineDelay(ms)`, `failNextOutline()`.
- `scripts/generate-fixtures.mjs`, `scripts/lib/fixture-spec.mjs` (`OUTLINE` constant), `scripts/verify-fixtures.mjs`, `test-fixtures/FIXTURES.md`.
- `docs/backlog.md`: retag (see Backlog).

## 3. Interfaces
```ts
// pdf/types.ts
export type OutlineTarget = { kind: 'page'; page: number } | { kind: 'web'; url: string } | { kind: 'none' }
export interface OutlineEntry { id: string; title: string; target: OutlineTarget; children: OutlineEntry[] }
// PdfDocument:
getOutline(): Promise<OutlineEntry[]>   // null -> []; cached per document; failure rejects, logs error name, not cached

// pdf/engine.ts, EngineDocument:
getOutline(): Promise<ReadonlyArray<unknown> | null>

// pdf/page-links.ts
export async function resolveDestination(dest: unknown, pageCount: number,
  doc: Pick<EngineDocument, 'getDestination' | 'getPageIndex'>): Promise<LinkTarget | { unresolvable: string }>

// pdf/outline.ts
export const MAX_OUTLINE_ENTRIES = 5000, MAX_OUTLINE_DEPTH = 16, MAX_TITLE_CHARS = 300
export function cleanTitle(raw: unknown): string      // trim, collapse whitespace, '' -> 'Untitled', cut to 300 + '…'
export async function buildOutline(raw: ReadonlyArray<unknown> | null, pageCount: number,
  doc: Pick<EngineDocument, 'getDestination' | 'getPageIndex'>, warn: (m: string) => void): Promise<OutlineEntry[]>
// document order walk; ids are the path ("0", "0.1", "0.1.0"); stops at 5,000 entries / 16 levels;
// ONE warn with counts only ("[pdf] outline: 120 entries and 3 deeper levels left out"); a
// destination that throws -> 'none' (error name never includes a title). http/https url -> web
// (checkExternalUrl canonical form), any other scheme or unresolvable -> none. Iterative walk (no recursion
// depth issue on a cycle or a 20-level tree).

// lib/outline.ts
export interface OutlineRow { id: string; title: string; level: number; target: OutlineTarget; hasChildren: boolean; expanded: boolean }
export function flattenOutline(entries: OutlineEntry[], collapsed: ReadonlySet<string>): OutlineRow[]
export function currentEntryId(rows: OutlineRow[], currentPage: number): string | null
// last row in document order whose page entry has page <= currentPage; rows without a page skipped; null before the first.
// NOTE: computed over ALL entries, including those hidden by collapsing (a collapsed parent then shows as current
// only if no hidden child is later; the panel marks the nearest visible ancestor of the current entry).

// stores/panel-store.ts
export type SidePanel = 'none' | 'highlights' | 'contents'
export interface PanelState {
  sidePanel: SidePanel
  /** Same panel again closes it; another one switches; no book -> nothing. */
  toggle(panel: 'highlights' | 'contents'): void
  /** 'none' always works; opening with no book does nothing. */
  setSidePanel(panel: SidePanel): void
}

// lib/input-map.ts
export function isContentsKey(e): boolean   // Ctrl+Shift+C / c, no Alt, no Meta

// test hook (src/shared/e2e.ts)
contentsRows(): Array<{ title: string; level: number; label: string; current: boolean; disabled: boolean }>
setOutlineDelay(ms: number): void   // delays the NEXT outline load by ms
failNextOutline(): void             // the NEXT outline load rejects with an error named FormatError
```
Note on `currentEntryId` with collapsing: `flattenOutline` returns only visible rows, so `currentEntryId` is called on the **fully expanded** rows (`flattenOutline(entries, new Set())`); the panel then walks up to the nearest visible ancestor (id path prefix) for the mark and `aria-current`. `contentsRows()` reports the visible rows.

Jump: `page` -> `books.setCurrentPage(page)` (F-004's rule), the library hides first if shown (as F-010's jumper); `web` -> F-025's `openExternal(url)` with its existing warn on `rejected`; `none` -> row is disabled, no handler. Logging: counts, error names, page numbers only (D10).

## 4. Steps
1. **Fixture `outline.pdf`** (AC-1..4). `OUTLINE` in `fixture-spec.mjs` (pages 8, 432 x 648, labels, entries); generator with `drawTextPage` headings, `/PageLabels` number tree, `/Outlines` tree, `/Names /Dests` with `part-two` -> page 8 (and `missing` absent); verifier reads it through `scripts/lib/pdfjs-node.mjs` (page count, labels, outline titles and targets); `FIXTURES.md` row. Check: `node scripts/generate-fixtures.mjs` then `node scripts/verify-fixtures.mjs`.
2. **Engine slice and destination resolver** (AC-4). `getOutline` on `EngineDocument`, the adapter, both test engines; extract `resolveDestination` from `page-links.ts`. Check: `npm run typecheck`, existing `page-links` and `pdf-api` unit tests unchanged and green.
3. **`getOutline`** (AC-4, AC-1). `pdf/outline.ts` (`buildOutline`, `cleanTitle`), `pdf-api.ts` cache, types, exports. Check: unit tests 3-5.
4. **Pure outline logic** (AC-1, AC-2). `lib/outline.ts`. Check: unit tests 1-2.
5. **Side-panel switch** (AC-1). `panel-store.ts` to `sidePanel`; highlights button, panel and `togglePanel` follow; `isContentsKey`; `app-events` `toggleContents`. Check: unit tests 6-7; `e2e/highlights-panel.spec.ts` still green (no visible change).
6. **Contents panel UI** (AC-1..4). Feature folder, button, panel (header, close, scrollable windowed list at 36 px rows, shimmer after 300 ms measured from the request, empty state with ListTree, error state with `--danger` icon and the sentence with the file name, current entry scrolled into view on open, Escape closes and refocuses the button, slide like F-010, wheel stays in the panel), rows (chevron, title with `dir="auto"` and tooltip, label or ExternalLink, `aria-current`, `aria-disabled`, 16 px indent per level), toolbar and `app.tsx` wiring, hooks. Follow `ui-design`. Check: manual run in the built app once, then step 7.
7. **e2e** (AC-1..4): helpers and `e2e/contents-panel.spec.ts` per section 5. Check: `npm run test:e2e -- e2e/contents-panel.spec.ts e2e/highlights-panel.spec.ts e2e/links.spec.ts --reporter=dot`.
8. **Gate**: `npm run typecheck`, `npm run lint`, `npm test -- --reporter=dot`, `npm run check-ac`, `node scripts/verify-fixtures.mjs`.

## 5. Tests
One test per AC where both directions or all themes fit inside it; error branches that could lose data or weaken security get their own. Unit tests sit next to the code.

| # | Test name | File | Type | Fixture | Asserts |
|---|---|---|---|---|---|
| 1 | `F013_AC1_flattenOutlineLevelsAndCollapse` | `lib/outline.test.ts` | unit | built entries | levels 0/1/2, `hasChildren`, `expanded`; collapsing "Part One" hides its 3 descendants; collapsing a nested parent hides only its children; input not mutated; 5,000 entries flatten |
| 2 | `F013_AC2_currentEntryIdTable` | same | unit | rows | before first = null; exact page; between entries; two entries on one page (later wins); out-of-order entries (last in document order with page <= current); `none`/`web` rows skipped; empty list |
| 3 | `F013_AC4_getOutlineTargetsAndTitles` | `pdf/outline.test.ts` | unit | fake engine | null -> `[]`; explicit and named destinations -> 1-based page; unresolvable and throwing destination -> `none`; `https:` -> `web` (canonical), `javascript:`/`file:`/`mailto:` -> `none`; titles trimmed, whitespace collapsed, empty -> "Untitled"; ids by path; second call returns the same cached promise (one engine call) |
| 4 | `F013_AC4_getOutlineLimits` | same | unit | fake engine | 6,000 entries, 20 deep, 1,000-character title: first 5,000 in document order, at most 16 levels, title 300 characters + "…"; exactly one warn, counts only, no title text; a cyclic raw tree ends |
| 5 | `F013_AC4_getOutlineFailureRejectsAndIsNotCached` | same | unit | fake engine | engine rejects: `getOutline` rejects, one log line with the error name and no title; next call retries and can succeed |
| 6 | `F013_AC1_sidePanelSwitchOneAtATime` | `stores/panel-store.test.ts` | unit | store | starts `none`; no book: toggle and set do nothing; toggle highlights, then contents switches; same toggled again closes; closing the book resets to `none`; a new book keeps the panel |
| 7 | `F013_AC1_contentsKeyIsCtrlShiftC` | `lib/input-map.test.ts` | unit | n/a | accepts `C` and `c` with ctrl+shift; rejects Ctrl+C, Shift+C, with Alt or Meta |
| 8 | `F013_AC1_buttonAndShortcutListEntriesAndCollapse` | `e2e/contents-panel.spec.ts` | e2e | outline.pdf | button opens "Contents"; `contentsRows()` equals the 8 entries with levels 0/0/1/1/2/0/0/0 and labels "i", "1", "1", "3", "4", none (Broken), none (Website, icon), "5"; title "Preface" has label "i" via F-004's label; chevron collapses 3 descendants and expands again; `Ctrl+Shift+C` opens and closes also from the go-to input; `aria-pressed`; opening highlights closes contents and the reverse |
| 9 | `F013_AC1_springEntryCountMatchesPdfjs` | same | e2e | Build+Your+API+with+Spring.pdf | row count (all expanded) equals PDF.js `getOutline` count read through `scripts/lib/pdfjs-node.mjs` (69); labels equal numbers when the book has none |
| 10 | `F013_AC1_toolbarOneRowAt640x480WithPanel` | same | e2e | outline.pdf | in a 640 x 480 window with the panel open every toolbar control is inside the window and on one row (the F-010 check, with the Contents button included) |
| 11 | `F013_AC2_clickAndEnterJumpAndMarkCurrent` | same | e2e | outline.pdf | in left-to-right and right-to-left, in an 800 px window: click "Chapter 2 Orchid" -> current page 6, spread shown contains page 6, panel stays open, row marked (`aria-current`, `current` true); focus a row + `Enter` does the same; "Part Two" (named destination) -> page 8 |
| 12 | `F013_AC2_currentMarkFollowsNavigation` | same | e2e | outline.pdf | `Ctrl+G` then `7` marks "Section 2.1"; single-page mode: from page 6 `->` marks "Section 2.1"; the mark follows page changes while the panel is open |
| 13 | `F013_AC3_noOutlineEmptyStateAndEscape` | same | e2e | buffalo-nationalism-1.pdf | text "This book has no table of contents." with the ListTree icon; `Escape` with focus in the panel closes it and the "Contents" button has focus |
| 14 | `F013_AC3_shimmerAfter300msAndNoBook` | same | e2e | outline.pdf | `setOutlineDelay(1500)`: no shimmer at 100 ms, 6 shimmer rows after 300 ms, rows replace them; with no book the button is disabled and `Ctrl+Shift+C` opens nothing |
| 15 | `F013_AC4_brokenEntryDisabledAndWebEntryAsksFirst` | same | e2e | outline.pdf | "Broken entry": `disabled`, tooltip "This entry doesn't point to a page", click leaves the page unchanged; "Website": F-025's box recorded with `https://example.com/`, "Cancel" opens nothing |
| 16 | `F013_AC4_unreadableOutlineShowsErrorAndLogsName` | same | e2e | outline.pdf | `failNextOutline()`: panel shows `Couldn't read the table of contents of "outline.pdf".` with a danger-colored icon; `main.log` has one line with `FormatError` |
| 17 | `F013_AC4_mainLogHasNoOutlineTitles` | same | e2e | outline.pdf | after tests 15-16's steps in one launch: `main.log` doesn't contain "Lantern" (also "Orchid") |

Owned e2e spec: `e2e/contents-panel.spec.ts`. Also run after the change: `e2e/highlights-panel.spec.ts` (store and layout), `e2e/links.spec.ts` (`resolveDestination` extraction). Tests 16-17 can share one launch with 15 to save time. Extra e2e rows from the spec: none beyond AC rows.

## 6. Dependencies
None. `ListTree`, `ChevronRight`, `ExternalLink`, `TriangleAlert`, `X` come from the pinned `lucide-react` 1.70.0 (the builder checks the exact names exist).

## 7. Risks and unknowns
- **R1 Toolbar at 640 px (spike).** One more 32 px icon button plus a 6 px gap on a row that is already tight; measured before any build (Spike checks).
- **R2 `currentEntryId` vs collapsing.** Handled by computing on the fully expanded rows and marking the nearest visible ancestor (section 3).
- **R3 Outline fixture by hand.** `pdf-lib` has no outline API: `/Outlines` (First/Next/Parent/Count/Dest), `/PageLabels` and `/Names /Dests` are built with the low-level context (as `links()` does for annotations); the verifier reading it back through PDF.js is the check. "Broken entry" uses a name absent from the name tree so PDF.js gives a string `dest`.
- **R4 PDF.js outline shapes.** `dest` may be a string, an array or null; `url` may be set with `unsafeUrl`; `items` may be missing. `buildOutline` reads every field as `unknown`. A Spring entry whose destination can't resolve becomes a disabled row but still counts toward 69.
- **R5 Escape order.** As F-010: the panel's React handler runs first; with focus in the panel and no text selection it closes the panel.
- **R6 Layout.** The dock already exists; two panels never show at once, so the reading area keeps F-010's 320 px. The existing panel specs prove no layout change.
- **R7 Loader races.** Newest book wins: the loader stores the document it asked for and drops a result whose document is no longer open; a failure or delay for an old book never reaches the new one.

## Backlog items tagged `-> F-013`
- "Back" after a jump (link, TOC, search): **deferred.** It needs one jump history shared by links (F-025), contents and search (F-014) and is not in F-013's scope (spec Out list). Retagged `(unassigned, after F-014)` in `docs/backlog.md`.
- No test-only items are tagged for F-013.

## Spike checks
1. **Toolbar fit at 640 x 480** with the Contents button: in the built app with a book open, sum the widths of all toolbar children except the title, plus gaps and padding, plus 38 px (32 px button + 6 px gap) for the new button. Limit: the sum must be at most 600 px (a title of at least 40 px). If not, a learner decision (hide or move a control) comes before the build.

## Spike result and decision (2026-11-22)
R1 failed: 619 px of non-title content vs 600 px limit at 640 x 480 (title would be 3 px). Learner decision: below 800 px window width the Theme group (3 buttons) is hidden from the toolbar; Theme stays in Settings (`Ctrl+,`). This frees ~110 px, enough for Contents now and F-014 Search later. Tests: the 640 x 480 toolbar test checks the Theme group is absent below 800 px and present at 1280 px; existing toolbar-theme tests that run below 800 px use Settings or a wider window (tester checks `themes.spec.ts`, `settings.spec.ts`).
