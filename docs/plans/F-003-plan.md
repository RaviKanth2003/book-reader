# Plan: F-003 Book spread

Date: 2026-11-21 · Spec: `docs/features/F-003-book-spread.md` (`ready`) · Branch:
`feature/F-003-book-spread`

## Spec problems

None blocking. Five notes on how the plan reads the spec. None changes an AC:
- **N1 Single-page threshold.** AC-7's "reading area narrower than 900 CSS px" uses the reading
  area as the spec defines it: the content width minus 2 × 80 px. So single-page mode starts below
  a content width of 1060 px. (spec-review round 2 says "reading area equals the content width";
  that was written before the 80 px strips were added.) The default 1280 px window shows spreads.
  The 640 px minimum window shows single pages.
- **N2 "Centered pages use the whole area".** This means the whole width (not one half), still
  inside the 24 px margin. The margin rule covers every spread, and AC-6 asks for "fully inside".
- **N3 Page sizes can't be read.** The spec doesn't cover this case. F-001's behavior stays: the
  reading area shows the alert "Page N couldn't be displayed" (N = current page). The warning
  logs only the error name.
- **N4 "A 1600 × 900 window"** means the content size (`setContentSize`), as F-001's tests use it.
  The reading area is then 1440 × 804.
- **N5 The direction toggle is always in the toolbar**, with or without a book. It is a session
  setting. F-004 hides only the arrows and the indicator when no book is open.

Backlog: no item is aimed at F-003. The PDF's own `/Direction` hint stays in the backlog, because
F-004 AC-2 says v0.1a ignores it.

## 1. Summary

After F-003 the open book is shown as spreads. Pure functions in `lib/` group pages by D17 and
place each page on a side in either direction. Another pure function lays the spread out in the
reading area: content minus the toolbar, a 48 px bottom row and 80 px side strips, which stay
empty until F-004. The view follows `currentPage` from the open-book store. It shows the spread
that contains that page, with one `PageCanvas` per page. Below 900 px of reading-area width it
shows one page at a time. A toolbar toggle switches between left-to-right and right-to-left. The
direction is kept in a Zustand store for the session only and starts as left-to-right.
F-001's temporary page-1 view is removed.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `src/renderer/src/lib/spreads.ts` | new | Pure: types, `isWide`, `computeSpreads`, `spreadIndexForPage`, `spreadModeFor` |
| `src/renderer/src/lib/spread-layout.ts` | new | Pure: `layoutSpread`, `SPREAD_LAYOUT` (gutter 8, margin 24) |
| `src/renderer/src/stores/reading-direction-store.ts` | new | Zustand: `direction` (`'ltr'` at start), `setDirection`; not saved |
| `src/renderer/src/features/book-spread/book-view.tsx` | new | `BookView`: the reading area box, page sizes, spread, slots with `PageCanvas` |
| `src/renderer/src/features/book-spread/load-page-sizes.ts` | new (from `open-book/first-page-size.ts`) | `loadPageSizes`: all sizes or `null`, with a warning that has no page text |
| `src/renderer/src/features/book-spread/use-element-size.ts` | moved (`git mv` from `open-book/`) | Unchanged hook; its only user is now `BookView` |
| `src/renderer/src/features/book-spread/direction-toggle.tsx` | new | "Left to right" / "Right to left" buttons |
| `src/renderer/src/features/open-book/toolbar.tsx` | changed | Takes `children`, placed at the right end (`ml-auto`) |
| `src/renderer/src/app.tsx` | changed | `BookView` instead of `FirstPageView`; `<DirectionToggle/>` passed into `Toolbar` |
| `open-book/first-page-view.tsx`, `open-book/first-page-size.ts` + `.test.ts`, `lib/fit-page.ts` + `.test.ts` | deleted | Replaced by the files above (`fitPageInBox` = a centered page in `layoutSpread`) |
| Tests (tester): section 5 | new/changed | `lib/spreads.test.ts`, `lib/spread-layout.test.ts`, `book-spread/load-page-sizes.test.ts`, `e2e/book-spread.spec.ts`, `e2e/helpers/book-spread.ts`, `e2e/open-book.spec.ts` |

## 3. Interfaces

