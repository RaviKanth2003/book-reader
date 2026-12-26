---
id: F-009
title: Area highlighter for scanned pages
release: v0.2
status: done (gate v0.4 passed 2026-11-28; Fable for the learner)
depends_on: [F-007, F-008, F-024, F-005]
---

## User story
As a reader of scanned books, I want to drag a box over a passage on a page that is only an image
and have it highlighted, without switching tools myself, so that every book I own can be marked,
text-based or scanned (product spec §1 and principle 6, D7, criterion 9).

## Scope
In:
- The area tool on scanned pages of the shown spread (F-024's `getPageKind` = `scanned`): drag to
  draw an area selection, clamped to the page it started on
- Committing it with F-008's "Highlight" action (button and `H`), which already handles the `area`
  selection kind (F-008 Data); F-009 only sets the selection
- Cancelling a drag (`Escape`, a drag under 8 × 8 px)
- The Input map row "Mouse drag on a scanned page" and the area part of `Escape` (release doc)
Out (goes to docs/backlog.md):
- Area highlights on text pages (for a diagram or a photo), for example with `Alt` + drag
  (backlog)
- Drawing an area with the keyboard (backlog)
- Resizing or moving an existing area highlight (backlog)
- OCR text on scanned pages (F-019, F-020)

## Acceptance criteria
- AC-1: Given `scanned.pdf` showing [2, 3] at fit spread, when I drag on page 2 from 20% / 20% to
  60% / 40% of its page box and press `H` (or click "Highlight"), then an area highlight is drawn
  with that box within 1 px, the dashed area selection is gone, and the store and the saved file
  hold one highlight with `kind: 'area'`, `page: 2`, one rect and no `text`; after a restart it is
  drawn in the same place; in both reading directions.
  (Changed by F-067, 2026-12-26: unchanged rule, repaired: the pill stands 8 px from the
  selection; the placing sum uses the pill's real height (38 px).)
- AC-2: Given `mixed-scanned.pdf` showing [2, 3] (page 2 text, page 3 scanned), then the pointer is
  the text cursor over page 2's text and the crosshair over page 3; when I drag on page 3, then a
  dashed area selection is drawn and `getSelection().toString()` is empty; when I drag across
  text on page 2, then text is selected and no area selection is drawn; no control was used to
  choose a tool (criterion 9).
- AC-3: Given the AC-1 area highlight, when the zoom is 50%, 100% and 200% (scrolled into view),
  fit width, and single-page mode (800 × 900 window), then its drawn box matches the stored rect
  converted for that size within 1 px.
- AC-4: Given `scanned.pdf` page 2, when the pointer moves under 4 px between press and release,
  then it is a click (F-008's hit test: a highlight there is selected; otherwise nothing); when it
  moves 4 px or more but the box is smaller than 8 × 8 CSS px, then nothing happens (no area
  selection, no highlight selected); when I press `Escape` during a drag, then the rectangle
  disappears and releasing the button makes nothing.
- AC-5: Given `scanned.pdf` showing [2, 3], when a drag that starts on page 2 goes past the page's
  edge or onto page 3, then the area selection stops at page 2's edge; when a drag starts on the
  reading-area background outside every page, then nothing is drawn or selected.
- AC-6: Given an area highlight on `scanned.pdf` page 2, when I click it, then it is selected, and
  `Delete` removes it from the page and the saved file with F-008's "Highlight deleted." toast and
  Undo (F-008 AC-4's flow); in Dark (scanned pages dimmed with `--page-filter-scanned`), the WCAG
  relative luminance of the mean colour of the highlighted area differs by at least 0.05 from the
  same area without the highlight; given a read-only highlights file, a drag still draws the area
  selection but "Highlight" is disabled and `H` does nothing.

## Data and interfaces
- **Area tool** (`features/highlights/area-tool.tsx`): a transparent layer over each scanned page of
  the shown spread, in the text layer's place (release doc "Layers": under F-025's link layer).
  `pointerdown` (main button) starts a drag and captures the pointer; `pointermove` updates the
  box, clamped to the page box; on `pointerup`: moved under 4 px → a click (F-008's hit test);
  a box of at least 8 × 8 CSS px → the store's `selection` = `{ kind: 'area', page, box }`;
  anything in between → nothing
- **Committing:** F-008's "Highlight" action with the `area` selection (it converts the box with
  `boxToPdfRect(box, geometry, shown)` and calls F-007's `add`); the selection clears when it
  resolves
- **Pure helpers** (unit-tested): `clampBox(start, current, pageBox) → Box` and
  `classifyDrag(moved, box) → 'click' | 'area' | 'none'` (4 px and 8 × 8 px thresholds)
- The selection box is in CSS px of the current layout; a zoom, resize or page change clears it
  (it isn't converted)
- Drawing saved area highlights is F-008's highlight layer (both kinds); nothing new to draw
  besides the dashed selection
- Test hook: F-008's `highlightBoxes(page)`; plus `areaSelection() → { page, box } | null`.
  Highlights needed before launch are written with F-007's `writeHighlightsFile`

## UI
- Crosshair cursor over scanned pages of the shown spread
- The area selection: a 2 px dashed `--accent` border on `--accent-soft` at 40% opacity,
  `--radius-sm`; F-008's "Highlight" pill appears 8 px above its top edge (below its bottom
  edge only when there's no room above) (changed by batch-8, 2026-11-27)
- No animation while dragging; the highlight fades in like F-008's (none with reduced motion)
- Follows the `ui-design` skill

## Edge cases
- A scanned page with a hidden OCR text layer counts as `text` (F-024): it gets F-008's text layer,
  not the area tool (accepted)
- A spread with one text and one scanned page: each page has its own tool (AC-2)
- Rotated scanned pages and page boxes not starting at (0, 0): F-008's `getPageGeometry` and
  `boxToPdfRect` handle them (F-008's unit tests)
- Right-to-left books: the tool works per page; the direction only places the pages
- `two-up-scan.pdf` (two book pages on one PDF page): one area tool per PDF page; an area may cover
  both printed pages (accepted)
- A page that failed to render (error placeholder): no area tool on it
- The highlights are `changed` or `loading` (F-007): the area selection works; "Highlight" is
  hidden while `loading`, works when `changed` (starts the fresh list)
- Wide pages, single-page mode: the same rules per page box

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (mouse drag with `page.mouse`, `H` and the button; compare `highlightBoxes` with the dragged box; saved file; relaunch; both directions) | scanned.pdf |
| AC-2 | e2e (computed `cursor` on both pages; drag on each; `getSelection()`; `areaSelection()`) | mixed-scanned.pdf |
| AC-3 | e2e (zoom steps via F-006's keys, fit width, 800 px window) | scanned.pdf |
| AC-4 | unit (`classifyDrag`: 3 px, 5 px, 8 × 8) + e2e (a click on a highlight written before launch; a 5 px drag; `Escape` mid-drag) | scanned.pdf |
| AC-5 | unit (`clampBox`) + e2e (drag onto page 3 and past the edge; drag from the background) | scanned.pdf |
| AC-6 | e2e (click, `Delete`, toast and Undo, saved file; Dark luminance of the area with and without the highlight; read-only file written before launch) | scanned.pdf |

## Open questions
(none)

## Changed by F-065 (2026-12-26)
In the Margin look while note margins show (F-065), an area highlight has a slip in its page's outer margin that reads `Area · page <label>`, then its note if it has one; no note badge is drawn on the page then. Where the margins cannot show, the badge is used as before.

## Changed by F-066 (2026-12-26)
In the Margin look while note margins show, an area highlight's note is written in its slip (F-066): the editor's first line reads `Area · page <label>`, then `Note`, the box and `Done`.
