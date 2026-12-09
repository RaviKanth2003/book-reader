# Plan: F-006 Zoom and fit

Date: 2026-11-21 · Spec: `docs/features/F-006-zoom-fit.md` (ready) · Release: v0.1b (order 5)

## Spec problems

None block the work. These are interpretations the plan makes and conflicts with built code that it
handles. The main session can confirm them at Gate 2.

1. **Effective zoom of a pair with unequal page heights.** F-003 draws both pages of a pair at the
   same height, so "1 PDF point = 96/72 px" can only hold for one of them. The plan uses the spread's
   **tallest page (in points)** as the reference: `scale = CSS px per point of that page`. Books with
   one page size (all the fixtures used here) are not affected.
2. **"Fits" / "Overflows" and the 24 px margin.** The plan says a spread overflows on an axis when
   *spread + 2 × 24 px* is larger than the reading area on that axis, which is exactly when the
   area can scroll. This matches AC-1 (fit width = area − 2 × 24, so it never overflows sideways).
3. **Scrollbar and "the reading area's width".** A visible vertical scrollbar takes about 15 px. The
   reading area is the scroll container's **client box** (no scrollbar). Outside fit spread the
   container uses `scrollbar-gutter: stable`, so fit width can't flip between two widths when the
   scrollbar comes and goes. Fit spread never scrolls and has no gutter, so it still matches F-003
   AC-5. AC-1's e2e measures `clientWidth`.
4. **Existing tests that list the whole settings object** need `defaultZoom: 'fit-spread'` added. The
   new field is correct; this doesn't weaken anything. The files are `e2e/saved-files.spec.ts:31,37,48`,
   `src/main/ipc/saved-ipc.test.ts:107,112,124`, and the `Settings` literals in
   `features/themes/apply-theme.test.ts` and `stores/settings-store.test.ts` (typecheck). The
   **tester** makes these edits in the test stage, so the builder never changes tests.
5. **F-004 AC-4's e2e "Ctrl+wheel … nothing zooms" step** (`navigation.spec.ts:336`). After F-006,
   one `Ctrl` + wheel of 100 zooms out one step. The step's assertions still hold (the page doesn't
   change, `visualViewport.scale` stays 1), so only its comment changes to "doesn't turn the page;
   Chromium doesn't zoom". The tester makes that change together with backlog item (3).
6. **Things the spec leaves open, decided here:**
   - With no book open, or while one loads, the zoom buttons are disabled and the percent text is
     blank. Its width stays fixed, so the toolbar doesn't shift.
   - With focus in a text input (go-to), the zoom keys do nothing. This is F-004's rule: a text
     input keeps every key except `Ctrl+G` and `Ctrl+O`.
   - `defaultZoom` is **not** renderer-writable in F-006 ("this feature only reads it"). F-022 adds it
     to `rendererFields` when its screen writes it.
   - A zoom change, a resize or a direction change keeps the reading area's center. A spread change
     goes to `scrollStartFor`.

## 1. Summary

When this is done, the reader has a toolbar "Zoom" group. It holds Zoom out, the effective percent,
Zoom in, and a Fit spread / Fit width toggle. The zoom keys `Ctrl+=`/`+`/`-`/`0` and `Ctrl` + wheel
or pinch work. Fixed steps go from 25% to 400%. A spread larger than the reading area scrolls with
the wheel and the arrow keys. The wheel turns spreads by **accumulated** delta, which suits
touchpads. Electron's own zoom is locked at 1 in every state. `settings.json` gains `defaultZoom`,
applied whenever a book opens. A small `modalOpen` store lets F-022's panel block page, wheel and
zoom input. The three F-004 backlog follow-ups are covered by AC-7 and a fix to F-004 AC-4's e2e.

## 2. Files