```ts
// lib/spreads.ts (no DOM, no PDF.js; Size from lib/render-size)
export type ReadingDirection = 'ltr' | 'rtl'
export type SpreadMode = 'spread' | 'single'
export type Side = 'left' | 'right' | 'center'
export interface SpreadSlot { page: number; side: Side }
export interface Spread {
  pages: number[]       // reading order, 1-based
  slots: SpreadSlot[]   // same order as `pages`; the side alone decides where a page is drawn
}
export const SINGLE_PAGE_BELOW = 900
/** width > height (sizes are already after /Rotate). A square page isn't wide. */
export function isWide(size: Size): boolean
export function computeSpreads(pageSizes: readonly Size[], direction: ReadingDirection, mode: SpreadMode): Spread[]
/** Index of the spread whose `pages` contain `page`; -1 when none does. */
export function spreadIndexForPage(spreads: readonly Spread[], page: number): number
/** 'single' when areaWidth < 900, else 'spread'. */
export function spreadModeFor(areaWidth: number): SpreadMode
```

`computeSpreads` rules (spec "Rules"):
- `single`: one spread per page, side `center`.
- `spread`: page 1 is alone. Then pages pair up. A wide page is alone. A page that has no partner
  because the next page is wide is alone. So is a last page without a partner. Pairing starts
  again after a wide page.
- Sides in LTR: in a pair, the first page is `left` and the second is `right`. The cover alone
  (not wide) is `right`. Any other lone page that isn't wide is `left`. Wide pages are `center`.
  RTL swaps `left` and `right`. `pages` are the same in both directions.

```ts
// lib/spread-layout.ts
export interface PlacedPage { page: number; x: number; y: number; width: number; height: number }
export interface SpreadLayoutOptions { gutter: number; margin: number }
export const SPREAD_LAYOUT: SpreadLayoutOptions = { gutter: 8, margin: 24 }
export function layoutSpread(
  spread: Spread, pageSizes: readonly Size[], area: Size, options: SpreadLayoutOptions
): PlacedPage[]
```
- The result has one entry per slot, in slot order. `x` and `y` are measured from the reading
  area's top-left corner and rounded. `width` and `height` are floored to whole pixels.
- The available box is `area − 2 × margin` on each axis. Every page in a spread gets the same
  height `h`, and each width is `floor(h × w/h of the page)`.
