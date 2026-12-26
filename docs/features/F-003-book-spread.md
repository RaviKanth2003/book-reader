---
id: F-003
title: Book spread
release: v0.1a
status: done
depends_on: [F-001, F-002]
---

## User story
As a reader, I want my PDF shown as an open book, two pages side by side with the cover on its
own, so that reading feels like holding a book and not scrolling a document.

## Scope
In:
- Grouping pages into spreads with the D17 rules, and placing each page on a side, as pure
  functions
- Left-to-right and right-to-left page order (D12)
- Laying the spread out to fit the reading area, as a pure function
- Single-page mode when the reading area is narrow
- A reading-direction toggle in the toolbar (D18)
- Mapping between pages and spreads, and the rule for the current page
Out (goes to docs/backlog.md):
- Zoom beyond fit (F-006)
- Which spreads stay rendered (F-024)
- Remembering the direction per book (F-021) or as a default (F-022); each open sets the
  direction from the book's own hint, else `defaultDirection` (F-022), and the toolbar toggle
  changes it for the open book only
- Page-flip animation (F-015)

## Rules
- **Pairing (D17):** page 1 (the cover) is alone. Then pages pair up two by two. A wide page
  (width > height after rotation) is always alone; a page left without a partner just before it
  is alone too; pairing starts again with the page after the wide page. A last page without a
  partner is alone.
- **Sides, left-to-right:** in a pair, the first page in reading order is on the left. A lone
  non-wide page sits on the side it would have in a pair: the cover on the right; any other lone
  page (the first of an unfinished pair) on the left. Wide pages, and every page in single-page
  mode, are centered.
- **Sides, right-to-left:** everything mirrored: first page of a pair on the right, the cover on
  the left, other lone pages on the right.
- **Current page:** changes only by navigation or go-to (F-004). After next, previous, first or
  last, it is the first page of the new spread in reading order; after go-to, it is the page asked
  for. Resizing the window and changing the direction
  never change it; the spread shown is the one that contains it.

## Acceptance criteria
- AC-1: Given all-portrait books, when spreads are computed, then
  `Build+Your+API+with+Spring.pdf` (106 pages) gives [1], [2, 3], …, [104, 105], [106] and
  `java precisely.pdf` (119 pages) gives [1], [2, 3], …, [118, 119], with no page missing or
  repeated, in both directions.
- AC-2: Given `buffalo-nationalism-1.pdf` (landscape pages 168 and 185), when spreads are
  computed, then they include …, [166, 167], [168], [169, 170], …, [183, 184], [185],
  [186, 187], …, [238, 239], in both directions.
- AC-3: Given the alla-prima PDF (all 329 pages landscape), when spreads are computed, then every
  spread has exactly one page and it is centered.
- AC-4: Given left-to-right, when spreads are shown, then the cover is on the right half, in
  [2, 3] page 2 is on the left and page 3 on the right, and the lone page 106 of
  `Build+Your+API+with+Spring.pdf` is on the left; when I switch the toolbar toggle to
  right-to-left while [2, 3] is shown, then page 2 is on the right, page 3 on the left, the same
  pages are still shown; and `computeSpreads` for the same book in right-to-left puts the cover
  on the left and page 106 on the right.
- AC-5: Given a 1600 × 900 window and a spread of two pages with different heights, when it is
  shown, then the two displayed heights differ by at most 1 px, the spread lies inside the
  reading area, and its left and right margins differ by at most 1 px.
  (Changed by F-067, 2026-12-26: the reading area is the window less the rail (56 px at the left)
  and the bar (48 px at the foot): 1544 x 852 in a 1600 x 900 window.)
- AC-6: Given `buffalo-nationalism-1.pdf` in a 1600 × 900 window, when page 168 is shown, then it
  is alone, centered, fully inside the reading area, and its displayed width / height equals the
  page's width / height within 1% (product spec criterion 4).
- AC-7: Given the reading area is narrower than 900 CSS pixels, when a book is shown, then one
  page is shown at a time in reading order; when it is widened again, the spread containing the
  current page is shown; narrowing, widening and narrowing again keeps the same current page; in
  both directions.
  (Changed by F-067, 2026-12-26: that is a window under 956 px wide.)

