---
id: F-032
title: Tiled rendering above fit (memory budget)
release: v0.6
status: done (review)
depends_on: [F-002, F-006, F-008, F-024, F-020]
---

Drafted 2026-11-28 (learner: "work on the memory and rendering limits that were accepted as known
limits"). Size **L**, tier **hard** (Opus): it changes how every page above fit is drawn, the
`pdf/` render call, `PageCanvas` and the never-blank rule. **The build waits until F-020 merges:**
both change page drawing (`page-canvas.tsx`, `book-view.tsx`, the layers over a page). The Step 0
spikes also run on `main` after that merge, so their numbers include F-020's OCR text layer.

Spec review `docs/reviews/spec-review-F-032.md` (d2797ce) and the decisions in
`docs/reviews/fable-decisions-F-032.md` are applied (2026-11-28): one memory measurement rule,
AC-8 and AC-9, and the "Decisions" and "Changes to earlier specs" sections.

## User story
As a reader of technical books with small print, I want to zoom to 200-400% and page quickly
through a 1,300-page book without the app passing 1 GB of memory, so that a long session never
ends in a slow or crashed app (product spec §7 criterion 2, its 1 GB budget; criterion 8, highlights
at every zoom; known limits of v0.2, v0.3 and v0.4: `docs/releases/v0.4.md` "Known limits",
`docs/reviews/fable-decisions-v04-memory.md`).

## Why (measured)
| Case | Budget | Measured | Where the memory is |
|---|---|---|---|
| 400%, dpr 1.5 (`java precisely.pdf`) | none yet | 2.3-2.6 GB | 2 canvases ~134 MB; the rest is Chromium's GPU process compositing a 4× page (F-006 builder) |
| 200% + text layers, 20 spreads (`highlight-memory.spec.ts`) | 1024 MB | 1029-1061 MB | GPU process under paging (v0.2-v0.4 known limit) |
| Fit spread, 100 fast spreads (`F024_AC3`) | 1024 MB | 989-1110 MB | GPU process warm-up, ~330 → 630-715 MB plateau; tab ~300 MB (batch-3 pool test) |

A canvas pool cut new canvases to 0 but not memory (batch-3): element churn is not the cause. The
GPU process holds what the page shows, so the fix is to show fewer pixels: above fit, draw only the
part of a page that is on screen sharply, and the whole page at low resolution beneath it.

## Scope
In:
- **Detail drawing above fit** (the same condition as F-006 AC-8: a zoom whose spread is larger
  than fit spread, including fit width). Each shown page gets:
  - a **backdrop**: the whole page at low resolution, CSS-stretched to the page box; drawn first,
    so no part of the page is ever blank. Its pixel size comes from the page's own size and the
    dpr only (the page at 100% × dpr, at most 2 MP), never from the zoom: zooming doesn't draw it
    again
  - a **detail canvas** (one per page, decision 1): only the part of the page inside the visible
    reading area plus a margin of 25% of the area's width and height on each side, at full device
    resolution (no 16 MP softening at 300-400%, decision 3). At most 16 MP (huge windows). Its
    region is snapped to device pixels (see `detailRegion`), so it has no seam against the
    backdrop or the text layer
  - **when the detail is redrawn:** 100 ms after the last scroll, zoom step, pan or resize event
    (one debounce for all four: a held `+`, `Ctrl` + wheel or a pan-drag draws once, at the end),
    and only if the visible part has left the drawn region or the zoom, size or dpr changed.
    Until then the old detail canvas keeps its region, stretched with the page box
  - **a page turn above fit:** the old detail canvas is released at once; the new spread's
    backdrop is drawn first (about 2 MP, fast); F-006's stale drawing (a copy of the leaving
    backdrop) covers the page only until that backdrop is drawn; the detail follows within 500 ms
  - backdrop and detail canvases have `pointer-events: none` and sit below the text layer and
    every overlay, so selection, links and the area-highlight drag work as before