| File | New / change | Purpose |
|---|---|---|
| `src/shared/zoom.ts` | new | `DefaultZoom`, `DEFAULT_ZOOM`, `isDefaultZoom` (used by main and renderer, like `shared/themes.ts`) |
| `src/shared/zoom.test.ts` | new | validator |
| `src/shared/ipc.ts` | change | `Settings` gains `defaultZoom: DefaultZoom` |
| `src/shared/e2e.ts` | change | `BookReaderTestHook` gains `getZoom()` and `setModalOpen()` |
| `src/main/saved/app-files.ts` | change | a `defaultZoom` field (default `'fit-spread'`, `isDefaultZoom`), in both settings variants; not in `rendererFields` |
| `src/main/window.ts` | change | `lockZoom(webContents)`: visual zoom limits (1, 1) and `setZoomFactor(1)` on every `did-finish-load` |
| `src/renderer/src/lib/zoom.ts` | new | the spec's pure functions, plus the scale and percent helpers |
| `src/renderer/src/lib/zoom.test.ts` | new | unit tests |
| `src/renderer/src/lib/input-map.ts` | new | pure decisions for keys and the wheel in the Input map after F-006 (fits, overflows, modal, zoom keys) |
| `src/renderer/src/lib/input-map.test.ts` | new | unit tests |
| `src/renderer/src/lib/navigation.ts` | change | `wheelToAction` also ignores `shiftKey`. `keyToAction` is unchanged and still used |
| `src/renderer/src/stores/zoom-store.ts` | new | zoom state, effective percent, steps, reset |
| `src/renderer/src/stores/modal-store.ts` | new | `modalOpen`, `setModalOpen` (spec) |
| `src/renderer/src/stores/settings-store.ts` | change | default settings include `defaultZoom: DEFAULT_ZOOM` |
| `src/renderer/src/features/zoom/reset-on-open.ts` | new | subscribes to the open-book store. A new `document` resets the zoom to `defaultZoom` **synchronously**, before React renders the first spread |
| `src/renderer/src/features/zoom/reset-on-open.test.ts` | new | unit test |
| `src/renderer/src/features/zoom/zoom-control.tsx` | new | the toolbar group |
| `src/renderer/src/features/zoom/index.ts` | new | the app's `zoomStore` and `modalStore` instances, plus `useZoom` |
| `src/renderer/src/features/book-spread/book-view.tsx` | change | layout per zoom mode, scroll container, scroll start and center keeping, publishes the effective percent and the overflow |
| `src/renderer/src/features/page-canvas/page-canvas.tsx` | change | the previous drawing stays visible, stretched by CSS, while a new size renders (UI rule "never blank") |
| `src/renderer/src/features/navigation/navigation.tsx` | change | passes overflow, `scroll` and `zoom` through to the input hook |
| `src/renderer/src/features/navigation/use-navigation-input.ts` | change | uses `input-map` decisions, two wheel accumulators, `modalOpen`, and rate-limits a held `Enter` on a focused button |
| `src/renderer/src/app-events.ts` | change | an always-on `wheel` listener (`passive: false`) that prevents `Ctrl` + wheel in every state |
| `src/renderer/src/app.tsx` | change | `<ZoomControl />` before `<ThemeControl />` |
| `src/renderer/src/main.tsx` | change | `startZoomReset(...)` before `startLastBook()`; test hook dependencies |
| `src/renderer/src/features/open-book/test-hook.ts` | change | `getZoom`, `setModalOpen` |
| `e2e/helpers/navigation.ts` | change | `WheelEventSpec` gains `deltaMode?` and `shiftKey?`; `KeyEventSpec` gains `ctrlKey?` and `code?`; a mixed wheel-then-key dispatch that returns both offsets |
| `e2e/helpers/zoom.ts` | new | `getZoom`, `scrollState` (scrollLeft/Top, client and scroll sizes of `book-view`), `zoomButton(name)` |
| `e2e/zoom.spec.ts` | new | AC-1, AC-2, AC-3, AC-6 |
| `e2e/zoom-input.spec.ts` | new | AC-4, AC-5, AC-7 |
| `e2e/navigation.spec.ts` | change | backlog item (3) and the comment in Spec problem 5 |

At Gate 2 the main session replaces F-004's "Input map" table with F-006's. This is the spec-update
box, not the builder's job.

## 3. Interfaces