- **Pair:** `h = floor(min(availH, (availW − gutter) / (r1 + r2)))`. The two pages are a gutter
  apart, and the pair is centered as one block on both axes (AC-5's equal margins).
- **Lone `left` or `right` page:** it is laid out as a pair of two copies of itself. It gets the
  same `h` and touches the center line: `right` starts at `area.width/2 + gutter/2`, and `left`
  ends at `area.width/2 − gutter/2`. It is centered vertically.
- **`center`:** the page fits in the whole available box and is centered on both axes.
- If the area isn't finite or leaves no space inside the margins, every page gets `0 × 0`. A 0 × 0
  page makes `PageCanvas` show its loading placeholder (F-002 contract).

```ts
// stores/reading-direction-store.ts: vanilla store, same pattern as open-book-store.ts
export interface ReadingDirectionState {
  direction: ReadingDirection
  setDirection(direction: ReadingDirection): void
}
export function createReadingDirectionStore(): StoreApi<ReadingDirectionState>
export const readingDirectionStore: StoreApi<ReadingDirectionState>
export function useReadingDirection<T>(selector: (s: ReadingDirectionState) => T): T

// features/book-spread/load-page-sizes.ts
/** All sizes, or null (with warn(`[book-view] page sizes unavailable: <reason>`)) when
 *  getPageSizes rejects or doesn't return exactly doc.pageCount sizes. */
export function loadPageSizes(doc: PdfDocument, warn: (message: string) => void): Promise<Size[] | null>

// features/book-spread/book-view.tsx
export function BookView(props: { doc: PdfDocument; currentPage: number }): React.JSX.Element
// features/book-spread/direction-toggle.tsx
export function DirectionToggle(): React.JSX.Element
// features/open-book/toolbar.tsx
export function Toolbar(props: { title: string; onOpen(): void; children?: React.ReactNode }): React.JSX.Element
```

**DOM contract (the e2e tests rely on it).**
- `BookView` root: `div[data-testid="book-view"][data-mode="spread|single"]`, placed `absolute`
  inside `main` with `top-0 bottom-12 left-20 right-20` (0 / 48 / 80 / 80 px). This box is the
  reading area, and `useElementSize` measures it.
- Each page is in `div[data-testid="spread-page"][data-page=N][data-side=left|right|center]`.
  The wrapper is `absolute`, gets `shadow-page`, and has its `left`, `top`, `width` and `height`
  set from `PlacedPage`. Inside it is `PageCanvas doc pageNumber=N cssWidth cssHeight`.
- Slots are keyed by `<view>:<page>`, where `view` goes up by one for each new document (F-001's
  pattern). So each page has exactly one canvas. A page keeps its canvas when the direction
  changes. A new book never reuses the previous book's canvases.

**BookView logic.**
- Sizes state `{ doc, view, sizes: Size[] | null | 'pending' }`. When `doc` changes, it is reset
  during render, and late answers for another doc are ignored, exactly like `FirstPageView`.
- `mode = spreadModeFor(area.width)`.
- `spreads = useMemo(computeSpreads(sizes, direction, mode))`.
- `i = spreadIndexForPage(spreads, currentPage)`.
- `'pending'` or `i === -1`: no page is drawn. `null`: the N3 alert.
- Otherwise: `layoutSpread(spreads[i], sizes, area, SPREAD_LAYOUT)`.
- Nothing here writes `currentPage`. Resizing and toggling the direction only change what is
  derived from it (spec "Current page").

**DirectionToggle.**
- `div[role=group][aria-label="Reading direction"]` with two `Button`s (`size="sm"`):
  "Left to right" and "Right to left".
- Each button has `aria-pressed`. The active one gets `bg-accent-soft text-accent`, and the other
  is `ghost`.
- No shortcut.

## 4. Steps

Each step ends with `npm run typecheck` and `npm run lint` passing.

1. **`lib/spreads.ts`:** types, `isWide`, `computeSpreads`, `spreadIndexForPage`,
   `spreadModeFor`. ACs 1–4, 7. Check: `npm test -- spreads`.
2. **`lib/spread-layout.ts`:** `layoutSpread`. ACs 5, 6. Check: `npm test -- spread-layout`.
3. **`stores/reading-direction-store.ts`.** AC 4. Check: typecheck.
4. **`features/book-spread/`:**
   - `git mv` `use-element-size.ts` here.
   - Create `load-page-sizes.ts` from `first-page-size.ts`.
   - Write `BookView`.
   - ACs 3–7. Check: `npm test -- load-page-sizes`.
5. **`DirectionToggle`; `Toolbar` gets `children`.** AC 4. Check: typecheck.
6. **`app.tsx`:**
   - Render `<BookView doc currentPage={book.currentPage}/>` when `doc` and `book` are set.
   - Pass `<DirectionToggle/>` into `Toolbar`.
   - Delete `first-page-view.tsx`, `first-page-size.ts` + test and `lib/fit-page.ts` + test.
   - Check: `npm test`, then `npm run test:e2e -- e2e/book-spread.spec.ts`. Run
     `F003_AC5_mixedHeightsFit` first: it also proves the window really reaches 1600 × 900
     (risk R1).
7. **Finish:** `npm run check-ac -- F-003`, `typecheck`, `lint`, `test`, and
   `npm run test:e2e -- e2e/book-spread.spec.ts e2e/open-book.spec.ts e2e/open-ui.spec.ts
   e2e/open-errors.spec.ts e2e/app.spec.ts`.

**e2e specs for the builder and reviewer:**
- F-003 owns `e2e/book-spread.spec.ts`.
- It changes code covered by `e2e/open-book.spec.ts` (the `bookView_*` tests), `e2e/open-ui.spec.ts`
  (toolbar and book screenshots), `e2e/open-errors.spec.ts` (a book open at page 40 is now really
  drawn) and `e2e/app.spec.ts` (no console errors).
- Run those five, not the full suite.

## 5. Tests

The tester writes these before the code. Expected spread lists are written out as literals or
built from plain ranges in the test (for example `pairs(2, 167)`), never with code that copies
`computeSpreads`. Portrait = 600 × 800 and landscape = 800 × 600. F-003 saves nothing and opens no
new security surface, so there are no extra error-branch tests beyond the one that replaces
F-001's.

### Unit (`src/renderer/src/lib/spreads.test.ts`)
| Test | Asserts |
|---|---|
| `F003_AC1_portraitBooksBothDirections` | For `ltr` and `rtl`, `mode 'spread'`: 106 portrait pages give `pages` [1], [2,3] … [104,105], [106], and 119 pages give [1], [2,3] … [118,119]. Flattened, each is exactly 1…n, so no page is missing or repeated. One page gives [1]. Two pages give [1], [2] |
| `F003_AC2_widePagesAloneBothDirections` | 239 pages, with 168 and 185 landscape, in both directions: exactly [1], pairs 2–167, [168], pairs 169–184, [185], pairs 186–239. Pages 168 and 185 have side `center` |
| `F003_AC2_wideEdgeCases` | Both directions. Wide page 2 (5 pages): [1],[2],[3,4],[5]. Wide last (5 pages): [1],[2,3],[4],[5]. Wide after a complete pair (6 pages, page 4): [1],[2,3],[4],[5,6]. Two wide in a row (7 pages, pages 4 and 5): [1],[2,3],[4],[5],[6,7]. Unpaired page before a wide page (6 pages, page 3): [1],[2],[3],[4,5],[6], with [2] on side `left` in ltr and `right` in rtl. A size given as 800 × 600 "after rotation" is wide. 700 × 700 is not wide |
| `F003_AC3_allLandscapeCentered` | 329 landscape pages, both directions: 329 spreads, each with one page and one slot of side `center`, in page order |
| `F003_AC4_slotSidesBothDirections` | 106 portrait pages. ltr: [1] is `right`; in [2,3], 2 is `left` and 3 is `right`; [106] is `left`. rtl: [1] is `left`; 2 is `right` and 3 is `left`; [106] is `right`. `pages` are equal in both directions. `mode 'single'`: every slot is `center` |
| `F003_AC7_spreadIndexAndMode` | Spread mode, 106 pages: pages 2 and 3 both give the index of [2,3]. Page 1 gives 0. Single mode: page n gives n−1. Pages 0 and 107 give −1. `spreadModeFor(899)` is `'single'`; `spreadModeFor(900)` and `spreadModeFor(1440)` are `'spread'` |

### Unit (`src/renderer/src/lib/spread-layout.test.ts`)
Area 1440 × 804 (a 1600 × 900 content size), `SPREAD_LAYOUT`. Both directions.

| Test | Asserts |
|---|---|
| `F003_AC5_pairSameHeightCentered` | `mixed-sizes` pages 2 (600 × 800) and 3 (500 × 700) as a pair. The heights are equal, within 1. Both pages are inside `[24, 1416] × [24, 780]`. The left and right margins differ by at most 1, and so do the top and bottom margins. The gap between the pages is 8 ± 1. Each width/height is within 1% of the page's ratio. The same check runs in a narrow, tall area (600 × 1200, so the width limits). Area 0 × 0, area 40 × 40 and a `NaN` area give every page 0 × 0 |
| `F003_AC5_lonePageLikeAPair` | The cover (600 × 800) alone with side `right` (ltr) has the same width and height as either page of a [600×800, 600×800] pair, and `x` = 720 + 4 (±1). The same page with side `left` (rtl) has `x + width` = 720 − 4 (±1). The other half is empty |
| `F003_AC6_widePageCenteredFits` | An 800 × 600 page with side `center` is inside the margins. Its ratio is within 1% of 4/3. Its limiting side is within 1 px of the available length (it uses the whole width, not half). Its left and right margins differ by at most 1, and so do its top and bottom margins |

### Unit (`src/renderer/src/features/book-spread/load-page-sizes.test.ts`)
This replaces F-001's `bookView_firstPageSizeOrNull`, which is deleted with its module.

| Test | Asserts |
|---|---|
| `bookView_pageSizesOrNull` | A fake doc (`pageCount` 2, sizes `[a, b]`) gives `[a, b]`. If `getPageSizes` rejects, the result is `null` and `warn` is called once with `[book-view] page sizes unavailable: <error name>`. One size for 2 pages gives `null` |

### e2e (`e2e/book-spread.spec.ts`, new; helpers in `e2e/helpers/book-spread.ts`)
Helpers:
- `setContentSize(app, w, h)`.
- `readingArea(window)`: the `book-view` box.
- `shownPages(window)`: `[{ page, side, box }]` from the `spread-page` elements, plus the inner
  `page-canvas` box.
- `waitRendered(window, n)`: n `page-canvas[data-state=rendered]`.

Every test opens its book with `openPath`, chooses a page with `setCurrentPage`, and checks that
there were no `page-error` and no `error` console messages.

| Test | Fixture | Asserts |
|---|---|---|
| `F003_AC3_allLandscapeOneCentered` | alla-prima PDF | Pages 1 and 2 in turn: one `spread-page`, side `center`. Its left and right margins inside `book-view` differ by at most 1. Saves a screenshot to `test-results/f003/ac3.png` (timeout ≥ 60 s for the 61 MB file) |
| `F003_AC4_sidesAndDirectionToggle` | Build+Your+API+with+Spring.pdf | Default window, ltr. Page 1: its left edge is ≥ the center of `book-view` + 4 − 1. Page 106: its right edge is ≤ the center − 4 + 1. `setCurrentPage(2)`: pages {2, 3}, page 2 left of page 3, screenshot `ltr.png`. Clicking "Right to left": the button has `aria-pressed=true`, pages are still {2, 3}, page 2 is now right of page 3, `currentPage` is still 2, and both pages end `rendered`. Screenshot `rtl.png` |
| `F003_AC5_mixedHeightsFit` | mixed-sizes.pdf | Content 1600 × 900. First, `innerWidth × innerHeight` = 1600 × 900, and `book-view` = x 80, y 48, 1440 × 804 (±1) (y 48 = below the toolbar). `setCurrentPage(2)`: pages {2, 3}, their canvas heights differ by at most 1, both are inside `book-view`, and the left and right margins differ by at most 1. Repeated after switching to "Right to left" |
| `F003_AC6_landscapePageFits` | buffalo-nationalism-1.pdf | Page 168's true size is read first with the render harness in its own launch (`openHarness`, `pageSizes()`). Then content 1600 × 900, `setCurrentPage(168)`: one `spread-page` (168, side `center`), inside `book-view`, centered within 1 px on both axes, canvas width/height within 1% of the true ratio. Repeated in rtl. Screenshot |
| `F003_AC7_singlePageWhenNarrow_ltr` | DeepWork.pdf | `setCurrentPage(3)`. Content 1000 × 800 (reading area 840): `data-mode=single`, one page (3, `center`). Content 1400 × 800: `spread`, pages {2, 3}. Content 1000 × 800 again: page 3. `getOpenBook().currentPage` is 3 after each step |
| `F003_AC7_singlePageWhenNarrow_rtl` | DeepWork.pdf | The same after clicking "Right to left"; in the 1400 px step, page 2 is right of page 3 |
| `F003_ui_spreadInThemes` | Build+Your+API+with+Spring.pdf | For `light`, `sepia` and `dark` (`data-theme` on `<html>`), [2, 3] and the toolbar toggle: screenshots in `test-results/f003-ui/`. The active toggle button's background is the theme's `--accent-soft`. This is a ui-design checklist item, not an AC |

### Changed F-001 e2e (`e2e/open-book.spec.ts`, tester)
- `bookView_showsPage1AfterOpen`: F-003 contradicts two of its checks, "fills `main` − 24" and "stays on
  page 1 after `setCurrentPage(40)`". The new checks: after the open, one `page-canvas` for page 1,
  `rendered`, inside `book-view` and on its right half. Then `setCurrentPage(40)`: pages 40 and
  41 are shown. The error checks stay.
- `bookView_replacedWhenAnotherBookOpens` and `bookView_refitsOnResize`: unchanged. The cover is
  still one canvas, and their bounds use `main`, which contains `book-view`. They must still pass.
- `open-ui.spec.ts`, `open-errors.spec.ts`: unchanged; they must still pass.

**Count:**
- 10 new unit tests: 6 in `spreads.test.ts`, 3 in `spread-layout.test.ts`, 1 in
  `load-page-sizes.test.ts` (replaces 2 deleted F-001 unit tests).
- 7 new e2e tests.
- 1 changed e2e test.

## 6. Dependencies

None.

## 7. Risks and unknowns

- **R1 The window may not reach 1600 × 900.** On a small screen, Windows can clamp
  `setContentSize`. `F003_AC5_mixedHeightsFit` checks `innerWidth/innerHeight` first and fails with
  a clear message. If this PC can't reach the size, the builder reports it. The test must not be
  weakened.
- **R2 A stale size list.** A late `getPageSizes` answer for the previous book could lay out the
  wrong pages, or a page outside the new book (a broken PageCanvas contract). The `{ doc, view }`
  guard from `FirstPageView` and `loadPageSizes`' length check prevent it. The `bookView_*` tests
  cover the replace path.
- **R3 Canvas identity.** Slots are keyed by page, not by side. So a direction toggle moves the
  same two canvases and doesn't render them again (calm, no flash). A resize re-renders them at
  the new size; PageCanvas cancels the old render.
- **R4 Big books.** Only the shown spread is mounted: two canvases at most. `computeSpreads` is
  linear and memoized. On `javabook.pdf` (1313 pages) it costs much less than the 2 s
  `getPageSizes`. Keeping neighbouring spreads rendered is F-024.
- **R5 Rounding.** A floored height makes both pages exactly the same height. Floored widths keep
  the ratio error under 1/width, well inside 1% for pages over 100 px. Rounding `x` and `y` keeps
  the margins within 1 px.
- **R6 The alla-prima PDF is 61 MB.** The AC-3 e2e test opens it and needs a longer timeout
  (F-001's large-file test does the same).
- **R7 F-004 hooks.** F-004 places its arrows in the 80 px strips and the indicator in the 48 px
  row. It reads `computeSpreads`/`spreadIndexForPage` and the direction store from here. Nothing
  else is needed now.