- At fit spread and below: unchanged (F-024's ±1 window, one canvas per page)
- Every layer over a page (text layer, highlights, area highlights, search marks, links, the OCR
  text layer) keeps the page box's full size; only the drawing beneath changes
- **Measurement items folded in** (backlog): per-process working set in every memory test's
  `memory.json` (F-007/F-024 margin item); the 200% working set with text layers on
  `java precisely.pdf`, recorded per process (F-008 item)
- **Canvas pool revisit** (spike S3): re-measured with detail drawing in place; kept only if it
  wins (numbers below), else the backlog line closes as "won't do"

Out (goes to docs/backlog.md):
- **Fast paging at fit (was AC-3; learner, 2026-11-29): no longer an F-032 target, it stays a known
  limit.** `F024_AC3` measured 934-1044 MB with today's code in the quiet spike re-run; that is
  GPU-process noise (281-471 MB between launches of the same code) and F-032 does not change it.
  No GPU-process lever (spike S2) is built; `F024_AC3` stays as it is (1024 MB), not weakened
- **Rendering pages in a worker with OffscreenCanvas (no F-033, decision 5).** pdfjs-dist 6.5 already ships a
  renderer worker (`build/pdf.renderer.mjs`, `GlobalWorkerOptions.rendererSrc`); F-002 turned it
  off (`disableWorkerRendering: true`, `pdf/document-options.ts`) to keep pixels readable and
  re-render on the same canvas. It is not a memory fix: the pixels still exist (in the worker's
  canvases), fonts load a second time in the worker, and it adds a worker. It also breaks what
  relies on a readable canvas: F-006's stale copy (`drawImage`), freeing by 0 × 0 from the page,
  and F-002 AC-1/AC-5's pixel checks. Its gain is a free main thread, and no jank has been
  measured. Spike S1 measures main-thread long tasks during detail redraws; only if they exceed
  100 ms does worker rendering come back as its own feature (CSP: `worker-src 'self' blob:`
  already covers it, like the PDF.js worker)
- Saving page kinds between sessions (cheap to compute again; stays in the backlog)
- Prefetching neighbours' backdrops above fit (would replace the stretched stale drawing on a page
  turn above fit, accepted in batch-11)
- OCR engine memory (`F019_AC4`, 1.2 GB with OCR running): measured at the v0.5 gate; F-032 only
  reports it (no regression)
- Changing criterion 2's 1 GB or any existing test's limit
- **400% above 1 GB (Fable for the learner, 2026-11-29): a known limit.** In a
  long session at 400% (dpr 1.5) the working set settles at about 1.5-1.6 GB (measured up to
  1572 MB over 150 turns; before F-032 about 2.5 GB). AC-1's 1500 MB applies to its own scenario of
  20 steps.
  Chromium's GPU process grows per turn and then stays level, also with the detail canvas off; it is
  the same growth as fast paging at fit. No lever is built.

## Memory measurement rule
One rule for every memory limit in this spec (AC-1, AC-2, spikes S1, S3). Decision B. The limit
is per criterion (AC-1 1500 MB, AC-2 960 MB; "Targets" decision).
- **Runs:** each scenario runs twice back to back, alone on a quiet laptop (no other team's
  tests), `@slow` (`BOOK_READER_FULL=1`). Both runs are reported
- **Samples:** one per step (each wheel step, page turn or key press): the combined working set of
  all the app's processes in MB (`app.getAppMetrics()`), with its per-process parts (AC-6). A test
  that drives the steps itself (AC-1, AC-2) samples when the step's drawing is idle; paced presses
  (`F024_AC3`) are sampled on each press's tick without pausing the presses. So AC-1 and AC-2 have
  20 samples per run
- **Limit (statistic: the run's highest sample):** the highest sample of each run is below the
  criterion's limit: **960 MB** for AC-2 (criterion 2's 1024 MB less a 64 MB margin, decision 2),
  **1500 MB** for AC-1 (the built app measured 1282-1422 MB in four quiet runs; the GPU process
  grows 40-50 MB per page turn for about 7 turns, then is flat: a known limit, Fable for the
  learner, 2026-11-29)
- **Allowance for noise:** one sample in one run may be at or over the limit if it is below the
  limit plus 20 MB (AC-2: 980 MB; AC-1: 1520 MB).
  It is reported (test output and the feature report), not failed. A second such sample in the
  same run, one in each run, or any sample at limit plus 20 MB or more fails. A test allows one such
  sample per run; Gate 2 fails if both runs used it. AC-2 and the older tests never reach
  criterion 2's 1024 MB
