# Plan: F-032 Tiled rendering above fit (memory budget)

2026-11-29 · planner (Team C) · spec `docs/features/F-032-tiled-rendering.md` (ready) · release v0.6
"Memory" (ROADMAP) · branch `feature/F-032-tiled-rendering` (F-020 is merged: eeb067e)

## Spec problems

None blocks the plan. Clarifications and process notes (the main session may change them):

- **P1 No release doc.** `docs/releases/` has no `v0.6.md`; ROADMAP "v0.6 Memory" is the only
  release text. The plan uses the spec's ACs and measurement rule as the exit criteria. The main
  session may add `docs/releases/v0.6.md` at the gate (not part of this branch).
- **P2 Step 0 is not all quick.** S2 and S4 measure today's code (minutes each). S1 needs a
  throwaway prototype of detail drawing (about an hour, WIP commit, then dropped), and S3 needs S1
  and the chosen S2 option built, so it can't run before tests. The plan runs S2, S4 and S1 first
  (as the spec asks, they can stop the feature) and S3 at Step 10 after the build. S3 can't force a
  learner decision: the spec's rule decides (kept if 50 MB lower in both runs, else "won't do").
- **P3 Missing from "Changes to earlier specs"** (the planner's grep, as the spec asks):
  `e2e/highlight-geometry.spec.ts` `waitSharp` (used by `F008_AC2_coversInkAtThreeZooms` and
  `F008_AC2_rotatedPageS4` at 200%) waits until the first page canvas has `pixelWidth ≈ cssWidth`.
  Above fit the first canvas is the backdrop (zoom-independent size), so it would never be sharp.
  Amended like F006_AC2: above fit it reads the detail canvas (`pageDrawing`) and waits for
  `|pixelWidth − round(region.width × dpr)| ≤ 1` and the detail covering the text's box. Same
  strictness.
- **P4 `needsDetailRedraw`'s "zoom".** The plan stores the page box's CSS size as the zoom
  (`box: Size`): it changes exactly when the zoom changes, including fit width and mixed sizes.
- **P5 The 16 MP detail cap.** `detailRegion` keeps the 25% margin; if `region × dpr²` would pass
  16,777,216 the caller retries with margin 0, and only if the visible area itself passes it (a
  visible area over ~7.4 M CSS px at dpr 1.5: no screen today) renders at the 16 MP cap.
- **P6 AC-3's "a sample per press without pausing".** `app.getAppMetrics()` lives in main, so
  F032_AC3 samples with a main-side 250 ms timer started with the first press (one sample per
  press tick); sample *i* belongs to spread *i*.
- **P7 AC-6 and the backlog lesson.** AC-6 changes five memory tests of other features (test-only).
  The lesson "test-only items go to the fast lane" would move it out, but AC-6 is an AC of a
  `ready` spec and AC-1–AC-3 need the same per-process helper, so it stays here, kept mechanical:
  one helper, each test writes `byType` next to its total, no limit changes.
- **P8 AC-6 "unit (byType sums)".** The grouping lives in `e2e/helpers/` (Vitest includes only
  `src/**`). `workingSetByType` itself throws when the parts don't add up to the total within
  1 MB, and `F032_AC6` checks it in a running app; no separate unit test.

## Summary

Above fit (radius 0: fit width or a percent larger than fit spread) each shown page draws its
existing canvas as a **backdrop** (the whole page at 100% × dpr, at most 2 MP, never redrawn by a
zoom step) plus one **detail canvas** for the visible part plus 25% margins at full device
resolution, redrawn 100 ms after the last scroll, zoom, pan or resize event and only when needed.
At or below fit nothing changes. Memory tests record working set per process; one GPU-process
targets (learner, 2026-11-29): AC-1 (400%) below 1100 MB, AC-2 (200% with text layers) below
960 MB; fast paging at fit (old AC-3) is out and stays a known limit, so no GPU-process lever is
built (S2 done, no option chosen).

## Files

| File | Change |
|---|---|
| `src/renderer/src/lib/detail-region.ts` (+ `.test.ts`) | New, pure: `Rect`, `detailRegion`, `needsDetailRedraw`, `backdropScale`, constants |
| `src/renderer/src/pdf/types.ts` | `RenderSize.region?: Rect` |
| `src/renderer/src/pdf/pdf-api.ts` (+ `pdf-api.test.ts`) | `renderPage` with `region`: pixel size, transform, validation, style untouched |
| `src/renderer/src/lib/render-size.ts` | `regionRenderTransform` (pure, next to `renderTransform`) |
| `src/renderer/src/features/page-canvas/detail-drawer.ts` (+ `.test.ts`) | New: non-React controller for one page's detail canvas (start, cancel, free) |
| `src/renderer/src/features/page-canvas/page-canvas.tsx` | Backdrop mode (`detail` prop), detail canvas, `data-region`, freeing |
| `src/renderer/src/features/book-spread/use-settled-view.ts` | New hook: the visible area 100 ms after the last scroll/zoom/resize/dpr/turn |
| `src/renderer/src/features/book-spread/book-view.tsx` | Passes `detail` props (page box in content, settled view, `active`) when radius is 0 |
| `src/renderer/src/features/book-spread/page-drawing.ts` | New: DOM read behind the hook's `pageDrawing(n)` |
| `src/shared/e2e.ts`, `features/open-book/test-hook.ts`, `src/renderer/src/main.tsx` | Test hook `pageDrawing` (test mode only) |
| `src/main/chromium-switches.ts` (+ `.test.ts`) | New: the switch list (empty unless S2 picks (b)) and the forbidden names |
| `src/main/index.ts` | Applies `chromiumSwitches()` before `ready` |
| S2's lever (c) or (d), if chosen | `page-canvas.tsx` (d: free a leaving canvas one frame later) or `book-view.tsx` + `lib/render-size.ts` (c: neighbour pixel cap) |
| `e2e/helpers/render-window.ts` | `workingSetByType`, `startMemorySampler`/`stopMemorySampler`; `workingSetMB` returns `total`; canvas log ignores `page-detail` |
| `e2e/helpers/memory-rule.ts` | New: `memoryRuleVerdict`, `level` (median of 21) |
| `e2e/helpers/detail.ts` | New: `pageDrawing`, `watchCoverage`/`coverageReport` (rAF), `watchDrawCounts`, `detailMatchesBackdrop` |
| `e2e/detail-drawing.spec.ts` | New (F-032 owns): AC-4, AC-5, AC-6, AC-8, AC-9, Security e2e |
| `e2e/memory-budget.spec.ts` | New (F-032 owns), `@slow`: AC-1, AC-2 |
| `e2e/zoom.spec.ts`, `e2e/highlight-geometry.spec.ts` | Amended tests ("Changes to earlier specs", P3) |
| `e2e/smooth-paging.spec.ts`, `e2e/highlight-memory.spec.ts`, `e2e/ocr.spec.ts`, `e2e/search.spec.ts`, `e2e/helpers/library.ts` | AC-6: samples gain `byType` (limits unchanged) |
| `docs/stack.md` | Only if S2 picks (b): the switch, its value, the S2 numbers |
| `docs/plans/F-032-plan.md` | "Spike results" filled in at Step 0 and Step 10 |

## Interfaces

```ts
// lib/detail-region.ts (pure)
export interface Rect { x: number; y: number; width: number; height: number }
export const DETAIL_MARGIN_RATIO = 0.25
export const BACKDROP_MAX_PIXELS = 2_000_000
export const DETAIL_MAX_PIXELS = 16_777_216 // = MAX_RENDER_PIXELS
export const DETAIL_SETTLE_MS = 100
/** pageBox and visibleArea in the same (content) CSS px; result in CSS px of the page box, each
 *  edge snapped outward to a multiple of 1/dpr, clamped to [0, box]; null when they don't meet. */
export function detailRegion(pageBox: Rect, visibleArea: Rect, dpr: number, marginRatio = DETAIL_MARGIN_RATIO): Rect | null
/** detailRegion with margin 0.25, else 0 if region × dpr² > maxPixels (P5). */
export function detailRegionWithinCap(pageBox: Rect, visibleArea: Rect, dpr: number, maxPixels = DETAIL_MAX_PIXELS): Rect | null
export interface DrawnDetail { region: Rect; box: Size; dpr: number }
/** `area`: the visible part of the page (no margin), page-box px; null = off screen. */
export interface VisibleDetail { area: Rect | null; box: Size; dpr: number }
/** True when drawn is null and area isn't, when box or dpr differ, or when area isn't inside drawn.region (1e-6 slack). False when area is null. */
export function needsDetailRedraw(drawn: DrawnDetail | null, visible: VisibleDetail): boolean
/** Device px per CSS px at 100% for the backdrop: min(dpr, sqrt(maxPixels / (w × h))). No zoom input. */
export function backdropScale(pageSizeAt100: Size, dpr: number, maxPixels = BACKDROP_MAX_PIXELS): number

// lib/render-size.ts
/** Transform for drawing `region` of a page shown at `box` CSS px onto a canvas of `pixels`:
 *  [sx·box.w/page.w, 0, 0, sy·box.h/page.h, −region.x·sx, −region.y·sy], sx = pixels.w/region.w. */
export function regionRenderTransform(page: Size, box: Size, region: Rect, pixels: Size): [number, number, number, number, number, number]

// pdf/types.ts
export interface RenderSize { cssWidth: number; cssHeight: number; maxPixels?: number; region?: Rect }
// With region: canvas = canvasPixelSize(region.w, region.h, dpr) (then maxPixels if given);
// canvas.style is NOT touched (the caller places it); RangeError for a region that isn't finite,
// positive, or inside [0, cssWidth] × [0, cssHeight] (1e-6 slack). Without region: as today.

// features/page-canvas/detail-drawer.ts (no React; RenderCanvas-typed, unit-tested with the fake engine)
export interface DetailInput { doc: PdfDocument; pageNumber: number; box: Size; pageBox: Rect; visibleArea: Rect; dpr: number }
export interface DetailDrawer {
  update(input: DetailInput): void // redraws only if needsDetailRedraw; cancels the running render first
  release(): void                   // cancels, then canvas 0 × 0, forgets `drawn`
  drawn(): DrawnDetail | null       // the finished region (null until a render ends)
}
export function createDetailDrawer(deps: { canvas: RenderCanvas; render: typeof renderPage; onDrawn(d: DrawnDetail | null): void }): DetailDrawer

// PageCanvas: new optional prop (absent = today's behaviour, at or below fit)
detail?: {
  pageAt100: Size        // sizes[n − 1] × CSS_PX_PER_POINT
  pageBox: Rect          // the page box in content px
  settled: { visibleArea: Rect; seq: number } | null  // from useSettledView; null until the first settle
  active: boolean        // every shown page's backdrop finished (BookView's neighboursMayRender of the shown pages)
}

// features/book-spread/use-settled-view.ts
export function useSettledView(areaRef: RefObject<HTMLDivElement>, deps: { enabled: boolean; trigger: string }): { visibleArea: Rect; seq: number } | null
// `trigger` = `${view}:${index}:${contentWidth}:${contentHeight}:${area.width}:${area.height}:${dpr}`; a scroll
// event or a trigger change restarts one 100 ms timer; on fire it reads scrollLeft/Top, clientWidth/Height.

// shared/e2e.ts (BookReaderTestHook)
pageDrawing(n: number): { placeholder: boolean; backdrop: { pixels: number; covers: HookBox } | null; detail: { region: HookBox; pixelWidth: number; pixelHeight: number } | null }

// src/main/chromium-switches.ts
export const FORBIDDEN_SWITCHES: readonly string[] // 'no-sandbox', 'disable-gpu-sandbox', 'in-process-gpu', 'disable-web-security'
export function chromiumSwitches(): ReadonlyArray<{ name: string; value: string }> // [] unless S2 picks (b)

// e2e/helpers
export async function workingSetByType(app): Promise<{ total: number; byType: Record<'Browser' | 'Tab' | 'GPU' | 'Utility' | 'Other', number> }> // MB; throws if |Σ byType − total| > 1
export async function startMemorySampler(app, intervalMs: number): Promise<void>
export async function stopMemorySampler(app): Promise<Array<{ t: number; total: number; byType: … }>>
export function memoryRuleVerdict(samples: number[], limit: number): { max: number; allowance: number | null; pass: boolean; reason: string } // < limit (AC-1 1100, AC-2 960); one in [limit, limit + 20) allowed and reported; >= limit + 20 or two fail
export function level(samples: number[], from: number, to: number): number // median of samples[from..to], 21 values
```

DOM contract above fit: inside `[data-testid="page-canvas"]`, in this order: the main canvas with
`data-testid="page-backdrop"` (class `!size-full` so CSS stretches it to the box over the inline
size renderPage writes), the detail canvas `data-testid="page-detail"` (absolute, `left/top/width/
height` in % of the box from its drawn region, so a zoom stretches it until the redraw;
`data-region="x,y,w,h"` set when its render ends), then placeholder/error, then the stale copy.
Both canvases: `pointer-events-none`, the page's filter. Backdrop request key
`${n}:backdrop:${w100}:${h100}:${dpr}` (no box size), so a zoom step above fit starts no backdrop
render; `onReport` keeps `pageRequestKey(css…)` with the backdrop's state. `renderedPagesIn`
(first canvas, width > 0) then counts a page with a drawn backdrop, as the spec asks.

## Steps

0. **Spikes: S1 and S2 are DONE (2026-11-29, results below); do not run them again. S3 and S4 as listed.** (Original: main session, quiet laptop, `BOOK_READER_FULL=1`, each twice, alone; see spikeChecks).**
   S2 (a)(d)(c)(b) on `F024_AC3`'s scenario per process; S4; S1 prototype (WIP commit, then
   dropped). Record numbers under "Spike results" below. Any fail → stop for a decision.
