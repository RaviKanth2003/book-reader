---
id: F-006
title: Zoom and fit
release: v0.1b
status: done
depends_on: [F-023, F-004, F-024, F-005]
---

## User story
As a reader of technical books with small print, I want to fit the spread to the window or to
its width, zoom in and out within limits, and move around a zoomed page, so that I can read any
page comfortably; and I want a touchpad or a free-spinning wheel to turn exactly the pages I
mean (gap report 2026-11-21 finding 8).

## Scope
In:
- Fit spread (F-003's layout, the default), fit width, and fixed zoom steps from 25% to 400%
- Zoom with keys, `Ctrl` + wheel (and touchpad pinch, which Chromium sends as `Ctrl` + wheel) and
  toolbar buttons
- Panning a spread larger than the reading area with the wheel and keys
- Wheel paging by accumulated delta (touchpads)
- Electron's own zoom switched off; `Ctrl` + wheel prevented in every state
- The `defaultZoom` field of `settings.json` (this feature owns it; F-022 shows it)
- The updated Input map below. When F-006 is done, it replaces the table and its notes in F-004's
  "Input map" section (the spec-update box of Gate 2)
- Backlog items for this feature (code-review-F-004.md follow-ups): (1) e2e tests that keys typed
  in the go-to box (`Home`, `End`, `Space`, arrows, sent with `keyboard.press`, not `fill`) and
  `Space` on a focused "Previous spread" leave the page alone; (2) holding `Enter` on a focused
  arrow is rate-limited like a held key (test first; fix if it fails); (3) the shared-limit step
  of F-004 AC-4's e2e measures the real wheel-to-key gap
Out (goes to docs/backlog.md):
- Remembering the zoom per book (F-012) or the current zoom across restarts
- Zoom anchored at the mouse pointer (zoom keeps the reading area's center)
- Continuous scrolling from one spread into the next with the wheel
- Fit page height, custom zoom values typed in

## Input map (after F-006)

"Fits" = the shown spread is no larger than the reading area in both directions (fit spread, or a
zoom where it still fits). "Overflows" = it is wider or taller than the reading area.

| Input | Fits | Overflows |
|---|---|---|
| `→` / `←` | Next / previous spread by direction (F-004) | Scroll right / left 10% of the area width; when that edge is reached, nothing more; if the spread overflows only vertically, they act as in "Fits" |
| `↑` / `↓` | Not used | Scroll up / down 10% of the area height |
| `PageDown`, `Space` / `PageUp`, `Shift+Space` | Next / previous spread | Same; the new spread starts at its top and at its reading-start edge (left in LTR, right in RTL) |
| `Home` / `End` | First / last spread | Same |
| Wheel `deltaY` | Accumulated: next / previous spread when the total reaches 100 | Scroll vertically by `deltaY`; never turns the spread. If the spread doesn't overflow vertically (only horizontally), it acts as in "Fits" |
| Wheel `deltaX`, `Shift` + wheel | Ignored | Scroll horizontally |
| `Ctrl` + wheel, pinch | Zoom one step per 100 of accumulated delta (`deltaY` < 0 → in) | Same |
| `Ctrl+=`, `Ctrl++` (incl. numpad `+`) | Zoom in one step | Same |
| `Ctrl+-` (incl. numpad `-`) | Zoom out one step | Same |
| `Ctrl+0` | Fit spread | Fit spread |
| `Ctrl+G`, `Escape` in go-to, `Ctrl+O`, `Tab`/`Enter`/`Space` on buttons, the arrow buttons | As in F-004 | As in F-004 |

- **Accumulated wheel paging:** `|deltaY|` is added up while events keep the same sign; the
  spread turns when the total reaches 100, then the total restarts at 0. The total also restarts
  after 300 ms without wheel events or when the sign changes. `deltaMode` lines count 40 per line,
  pages 800 per page. F-004's shared limit (one spread change per 200 ms for wheel and held keys)
  still applies. The same accumulation is used for `Ctrl` + wheel zoom
- **With no book open or while loading:** `Ctrl` + wheel, `Ctrl+=`, `Ctrl+-` and `Ctrl+0` do
  nothing, and Chromium's own zoom never acts (the wheel event is prevented in every state)
- **While a dialog or panel is open:** page keys, the wheel and zoom keys do nothing. The key and
  wheel handlers read a renderer flag `modalOpen` (see Data); F-022's panel sets it. F-025's
  native message box blocks the window by itself (replaced by F-028's in-app link question: while it
  is open, main blocks zoom keys and `Ctrl+,` too, AC-5)
- `Ctrl+,` (settings) is not in this table: F-022 adds its row at its own Gate 2
- F-004's focus rules, rate limit and button positions are unchanged

## Acceptance criteria
- AC-1: Given `DeepWork.pdf` in a 1600 × 900 window, when I choose "Fit width", then the spread's
  width equals the reading area's width minus 2 × 24 px within 1 px, the spread starts at its top,
  and it can be scrolled down to its bottom; when I choose "Fit spread", then the layout equals
  F-003's (AC-5); in single-page mode (narrow window) "Fit width" fits the one page; in both
  directions.
- AC-2: Given fit spread at an effective zoom of 87% (the test sizes the window to get it), when I press `Ctrl+=`, then the zoom is
  90% (the next step up) and the indicator in the toolbar reads "90%"; the steps are 25, 33, 50,
  67, 75, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400; at 400% `Ctrl+=` changes nothing and
  "Zoom in" is disabled, at 25% the same for zooming out; `Ctrl+0` returns to "Fit spread"; at
  every zoom each canvas has `min(round(cssWidth × devicePixelRatio), cap)` pixels across, where
  the cap is AC-8's 16,777,216 px in area (largest size under it, aspect ratio kept), within
  F-002's 16384 px per side. Changed by F-032 once it ships (Fable for the learner, 2026-11-28):
  this holds at or below fit spread; above it, the page's detail canvas has
  `round(region.width × devicePixelRatio)` pixels across (within 1 px) and its backdrop at most
  2,000,000 pixels.
  (Changed by F-067, 2026-12-26: the zoom controls are in the View menu and keep their tooltips:
  `Zoom out (Ctrl+-)`, `Zoom in (Ctrl+=)`, `Fit spread (Ctrl+0)`, `Fit width`, and the percent's
  `… · PageUp/PageDown turn pages`.)
- AC-3: Given a book open, when 3 `Ctrl` + wheel events of `deltaY` −40 arrive, then the zoom goes
  one step in; given no book open, and given a book loading, when 10 `Ctrl` + wheel events of
  `deltaY` −100 arrive or I press `Ctrl+=`, then `webContents.getZoomFactor()` stays 1,
  `window.visualViewport.scale` stays 1, and the toolbar's, the page box's and the canvas's sizes
  are unchanged.
- AC-4: Given `DeepWork.pdf` at 200% showing [2, 3], when wheel events of `deltaY` 100 arrive,
  then the view scrolls down and stays on [2, 3]; `↓`/`↑` scroll; `→`/`←` scroll horizontally and
  stop at the edges; `PageDown` shows [4, 5] at its top and reading-start edge; in a right-to-left
  book at fit spread, `←` still moves forward (criterion 5); in both directions.
- AC-5: Given fit spread showing [2, 3], when 50 wheel events of `deltaY` 2 arrive within 500 ms,
  then exactly one spread change happens; when 3 events of `deltaY` 30 arrive, then 400 ms pass,
  then 3 more, then no spread change happens; one event with `deltaMode` lines and `deltaY` 3
  turns one spread; F-004 AC-4 still passes.
- AC-6: Given `settings.json` holds `"defaultZoom": "fit-width"`, when I open a book, then it
  opens in fit width; when I then zoom to 150% and open another book, then that book opens in fit
  width again and `settings.json` still holds `"fit-width"`; an invalid value (`"huge"`) means fit
  spread.
- AC-7: Given go-to-page is open with focus in its input, when I press `Home`, `End`, `Space`, `→`
  and `PageDown` with the keyboard, then the page doesn't change; given focus on "Previous
  spread", `Space` moves exactly one spread; given focus on "Next spread", holding `Enter` for
  1 s moves at most 6 spreads (one per 200 ms, F-004's limit).
- AC-8: (learner decision 2026-11-21, memory at high zoom) Given a zoom larger than fit spread
  (fit width, or a percent whose spread is larger than fit spread), when the book is shown, then
  only the current spread's pages are drawn (F-024's ±1-spread prefetch is off; the next spread
  draws when I turn to it, never blank: the stale drawing rule applies), and each page's canvas
  is capped at 16 megapixels (16,777,216 device pixels): above the cap the page renders at the
  largest scale under it and CSS stretches it to the shown size, so up to ~200% nothing changes
  and at 300–400% text is very slightly softer;
  back at fit spread the ±1 render window returns. Unit: the render-window choice from zoom;
  unit: the capped render scale; e2e: at 400% on `java precisely.pdf` the drawn pages are
  exactly the shown spread and each canvas has at most 16,777,216 pixels while its box keeps the
  400% size.
  **Amended by F-032 (Fable for the learner, 2026-11-28; takes effect when F-032 ships, until
  then the text above is what the app does):** above fit spread a page is no longer one canvas
  capped at 16 MP. Each shown page has a low-resolution backdrop of the whole page (at most
  2,000,000 pixels) and one detail canvas for the visible part at full device resolution (at most
  16,777,216 pixels), so text at 300-400% is no longer softer. Unchanged: only the current
  spread's pages are drawn, the next spread is never blank, the ±1 window returns at fit spread,
  and the 16 MP cap holds for a canvas at or below fit and for the detail canvas. e2e then: at
  400% the drawn pages are exactly the shown spread, each backdrop has at most 2,000,000 pixels,
  each detail canvas at most 16,777,216 and `round(region × dpr)` across, and the box keeps the
  400% size (`docs/features/F-032-tiled-rendering.md`, "Changes to earlier specs").

## Data and interfaces
- **Zoom state** (renderer store, not saved): `zoom: { mode: 'fit-spread' | 'fit-width' } |
  { mode: 'percent', percent: number }`; reset to `defaultZoom` when a book opens; kept across
  page turns and resizes (fit modes refit on resize; a percent stays)
- **Effective zoom:** 100% = 1 PDF point shown as 96 / 72 CSS px (the page's printed size). The
  toolbar shows the effective percent in fit modes too ("Fit spread · 87%" in the tooltip)
- **Pure functions** (`lib/zoom.ts`, unit-tested): `ZOOM_STEPS`, `nextZoomStep(percent, 'in' |
  'out') → number | null`, `fitWidthScale(spread, pageSizes, area, layout)`,
  `layoutSpreadAtScale(spread, pageSizes, scale, area, layout)` (extends F-003's layout: same
  gutter, margin and side rules; a spread smaller than the area stays centered),
  `scrollStartFor(direction, content, area)`, and the wheel accumulator
  `createWheelAccumulator({ threshold: 100, resetMs: 300 })` with an injected clock
- **Scrolling:** the reading area becomes a scroll container when the spread overflows. Above
  fit spread the render window is the shown spread only and canvases are capped at 16 MP (AC-8: at 400% and dpr 1.5 one page is
  ~128 MB, and ±1 spread measured 2.9 GB); at fit spread F-024's ±1 window applies
- **Electron zoom off** (main, `window.ts`): `webContents.setVisualZoomLevelLimits(1, 1)` and
  `setZoomFactor(1)` after every load; no native menu exists (D18), so Chromium's zoom shortcuts
  have no accelerators
- `settings.json` → `defaultZoom: 'fit-spread' | 'fit-width'`, default `'fit-spread'`; validator:
  one of the two strings. This feature only reads it; F-022's screen writes it through the
  settings store
- **Test hook:** `__bookReaderTest.getZoom() → { mode, percent }` (effective percent)
- **`modalOpen` flag** (learner decision 2026-11-21, spec-review-F-006 finding 3): a boolean in a
  small renderer store (`stores/modal-store.ts`, `setModalOpen(open)`), read by the navigation
  key and wheel handlers and by the zoom keys; while true they do nothing (focus rules for the
  panel's own controls are unchanged). F-022's panel sets it; F-006 tests it with a stub that sets
  it

## UI
(Changed by F-061, 2026-12-25: in the Margin look zoom out, the percent, zoom in and `Fit spread | Fit width` are the first two groups of the rail's View menu. Same steps, keys and saved values; the fit size is for the area right of the 56 px rail and above the bar.)

- Toolbar group "Zoom", right end before the theme control: "Zoom out" (Minus icon), the
  effective percent as text (tabular numbers), "Zoom in" (Plus icon), then a two-button toggle
  "Fit spread" / "Fit width" (icons with `aria-label` and tooltips with the shortcut, for
  example "Zoom in (Ctrl+=)"); the active fit mode highlighted, neither highlighted at a percent
- A zoom change re-renders the shown spread first (F-024 order); until then the previous canvas
  is shown scaled by CSS, so the view never goes blank
- Follows the `ui-design` skill

## Edge cases
- Wide pages and the alla-prima PDF (all landscape): fit width can be smaller than fit spread
  height-wise; the rules don't change
- 400% on a large page: F-002's canvas cap applies (the page is upscaled by CSS beyond it; AC-2)
- A spread that overflows only horizontally (a wide page at a high percent): the wheel turns
  spreads as in "Fits" (spec-review-F-006 finding 2); `←`/`→` scroll
- A window resized narrower than 900 px while zoomed: single-page mode, same percent
- A right-to-left book zoomed: the new spread starts at its right edge; `←`/`→` scroll in screen
  direction (scrolling isn't reading order)
- Mouse wheels with `deltaY` 100 per notch turn one spread per notch; high-resolution wheels and
  touchpads need the total of 100

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`fitWidthScale`, `layoutSpreadAtScale`) + e2e, both directions, single-page case | DeepWork.pdf |
| AC-2 | unit (`nextZoomStep` table incl. 87 → 90 and the ends) + e2e (indicator text, disabled buttons, canvas pixel width at dpr 1.5) | java precisely.pdf |
| AC-3 | e2e (synthetic `Ctrl` + wheel; no book, slow load via `setReadDelay`, book open; `getZoomFactor()` read in main, `visualViewport.scale` in the page) | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf |
| AC-4 | unit (`scrollStartFor`, key decisions for "overflows", wheel with horizontal-only overflow, `modalOpen` blocks keys and wheel) + e2e, both directions, plus a `modalOpen` stub step | DeepWork.pdf, rtl.pdf |
| AC-5 | unit (accumulator with a fake clock: 50 × 2, the 400 ms pause, sign change, `deltaMode`) + e2e | Atomic Habits by James Clear.pdf |
| AC-6 | unit (validator) + e2e (`settings.json` written by the test before launch) | two-pages.pdf, java precisely.pdf |
| AC-7 | e2e (`keyboard.press`, held `Enter` with `repeat`) | DeepWork.pdf |

## Open questions
(none)

## Changed by F-065 (2026-12-26)
Fit spread in the Margin look with Margin notes showing (F-065: the choice on, two pages, a reading area of at least 1,220 px) fits the spread into the area less 180 px at each side: at 1280 x 800 a page is 404 px wide, not 469. Fit width and every percent are unchanged and show no margins; `Ctrl+0` brings them back. The shown page is kept when the margins come or go.
