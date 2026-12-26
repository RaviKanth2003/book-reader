---
id: F-008
title: Text highlighter
release: v0.2
status: done
depends_on: [F-007, F-024, F-005, F-006, F-025]
---

## User story
As a reader of text books, I want to select a passage and highlight it, see it stay exactly on
those words at any zoom and in any theme, and delete it when I change my mind (and take a slip
back), so that I can mark what matters the way I would in a paper book (product spec §1, F-008;
criteria 8 and 10; principle 3).

## Scope
In:
- A text layer (PDF.js `TextLayer`) on the text pages of the shown spread, so Chromium's own
  selection works on the page text. F-002 left it out; it comes through `pdf/` (still the only
  PDF.js importer)
- `PdfDocument.getPageGeometry(pageNumber)` in `pdf/` (release doc "Page geometry"; if F-025's
  plan already added an equivalent, F-008 uses that one) and the pure geometry functions built on
  it
- The "Highlight" action (floating button and `H`) for both selection kinds: text (here) and area
  (set by F-009)
- The highlight layer: drawing saved highlights (both kinds) on every rendered page, at any zoom,
  rotation and theme
- Selecting a highlight and deleting it (button, `Delete`, `Backspace`), with the "Highlight
  deleted." toast and its Undo (learner decision 2026-11-21); F-009 and F-010 reuse it
- Highlight tokens per theme (`--highlight-sunny`, `--highlight-blend`, `--highlight-opacity`,
  `--highlight-selected`) in `styles.css` and `ui-design` `tokens.md`
- The Input map rows owned by F-008 in the release doc; `Ctrl+A` prevented outside text inputs
- The new generated fixture `highlight-text.pdf` (release doc "Fixtures")
Out (goes to docs/backlog.md):
- Colors and notes (F-016); keyboard-only text selection (backlog)
- Text selection on scanned pages (F-009 draws areas; OCR text in F-019, F-020)
- Copying with formatting, "search for this", or any action on the selection besides highlighting
  and `Ctrl+C`

## Acceptance criteria
- AC-1: Given `highlight-text.pdf` showing [2, 3] at fit spread, when I drag across sentence S1
  and click "Highlight" (or press `H` instead), then one highlight is drawn whose box equals the
  selected text's box (`Range.getClientRects()` united) within 1 px, the text selection is cleared, the
  "Highlight" button is gone, and the new highlight is selected (outline and its pill, as in AC-4;
  changed by ADV-25, 2026-11-28; was: nothing selected); the store and the saved file hold it with `kind: 'text'`, `page: 2` and
  `text` equal to S1; after a restart it is drawn in the same place; when the selection is empty
  or only whitespace, no "Highlight" button appears and `H` does nothing; in both reading
  directions.
- AC-2: Given the S1 highlight, then its stored rect lies within 2 PDF units horizontally and 3
  vertically of S1's box in `fixture-spec.mjs`; at 50%, 100% and 200% zoom (scrolled into view),
  each drawn box covers the bounding box of S1's inked pixels in a screenshot of the same canvas
  without the highlight (each edge at or outside the ink, 1 px slack), its left and right edges are
  within 2 px of the ink, its top and bottom are at most 0.35 em (S1's font size at that zoom)
  outside the ink (line-height boxes, learner decision 2026-11-21), and it is within 3 px of the
  text range's boxes; the 3 px check also holds at fit width and in single-page mode (800 × 900
  window); and for a highlight
  of S4 on page 4 (`/Rotate 90`) at 50% and 200% (criterion 8).
- AC-3: Given [2, 3], when I select S2 (two lines), then one highlight is made with exactly 2 rects,
  each within 1 px of its line's text box, and nothing is drawn between the lines; when I select
  S3 from page 2 into page 3 and press `H`, then one highlight is made for the reader, saved as a
  linked pair of two items (same `groupId`), one on page 2 and one on page 3, each holding its own
  part of S3, in one action (changed by F-029, 2026-11-27; was "two highlights are made"); in both
  reading directions.