```ts
// src/shared/zoom.ts
export type DefaultZoom = 'fit-spread' | 'fit-width'
export const DEFAULT_ZOOM: DefaultZoom = 'fit-spread'
export function isDefaultZoom(value: unknown): value is DefaultZoom

// src/shared/ipc.ts
export interface Settings { theme: Theme; defaultZoom: DefaultZoom }

// src/shared/e2e.ts (BookReaderTestHook)
/** Effective percent, rounded; null while no book is shown. */
getZoom(): { mode: 'fit-spread' | 'fit-width' | 'percent'; percent: number | null }
/** The spec's modalOpen stub. */
setModalOpen(open: boolean): void

// src/renderer/src/lib/zoom.ts
export type Zoom = { mode: 'fit-spread' | 'fit-width' } | { mode: 'percent'; percent: number }
export const ZOOM_STEPS: readonly number[] // [25,33,50,67,75,90,100,110,125,150,175,200,250,300,400]
export const CSS_PX_PER_POINT = 96 / 72
export const percentToScale = (percent: number): number => (percent / 100) * CSS_PX_PER_POINT
export const scaleToPercent = (scale: number): number => (scale / CSS_PX_PER_POINT) * 100
/** The smallest step > percent ('in') or the largest step < percent ('out'); null if none.
 *  Callers pass the ROUNDED effective percent (what the toolbar shows). */
export function nextZoomStep(percent: number, direction: 'in' | 'out'): number | null
/** Height in points of the spread's tallest page; NaN if a size is unusable (Spec problem 1). */
export function referenceHeight(spread: Spread, pageSizes: readonly Size[]): number
/** CSS px per point at which the spread's box (pair, lone side page boxed as two copies,
 *  or centered page) is area.width − 2·margin wide. 0 when nothing fits. */
export function fitWidthScale(spread: Spread, pageSizes: readonly Size[], area: Size, layout: SpreadLayoutOptions): number
export interface ScaledLayout {
  pages: PlacedPage[]
  /** max(area, box + 2·margin) on each axis: the scroll content size. */
  content: Size
}
/** F-003's rules at a fixed scale: every page height = floor(scale × referenceHeight), widths
 *  floored, same gutter and sides; the box is centered in `content` (so a small spread stays
 *  centered in the area). Unusable sizes give 0 × 0 pages (as layoutSpread does). */
export function layoutSpreadAtScale(spread: Spread, pageSizes: readonly Size[], scale: number, area: Size, layout: SpreadLayoutOptions): ScaledLayout
export interface Overflow { x: boolean; y: boolean }
export function overflowOf(content: Size, area: Size): Overflow // content > area + 0.5 on each axis
/** The scroll position where a new spread starts: top 0, reading-start edge (LTR 0, RTL max). */
export function scrollStartFor(direction: ReadingDirection, content: Size, area: Size): { left: number; top: number }
/** The same content-relative center after a zoom or resize, clamped to the scroll range. */
export function scrollKeepingCenter(scroll: { left: number; top: number }, oldContent: Size, newContent: Size, area: Size): { left: number; top: number }
/** deltaMode 0 → px, 1 → ×40, 2 → ×800. */
export function wheelDeltaPx(delta: number, deltaMode: number): number
export interface WheelAccumulator {
  /** Adds a delta in px. Returns +1 / −1 when |total| reaches the threshold (then total = 0), else 0.
   *  The total restarts first if resetMs passed since the last push or the sign changed. */
  push(deltaPx: number): -1 | 0 | 1
}
export function createWheelAccumulator(options: { threshold: number; resetMs: number; now?: () => number }): WheelAccumulator

// src/renderer/src/lib/input-map.ts
export interface InputContext {
  enabled: boolean            // a book is shown, not loading
  modalOpen: boolean
  direction: ReadingDirection
  overflow: Overflow
  area: Size                  // for the 10 % key scroll steps
}
export type InputDecision =
  | { kind: 'none'; prevent: boolean }
  | { kind: 'move'; action: MoveAction; repeat: boolean }
  | { kind: 'goto' }
  | { kind: 'scroll'; dx: number; dy: number }
  | { kind: 'zoom'; action: 'in' | 'out' | 'fit-spread' }
  | { kind: 'page-delta'; deltaPx: number }   // for the paging accumulator
  | { kind: 'zoom-delta'; deltaPx: number }   // for the Ctrl + wheel accumulator
/** Zoom keys: Ctrl with '=' or '+' (Shift allowed, numpad '+'), '-' (numpad '-'), '0'; no Alt/Meta. */
export function keyToZoom(e: NavKey): 'in' | 'out' | 'fit-spread' | null
export function decideKey(e: NavKey, focus: FocusKind, ctx: InputContext): InputDecision
/** Ctrl → zoom-delta (none while disabled or modal, but always prevent: true). */
export function decideWheel(e: { deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean; shiftKey: boolean }, ctx: InputContext): InputDecision

// src/renderer/src/stores/zoom-store.ts
export interface ZoomState {
  zoom: Zoom
  /** The shown spread's effective percent, rounded; null with no spread laid out. BookView sets it. */
  effectivePercent: number | null
  setZoom(zoom: Zoom): void
  /** nextZoomStep(effectivePercent) → percent mode; nothing at an end or with null. */
  zoomStep(direction: 'in' | 'out'): void
  resetForBook(defaultZoom: DefaultZoom): void
  setEffectivePercent(percent: number | null): void
}
export function createZoomStore(): StoreApi<ZoomState>

// src/renderer/src/stores/modal-store.ts
export interface ModalState { modalOpen: boolean; setModalOpen(open: boolean): void }
export function createModalStore(): StoreApi<ModalState>

// src/renderer/src/features/zoom/reset-on-open.ts
export function startZoomReset(books: OpenBookStore, zoom: StoreApi<ZoomState>, defaultZoom: () => DefaultZoom): void
```

