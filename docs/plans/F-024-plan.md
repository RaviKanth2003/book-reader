# Plan: F-024 Smooth paging and memory

Date: 2026-11-21 · Spec: `docs/features/F-024-smooth-paging.md` (ready) · Branch:
`feature/F-024-smooth-paging`

## Spec problems

> **Decided by the learner 2026-11-21:** problem 1 → option (a), the test checks the spread go-to
> opens (page 1235); problem 2 → the suggested rule (reject, not cached, one log line, treated as
> `text`). Both are in the spec; E4's page assertion and U5 are no longer held.

1. **AC-4: go-to "1200" in `javabook.pdf` doesn't reach page 1200** (needs a learner decision).
   Go-to tries labels first (D19, `lib/page-labels.ts`). In `javabook.pdf` the label "1" is on
   page 36 and page 1313 is "1278" (FIXTURES.md), so "1200" is the label of **page 1235**. The
   spread shown is [1234, 1235], and the spread that holds page 1200 is never shown. Options:
   (a) AC-4 checks the spread that go-to opens for "1200" (page 1235, the label "1200"). This is
   what the reader types, and the timing and memory checks stay the same. (b) The test types
   "1165", the label of page 1200. **Suggested: (a).** Until this is decided, the tester writes
   E4 and takes the target page from `getOpenBook().currentPage` after `Enter`. Only the one
   line that asserts that page (1235 or 1200) waits for the decision.