- AC-4: Given a saved highlight on the shown spread, when I click it without dragging, then it shows
  the `--highlight-selected` outline and a floating "Delete highlight" button; when I click that
  button or press `Delete` or `Backspace`, then it disappears, is gone from the saved file, and
  the toast "Highlight deleted." with an "Undo" button appears; when I click "Undo" within 10 s,
  then the highlight is drawn again in the same place and the saved file holds it with the same
  `id`, `page`, `rects` and `text`; after 10 s the toast is gone and nothing can be undone; a
  second delete replaces the toast; when I press `Escape` or click elsewhere on the page, the
  highlight is deselected; any page change deselects it and clears a text selection (learner
  decision 2026-11-21).
- AC-5: Given `one-page.pdf` with its heading highlighted, in Light, Sepia and Dark, then the WCAG
  relative luminance (0 to 1) of the mean colour of the highlight box differs by at least 0.05
  from that of a same-size box of bare page beside it; and the heading's text colour (the darkest
  pixel in the box in Light and Sepia, the lightest in Dark) has a contrast of at least 4.5:1
  against the highlighted background (the median pixel colour in the box), all from screenshots;
  the layer's computed `background-color`, `mix-blend-mode` and `opacity` equal the theme's
  tokens (the test reads the tokens).
- AC-6: Given `DeepWork.pdf` page 20, when I highlight a sentence and the main process is killed
  1 s after clicking "Highlight", then after a restart (F-026 reopens the book at page 20) the
  highlight is drawn in the same place within 1 px (criterion 10).
- AC-7: Given `mixed-scanned.pdf` page 3 (scanned), then it has no text layer and a drag selects no
  text; given focus in the go-to-page input with a text selection on the page, `H` types "h"
  and creates nothing; `Ctrl+A` outside a text input selects nothing on the pages; while the
  book's highlights are `loading` or `none`, `H` does nothing and no "Highlight" button shows;
  given a read-only highlights file (F-007 AC-6), the "Highlight" button is disabled with the
  tooltip "Highlights for this book can't be changed" and `H` and `Delete` do nothing.

## Data and interfaces
- **`pdf/` additions:**
  - `getPageGeometry(pageNumber) → PageGeometry = { width, height, rotation, originX, originY }`
    (release doc "Page geometry"): unrotated page box size, `/Rotate`, lower-left corner; cached
  - `renderTextLayer(doc, pageNumber, container: HTMLElement, size: RenderSize) → RenderHandle`
    with PDF.js `TextLayer` and the page's cached text content (shared with F-024's
    `getPageKind`); cancelled and emptied when the page leaves the shown spread. The `.textLayer`
    CSS rules are copied from pdfjs-dist 6.5.438's `web/pdf_viewer.css` into `styles.css`
    (bundled, no network); spans stay transparent; `::selection` is `--accent` at 35 %, and at 42 % in Dark so that it
    stands out on black paper (as built; Dark changed by F-052, 2026-12-25). Never logs
    text (D10)
- **Geometry** (pure, unit-tested, next to F-025's `lib/link-geometry.ts`), all taking a
  `PageGeometry` and the page box's `shown` size in CSS px, rects in PDF user space (the box
  origin subtracted):
  - drawing: F-025's `linkBox(rect, geometry, shown)` (F-008 adapts its signature to
    `PageGeometry` if F-025 built it with separate arguments)
  - `boxToPdfRect(box, geometry, shown) → [x1, y1, x2, y2]`: round trip with `linkBox` within
    0.01 PDF units for rotations 0, 90, 180, 270, scales 0.5–4, and origins (0, 0) and (−20, 30)
  - `mergeLineRects(boxes) → boxes`: boxes overlapping vertically by at least 50% of the smaller
    height join into one per line; empty boxes dropped; at most 100 kept
  - `highlightAt(point, highlights, geometry, shown) → id | null`: the last drawn wins