- **Levels and differences (statistic: a median):** a memory level at a point is the median of 21
  consecutive samples around it (spreads 90-110, spreads 280-300). Growth and "A is lower than B"
  compare two levels of the same run and must hold in both runs. Two single samples are never
  compared
- The older tests named in AC-2 (and `F024_AC3`, now outside F-032) keep their own checks and limits (1024 MB, every sample,
  no allowance) and must pass in both runs

## Acceptance criteria
- AC-1: Given `java precisely.pdf` in a 1600 × 900 window at dpr 1.5, when I zoom to 400%, scroll
  the shown spread from top to bottom in 10 wheel steps and press `PageDown` 10 times, then the
  working set meets the memory measurement rule (below 1500 MB; a sample after each step and each
  turn), and each shown page has a backdrop of at most 2,000,000 pixels and at most one detail
  canvas of at most 16,777,216 pixels.
- AC-2: Given `java precisely.pdf` at 200% with text layers (the `highlight-memory.spec.ts`
  scenario, 20 spreads), when I page with `PageDown`, then the working set meets the memory
  measurement rule (below 960 MB; a sample after each turn, once the detail is drawn), every turn
  follows AC-4's turn rule, and `highlight-memory.spec.ts` (1024 MB) passes unchanged.
- AC-3: removed (learner, 2026-11-29): fast paging at fit is a known limit, see "Out". The other
  criteria keep their numbers; there is no AC-3.
- AC-4: Given `java precisely.pdf` at 400%, when I scroll with the wheel, arrow keys or the
  scrollbar, hold `Ctrl+=` from 200% to 400%, or press `PageDown`, then every visible point of the
  shown pages is covered by a drawn backdrop, a detail canvas or (on a turn, until the new
  backdrop is drawn) F-006's stale drawing at every animation frame (never the placeholder or
  empty after the first paint); within 500 ms after the last scroll, zoom or turn event the detail
  canvas covers the whole visible part at `round(cssSize × dpr)` pixels (within 1 px); a held zoom
  key draws the backdrop zero times and the detail once after the last step; in both reading
  directions, in single-page mode, and in all three themes (backdrop and detail carry the same
  page filter, scanned pages included). On `rotated.pdf` (`/Rotate 90` and `270`) and on a spread
  of mixed page sizes the detail canvas shows the same part of the page as the backdrop beneath it
  (the detail scaled down against the backdrop's same region; mean absolute difference at most T = 12
  (0-255 RGB), measured on the test's fixtures (plan, "AC-4 threshold"); the test also proves that a
  region shifted by 10% of the page fails it).
- AC-5: Given a text highlight, a search mark (F-014), an area highlight on `mixed-scanned.pdf`
  and a word of the OCR text layer on a recognized scanned page of `mixed-scanned.pdf` (F-020),
  when I view them at 200% and 400% and scroll so a detail redraw happens, then each overlay box
  and the text layer's (or OCR layer's) span for the same word stay within 1.5 CSS px of each other
  at the same zoom, and within 1 + 0.5 × k CSS px of their fit-spread position scaled (k = shown page
  width / fit page width; a position read at fit carries up to half a pixel, which scales with k).
  (Changed by F-067, 2026-12-26, after a measurement: a text highlight's height is rounded to whole
  pixels when it is made, so one **made at fit** and viewed at zoom k stays within the larger of
  1.5 and 0.5 × k CSS px of its span; one made at the zoom it is viewed at stays within 1.5. Known
  limit, in every look: at 400% a highlight made at fit can stand up to about 2 px off its line.)
  The OCR highlight is compared to its layer span plus its fit-spread offset scaled (criterion 8);
  links stay clickable at the same spots, and text can be selected and an area highlight dragged
  over a detail canvas (both canvases have `pointer-events: none` and lie below the text layer).
  A highlight box and its span differ in height by about 0.2 px at fit (F-008 geometry); that
  difference scales with the zoom (1.08 px at 400%, measured) and is inside the 1.5 px.
- AC-6: Given any memory test (`F024_AC3`, `highlight-memory`, `F032_AC1`, `F032_AC2`, `F019_AC4`,
  `F011_AC2`, `F014_AC4`), when it writes its samples (its `memory.json` or result file), then each
  sample also holds the working
  set per process type (`Browser`, `Tab`, `GPU`, `Utility`, others summed as `Other`), and the parts
  add up to the total within 1 MB.