## Data and interfaces
- Pure functions (unit-tested, no DOM):
  - `computeSpreads(pageSizes: Size[], direction: 'ltr' | 'rtl', mode: 'spread' | 'single')
    → Spread[]`
  - `Spread = { pages: number[] /* reading order, 1-based */, slots: Array<{ page: number,
    side: 'left' | 'right' | 'center' }> }`
  - `spreadIndexForPage(spreads, page) → number`
  - `layoutSpread(spread, pageSizes, area: { width, height }, { gutter: 8, margin: 24 })
    → Array<{ page, x, y, width, height }>`: all pages in a spread get the same height; the
    spread is scaled to fit inside `area` minus `margin` on every side and centered. A lone
    page with side `left` or `right` is laid out as if its missing partner had the same size:
    the same scale as a full pair, touching the center line (gutter / 2), the other half empty.
    Centered pages use the whole area.
- `pageSizes` come from `PdfDocument.getPageSizes()` (F-002)
- Pages are drawn with F-002's `PageCanvas`
- Reading area = the window's content area minus the toolbar (48 px) and the indicator row
  (48 px) at the top and bottom, and minus 80 px on the left and right, where F-004's page arrows
  sit; the arrows never cover a page
  (changed by F-059, 2026-12-25: in the Margin look the reading area is the content area minus the
  toolbar and the 48 px bar, at full width: no 80 px strips)
  (changed by F-041, 2026-12-25: while a book is shown in fullscreen the reading area is the whole
  window; the toolbar, the indicator row and the arrows are overlays that step back, and the
  spread is fitted to the whole screen. A book in single-page mode in a narrow window shows
  spreads in fullscreen and single pages again on leaving; the current page is kept)
- `currentPage` is the field of F-001's open-book store
- Direction lives in a Zustand store; not saved in v0.1a
- Nothing is saved by this feature

## UI
- Pages sit on `--reading-bg` with `--page-shadow`, an 8 px gutter between paired pages, 24 px
  outer margin
- Toolbar toggle "Reading direction": two buttons, "Left to right" and "Right to left" (the
  active one highlighted); no keyboard shortcut
- Follows the `ui-design` skill

## Edge cases
- `one-page.pdf`: [1]; `two-pages.pdf`: [1], [2]
- Wide page as page 2, wide page as the last page, a wide page right after a complete pair, two
  wide pages in a row
- `two-up-scan.pdf`: every page is wide, so each is shown alone (scanned spreads are not split)
- Rotated pages: wideness uses the size after rotation (`rotated.pdf`)

## Test plan
e2e tests open books with F-001's test hook (`openPath`) and show a given page with
`setCurrentPage(n)`, because navigation (F-004) is built after this feature.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit, both directions: size lists built in the test (portrait 600 × 800) with the page counts from FIXTURES.md; one-page and two-page lists | none (synthetic) |
| AC-2 | unit, both directions: 239-page list with pages 168 and 185 landscape (800 × 600); synthetic cases: wide at 2, wide last, wide after a complete pair, two wide in a row, unpaired page before a wide page, a page given as 800 × 600 after rotation counts as wide | none (synthetic) |
| AC-3 | unit (329 landscape pages) + e2e (one spread screenshot) | alla-prima PDF |
| AC-4 | unit (`slots`, both directions) + e2e (screenshots before and after the toggle) | Build+Your+API+with+Spring.pdf |
| AC-5 | unit (`layoutSpread`, including a lone `right` page) + e2e (window 1600 × 900) | mixed-sizes.pdf |
| AC-6 | unit (`layoutSpread` with an 800 × 600 page) + e2e (screenshot) | buffalo-nationalism-1.pdf |
| AC-7 | e2e, both directions (resize below and above 900 px three times) | DeepWork.pdf |

## Open questions
(none)

## Changed by F-065 (2026-12-26)
In the Margin look with Margin notes on, at Fit spread, in two-page mode and a reading area of at least 1,220 px, the spread is laid out in the area less 180 px at each side (the note margins), centred as before; every page of the render window gets the same area, with or without highlights. Whether one page or two are shown is still decided by the area's full width (the 900 px rule), before the margins are taken off. A lone page keeps both margins. In every other case, and in Classic and Japanese, the layout is unchanged.