1. **`lib/detail-region.ts`** + its unit tests. AC-4, AC-8. Check: `npm test`.
2. **`regionRenderTransform` and `RenderSize.region`** in `pdf/`. AC-4, AC-7. Check: the fake-engine
   test; `typecheck`.
3. **`detail-drawer.ts`.** `update` computes `detailRegionWithinCap`, asks `needsDetailRedraw`,
   cancels the running handle, calls `render(doc, n, canvas, { cssWidth: box.w, cssHeight: box.h,
   region })`, sets `drawn` on 'rendered'; `release` cancels then 0 × 0. AC-8. Check: unit tests.
4. **PageCanvas backdrop mode.** With `detail`: main canvas renders `{ cssWidth: w100·s/dpr,
   cssHeight: h100·s/dpr, maxPixels: BACKDROP_MAX_PIXELS }` (s = `backdropScale`), key without the
   box; `page-backdrop` testid and `!size-full`. Stale/takeover logic unchanged (a turn copies the
   leaving backdrop). AC-1, AC-4, AC-7. Check: `F006_*` e2e at fit still pass.
5. **Detail canvas in PageCanvas** (a small `useDetailDrawing` inside page-canvas.tsx around the
   drawer): runs only when `detail.active`, state 'rendered', `settled` non-null; `update` on each
   new `settled.seq` or dpr change; `release` on unmount, on `detail` turning undefined (back to
   fit) and on error. Sets `%` placement and `data-region` from `onDrawn`. AC-4, AC-8, AC-9.