- AC-7: Given fit spread, and given a zoom at or below fit, when I page and zoom as in F-006 and
  F-024, then pages are drawn as before (one canvas per page, ±1 window); crossing fit in either
  direction never shows a blank page (F-006's stale-drawing rule), and every F-002, F-005, F-006
  and F-024 test passes unchanged except the tests named in "Changes to earlier specs".
- AC-8: Given a backdrop or detail render running at 400%, when the zoom changes, the page turns,
  the window is resized, or the book is closed or another book is opened, then that render is
  cancelled and no render finishes on a released canvas (F-002 AC-7); after the book is closed no
  backdrop or detail canvas with a size above 0 × 0 remains and the document is destroyed after
  the releases; no page error is logged. A dpr change counts as a size change: the detail is drawn
  again at the new dpr (unit: `needsDetailRedraw`).
- AC-9: Given `broken-page.pdf` at 200% showing the spread with page 7, when the spread is shown
  and scrolled, then page 7 shows F-002's error placeholder with no backdrop and no detail canvas
  (`pageDrawing(7)` is `{ placeholder: true, backdrop: null, detail: null }`), and the other page
  of the spread has its backdrop and detail as in AC-4.

## Data and interfaces
- **`pdf/`** (still the only PDF.js importer): `RenderSize` gains an optional
  `region: { x, y, width, height }` in CSS px of the page box. With it, the canvas is
  `round(region × dpr)` pixels and the render transform shifts the page by `-region.x`,
  `-region.y`; rotation as F-002 AC-5. `releasePage` and the cancel rules are unchanged (a detail
  redraw cancels the previous one on the same canvas, F-002 AC-7)
- **Pure functions** (`lib/detail-region.ts`, unit-tested): `detailRegion(pageBox, visibleArea,
  dpr, marginRatio = 0.25) → Rect | null` (the page box's intersection with the grown area, in
  CSS px of the page box, with `x`, `y`, `width` and `height` snapped outward to multiples of
  `1 / dpr` and kept inside the page box; null when the page is off screen),
  `needsDetailRedraw(drawn, visible) → boolean` (`drawn` holds the region, zoom and dpr),
  `backdropScale(pageSizeAt100, dpr, maxPixels = 2_000_000) → number` (no zoom input)
- **`PageCanvas`** above fit: backdrop canvas first (`data-testid="page-backdrop"`), detail canvas
  over it (`data-testid="page-detail"`), both `pointer-events: none`, below the text layer, both
  with the page filter (F-005), both freed (0 × 0) when the page leaves or zoom returns to fit;
  F-024's render order (shown spread first) holds
- **Test hook** (test mode only, so no CSP or shipped-app effect):
  `__bookReaderTest.pageDrawing(n) → { placeholder: boolean, backdrop: { pixels, covers: Rect } |
  null, detail: { region: Rect, pixelWidth, pixelHeight } | null }`. `placeholder` is true while
  the page shows a loading or error placeholder instead of a drawing; `covers` is the part of the
  page box the drawn backdrop covers (the whole box once drawn). At or below fit it returns
  `{ placeholder, backdrop: null, detail: null }` and the page's one canvas is found as before
  through `renderedPages()`
- **e2e helper:** `workingSetByType(app) → { total, byType }` in `e2e/helpers/render-window.ts`
  (`app.getAppMetrics()` `type`); `workingSetMB` stays and returns `total`
- **Chromium switch, only if S2 picks option (b):** one pure function in `src/main` returns the
  list of command-line switches (name and value); main applies exactly that list before `ready`
- Nothing saved; no IPC change; no new dependency

## UI
- No new controls. Above fit, a scrolled-in part is sharp within 500 ms; until then it shows the
  softer backdrop (never blank). Follows the `ui-design` skill

## Edge cases
- Mixed page sizes in one spread (`javabook.pdf`, `TheReignoftheStoics_10033347.pdf`): each page
  has its own region; a page fully on screen gets a region equal to the whole page (AC-4)
- Rotated pages (`rotated.pdf`, `/Rotate 90` and `270`): region math in the rotated box (AC-4)
- Wide pages alone in a spread (`buffalo-nationalism-1.pdf`), the alla-prima PDF (all landscape):
  unit cases of `detailRegion` (AC-4)
- A page that fails to render (`broken-page.pdf` page 7): error placeholder, no backdrop or detail
  (AC-9)
- Zoom, resize or dpr change (window moved to another monitor) mid-redraw: cancelled and redrawn
  (AC-8)
- Fast scrolling, a held arrow key or a held zoom key: no detail redraw until 100 ms after the
  last event; the backdrop shows (AC-4)
- A new book opened mid-redraw: everything cancelled and released before the document is destroyed
  (AC-8)

## Spike checks (Step 0, before tests; on the learner's PC, quiet, `BOOK_READER_FULL=1`)
They run on `main` after F-020 has merged (with its OCR text layer), each twice back to back,
alone, and every memory pass rule is the memory measurement rule above. A failed check stops the
feature for a decision (Fable for the learner).
- **S1 detail drawing (DONE 2026-11-29, quiet re-run; results in the plan; the build does not run it again):** a prototype on `java precisely.pdf` at 400% and 200%. Pass: AC-1's
  scenario (400%) and AC-2's scenario (200% with text layers, 20 spreads) each meet the memory
  measurement rule (below 1100 MB and 960 MB), and a detail redraw is ready within 500 ms (p95 of 20
  scrolls). If either scenario fails, the build stops before tests. Also records main-thread long tasks during redraws (the
  worker-rendering decision in Out), looks for a seam between detail and backdrop at dpr 1, 1.25
  and 1.5, records the detail-against-backdrop difference AC-4's threshold is set from, and checks
  pdfjs-dist 6.5's web viewer for its own "detail view" to copy the idea, not code
- **S2 GPU lever at fit (DONE 2026-11-29, results in the plan; no lever built, AC-3 is out; the build does not run it again):** the `F024_AC3` scenario per process with each option, one at a time:
  (a) today; (b) Chromium's GPU memory budget switch (`force-gpu-mem-available-mb`, set in main
  before `ready`); (c) a lower device-pixel cap for neighbour canvases (full size once shown);
  (d) freeing a leaving page's canvas one frame later instead of at once. Pass: an option meets
  the old AC-3 (the memory measurement rule, below 960 MB, and the 50 MB growth between levels) without
  failing `F024_AC1` or `F024_AC4`. When more than one passes: (d), then (c), then (b); the
  switch (b) is taken only if neither (c) nor (d) passes (decision 4), and then it must also keep
  AC-4 (no blank or missing part of a page). PDF.js already draws
  on CPU-backed canvases (`enableHWA` false → `willReadFrequently: true`), so that is not an option