Notes:

- **Layout in BookView.** In `fit-spread` it uses `layoutSpread` exactly as now, with `content = area`
  and `overflow: hidden`. Otherwise it uses `layoutSpreadAtScale`, where the scale is
  `fitWidthScale(...)` or `percentToScale(percent)`.
- **Effective percent.** In fit spread it is `round(scaleToPercent(placed[0].height / referenceHeight))`.
  In the other modes it is `round(scaleToPercent(scale))`.
- **Neighbours of the shown spread.** They use the same mode, each with its own fit scale (spec:
  "same zoom").
- **Scroll container.** `book-view` becomes `overflow: auto` when `overflow.x || overflow.y`. One
  inner box of exactly `content` size with `overflow: clip` holds every page, so the hidden
  neighbours never stretch the scroll range.
- **Input hook wiring.** `use-navigation-input` reads `modalOpen` from the modal store at event time.
  It sends `page-delta` and `zoom-delta` to two accumulators (`{ threshold: 100, resetMs: 300 }`).
  A paging step then still goes through F-004's shared 200 ms limiter. `scroll` uses
  `scrollBy({ left, top, behavior: 'instant' })` on the scroll container, through a callback from
  BookView.
- **Held `Enter` (backlog 2).** When `Enter` arrives with `repeat` on a focused button and the
  shared limiter refuses it, the hook calls `preventDefault()`. That stops Chromium's repeated
  click.

## 4. Steps

Each step leaves `typecheck`, `lint` and `test` green, apart from the tester's failing AC tests.

1. **Settings field.** Add `shared/zoom.ts`, `Settings.defaultZoom`, the field in `app-files.ts`, and
   the settings-store default. *ACs:* AC-6. *Check:* `zoom.test.ts`, plus the updated settings tests
   (Spec problem 4).
2. **Pure zoom math** in `lib/zoom.ts`. *ACs:* AC-1, AC-2, AC-4, AC-5. *Check:* `lib/zoom.test.ts`.
3. **Input decisions** in `lib/input-map.ts`, and Shift in `wheelToAction`. *ACs:* AC-2, AC-3, AC-4.
   *Check:* `lib/input-map.test.ts`, plus the existing `navigation.test.ts`.
4. **Stores and reset.** Add the zoom store, the modal store and `startZoomReset`, wired in `main.tsx`
   before `startLastBook()` so F-026's reopen also resets. *ACs:* AC-6. *Check:* `reset-on-open.test.ts`.
5. **Electron zoom off.** Add `lockZoom` in `window.ts` and the always-on `Ctrl` + wheel
   `preventDefault` in `app-events.ts`. *ACs:* AC-3. *Check:* `F006_AC3_*` e2e.