6. **BookView + `useSettledView`.** When `radius === 0` pass `detail` to each shown page
   (`active = neighboursActive`, which is "every shown page finished"); hidden window pages get none.
   AC-4 (turn: old page unmounts → its detail freed at once; new backdrop first; scroll reset
   triggers a settle → detail ≤ 500 ms). Check: app by hand at 400%.
7. **Test hook `pageDrawing`** (`page-drawing.ts`, wired like `renderedPages`). AC-4, AC-9.
8. **S2 lever** (the option S2 chose): (d) in PageCanvas's freeing effect (0 × 0 in the next
   `requestAnimationFrame`, cancelled render already); (c) neighbours render with a lower
   `maxPixels` and are redrawn at full size when shown without leaving 'rendered' (see R3); (b)
   `chromiumSwitches()` returns the one switch. Always: `chromium-switches.ts` and `index.ts`
   applies the list with `app.commandLine.appendSwitch` before `whenReady`. AC-3, Security.
9. **e2e helpers** (`render-window.ts`, `memory-rule.ts`, `detail.ts`) and AC-6's `byType` in the
   five memory tests (tester writes; builder fixes only if a helper's contract needs it).
10. **Measure:** S3 (with/without batch-3's pool, by the rule), then AC-1 and AC-2 `@slow` twice,
    alone; fill "Spike results"; `docs/stack.md` if (b). Then typecheck, lint, test, the e2e list.

## Tests

Unit (Vitest):

| Test | File | Asserts |
|---|---|---|
| `F032_AC4_detailRegionSnapsClipsAndCoversShapes` | `lib/detail-region.test.ts` | Fully visible page → whole box; partly → intersection of box and area grown 25%; off screen → null; edges multiples of 1/dpr at dpr 1, 1.25, 1.5, outward, inside box; rotated (landscape box), mixed sizes (two boxes, own regions), wide page alone; `detailRegionWithinCap` drops the margin over 16 MP |
| `F032_AC4_needsDetailRedrawOnlyWhenNeeded` | same | area inside → false; leaves → true; box changes → true; drawn null → true; area null → false |
| `F032_AC4_backdropScaleIgnoresZoomAndCaps2MP` | same | small page → dpr; java-precisely size at 1.5 → ≤ 2 MP; big scan → `w·h·s² ≤ 2,000,000`; same result for any zoom (no zoom input) |
| `F032_AC8_dprChangeNeedsRedraw` | same | same region and box, dpr 1 → 1.5 → true |
| `F032_AC7_regionRenderSizeAndTransform` | `pdf/pdf-api.test.ts` | With region at dpr 1.5: canvas = round(region × 1.5), transform = `regionRenderTransform` (shift −region × 1.5), style untouched; `/Rotate 90` page; invalid region → RangeError, no getPage; no region → F-002's result unchanged |
| `F032_AC8_detailDrawerCancelsAndFrees` | `features/page-canvas/detail-drawer.test.ts` | Fake engine: an update with a new box (zoom), a new visible area (scroll), `release()` (turn, close) and `doc.destroy()` each mid-render → the earlier render's `done` is 'cancelled', its task cancelled, no 'rendered' after release, canvas 0 × 0 after release |
| `F032_Security_switchListPinned` | `src/main/chromium-switches.test.ts` | Exact list (empty, or the one name and value S2 chose); none of `FORBIDDEN_SWITCHES` |

e2e, `e2e/detail-drawing.spec.ts` (dpr 1.5, 1600 × 900 content unless noted):

| Test | Fixture | Asserts |
|---|---|---|
| `F032_AC4_coveredAndSharpOnScrollZoomTurn_bothDirections` | java precisely.pdf, rtl.pdf | For LTR and RTL: `watchCoverage` (each rAF: every shown page has a drawn backdrop or visible stale canvas, never placeholder after first paint) during wheel, arrow keys, scrollbar drag, held `Ctrl+=` 200→400% (`dispatchKeys` repeat, 40 ms), `PageDown`; ≤ 500 ms after each: detail covers the visible part, pixels = round(region × dpr) ±1; `watchDrawCounts`: held zoom → backdrop 0, detail 1. Then single-page mode (800 × 900) and Light/Sepia/Dark: backdrop and detail computed `filter` equal the page's (scanned page of mixed-scanned.pdf too) |
| `F032_AC4_detailMatchesBackdropRotatedAndMixedSizes` | rotated.pdf (pp. 2, 4), mixed-sizes.pdf | `detailMatchesBackdrop`: detail scaled down to the backdrop's same region, mean abs difference ≤ threshold T (from S1), and the same check against a region shifted by 10% of the page width > T |
| `F032_AC5_overlaysAlignAndInteractOverDetail` | highlight-text.pdf, mixed-scanned.pdf (`ocr` = 'auto'), links.pdf | At 200% and 400% after a scroll that redraws the detail: highlight box vs `textRangeBoxes`, search mark vs text, area highlight, OCR word vs `ocrLayerBoxes` within 1 px of each other and of the fit position × scale; a link click lands; text selection and an area drag over the detail work |
| `F032_AC6_metricsByTypeAddUp` | java precisely.pdf | `workingSetByType` in a running app: types present, Σ byType = total ±1 MB; the result file of each F-032 memory run holds `byType` per sample |
| `F032_AC8_closeAndOpenMidRedrawLeaveNoCanvas` | java precisely.pdf, THE-INTELLIGENT-INVESTOR.pdf | At 400%, scroll then close the book within 50 ms (detail running); again with opening another book: every backdrop/detail canvas ever mounted (tracked by a MutationObserver) is 0 × 0, no page error, no "same canvas"/"Rendering cancelled" message; resize and zoom mid-redraw also end with one detail drawn at the new size |
| `F032_AC9_brokenPageShowsPlaceholderOnly` | broken-page.pdf | 200%, spread with p. 7, scrolled: `pageDrawing(7)` = `{ placeholder: true, backdrop: null, detail: null }`, error shown; the other page has backdrop and detail |
| `F032_Security_switchValueInRunningApp` (only if S2 picks (b)) | none | `app.commandLine.getSwitchValue(name)` = the pinned value |

e2e `@slow`, `e2e/memory-budget.spec.ts` (`BOOK_READER_FULL=1`, alone, run twice:
`--repeat-each=2`; each sample written with `byType` to `test-results/f032/<test>-<run>.json`):

| Test | Fixture | Asserts |
|---|---|---|
| `F032_AC1_zoom400ScrollAndTurnUnder1500 @slow` | java precisely.pdf, dpr 1.5, 1600 × 900 | 400%; 10 wheel steps top→bottom, 10 `PageDown`; sample after each step once drawing is idle (20); `memoryRuleVerdict(samples, 1500)` passes (was 1100; fable-decisions-F-032-build.md, 1); each shown page: backdrop ≤ 2,000,000 px, ≤ 1 detail ≤ 16,777,216 px |
| `F032_AC2_zoom200TextLayersUnder960 @slow` | java precisely.pdf | highlight-memory scenario (20 `PageDown`), a sample after each turn once the detail is drawn; rule passes; each turn passes AC-4's coverage watcher |
| (`F032_AC3_*` dropped: AC-3 is out, learner 2026-11-29; `F024_AC3` stays at 1024 MB) | | |

The older checks named by AC-2 and the unchanged F024 checks (`highlight-memory`, `F024_AC1`, `F024_AC3`, `F024_AC4`) run
unchanged in both runs. The rule's cross-run part (allowance used in both runs → fail) is checked
by the main session from the two result files at Gate 2.

Amended existing tests (tester; each stays at least as strict):
- `zoom.spec.ts` `F006_AC2_zoomStepsIndicatorAndCanvasPixels`: above fit reads `pageDrawing().detail`
  and expects round(region × dpr) ±1 and backdrop ≤ 2 MP; at or below fit unchanged.
- `zoom.spec.ts` `F006_AC8_onlyShownSpreadDrawnAndCanvasCappedAt400`: 16 MP on the detail, 2 MP on
  the backdrop; "below css × dpr" → "detail = round(region × dpr)"; the rest unchanged.
- `highlight-geometry.spec.ts` `waitSharp` (P3).
- AC-6: `F024_AC3`, `highlight-memory`, `F019_AC4`, `F011_AC2` (`helpers/library.ts`), `F014_AC4`
  write `byType` per sample; limits unchanged.

e2e files to run for this feature: `detail-drawing`, `memory-budget` (slow), and those covering
changed code: `zoom`, `zoom-input`, `themes`, `page-canvas`, `render-pages`, `render-errors`,
`render-safety`, `smooth-paging`, `highlight-geometry`, `area-highlighter`, `links`, `search`,
`ocr-text`, `book-spread`; slow AC-6 runs: `highlight-memory`, `ocr`, `library-covers`.

## Dependencies

None.

## Risks and unknowns

- **R1 S1 or S2 fails** (most likely S2: today 989–1110 MB at fit, the target is 960 with 300
  samples). The spec stops the feature for a Fable/learner decision; nothing is built first.
- **R2 Memory noise from the other teams.** Memory runs need the laptop alone; a run with another
  team's tests is reported as timing/noise, never as a pass or fail.
- **R3 S2 option (c)** (lower pixel cap for neighbours, full size once shown) must not set a shown
  page to 'loading' (F024_AC1). If chosen, the full-size redraw goes into the stale-copy path (old
  drawing kept as 'rendered' until the new one ends); if that can't hold F024_AC1, (c) fails S2.
- **R4 Unmount order on close.** The detail canvas is freed in the same cleanup as the main canvas,
  before `doc.destroy()` (as F-002 AC-7 / F-024 today); `destroy()` cancels any render left anyway.
  F032_AC8 proves it.
- **R5 Seams (S1 confirmed it, 2026-11-29; build with it):** snap the detail region in content px
  (page offset included), because at dpr 1.25 and 1.5 the page sits on a fractional device pixel.
  T = 1.0, replaced by T = 12, see "AC-4 threshold, measured on the test fixtures". Original note: between detail and backdrop at dpr 1.25 (snapping to 1/dpr in page-box px, while the
  page box's content offset may be fractional). S1 looks for it; if seen, snap in content px
  (offset by the page's x, y) instead: a `detailRegion` change only.
- **R6 AC-4's threshold T** comes from S1 (e.g. 2 × the worst measured difference, and it must stay
  below the 10%-shift difference); if they overlap, compare at a smaller scale (blur both) first.
- **R7 OCR's busy gate.** Detail redraws don't mark the window busy (the OCR queue may render during
  a redraw); `F019_AC4` (1.2 GB with OCR, out of scope) is only reported.
- **R8 Canvas log.** `watchCanvasLog`'s "started" entries would see detail renders; the helper
  skips `page-detail` canvases so F-024's meanings stay.

## Shared surfaces

- **Test hook:** adds `pageDrawing(n)` (test mode only). `renderedPages()` now counts a page above
  fit once its backdrop is drawn: `zoom.spec.ts` `F006_AC8_onlyShownSpreadDrawnAndCanvasCappedAt400`
  (expects `[2, 3]`, `[4, 5]`: still true); at fit no change (`smooth-paging.spec.ts`
  `F024_AC1_turnsArePrerendered_bothDirections`, `F024_AC3_memoryFlatOver300Spreads`, `ocr.spec.ts`).
- **e2e helpers:** `zoom.ts` `shownCanvasSizes` (first canvas = backdrop above fit; users
  `F006_AC2_*`, `F006_AC8_*`, highlight-geometry `waitSharp` → amended above); `watchNeverBlank`
  unchanged (reads `data-state` and stale); `render-window.ts` `workingSetMB` keeps returning the
  total (users: `highlight-memory`, `F019_AC4`, `F014_AC4`, `F024_AC3`, `F024_AC4` goto,
  `helpers/library.ts` → `F011_AC2`); `watchCanvasLog` skips detail canvases (users: `smooth-paging`,
  `search.spec.ts` `F014_AC4_*`, `ocr.spec.ts`).
- **PageCanvas** (shared by every book view page): new optional `detail` prop; absent = today. Main
  canvas gains `page-backdrop` testid only above fit; `[data-page-number] canvas` (first) still finds
  it (`smooth-paging.spec.ts:137`, `themes.spec.ts` `F005_AC5_scannedFirstPaintFilter` at fit).
- **Start-up / main:** `index.ts` applies `chromiumSwitches()` (empty unless (b)) before `ready`;
  every launch, quiet window included. No `session.json`, input map or saved-file change.

## Backlog items tagged → F-032

- Gap v0.1b #5 (measure 200% with text layers, F-008): handled by S4 (numbers below) and AC-2/AC-6.
- F-007 memory margin (per-process `memory.json`, find what holds it): handled by AC-6 and S2 (P7).
- High zoom 2.3–2.6 GB at 400%: handled by AC-1.
- Canvas pool: handled by S3 (Step 10); closes as kept or "won't do".
- Worker rendering: stays Out, no F-033 (spec); no change.
No item is deferred, so `docs/backlog.md` is not edited; the lines close when F-032 is done.

## Spike results

(Filled at Step 0 and Step 10: per scenario and option, both runs, max sample, allowance used,
levels, per-process split; S1's redraw p95, long tasks, seam check, T; S4's Tab before/after next
to F-024's numbers.)

### Spike re-run 2026-11-29 (quiet)

Laptop alone (no other team's tests), `BOOK_READER_FULL=1`, one worker, branch at 3a667de (plan +
merge of main 377415d). Throwaway spike specs and the prototypes (WIP commits) were dropped; the
branch ends at the plan and merge commits. MB = working set from `app.getAppMetrics()`, 1 MB = 1024 KB.

**Step 1, the extra Utility/Browser memory of the first (spoiled) run: not reproduced.** 17
Playwright launches (idle, paging, and 6 with two apps launched at once) and 3 plain launches all
ran exactly four processes: Browser, GPU, one Utility = `network.mojom.NetworkService` ("Network
Service", 48 MB, flat during paging) and one Tab. No second utility, spellchecker or GPU info
collector appeared, so there is no launch flag to add. Browser: 105 MB idle, 145 MB during fit
paging in every run. The first run's Browser ~183 / Utility ~100 came with Team B's run; the cause
can't be named from its data (it summed by type, no service names). AC-6's per-process records
(type, serviceName, name) will show it if it comes back.
- What the e2e sampler counts that the shipped app doesn't run: no extra process. Playwright starts
  main with `-r loader.js --inspect=0 --remote-debugging-port=0`; a plain launch (same args, test
  mode, no Playwright) measured with WMI: Browser 100-101 MB vs 105, Tab 83-86 vs 97-100, GPU and
  Network Service equal. The harness adds about 20 MB (Node inspector + DevTools session); the
  limits stay as they are.

**S2, F024_AC3 scenario (javabook, fit, 300 presses at 250 ms, a sample per press tick, 300
samples per run).** Max = the run's highest sample; L = level (median of 21) at 90-110 / 280-300.

| Option | Run 1 max (≥960 / ≥980) | Run 2 max (≥960 / ≥980) | L 90-110 → 280-300 | GPU process max | Rule |
|---|---|---|---|---|---|
| (a) today, pair 1 (290 samples: sampler stopped early) | 952 (0/0) | 934 (0/0) | 946→920, 928→877 | 302, 281 | pass |
| (a) today, pair 2 | 978 (149/0) | 1044 (259/255) | 967→965, 1040→1037 | 338, 409 | **fail** |
| (d) free a frame later | 1005 (52/46) | 1080 (256/251) | 995→953, 1061→1026 | 357, 394 | **fail** |
| (c) neighbours at ¼ pixels, full size via the stale-copy path | 1153 (276/269) | 1091 (263/259) | 1134→1049, 1072→1045 | 471, 410 | **fail** |

F024_AC1 and F024_AC4 passed twice with each of (a), (d), (c). Growth between levels is ≤ 0 in every
run (memory is flat after spread ~80); only the 960 MB limit fails. In all eight runs Browser
(144-148), Network Service (48-49) and Tab (467-502) were steady; **the GPU process alone swings
from 281 to 471 MB between launches of the same code**, so one passing pair of (a) and three
failing pairs say the same thing: no tested lever moves it, and today's code passes or fails by
launch. (b) was not re-run (no step-1 fix to combine with; the first run's (b) data was spoiled).

**S1, detail-drawing prototype** (backdrop ≤ 2 MP stretched to the box; one detail canvas for the
visible part + 25% margins at full dpr, redrawn 100 ms after the last scroll if the visible part
left the drawn region; region rendered through a transform as in the plan).

| Scenario | Run 1 max | Run 2 max | Split at max (Browser/GPU/Utility/Tab) | Redraw p95 (max) | Rule |
|---|---|---|---|---|---|
| AC-1: 400%, dpr 1.5, 10 wheel steps + 10 `PageDown` | 1072 (≥960: 4, ≥980: 3) | 1057 (3/3) | 108/571/48/345 | 217 ms (217), 193 ms (193) | **fail** |
| AC-2: 200% text layers, dpr 1, 20 `PageDown` | 877 (0/0) | 821 (0/0) | 109/393/49/326 | 232 ms (279), 247 ms (257) | pass (877, 821) |

- 400%: backdrop max 1,999,898 px, detail max 3,844,638 px, one detail canvas per page; 16 of 20
  steps redrew (4 wheel steps stayed inside the drawn region). The Tab is low (345 MB vs today's
  2.3-2.6 GB at 400%); the GPU process is again the part over the limit (561-571 MB at the last turn).
- Long tasks over 100 ms during redraws: none recorded (a `longtask` PerformanceObserver ran through
  both scenarios and saw no task over 50 ms). Worker rendering stays Out.
- Seams (java precisely p. 1 at 200%/400%, two scroll positions): the detail's pixel size equals
  region × dpr exactly (error 0). The region's left edge lands on a whole device pixel at dpr 1 but
  on x.25 / x.5 device px at dpr 1.25 / 1.5, because the page box itself sits at a fractional device
  offset (e.g. 3285 CSS × 1.5 = 4927.5). That is R5: snap the region in content px (page offset
  included), not page-box px. Seams were checked by numbers, not by eye.
- Threshold T: mean absolute difference (0-255, RGB) of the detail scaled to the backdrop's
  resolution against the backdrop's same region: 0.00-0.29 at dpr 1, 1.25, 1.5; the same compare
  against a region shifted by 10% of the page width: 5.6-9.6. T = 1.0 (over 3 × the worst match,
  under a fifth of the smallest shift).
- pdfjs-dist 6.5's web viewer has `PDFPageDetailView` (`enableDetailCanvas`, on by default): the
  visible area plus an overflow margin limited by `maxCanvasPixels`, redrawn when the visible area
  leaves it or when one margin grows past 1.5 × its opposite. Same idea as this plan; no code copied.

**S4, text-layer share at 200% (java precisely, dpr 1, 5 spreads, twice).** The text layer is built
by the time the shown spread reports `rendered` (spans: 126, 77, 133, 125, 342), so "before" and
"after" are the same moment: Tab change after the layer 0-1 MB per spread. Over the 5 spreads Tab
grew 214→269 / 214→268 MB and GPU 208→398 / 223→398 MB; totals 577→823 MB (no limit applies to S4;
its numbers feed AC-2 and AC-6). The text layers' share is too small to separate
from the canvases at this granularity (≤ 1 MB per spread).

**Verdict: S2 fails (every option, both runs, or passes only by launch) and S1 fails at 400%**; both
fail on the GPU process, not on the app's canvases. By the spec this stops the build for a decision
(Fable for the learner). Options for that decision: measure what the GPU process holds (shared
canvas memory counted in both Tab and GPU working sets, Skia/tile caches) before choosing a lever;
try (b) again on a quiet laptop with the GPU process's command line checked; or change how the GPU
process is counted, which changes criterion 2's measurement and is the learner's call.

### Decision 2026-11-29 (learner): "Build it, adjust targets"

AC-1 below 1100 MB (rule, limit plus 20 MB allowance), AC-2 below 960 MB, AC-3 out (known limit;
`F024_AC3` unchanged at 1024 MB). S1 and S2 done; no S2 lever, no Chromium switch (the switch list
stays empty). R5 applies (content-px snapping); T = 1.0 (replaced by T = 12, see "AC-4 threshold, measured on the test
fixtures"). The verdict above ("stops the build") is
answered by this decision; the build may start.

### Build measurement 2026-11-29 (builder, Team C; laptop checked quiet, no other e2e process)

`BOOK_READER_FULL=1`, `memory-budget.spec.ts --repeat-each=2`, one worker. MB = working set,
Browser / Tab / GPU / Utility at the run's highest sample.

| Test | Run 1 max | Run 2 max | Split at max | Rule |
|---|---|---|---|---|
| F032_AC1 (400%, dpr 1.5, 10 wheel + 10 `PageDown`) | 1422 | 1380 | 113/332/929/48, 110/340/881/49 | **fail** (limit 1100) |
| F032_AC2 (200%, dpr 1.5, 1600 × 900, 20 `PageDown`) | 1290 | not reached (zoom race, see report) | 110/369/763/48 | **fail** (limit 960) |

- The 10 wheel steps at 400% stay at 931-999 MB (GPU 522-586, as S1's prototype). Each turn then adds
  ~40-50 MB to the GPU process until it levels off after ~8 turns (GPU 881-929 at 400%, ~760 at 200%).
  The DOM holds only the shown pages' backdrops and details after each turn (old ones are 0 × 0 and
  removed). The same per-turn GPU growth is seen with the detail never drawn (GPU 340 → 649 over 12 turns
  at 200%) and with the stale copy turned off, so it isn't one of F-032's canvases staying alive.
- AC-2's test runs at dpr 1.5 and 1600 × 900; S1 measured AC-2 at dpr 1 (`highlight-memory`'s scenario).
- S3 (canvas pool) was not measured: the AC-1/AC-2 limits fail first.

### Build measurement, review round 1 (2026-11-29, builder, Team C; laptop checked quiet, no other e2e/electron process)

`BOOK_READER_FULL=1`, `memory-budget.spec.ts` + `highlight-memory.spec.ts`, `--repeat-each=2`, one worker,
with the round-1 fix (a running detail render is cancelled on a zoom, resize or dpr change). MB = working set;
split = Browser / Tab / GPU / Utility at the run's highest sample. Raw files: `test-results/f032/*.json`.

| Test | Run 1 max | Run 2 max | Split at max | Rule |
|---|---|---|---|---|
| F032_AC1 (400%, dpr 1.5, 10 wheel + 10 turns) | 1282 | 1299 | 110/356/767/48, 110/357/783/48 | **fail** (limit 1100) |
| F032_AC2 (spec scenario: 200%, dpr 1, text layers, 20 spreads) | 830 | 797 | 110/292/379/49, 110/291/347/48 | pass (limit 960) |
| highlight-memory (200%, text layers) | pass | pass | | |

- AC-1, wheel phase: 772-872 MB (GPU 358-456), flat after wheel 2. Turns: GPU +40-50 MB per turn up to
  turn 7 (499 → 760 / 531 → 776), then flat; Tab +10-15 MB per turn over turns 7-10 (316 → 357). The run
  crosses 1100 MB at turn 5 (run 1: 1128) and turn 4 (run 2: 1113). Same shape as the first build
  measurement (1422 / 1380), about 100-140 MB lower.
- AC-2 at the spec's scenario passes with 130-160 MB to spare, but GPU still grows ~17 MB per turn
  (142 → 379) with no plateau by turn 20.
- S3 (canvas pool) not measured: batch-3's pool isn't in the code (it has to be rebuilt to compare), and
  the AC-1 limit fails first, which stops the feature for a decision (spec, Memory measurement rule).

### Build measurement, 40 turns (2026-11-29, builder, Team C; laptop checked quiet, no other e2e/electron process)

Decision 1's check (`docs/reviews/fable-decisions-F-032-build.md`): the AC-1 scenario with 40 `PageDown`
turns instead of 10 (a local, uncommitted change of the turn count), `BOOK_READER_FULL=1`,
`--repeat-each=2`, one worker. MB = working set; medians of the 10 samples per range.

| Run | Highest sample (split B/Tab/GPU/Util) | Turns 11-20: total / Tab / GPU | Turns 31-40: total / Tab / GPU | Total 31-40 minus 11-20 |
|---|---|---|---|---|
| 1 | 1352 at turn 24 (113/424/767/49) | 1291 / 351 / 778 | 1312 / 441 / 713 | +21 |
| 2 | 1397 at turn 26 (113/431/804/49) | 1320 / 360 / 801 | 1357 / 446 / 750 | +37 |

- Wheel phase 794-882 MB. Turns 1-8: GPU +40-50 MB per turn (521 → 771, 533 → 792), then flat to turn 26
  (up to 795 / 817), then it falls (701 / 750 at turn 40).
- **Pass** (both runs: total 31-40 at most 50 MB above 11-20, highest sample below 1500 MB), so decision 1
  applies (AC-1 limit 1500 MB).
- **Watch: the Tab process keeps growing.** Tab per turn, run 1: 282 at turn 1, 339 at 10, 397 at 20,
  419 at 30, 445 at 40; run 2: 287, 338, 404, 426, 450. That is about 3-4 MB per turn over turns 10-40 with
  no level yet; the totals level only because the GPU process falls by 50-65 MB over the same turns. The
  rule is on the total and passes; whether the Tab growth is a slow leak (the rule's "Fail" case names the Tab
  process) is for the reviewer and Fable to judge.

### AC-4 threshold, measured on the test fixtures (2026-11-29, builder, Team C)

`F032_AC4_detailMatchesBackdropRotatedAndMixedSizes` at 300%, dpr 1.5, 1600 × 900, measured as the test
computes it (`detailMatchesBackdrop`: mean absolute difference, 0-255 RGB, the detail scaled down against
the backdrop's same region, and against a region shifted by 10% of the page width). Two runs, the same
values in both.

| Fixture, page | Same part | Shifted by 10% |
|---|---|---|
| `rotated.pdf` p. 2 (`/Rotate 90`) | 0.03 | 46.30 |
| `rotated.pdf` p. 4 (`/Rotate 270`) | 0.22 | 51.72 |
| `mixed-sizes.pdf` p. 2 | 5.33 | 23.08 |
| `mixed-sizes.pdf` p. 3 | 7.27 | 29.79 |

Rule (`docs/reviews/fable-decisions-F-032-build.md`, 2a): every same-part value at most 8 (worst 7.27) and
every shifted value at least 18 (lowest 23.08). **Holds: T = 12** replaces S1's 1.0 (measured on a nearly
blank page). The text-dense `mixed-sizes.pdf` pages differ along every letter edge; `rotated.pdf` is
nearly blank, like S1's page.

### AC-5 tolerances, measured (2026-11-29, tester, Team C)

`F032_AC5_textHighlightAndSearchMarkAlignOverDetail` and `F032_AC5_areaHighlightAndOcrWordAlignOverDetail`,
dpr 1.5, 1600 × 900, after a detail redraw. Largest edge difference in CSS px (the test's `expectBoxClose`
measure); k = shown page width / fit page width (2.29 at 200%, 4.57 at 400%). Two runs, the same values in
both.

| Check | 200% | 400% | Test tolerance (200% / 400%) |
|---|---|---|---|
| Text highlight vs the text layer's span, same zoom (direct) | 0.46 | **1.08** | 1.5 |
| Search mark vs the text layer's span, same zoom (direct) | 0.01 | 0.01 | 1.5 |
| Text highlight vs its fit position scaled | 0.01 | 0.00 | 2.14 / 3.29 |
| Search mark vs its fit position scaled | 0.46 | 1.08 | 2.14 / 3.29 |
| OCR highlight vs its layer span plus its fit offset scaled | 0.66 | 1.45 | 2.14 / 3.29 |
| OCR highlight vs its fit position scaled | 0.01 | 0.02 | 2.14 / 3.29 |
| OCR layer span vs its fit position scaled | 0.66 | 1.44 | 2.14 / 3.29 |
| Area highlight vs its fit position scaled | 0.02 | 0.05 | 2.14 / 3.29 |

Rule (2b): no direct difference above 1.5 px (holds: worst 1.08), and none grows from 200% to 400% by more
than 0.5 px. **Does not hold for the text highlight: 0.46 → 1.08 (+0.62 px).** The difference is vertical
only: the highlight is 14 px tall at fit and scales exactly (32.0 at 200%, 64.0 at 400%; 0.00 against its fit
position scaled), while the text layer's span is about 14.3 px tall at fit and also scales (32.67, 66.0):
top 315.71 vs 315.25 and bottom 347.71 vs 347.92 at 200%; top 631.43 vs 630.51 and bottom 695.43 vs 696.51 at
400%. So it is a fit-time difference of about 0.2 px between the highlight box and the span, multiplied by
k, not drift that the detail canvas adds; the search mark (built from the span) shows the mirror image
against its fit position. Per 2b this goes back to Fable; the spec's AC-5 is not amended until then.

Fable, round 2: accepted; a fit-time difference scaled by k, not drift. AC-5 amended.

### Memory specs after the round-1 decisions (2026-11-29, builder, Team C; laptop checked quiet, no other e2e/electron process)

`BOOK_READER_FULL=1`, `memory-budget.spec.ts` + `highlight-memory.spec.ts`, `--repeat-each=2`, one worker, AC-1
at its new limit (1500 MB). 8 of 8 passed. Split = Browser / Tab / GPU / Utility at the run's highest sample.

| Test | Run 1 max | Run 2 max | Split at max | Rule |
|---|---|---|---|---|
| F032_AC1 (400%, dpr 1.5, 10 wheel + 10 turns) | 1363 | 1280 | 110/353/852/49, 113/336/782/49 | pass (limit 1500, no allowance used) |
| F032_AC2 (200%, dpr 1, text layers, 20 spreads) | 841 | 823 | 110/325/357/48, 110/305/360/49 | pass (limit 960, no allowance used) |
| highlight-memory (200%, text layers, 1024 MB) | pass | pass (max 830; 109/296/377/49) | | pass |

### Build measurement, 150 turns (2026-11-29, builder, Team C; laptop checked quiet, no other e2e/electron process)

Fable round 2, decision 6. The AC-1 scenario with 150 turns, once, `BOOK_READER_FULL=1`, one worker, as a local
uncommitted change (also sampling `performance.memory.usedJSHeapSize`). `java precisely.pdf` has 119 pages, so
the turns go forward from [2, 3] to [118, 119] (turn 58), back with `PageUp` to [2, 3] (turn 116), then forward
again: every page has been visited once by turn 58, and turns 59-150 revisit pages. MB = working set.

| Turn | 10 | 20 | 40 | 60 | 80 | 100 | 120 | 150 |
|---|---|---|---|---|---|---|---|---|
| Total | 1393 | 1480 | 1452 | 1540 | 1526 | 1540 | 1568 | 1558 |
| Tab | 352 | 398 | 469 | 487 | 487 | 488 | 503 | 506 |
| GPU | 882 | 924 | 825 | 895 | 880 | 893 | 907 | 894 |
| JS heap used | 12.1 | 12.1 | 12.1 | 12.1 | 12.1 | 12.1 | 12.1 | 12.1 |

- Median Tab: turns 41-60 481, turns 81-100 489, turns 131-150 491 (**+2 MB**; rule: at most +30).
- Highest total sample: **1572 MB at turn 136** (109/508/907/48). Samples at or above 1500 MB: turn 24 (1510)
  and every turn from 47 to 150 (1511-1572). This launch's GPU process started higher
  than the earlier runs (613 MB at turn 1 against 521 / 533; level 880-925 against 767-817).
- JS heap: 12.1 MB at every turn. Without `--enable-precise-memory-info` Chromium reports a rounded value
  that updates rarely, so this does not show whether script objects grow; it only shows they are not large.
- **Rule result: neither branch applies as written.** The Tab process levels off (+2 MB, from about turn 50
  at about 490 MB), but the highest total is not below 1500 MB, which the "levels off" branch also requires.
  The Tab growth stopped at about the turn where every page had been visited once, so this run can't tell
  "levels off per turn" from "grows per newly visited page until the book runs out" (a longer book would).
  No spec sentence added, no fix started; back to Fable.

### Build measurement, 150 turns on javabook.pdf (2026-11-29, builder, Team C; laptop checked quiet, no other e2e/electron process)

Fable round 3, decision 8. Step 1: no `F024_AC3` result file exists (`test-results/f024/memory.json` is in no
checkout; Playwright clears `test-results` each run), and it would hold single samples at spreads 10-300,
not medians. So step 3 ran too. Both runs: `javabook.pdf` from [2, 3], dpr 1.5, 1600 × 900, 150 `PageDown`
turns forward ([4, 5] to [302, 303], no page seen twice), once each, alone, `BOOK_READER_FULL=1`, one worker,
`--enable-precise-memory-info` (exact JS heap), a temporary uncommitted spec. The 400% run also does the
AC-1 wheel phase first. MB = working set.

| Turn | 10 | 20 | 40 | 60 | 80 | 100 | 120 | 150 |
|---|---|---|---|---|---|---|---|---|
| 400%: total | 1512 | 1538 | 1533 | 1533 | 1526 | 1416 | 1439 | 1463 |
| 400%: Tab | 452 | 467 | 512 | 512 | 509 | 452 | 474 | 484 |
| 400%: GPU | 898 | 910 | 860 | 860 | 856 | 803 | 804 | 819 |
| 400%: JS heap | 9.8 | 11.8 | 18.0 | 15.5 | 13.9 | 19.9 | 14.3 | 19.7 |
| fit: total | 1019 | 1094 | 1245 | 1244 | 1249 | 1267 | 1205 | 1237 |
| fit: Tab | 404 | 430 | 456 | 459 | 471 | 482 | 481 | 489 |
| fit: GPU | 433 | 503 | 626 | 623 | 618 | 626 | 563 | 587 |
| fit: JS heap | 10.3 | 17.7 | 12.5 | 19.3 | 11.3 | 14.4 | 20.3 | 14.2 |

- **400%:** median Tab turns 81-100 **508**, turns 131-150 **470** (**-38 MB**); highest total **1549 MB** at
  turn 26 (112/504/884/49). Tab rises to about 510 MB by turn 30, then stays level or falls over 120 new
  spreads. JS heap 10-22 MB, a sawtooth with no trend (garbage collection), so no script objects pile up.
- **Fit:** median Tab turns 81-100 472, turns 131-150 484 (+12 MB); highest total 1269 MB at turn 101
  (112/483/626/49). (This is dpr 1.5, 1600 × 900 and paced by drawing, not `F024_AC3`'s scenario.)
- **Outcome A** (decision 9): the Tab process levels off on the long book; the earlier rise was warm-up, not
  growth per page seen. The known-limit text is applied to the spec's "Out" bullet and the backlog line.