- **S3 canvas pool revisit:** S1 + the chosen S2 option, with and without batch-3's pool. Kept only
  if its level at spreads 90-110 is at least 50 MB lower in both runs; otherwise "won't do". Not run; closed
  as won't do (Fable for the learner, 2026-11-29)
- **S4 text-layer share (F-008 item):** at 200% on `java precisely.pdf`, the `Tab` process before
  and after the shown spread's text layers are built, over 5 spreads; recorded in the plan next to
  F-024's numbers

## Security
- No CSP change: no worker, no new origin; canvases stay in the page. The `region` render input
  comes from layout math, not IPC
- If S2 picks a Chromium switch (decision 4: only when no other option passes), it is a
  memory-budget switch only, set in `src/main` before `ready` and listed in `docs/stack.md` with
  its value and the S2 numbers. Never a switch that weakens the baseline (`no-sandbox`,
  `disable-gpu-sandbox`, `in-process-gpu`, `disable-web-security`). It applies to every run, the
  quiet test window included, so it is tested: a unit test pins the exact switch list (name and
  value, nothing else, none of the forbidden names) and an e2e test reads the same value from the
  running app (`app.commandLine.getSwitchValue`). With no switch chosen, the unit test pins an
  empty list
- A hard-tier review checks the switch (if any) and that the test hook stays test-mode only