6. **BookView zoom layout and scrolling.**
   - Mode-dependent layout, the scroll container and the inner clip box.
   - `scrollStartFor` in a layout effect when the shown spread index changes.
   - `scrollKeepingCenter` when the zoom, area or direction changes.
   - Publish `effectivePercent` to the store, and set it to null on unmount.
   - Pass `overflow`, `area` and `scrollBy` to Navigation.

   *ACs:* AC-1, AC-4. *Check:* AC-1 e2e, and `book-spread.spec.ts` still passes (fit spread unchanged).
7. **PageCanvas: never blank.**
   - When a page that already shows a render gets a new valid size, copy its pixels into a second
     `<canvas data-testid="stale-canvas">` placed *after* the main canvas. That way
     `querySelector('canvas')` in existing tests still finds the main one.
   - The copy is CSS-stretched to the new box and keeps the theme filter. It is visible until the
     new render ends ('rendered' or 'error'), then removed with `width = 0`.
   - `data-state` stays 'loading' meanwhile (F-002's round-2 test).
   - With an invalid size (0 × 0) there is no copy; the placeholder shows as now.

   *ACs:* the UI rule, checked inside AC-2's e2e. *Check:* `page-canvas.spec.ts`, `render-pages.spec.ts`,
   `smooth-paging.spec.ts`, `themes.spec.ts`.
8. **Input hook.** Switch it to `decideKey` and `decideWheel`, with the accumulators, `modalOpen`, zoom
   actions, scroll actions and the held-`Enter` limit. *ACs:* AC-2 to AC-5, AC-7. *Check:*
   `zoom-input.spec.ts`, `navigation.spec.ts`.
9. **Toolbar `ZoomControl`.** Use `IconButton`s with Minus and Plus (lucide), `aria-label`s and the
   tooltips "Zoom out (Ctrl+-)", "Zoom in (Ctrl+=)", "Fit spread (Ctrl+0)" and "Fit width".
   - The percent text uses `tabular-nums` with a fixed width. Its `title` is "Fit spread · 87%" in
     fit modes.
   - The toggle uses `aria-pressed`; neither button is pressed at a percent.
   - A button is disabled when its `nextZoomStep` is null, or when no book is shown.
   - Follow the `ui-design` skill, using the theme-control markup as the pattern.

   *ACs:* AC-1, AC-2. *Check:* AC-2 e2e.
10. **Test hook.** Add `getZoom` and `setModalOpen`, then run every F-006 e2e plus the covering specs
    (section 5).

## 5. Tests

Every e2e test ends by checking the main request log has 0 blocked requests (`expectBlocked`).
Layout and navigation e2e tests run in both directions (`DIRECTIONS`).

**Owned e2e specs:** `e2e/zoom.spec.ts`, `e2e/zoom-input.spec.ts`.

**Covering specs to run as well:** `navigation.spec.ts`, `book-spread.spec.ts`, `open-book.spec.ts`,
`page-canvas.spec.ts`, `render-pages.spec.ts`, `smooth-paging.spec.ts`, `themes.spec.ts`,
`saved-files.spec.ts`, `app.spec.ts`.

### Unit

| Test | File | Asserts |
|---|---|---|
| `F006_AC1_fitWidthScalePairLoneAndCenter` | `lib/zoom.test.ts` | box width = area.width − 48 within 1 px for a pair, a lone cover (boxed as two copies) and a single-mode center page; 0 for an area with no room |
| `F006_AC1_layoutAtScaleCentersSmallAndScrollsLarge` | `lib/zoom.test.ts` | a small spread is centered and `content = area`; a large one has `content = box + 48` with pages 24 px from the top and the start edge; RTL slots mirror; unequal pages share the tallest page's scale |
| `F006_AC2_zoomStepsAndNextStep` | `lib/zoom.test.ts` | `ZOOM_STEPS` exactly; 87→90 (in), 90→100, 90→75 (out), 400 in → null, 25 out → null, 450 out → 400, 20 in → 25 |
| `F006_AC4_scrollStartFor` | `lib/zoom.test.ts` | LTR `{0,0}`; RTL `{content.w − area.w, 0}`; content ≤ area → `{0,0}` |
| `F006_AC5_accumulator50x2OneStep` | `lib/zoom.test.ts` | fake clock: 50 × 2 at 10 ms gaps → exactly one +1 |
| `F006_AC5_accumulatorPauseAndSignReset` | `lib/zoom.test.ts` | 3 × 30, 400 ms, 3 × 30 → none; 80 then −30 then 80 → none; total restarts after a step |
| `F006_AC5_deltaModeLinesAndPages` | `lib/zoom.test.ts` | `wheelDeltaPx(3, 1) = 120` → one step; `wheelDeltaPx(1, 2) = 800` |
| `F006_AC2_zoomKeys` | `lib/input-map.test.ts` | Ctrl+`=`, Ctrl+Shift+`+`, numpad `+` → in; `-` and numpad `-` → out; `0` → fit-spread; with Alt or no Ctrl → null; in a text input → none |
| `F006_AC3_ctrlWheelPreventedInEveryState` | `lib/input-map.test.ts` | Ctrl wheel with `enabled: false` or `modalOpen` → `{ kind: 'none', prevent: true }`; enabled → `zoom-delta` |
| `F006_AC4_keysWhenOverflowing` | `lib/input-map.test.ts` | overflow x: → / ← scroll ±10 % width; overflow y only: → / ← move by direction; ↑ / ↓ scroll ±10 % height; PageDown, Space, Home and End still move; RTL fits: ← = next |
| `F006_AC4_wheelOverflowRules` | `lib/input-map.test.ts` | overflow y: deltaY → scroll and never page-delta; horizontal-only overflow: deltaY → page-delta and deltaX / Shift → scroll x; fits: deltaX and Shift+wheel → none |
| `F006_AC4_modalOpenBlocksKeysWheelAndZoom` | `lib/input-map.test.ts` | with `modalOpen`, page keys, the wheel and zoom keys → none |
| `F006_AC6_defaultZoomValidator` | `shared/zoom.test.ts` | the two strings pass; `'huge'`, `'percent'`, 150, null and undefined fail |
| `F006_AC6_resetOnOpenUsesDefaultZoom` | `features/zoom/reset-on-open.test.ts` | a new document → `fit-width` from the getter, even after `setZoom(150 %)`; a page change on the same document → no reset; the reset happens inside the store's `set` (before any render) |

### e2e

| Test | File | Fixture | Asserts |
|---|---|---|---|
| `F006_AC1_fitWidthAndFitSpread_bothDirections` | `zoom.spec.ts` | DeepWork.pdf | 1600 × 900: clicking "Fit width" makes the spread width = `book-view.clientWidth − 48` (±1), `scrollTop` 0, and after scrolling to the end the last page's bottom + 24 = `scrollHeight`; "Fit spread" puts the page boxes equal to F-003's layout (existing helper); a narrow window (single mode) in fit width makes one page = clientWidth − 48 |
| `F006_AC2_zoomStepsIndicatorAndCanvasPixels` | `zoom.spec.ts` | java precisely.pdf, `--force-device-scale-factor=1.5` | window sized for an effective 87 %; `Ctrl+=` gives 90 % and "90%" in the toolbar; pressing up to 400 % gives "Zoom in" disabled and a further `Ctrl+=` changes nothing; down to 25 % gives "Zoom out" disabled; `Ctrl+0` returns to fit spread; at every step each shown canvas's `width` = `canvasPixelSize(cssWidth, cssHeight, 1.5).width`. During one step a MutationObserver sees, at every mutation, each shown page either 'rendered' or with a visible `stale-canvas` (never blank) |
| `F006_AC3_electronZoomNeverActs` | `zoom.spec.ts` | Walpola Rahula | no book: 10 Ctrl+wheel of −100 (`mouse.wheel` with Control down) and `Ctrl+=` leave `getZoomFactor()` (main) at 1, `visualViewport.scale` at 1 and the toolbar box unchanged; loading (`setReadDelay`): the same, and the page and canvas boxes unchanged; book open: 3 × −40 → exactly one step in |
| `F006_AC6_defaultZoomFromSettings` | `zoom.spec.ts` | two-pages.pdf, java precisely.pdf | `settings.json` `{schemaVersion:1, theme:'light', defaultZoom:'fit-width'}` written before launch: the book opens in fit width; zooming to 150 % and opening the second book gives `getZoom().mode === 'fit-width'` and the file still says `"fit-width"`; relaunching with `"huge"` opens in fit spread |
| `F006_AC4_scrollAndPageWhenZoomed_bothDirections` | `zoom-input.spec.ts` | DeepWork.pdf | at 200 % on [2, 3]: wheel deltaY 100 makes `scrollTop` grow while the page stays 2; ↓ / ↑ change `scrollTop`; → / ← change `scrollLeft` and stop at 0 and at max (one more press changes nothing, and the page stays 2); PageDown shows [4, 5] at `scrollTop` 0 and the start edge (LTR 0, RTL max); `setModalOpen(true)` → keys, wheel and `Ctrl+=` change nothing; `setModalOpen(false)` → they work again |
| `F006_AC4_rtlLeftArrowForwardAtFitSpread` | `zoom-input.spec.ts` | rtl.pdf | RTL at fit spread: ← moves forward one spread (criterion 5) |
| `F006_AC5_wheelAccumulation` | `zoom-input.spec.ts` | Atomic Habits | fit spread [2, 3]: 50 × deltaY 2 within 500 ms → exactly one change; 3 × 30, 400 ms, 3 × 30 → none; one event with deltaMode 1 and deltaY 3 → one spread. A gap > 300 ms within a burst fails as "timing" with the offsets, never as a wrong page |
| `F006_AC7_goToKeysAndFocusedArrows` | `zoom-input.spec.ts` | DeepWork.pdf | go-to open and focused: `keyboard.press` Home, End, Space, ArrowRight and PageDown leave the page unchanged; focus on "Previous spread": Space moves exactly one spread; focus on "Next spread": `keyboard.down('Enter')` every 33 ms for 1 s (Playwright sends `repeat`) moves ≥ 1 and ≤ 6 spreads |
| `F004_AC4_wheelAndRepeatRateLimit_bothDirections` (changed) | `navigation.spec.ts` | Atomic Habits | backlog (3): the wheel-then-repeat-key step uses one in-page dispatch that returns both offsets and first asserts gap < 200 ms with the message "timing: …", then asserts page 4; the comment on the Ctrl+wheel step is updated (Spec problem 5) |

## 6. Dependencies

None. lucide-react 1.70.0 already has `Minus`, `Plus` and the fit icons (for example `Columns2` and
`MoveHorizontal`). Check the names exist in 1.70.0.

## 7. Risks and unknowns

- **Memory at high zoom.** At 400 % and dpr 1.5, a java precisely page is about 32 M px (128 MB). The
  render window can hold 6 of them, about 0.8 GB of canvas, plus a brief stale copy. Criterion 2 is
  measured at fit, so no test fails. *Early check:* after step 6, the builder reads
  `app.getAppMetrics()` once at 400 % (by hand, not a test). If the total is over 1 GB, report it to
  the main session; don't change F-024's window without a spec decision.
- **Stale canvas.** The new canvas must not break existing selectors (it comes second) or the theme
  e2e that records painted canvases (it carries the filter). Run `themes.spec.ts` and
  `page-canvas.spec.ts` right after step 7.
- **Shift+wheel on Windows.** Chromium may already turn it into `deltaX` with `deltaY` 0.
  `decideWheel` treats `deltaX ≠ 0`, or Shift with `deltaY`, as horizontal, so both forms work.
- **Hidden neighbours and scroll size.** Without the inner clip box, a wider hidden neighbour
  stretches `scrollWidth`. AC-4's edge checks catch this.
- **Fit width and the scrollbar.** Handled by the stable gutter (Spec problem 3). If AC-1 is off by
  about 15 px, the measured element is wrong. Measure the scroll container's content box with
  `useElementSize` on that element.
- **Timing.** Another team may run e2e at the same time. Burst tests report measured offsets and
  fail as "timing", never with a weakened bound.
- **Electron's Ctrl+wheel zoom.** It is blocked twice: by the always-on `preventDefault` and by
  `setVisualZoomLevelLimits(1, 1)` (which stops pinch). AC-3 proves it in the no-book and loading
  states, where the navigation hook isn't listening.