- **Making a text highlight:** on `pointerup` inside a text layer, with a non-empty selection
  (after trimming): the range's client rects are matched to pages by page box (not DOM order, so
  a right-to-left spread works the same), then per page `mergeLineRects` → `boxToPdfRect`; that
  page's text = its part of the range in the page's reading order, whitespace runs collapsed to
  one space, cut to 2,000 characters
- **The "Highlight" action** handles both selection kinds: `text` → the store's `add` once per page
  (F-007); `area` → `add({ kind: 'area', page, rects: [boxToPdfRect(box, geometry, shown)] })`.
  Both branches are written and unit-tested here (the `area` one with a stub selection); F-009
  only sets the selection. The selection clears when all adds have resolved; a rejection keeps it.
  The action does nothing while `status` is `loading` or `none`, or `readOnly`
- **Selection state** (added to F-007's `highlights-store`): `selection: { kind: 'text', pages }
  | { kind: 'area', page, box } | null` and `selectedId: string | null`; one of them at a time;
  cleared on page change (subscription to `currentPage`) and on book change
- **Delete and Undo:** "Delete highlight" and `Delete`/`Backspace` call the store's `remove(id)`;
  when it resolves, the toast "Highlight deleted." with an "Undo" action appears and keeps the
  deleted `Highlight`; "Undo" calls the store's `restore(highlight)` (F-007) and closes the toast.
  The toast closes by itself after 10 s, when another delete replaces it, or when another book
  opens. F-001's toast component gains an optional action button and an optional timeout (other
  toasts still stay until dismissed). F-009 and F-010 use the same delete function
- **Highlight layer** (`features/highlights/highlight-layer.tsx`): one per page box in F-024's
  render window; a div per rect, positioned with `linkBox`, `pointer-events: none`; drawn from
  the store only when `status` is `ok`
- **Hit test:** a click (pointer moved under 4 px) on a page with no text selection →
  `highlightAt` → `selectedId`
- **Tokens** (`tokens.md`, `styles.css`): `--highlight-sunny` `#FFD84D`; starting points
  `--highlight-blend` `multiply` and `--highlight-opacity` `0.45` in Light and Sepia, `normal` and
  `0.35` in Dark; `--highlight-selected` = a 2 px `--accent` outline. Tuned until AC-5 passes; the
  final values go into `tokens.md`
- **Test hook:** `__bookReaderTest.highlightBoxes(page) → { id, rects: Box[] }[]` (drawn boxes in
  CSS px relative to the page box) and `textRangeBoxes(page, text) → Box[]` (the text layer's
  boxes for that text, for AC-1 to AC-3)

## UI
- **"Highlight" button:** a small floating `--surface-raised` pill with the Highlighter icon and
  the label "Highlight", tooltip "Highlight (H)", 8 px above the selection's first line (below
  its last line only when there's no room above) (changed by batch-8, 2026-11-27), inside the reading area; disabled with the AC-7 tooltip when
  read-only; hidden while the highlights are `loading` or `none`
- **"Delete highlight" button:** the same pill with the Trash icon, `--danger` icon color, next to
  the selected highlight
- **Undo toast:** F-001's stack, text "Highlight deleted.", an "Undo" text button in `--accent`;
  closes after 10 s
- Both floating buttons are reachable with `Tab` while shown and follow F-004's focus rules
- Text cursor over the text layer; the default cursor elsewhere
- A highlight fades in over 150 ms, with no fade under reduced motion (checked by hand at Gate 2,
  no AC)
- Follows the `ui-design` skill (three themes, focus ring, `aria-label`s)

## Edge cases
- Right-to-left text (`rtl.pdf`): rects come from the text layer's boxes, so they follow the glyphs;
  AC-1 runs on `rtl.pdf` in the RTL direction too
- Rotated pages (`/Rotate`) and page boxes that don't start at (0, 0): `getPageGeometry` gives
  both; rects are stored unrotated and drawn with the rotation (AC-2, unit round trip)
- A selection starting on a link area: the link wins (release doc "Layers"); start beside it
- A selection that also covers the reading-area background: only the parts inside page boxes count
- A text page whose glyphs aren't extractable in places (some ligatures, odd fonts): the text layer
  shows what PDF.js extracts; the highlight covers the selected boxes and `text` may differ
  from the printed words (accepted)
- Very long selection (a whole page): up to 100 line rects; text cut to 2,000 characters (F-007)
- The highlights are `changed` (F-007 AC-4): nothing old is drawn; a new highlight works, starts
  the fresh list, and the book becomes `ok`
- Undo when the restore fails (save failed, limit): F-007's toast explains; the highlight stays
  deleted
- A highlight on a hidden neighbour page in the render window: drawn, so a page turn shows it at
  once; text layers exist only on the shown spread
- Zoom or resize while a text selection exists: the selection is cleared (the text layer is rebuilt)
- Wide pages, single-page mode: the same rules per page box

## Test plan
Every e2e runs at fit spread unless stated; AC-1 and AC-3 run in both reading directions; AC-5 in
all three themes. Saved highlights needed before launch are written with F-007's
`writeHighlightsFile`.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (text from a selection: collapse, cut at 2,000) + e2e (drag with the mouse, button and `H`; compare `highlightBoxes` with `textRangeBoxes`; relaunch; empty and whitespace selections; RTL run on `rtl.pdf`) | highlight-text.pdf (new), rtl.pdf |
| AC-2 | unit (`getPageGeometry` with the fake engine; `boxToPdfRect` round trip: rotations, scales, origins) + e2e (stored rect vs `fixture-spec.mjs`; inked-pixel box from a canvas screenshot without the highlight at three zooms; zoom steps via F-006's keys, fit width, 800 px window; S4 rotated) | highlight-text.pdf (new) |
| AC-3 | unit (`mergeLineRects` table; page matching by page box, RTL order) + e2e (S2 two lines; S3 across pages 2 and 3; both directions) | highlight-text.pdf (new) |
| AC-4 | unit (`highlightAt`: overlap, last wins, miss, rotated page; Undo toast timing with a fake clock; a second delete replaces it) + e2e (click, button, `Delete`, `Backspace`, Undo within 10 s, `Escape`, page turn; saved file checked) | highlight-text.pdf (new) |
| AC-5 | e2e (screenshots of the highlight box and a bare box in three themes; luminance and contrast as defined in the AC; computed styles vs tokens) | one-page.pdf |
| AC-6 | e2e (highlight, wait 1 s, kill main, relaunch) | DeepWork.pdf |
| AC-7 | unit (the action with an `area` stub selection; does nothing while `loading`, `none` or read-only) + e2e (no `.textLayer` on page 3; go-to input; `Ctrl+A`; `H` during a slow load; read-only file written before launch) | mixed-scanned.pdf, highlight-text.pdf (new) |

## Open questions
(none: open question 1, delete with or without undo, was decided by the learner on 2026-11-21:
a "Highlight deleted." toast with Undo for 10 s, AC-4)

## Changed by F-065 (2026-12-26)
In the Margin look while note margins show (F-065), the selection's buttons stay between the pages' outer edges, never over a margin, and a click on a highlight's slip in the margin selects the highlight exactly as a click on the page does. A new highlight gets its slip at once; `Delete` removes the slip and Undo brings it back.

## Changed by F-066 (2026-12-26)
In the Margin look while note margins show, a mouse click on a highlight's slip selects the highlight and opens its note editor in the slip (F-066); `Enter` or `Space` on a focused slip only selects, as a click on the page does. While that editor is open the selection's buttons are hidden, as with the popover. The toasts, `Highlight deleted.` with `Undo` among them, stand centred on the spread, 16 px above the bottom bar, never over a margin; where the margins do not show, and in Classic and Japanese, they stand at the bottom right as before.