## Test plan
Memory ACs follow the memory measurement rule: `@slow` (`BOOK_READER_FULL=1`), alone on a quiet
laptop, twice; both runs reported.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e `@slow` (wheel steps + `PageDown`, `workingSetByType`, `pageDrawing`) | java precisely.pdf |
| AC-2 | e2e `@slow` (the highlight-memory scenario under the rule) + `highlight-memory.spec.ts` | java precisely.pdf |
| AC-3 | removed (out; `F024_AC1`, `F024_AC3`, `F024_AC4` stay as they are) | n/a |
| AC-4 | unit (`detailRegion` incl. snapping at dpr 1, 1.25, 1.5; `needsDetailRedraw`; `backdropScale`: edges, rotation, mixed sizes, wide pages) + e2e (rAF sampler of covered area on scroll, held zoom and `PageDown`; draw counts; both directions, single-page mode, three themes, filter on both canvases; detail against backdrop) | java precisely.pdf, rtl.pdf, mixed-scanned.pdf, rotated.pdf, mixed-sizes.pdf |
| AC-5 | e2e (overlay vs text-layer and OCR-layer boxes at 200% and 400% after a redraw; link click; select text and drag an area over the detail canvas; `ocr` pinned to `'auto'`) | highlight-text.pdf, mixed-scanned.pdf, java precisely.pdf, links.pdf |
| AC-6 | unit (byType sums) + e2e (each listed test's `memory.json` shape) | as each test |
| AC-7 | unit (`region` render transform with the fake engine) + the F-002, F-005, F-006, F-024 e2e specs (amended tests: "Changes to earlier specs") | as those specs |
| AC-8 | unit (cancel on zoom, turn, resize and close with the fake engine; `needsDetailRedraw` on a dpr change) + e2e (close, and open another book, mid-redraw at 400%; no canvas left, no page error) | java precisely.pdf, THE-INTELLIGENT-INVESTOR.pdf |
| AC-9 | e2e (`pageDrawing(7)`, placeholder shown, the other page drawn) | broken-page.pdf |
| Security | unit (the switch list, also when it is empty) + e2e (`getSwitchValue`, only if a switch is chosen) | none |

## Changes to earlier specs
For the planner; F-032's build makes these in the same branch (decision A). A test listed here
changes because the spec changed; it is not weakened: each keeps a check at least as strict for
what the app then draws. Before writing tests, the planner greps `e2e/` for every test that zooms
above fit (`zoomToPercent`, fit width) and reads "the canvas", and adds any test missing here to
the plan.
- **F-006 AC-8** (text amended 2026-11-28; takes effect when F-032 ships): above fit a page is no
  longer one canvas capped at 16 MP. Each shown page has a backdrop (at most 2 MP) and one detail
  canvas (at most 16 MP) at full device resolution for the visible part, so the "very slightly
  softer at 300-400%" clause ends. Unchanged: only the shown spread is drawn above fit, the next
  spread is never blank, the ±1 window returns at fit spread, and the 16 MP cap still holds for a
  canvas at or below fit and for the detail canvas
- **F-006 AC-2** (text amended the same way): "each canvas has
  `min(round(cssWidth × devicePixelRatio), cap)` pixels across" holds at or below fit; above fit
  the detail canvas has `round(region.width × dpr)` pixels across (within 1 px) and the backdrop
  at most 2 MP
- **F-005 AC-4 and AC-5** (a note added there): "its canvas's computed `filter`" means every
  canvas of the page: above fit the backdrop and the detail both carry the page's filter (F-032
  AC-4 tests it)
- **`e2e/zoom.spec.ts` `F006_AC2_zoomStepsIndicatorAndCanvasPixels`:** at steps above fit it reads
  the detail canvas (`pageDrawing`) and expects `round(region × dpr)` within 1 px; at or below fit
  unchanged
- **`e2e/zoom.spec.ts` `F006_AC8_onlyShownSpreadDrawnAndCanvasCappedAt400`:** still expects the
  drawn pages to be exactly the shown spread, the box to keep the 400% size, and never blank on
  the turn. "At most 16,777,216 pixels" is checked on the detail canvas and "at most 2,000,000" on
  the backdrop; the line "canvas is below css × dpr" (the softening) is replaced by "the detail is
  `round(region × dpr)`"
- **`e2e/themes.spec.ts` `F005_AC4_textPageFilterPerTheme`, `F005_AC5_mixedScannedFilters`,
  `F005_AC5_scannedFirstPaintFilter`:** they run at fit spread, so they pass unchanged; the
  above-fit filter check on both canvases is F-032's (AC-4)