2. **`getPageKind` when `getTextContent()` fails isn't defined** (small learner decision). PDF.js
   usually skips content-stream errors, but a reject is possible. Suggested: `getPageKind`
   rejects (the failure isn't cached; one log line with the page number and the error name, D10).
   `PageCanvas` then treats the page as `text` (today's look, F-005's normal filter), and the
   render isn't blocked. The plan is written this way. Test U5 waits for the decision.
3. **Wording, no hold:**
   - Backlog item (2) names `F003_AC5_lonePageLikeAPair`. That test is a **unit** test in
     `src/renderer/src/lib/spread-layout.test.ts`, not in `book-spread.spec.ts` as the spec's
     Test plan says. The 900 × 1000 case goes into that unit test, where code-review-F-003 put
     it. Only the reduced-motion change goes into `book-spread.spec.ts`.
   - AC-1 says "press `→` … `←` going back, in both reading directions". In right-to-left `→`
     goes back (F-004 AC-2), so the tests use the **forward and back key of each direction**
     (`forwardKey` / `backKey` in `e2e/helpers/navigation.ts`).

Planned contract updates (not spec problems):
- The book view now mounts up to 10 page canvases, and 8 of them are hidden. Existing e2e that
  count or pick `[data-testid="page-canvas"]` across the whole page are narrowed to the shown
  spread (see Files). The same pages and the same assertions are checked, so no test is weakened.
- `docs/backlog.md` still has the `APP_OPTIONS` line. It's already done
  (`scripts/lib/pdfjs-node.mjs:10` imports `src/shared/pdfjs-options.mjs`). The main session
  removes that line at Gate 2, along with the other `→ F-024` lines (step 8).

## 1. Summary

The book view keeps a **render window**: the shown spread plus up to 2 spreads on each side are
mounted and rendered. The neighbours are hidden (`visibility: hidden`, `aria-hidden`), so a page
turn inside the window shows canvases that are already drawn. Neighbours start rendering only
after the shown spread has rendered or failed. A resize or a pixel-ratio change starts that
order again. When a page leaves the window, its canvas is set to 0 × 0 and unmounted, and
`releasePage` cancels its render and calls PDF.js `page.cleanup()`. `getPageSizes` also cleans
up each page. `PdfDocument.getPageKind` marks each page `text` or `scanned` and caches the
answer. `PageCanvas` asks for the kind alongside the render and shows it (`data-page-kind`) in
the same commit as `rendered`, so F-005 can choose a filter before the first paint. New e2e
tests prove pre-rendered page turns, a bounded memory, the 1 s go-to and the 3 s cover on every
book.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `src/renderer/src/pdf/engine.ts` | changed | `EnginePage.getTextContent()`, `EnginePage.cleanup()` |
| `src/renderer/src/pdf/pdfjs.ts` | changed | `adaptPage` passes both through |
| `src/renderer/src/pdf/types.ts` | changed | `PageKind`; `PdfDocument.getPageKind` |
| `src/renderer/src/pdf/pdf-api.ts` | changed | Pages by number, renders by page, kind cache; `releasePage`; `getPageSizes` cleans up; `destroy` releases first |
| `src/renderer/src/pdf/index.ts` | changed | Exports `releasePage` |
| `src/renderer/src/pdf/test-support/fake-engine.ts` | changed | Options `texts`; `cleanupCalls`; `textContentCalls`; `getTextErrors` |
| `src/renderer/src/pdf/pdf-api.test.ts` | changed | U1–U6 |
| `src/renderer/src/lib/render-window.ts` (+ `.test.ts`) | new | `windowSpreadIndexes`, `renderWindow`, `pageRequestKey`, `neighboursMayRender`, `PageState`, `PageReport`; U7–U9 |
| `src/renderer/src/features/book-spread/page-releaser.ts` (+ `.test.ts`) | new | `createPageReleaser` (imports types only, so it runs in Node); U10 |
| `src/renderer/src/features/book-spread/rendered-pages.ts` | new | `renderedPagesIn(root)`: the DOM read behind the test hook |
| `src/renderer/src/features/page-canvas/page-canvas.tsx` | changed | `active`, `onReport`, the kind before `rendered`, `data-page-kind`, canvas set to 0 × 0 on unmount |
| `src/renderer/src/features/book-spread/book-view.tsx` | changed | Mounts the window, hides the neighbours, gates them, releases pages that leave |
| `src/renderer/src/features/open-book/test-hook.ts` | changed | `getPageKind(n)`, `renderedPages()` |
| `src/renderer/src/main.tsx` | changed | Passes `renderedPages: () => renderedPagesIn(document)` to `installTestHook` |
| `src/shared/e2e.ts` | changed | The 2 hook methods (the tester adds them as written here) |
| `src/renderer/src/lib/spread-layout.test.ts` | changed | Backlog (2): `F003_AC5_lonePageLikeAPair` gains the width-limited 900 × 1000 case |
| `e2e/smooth-paging.spec.ts` | new | F-024's e2e, E1–E8 (E3 and E6 tagged `@slow`) |
| `e2e/helpers/render-window.ts` | new | `renderedPages`, `pageKind`, `waitWindowIdle`, `watchCanvasLog` / `canvasLog` / `logMark`, `watchRenderedMax`, `workingSetMB`, `openUntilCoverRendered`, `pressEnterTimed` |
| `e2e/helpers/book-spread.ts` | changed | `waitRendered` counts only canvases inside `[data-testid="spread-page"]` |
| `e2e/open-book.spec.ts` | changed | `boxes()` (l.40) and the `page-canvas` selectors at l.278–331 and l.351 are narrowed to `[data-testid="spread-page"] [data-testid="page-canvas"]` |
| `e2e/open-ui.spec.ts` | changed | l.70: the same narrowing |
| `e2e/book-spread.spec.ts` | changed | Backlog (3): `F003_ui_spreadInThemes` calls `window.emulateMedia({ reducedMotion: 'reduce' })` first |

Not changed: `lib/spreads.ts`, `features/navigation/*`, `stores/open-book-store.ts` (kinds live in
the document's cache, not the store), `load-page-sizes.ts`, the render harness (it uses
`PageCanvas` with the defaults).

## 3. Interfaces

```ts
// pdf/types.ts
export type PageKind = 'text' | 'scanned'
// in PdfDocument:
/** 'text' when the page's getTextContent() has at least one non-whitespace character (/\S/),
 *  else 'scanned'. Computed on first request, cached per document; a failure rejects and is not
 *  cached (spec problem 2). Rejects with RangeError for a page outside 1…pageCount. Never logs
 *  text (D10). */
getPageKind(pageNumber: number): Promise<PageKind>

// pdf/engine.ts
export interface EngineTextContent { readonly items: ReadonlyArray<unknown> }
// in EnginePage:
getTextContent(): Promise<EngineTextContent>
/** PDF.js PDFPageProxy.cleanup(): frees the page's objects (PDF.js waits if a render is running). */
cleanup(): void

// pdf/pdf-api.ts: in PdfApi
/** Cancels every unfinished render of the page (any canvas), then calls cleanup() on the page if
 *  this document loaded it (render, sizes or kind); a never-loaded page loads nothing. No-op on a
 *  destroyed document. TypeError for a document not loaded here (a caller bug, as renderPage). */
releasePage(doc: PdfDocument, pageNumber: number): void
// DocumentState gains: pages: Map<number, EnginePage>; pageRenders: Map<number, Set<ActiveRender>>;
//                      kinds: Map<number, Promise<PageKind>>
// getPageSizes: after reading each page's size, cleanup() that page (same result, same cache).
// destroy(): cancel renders → cleanup() every loaded page → task.destroy() (edge: new book).
// An item counts as text only if it is an object with a string `str` matching /\S/ (marked-content
// items have no `str`).

// pdf/index.ts
export const releasePage: (doc: PdfDocument, pageNumber: number) => void

// lib/render-window.ts
import type { Spread } from './spreads'
export const RENDER_RADIUS = 2
/** Spread indexes in render order: shown, next 1, previous 1, next 2, previous 2 ("next" = reading
 *  order); only indexes in 0…count-1. shownIndex outside 0…count-1 → []. */
export function windowSpreadIndexes(spreadCount: number, shownIndex: number, radius?: number): number[]
/** The spec's renderWindow: the pages of those spreads, each spread's `pages` in reading order. */
export function renderWindow(spreads: readonly Spread[], shownIndex: number, radius?: number): number[]
export type PageState = 'loading' | 'rendered' | 'error'   // moved here from page-canvas.tsx
export interface PageReport { state: PageState; key: string }
/** Same CSS size and pixel ratio → same key (PageCanvas and BookView both use it). */
export function pageRequestKey(cssWidth: number, cssHeight: number, dpr: number): string
/** true when `shown` isn't empty and every shown page has a report with its current key and a
 *  state of 'rendered' or 'error'. A resize changes the keys, so it is false again at once. */
export function neighboursMayRender(
  shown: ReadonlyArray<{ page: number; key: string }>,
  reports: ReadonlyMap<number, PageReport>
): boolean

// features/book-spread/page-releaser.ts
export interface PageReleaser { update(windowPages: readonly number[]): void }
/** Calls release(page) once for each page in the previous update that isn't in this one. */
export function createPageReleaser(release: (pageNumber: number) => void): PageReleaser

// features/book-spread/rendered-pages.ts
/** Pages in [data-testid="book-view"] whose page-canvas has data-state="rendered" and a canvas
 *  with width > 0, ascending, no duplicates. */
export function renderedPagesIn(root: ParentNode): number[]

// features/page-canvas/page-canvas.tsx: PageCanvasProps gains
/** F-024: false → no render or kind request starts (state 'loading'). Once a request has started
 *  it is latched: turning false never cancels it or redraws a rendered canvas. Default true. */
active?: boolean
/** F-024: called with { state, key: pageRequestKey(cssWidth, cssHeight, dpr) } whenever either
 *  changes (read through a ref, so a new callback identity doesn't re-run anything). */
onReport?(pageNumber: number, report: PageReport): void

// src/shared/e2e.ts: BookReaderTestHook gains
/** F-024: the open book's page kind; rejects with no book open or a page outside the book. */
getPageKind(n: number): Promise<'text' | 'scanned'>
/** F-024: renderedPagesIn(document). */
renderedPages(): number[]
```

**`PageCanvas` behavior.** When a request is allowed to run, it starts `renderPage` and
`doc.getPageKind(n)` together. `rendered` is set only when both have finished, and in the same
state update as the kind, so `data-page-kind` and `data-state="rendered"` arrive in one commit.
A kind that fails counts as `text` (spec problem 2). A render that fails gives `error` (no kind
attribute). Latch hint: `const [startedId, setStartedId] = useState(-1)`; during render,
`if (active && canRender && startedId !== requestId) setStartedId(requestId)`; the render effect
depends on `startedId === requestId`, not on `active`. On unmount, set the canvas element
(captured when the effect ran) to `width = height = 0`.

**`BookView` behavior.** `idx = windowSpreadIndexes(spreads.length, index)`. Each spread is laid
out with `layoutSpread(spreads[i], sizes, area, SPREAD_LAYOUT)`. Wrappers are rendered in
render-window order, keyed `${view}:${page}` as today, so a page keeps its element when the
window moves. The shown spread's wrappers keep `data-testid="spread-page"`. Neighbours get
`data-testid="window-page"`, `aria-hidden="true"` and `visibility: hidden`, and keep
`data-page` / `data-side`. `dpr = useDevicePixelRatio()`. A `Map<number, PageReport>` is kept in
state and reset with the document (`view`). The shown pages always get `active`; the neighbours
get `active = neighboursMayRender(shownWithKeys, reports)`. One `PageReleaser` per `view`; an
effect on the window's page list calls `releaser.update(pages)` with `n => releasePage(doc, n)`.
React runs the removed `PageCanvas` cleanups first (cancel, then 0 × 0), then this effect.

**F-005 fit.** F-005 reads the kind from `PageCanvas`'s state (or `data-page-kind`) and picks
`--page-filter` or `--page-filter-scanned`. The kind is there in the commit that removes the
placeholder, so there is no frame with the wrong filter. E7 proves this for `scanned.pdf`.

## 4. Steps

| # | Do | ACs | Check |
|---|---|---|---|
| 1 | `pdf/`: engine + `adaptPage` additions; fake engine options; `pdf-api` maps, `releasePage`, `getPageSizes` cleanup, `getPageKind` + cache, `destroy` releases first; `index.ts` export | 2, 6, edge | U1–U6 pass; `typecheck` |
| 2 | `lib/render-window.ts` | 2 | U7–U9 pass |
| 3 | `page-releaser.ts`, `rendered-pages.ts` | 2 | U10 passes |
| 4 | `PageCanvas`: `active` latch, `onReport`, kind with the render, `data-page-kind`, 0 × 0 on unmount | 2, 6, 7 | Harness specs still pass (`page-canvas`, `render-pages`, `render-errors`, `render-ui`) |
| 5 | `BookView`: window, hidden neighbours, gate, releaser | 1, 2, 7 | E1, E2, E8; then `book-spread`, `navigation`, `open-book`, `open-ui`, `reopen` |
| 6 | Test hook + `main.tsx` | 6 | E7; `test-mode-off.spec.ts` |
| 7 | **Measure early**: run E4 and E5 (quick), then `BOOK_READER_FULL=1` E3 and E6. Copy the numbers from `test-results/f024/*.json` into the handoff | 3, 4, 5 | See Risks R1–R2 if a limit is missed |
| 8 | Backlog: U11 and the reduced-motion change are tester work. At Gate 2 the main session removes the three `→ F-024` lines, adds the spec's "Out" items that aren't there yet (worker rendering with OffscreenCanvas; saving page kinds), and rewrites the `useWasm` line as an untagged item: "revisit only if a real scanned page takes over 1 s; needs `'wasm-unsafe-eval'`" | backlog | `check-ac -- F-024` passes |

## 5. Tests

Fixtures: `test-fixtures/books/` (DeepWork, javabook, Buddha, java precisely, all books for E6) and
`generated/` (`scanned.pdf`, `mixed-scanned.pdf`, `two-pages.pdf`). Every e2e test launches a fresh
app (`launchApp`, device scale factor 1), sets the content size to **1600 × 900**
(`setContentSize` + `expectInnerSize`, which fails clearly on a smaller screen), and ends with
`requests(app).blocked` equal to `[]` and `expectNoPageErrors` (no error placeholder anywhere, no
console error).

### Unit

| Id | Name | File | Asserts |
|---|---|---|---|
| U1 | `F024_AC2_releasePageCancelsThenCleansUp` | `pdf/pdf-api.test.ts` | A render of page 3 still running: `releasePage(doc, 3)` makes its `done` 'cancelled', and `cleanup` runs once, after the task's `cancel`. A never-loaded page: no `getPage`, no throw. After `destroy()`: no throw, no `cleanup` |
| U2 | `F024_AC2_pageSizesReleaseEachPage` | same | Same sizes as before; `cleanupCalls` holds each page once |
| U3 | `F024_AC6_pageKindFromText` | same | Table: no items → scanned; `' '`, `'\n'`, `' '` only → scanned; marked-content items without `str` → scanned; one `'a'` → text |
| U4 | `F024_AC6_pageKindCachedPerDocument` | same | Two calls for page 2 → one `getTextContent`; page 0 and `pageCount + 1` reject with RangeError |
| U5 | `F024_AC6_pageKindFailureNotCached` *(after spec problem 2)* | same | `getTextContent` rejects → `getPageKind` rejects, the warning holds only the page number and the error name, and a second call tries again |
| U6 | `F024_edge_destroyReleasesBeforeDestroy` | same | With a render running and pages 1–2 loaded, `destroy()` cancels the render and calls each loaded page's `cleanup` before `loadingTask.destroy` |
| U7 | `F024_AC2_renderWindowTable` | `lib/render-window.test.ts` | From `computeSpreads`: the middle of DeepWork-like sizes → 5 spreads (10 pages); index 0 and the last index → 3 spreads; 1-page and 2-page books → just what exists; single mode → 5 pages; wide pages alone → one page per spread; `ltr` and `rtl` give the same list; index −1 or `length` → [] |
| U8 | `F024_AC2_renderOrderShownFirst` | same | Index 5 → pages of spreads 5, 6, 4, 7, 3, in that order, each spread's pages in reading order |
| U9 | `F024_AC2_neighboursWaitForShownSpread` | same | false: a shown page is `loading`, has no report, or has an old key (resize); true: all shown are `rendered`, or one `rendered` and one `error`; `[]` → false |
| U10 | `F024_AC2_releasedOnceWhenPageLeaves` | `features/book-spread/page-releaser.test.ts` | First update → no calls; a window that moves → one call per page that left; the same window again → none; a page that leaves, comes back and leaves again → released again |
| U11 | `F003_AC5_lonePageLikeAPair` (extended) | `lib/spread-layout.test.ts` | The same assertions in a 900 × 1000 area (width-limited), and the lone page stays inside the margins |

### E2E: `e2e/smooth-paging.spec.ts`

Shared observer (`watchCanvasLog`): a MutationObserver (childList + `data-state` / `data-testid` /
`data-page-kind` attributes, subtree) records `{ page, state, kind, shown, t: performance.now() }`
for every page canvas in the book view, including newly mounted ones. A remount shows up as a
new `loading` entry. `logMark()` returns the log length plus each page's last state at that
moment.

| Id | Name | Fixture | Asserts |
|---|---|---|---|
| E1 | `F024_AC1_turnsArePrerendered_bothDirections` | DeepWork.pdf | For `ltr` then `rtl` (`setDirection`): `setCurrentPage(2)`, then `waitWindowIdle` = rendered pages equal [1…7]. Then 6 forward presses and 6 back presses, one every 500 ms. For each press, the newly shown spread ([4,5] … [14,15], then back to [2,3]) was `rendered` at the mark, and its log after the mark has no `loading` |
| E2 | `F024_AC2_atMostTenRenderedShownFirstAndFreed` | javabook.pdf | `watchRenderedMax` (in the page, on every mutation) stays ≤ 10 for the whole test. A handle to page 1's `<canvas>`: after 4 forward presses (300 ms apart) page 1 has left, and the handle is not connected or 0 × 0. `setCurrentPage(700)`: both [700, 701] reach `rendered` before any neighbour does, then idle = [696…705] |
| E3 | `F024_AC3_memoryFlatOver300Spreads @slow` | javabook.pdf | First spread; 300 forward presses with `dispatchKeys` at 250 ms (offsets recorded). After presses 10, 50, 100 … 300: `currentPage` = 2 × n, the window is idle, then `workingSetMB(app)`. Every sample < 1024 MB; sample(300) − sample(10) ≤ 150 MB. Samples written to `test-results/f024/memory.json` |
| E4 | `F024_AC4_goTo1200Within1s` | javabook.pdf | First spread; Ctrl+G, fill "1200", then `pressEnterTimed` (a capture `keydown` listener stamps Enter in the page). Each page of the spread now shown reaches `rendered` within 1000 ms of that stamp (from the log); `workingSetMB` < 1024. The target page line waits for spec problem 1 |
| E5 | `F024_AC5_quickBooksCoverEndHome_bothDirections` | Buddha, java precisely | For each direction and each book: `openUntilCoverRendered` ≤ 3000 ms. `End`: the shown spread holds page `pageCount`, all its pages are `rendered`, and no `page-error` is in it. `Home`: [1] is `rendered`. `blocked` = []. Timings go to `test-results/f024/timings.json` |
| E6 | `F024_AC5_allBooksCoverEndHome_bothDirections @slow` | all 17 (`BOOK_PAGES`) | The same as E5 for every book; timeout 30 min |
| E7 | `F024_AC6_pageKindsThroughHook` | mixed-scanned, scanned, two-pages | `getPageKind` 1–6 of mixed = text, text, scanned, scanned, text, scanned; scanned 1–6 all scanned; two-pages 1–2 text. On `scanned.pdf`, every log entry with `state: 'rendered'` has `kind: 'scanned'` (the F-005 first-paint hand-off) |
| E8 | `F024_AC7_scannedTurnsPrerendered_bothDirections` | scanned.pdf, mixed-scanned.pdf | Each book, each direction: `setCurrentPage(2)`, idle = [1…6]; press forward → [4,5], then back → [2,3]; each newly shown spread was `rendered` at the mark and has no `loading` after it |

`openUntilCoverRendered(window, path)` runs a single `evaluate`. It installs the observer, takes
`t0`, calls `__bookReaderTest.openPath`, and resolves when the shown page 1 is `rendered` (or
after 10 s). It returns `{ outcome, openMs, layoutMs, coverMs }`: `openPath` resolved, the first
`spread-page` appeared, and page 1 rendered, all measured in the page. That gives the breakdown
for R1 without adding any timing code to the app.

### E2E changed (backlog)
- `F003_ui_spreadInThemes` (`e2e/book-spread.spec.ts`): `emulateMedia({ reducedMotion: 'reduce' })`
  before the theme loop. The assertions stay as they are.

**Specs to run for this feature:** `e2e/smooth-paging.spec.ts` (owned), plus the specs that cover
the code it changes: `book-spread`, `navigation`, `open-book`, `open-ui`, `reopen` (BookView),
`page-canvas`, `render-pages`, `render-errors`, `render-ui` (PageCanvas, pdf-api through the
harness; `F002_AC5_pageSizesFast` keeps getPageSizes under 2 s), `test-mode-off` (the hook). Then
`BOOK_READER_FULL=1 npm run test:e2e -- e2e/smooth-paging.spec.ts --grep @slow` once, for E3 and
E6 (the exit-criteria row).

Totals: **11 unit** (10 new + 1 extended; U5 waits for spec problem 2), **8 new e2e** (2 `@slow`),
1 changed e2e, and selector narrowing in 3 existing files.

## 6. Dependencies

None.

## 7. Risks and unknowns

- **R1 Cover within 3 s (AC-5).** The cover's time is: read over IPC, then `loadDocument`, then
  `getPageSizes` for every page (javabook ~1–2 s, F-002 AC-5), then page 1's render and kind.
  javabook and the 61 MB alla-prima PDF are the tight ones. How it's measured reliably: in the
  page, with `performance.now()` and a MutationObserver, not Playwright polling (which adds up to
  100+ ms). Each book is opened cold, with no warm-up read. `workers: 1`, and no other test runs
  at the same time. Run on mains power with nothing heavy open.
- **R2 Memory (AC-3, AC-4).** `app.getAppMetrics()` sums `memory.workingSetSize` in KB over every
  process (main, renderer with the PDF.js worker thread, GPU, utility). MB = 1024 KB and
  GB = 1024 MB, as Task Manager shows them. Reliability: a fresh app per test; DPR 1; a fixed
  1600 × 900 area; each sample taken in the same state (the expected page shown and the window
  idle). The baseline is after spread 10, when the window is already full, so the difference
  measures growth, not the window filling up. **No forced GC** (`--expose-gc`): it would hide
  growth the reader would really see. Likely causes if growth is over 150 MB: canvases not set
  to 0 × 0, `releasePage` not called, or PDF.js worker caches (fonts, images) that
  `page.cleanup()` doesn't free. The builder may then add a document-level
  `engineDoc.cleanup()` inside `pdf/`, only while no render is running, with no change to the
  public interface. AC-1 and AC-4 must still pass, and the builder reports the change in the
  handoff.
- **If a limit (3 s, 1 s, 150 MB, 1 GB) is missed:** record the measured numbers and the
  breakdown; look for an in-scope cause (the gate not holding neighbours back, the kind request
  delaying `rendered`, the cleanup cost in `getPageSizes`). Never raise a limit, add retries, add
  warm-up runs, force GC or add settle time the spec doesn't describe. The builder may rerun the
  spec once to tell noise from a steady miss, and reports both runs. A test that passes only on
  the rerun is reported as flaky, not as passed. If it is still over, stop and report to the main
  session for the learner. Laying out the cover before every page size is known would change
  F-003's built flow, so it needs a decision first.
- **R3 Kind cost.** `getTextContent` parses the same content stream as the render, in the same
  worker, so the shown page's `rendered` may come later. If R1 or E4 misses because of it, the
  fix inside the spec is to stop extraction at the first non-whitespace character
  (`streamTextContent()` and cancel the reader). The result stays the same.
- **R4 The latch in `PageCanvas`.** Without it, every page turn into a spread that isn't drawn
  yet would make the neighbours inactive. That re-runs their effects, which redraws rendered
  canvases (a blank canvas while `data-state` still says `rendered`). E1 and E8 would only catch
  this by chance, so the code-reviewer should check it.
- **R5 Hidden canvases stay drawn.** `visibility: hidden` stops painting but keeps the canvas's
  bitmap. Moving a keyed node in the DOM (render-window order) keeps its pixels too. E1 proves
  both, because no new `loading` entry appears.
- **R6 RTL and wide pages.** The window counts spreads, so wide pages and single-page mode need no
  special case (U7). A direction change keeps every size, so no key changes and nothing redraws.