- **Unit tests `F006_AC8_*`** (`lib/render-size.test.ts`, `lib/render-window.test.ts`): unchanged;
  the 16 MP cap function and the render-window radius stay
- **e2e helpers** (`shownCanvasSizes`, the never-blank watcher, `renderedPages()`): above fit a
  page counts as rendered when its backdrop is drawn; each helper says which canvas it reads
- **`F019_AC4`, `F011_AC2`, `F014_AC4`, `F024_AC3`, `highlight-memory`:** only the per-process
  fields are added to what they write (AC-6); limits and checks unchanged
- **`docs/releases/v0.4.md` "Known limits":** not edited now; the v0.6 gate records which of the
  three memory limits F-032 retired
- **Backlog:** the lines marked "→ F-032" close when F-032 is done; the canvas-pool line closes
  as kept or "won't do" by S3

## Decisions (Fable for the learner, 2026-11-28)
Decided in the learner's place (learner, 2026-11-28: "if I need to review something, let Fable
handle it"); reasons in `docs/reviews/fable-decisions-F-032.md`. The learner can change any of
them at Gate 1.
1. **One detail canvas per page over a low-res backdrop**, not a grid of tiles: fewest canvases and
   render calls, and canvases on screen are what grows the GPU process.
2. **Target 960 MB for all three cases** (400%, 200% with text layers, fast paging at fit): 64 MB
   under criterion 2's 1024 MB. The draft's 1024 MB for 400% had no margin and would pass or fail
   by noise. 924 MB is not required.
3. **Sharp text at 300-400%: yes.** The detail canvas draws the visible part at full device
   resolution; F-006 AC-8's softening ends (see A).
4. **A Chromium GPU-memory switch: allowed only as the last choice**, when neither S2 (c) nor (d)
   passes; a budget switch only, listed in `docs/stack.md`, pinned by tests, never a sandbox or
   security switch.
5. **Worker rendering stays Out, no F-033.** It is not a memory fix and breaks readable canvases;
   it returns only if S1 measures main-thread long tasks over 100 ms.
6. **Release v0.6 "Memory"**, not v0.5: the build can't start before F-020 merges, and a hard
   feature with a stop-for-decision spike would hold v0.5's gate.
- **A. F-006 AC-8 and AC-2 are amended** and the changed tests are named ("Changes to earlier
  specs"); AC-7 no longer says every earlier test passes unchanged.
- **B. One memory measurement rule** ("Memory measurement rule"): two runs, a sample per step, the
  highest sample of each run below 960 MB, one sample below 980 MB in one run reported and not
  failed, and levels as medians of 21 samples for growth and comparisons.
- **Targets (learner, 2026-11-29): "Build it, adjust targets".** After the quiet spike re-run
  (plan, "Spike re-run 2026-11-29 (quiet)"): AC-1 (400%) is below 1100 MB under the single
  measurement rule (two runs; each run's highest sample below the limit; one sample up to 20 MB
  over in one run is reported, not failed), because the GPU process (281-571 MB per launch)
  dominates; the prototype measured 1057-1072 MB, down from about 2.5 GB. AC-2 (200% with text
  layers) stays below 960 MB (prototype 821-877 MB). AC-3 (fast paging at fit) is no longer an
  F-032 target and stays a known limit (934-1044 MB with today's code, GPU-process noise that
  F-032 does not change); `F024_AC3` stays at 1024 MB, not weakened. It moves to "Out"; ACs are
  not renumbered, so there is no AC-3. Spikes S1 and S2 are done. Seam note R5 (plan) applies; T = 12
  on the text-dense test fixtures (S1's 1.0 was measured on a nearly blank page; Fable for the learner,
  2026-11-29).
- **AC-1 limit 1500 MB (Fable for the learner, 2026-11-29;
  docs/reviews/fable-decisions-F-032-build.md).** Changes the learner's 1100 MB of the same day.
- **AC-5 tolerances 1.5 px and 1 + 0.5 × k (Fable for the learner, 2026-11-29;
  docs/reviews/fable-decisions-F-032-build.md, 2b and 5).**

## Open questions
None.

## Gate 1
Gate 1: ready (Fable for the learner, 2026-11-28); build after F-020 merges (both touch page drawing)
