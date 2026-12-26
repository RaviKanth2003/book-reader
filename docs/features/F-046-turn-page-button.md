---
id: F-046
title: Turn a page by hand, step 2: the button and reading scans again
release: none
status: dropped
depends_on: [F-009, F-019, F-020, F-025, F-040, F-041, F-044, F-045]
---

> **Dropped (learner, 2026-12-26).** "Okay after this version 12. whatever features you have I think you
> can remove I don't require. Rather than adding new ideas or feature." Not built and no longer planned.
> The file is kept as history; nothing below is a plan. What follows v0.12 is the closing version,
> `docs/releases/v1.0-closing.md`.

Gate 1: decided by Fable (product-owner agent) in the learner's place on 2026-12-20
(`docs/reviews/po-decisions-v0.10.md`). Split from F-044 on the planner's advice; the button
follows the advisor's advice. Spec review round 1: its blocker and findings are decided and
applied.

**Revised for Margin on 2026-12-26** (product-owner agent; learner the same day: "Also for the
already existing features in the v13 you can do margin revision"). Margin is the
only look (F-067): there is no toolbar; the rail stands at the left (F-061) and the bar at the
bottom (F-059). What the button does and everything about reading a turned scan again are
unchanged. Changed: the button is drawn in the ink style (AC-2, UI); the `Tab` order starts from
the rail and ends at the bar (AC-3); the fullscreen rule about the toolbar's height falls away,
because nothing lies over the top of the pages any more (AC-4, UI, Decisions 1 and 5); margin
slips are named in AC-4. AC-1 and AC-5 to AC-7 are unchanged. `status` is back to `draft`:
**Gate 1 again before the build**, which comes after F-044 and after F-066 (the `Tab` order
across pages and margins is F-066's).

## User story
As a reader of scanned books, I want a button on the page that turns it upright, and I want the
app to read the text of a scanned page again once it is upright, so that I can read, search and
highlight a page that was scanned sideways or upside down (product spec, Principle 6; idea 9 in
`docs/reviews/feature-ideas-2026-11-29.md`; learner 2026-12-20: v0.10 "Reading comfort", fourth in
the list). F-044 made the app able to hold and draw a turn; F-046 puts it in the reader's hand.

## Build order / shared files
- **v0.10 build order:** Team A: F-041 → F-042 → F-044 → **F-046**. F-046 is the last feature of
  the release and is built alone, directly after F-044.
- **From F-044:** the store action `turnPage(page, turn)`, `openBookStore.pageTurns`, the saved
  field and its setter, the turned drawing. F-046 adds no IPC channel and no field to the book's
  file; it adds one optional field, `turn`, to the OCR page file.
- **Files F-046 changes (checked by grep 2026-12-20):** `features/page-canvas/page-canvas.tsx` (or
  a new `features/page-turn/` mounted from it: the button on each shown page),
  `features/ocr/ocr-queue.ts` and `features/ocr/index.ts` (a page can be queued again; its text
  layer is dropped while it waits), `features/ocr/ocr-chip.tsx` (the count),
  `scripts/generate-fixtures.mjs` and `scripts/lib/fixture-spec.mjs`, `test-fixtures/FIXTURES.md`,
  the test hook; and, for the turn recorded with each OCR result, `src/shared/ipc.ts` (`OcrPage`,
  `OcrSaveInput`), `src/main/ocr/ocr-rules.ts` (the input check) and `src/main/ocr/index.ts`
  (`save` writes the field). `save` (lines 79-93) already writes `page-<n>.json` by page and
  replaces an existing file in one atomic write (planner, 2026-12-20), so no new route is needed.
- **With F-041 (as converted by F-059 and F-061):** in fullscreen the rail and the bar step back;
  neither lies over a page's top corner in a normal window, so the button needs no rule of its
  own (UI). **With F-045:** no peek opens while the pointer is on the button.
- No new dependency, no new CSS token, no key.

## Scope
In:
- A `Turn page` button on every shown page: one press turns that page 90° clockwise; four presses
  bring it back
- The button is findable (faint whenever the pointer is over its page) and works by keyboard
- A scanned page that is turned is read again by OCR as it is now shown, and the new result
  replaces the old one
- The new fixture `upside-down-scan.pdf`

Out (goes to `docs/backlog.md`):
- A shortcut key (with two pages shown a key cannot say which page; Decisions 2)
- Counter-clockwise as its own control (three presses do it)
- A rail button, a View menu item, or "turn all pages"
- Reading a **text** page again, or correcting OCR text by hand
- The Library cover of a turned first page

## The rules
- **Which page:** every shown page has its own button, so there is never a doubt which page of a
  spread turns.
- **A press** calls F-044's `turnPage(page, (turn + 90) mod 360)`. Presses are not queued behind
  drawing: each press sets the next turn at once and F-044 draws only the last (its AC-5).
- **Every OCR result records the turn it was read at** (`turn` in `page-<n>.json`; a file without
  the field counts as turn 0, so every file written before F-046 stays valid).
- **A scanned page's OCR result is "done" only when its recorded turn equals the turn the page is
  shown with.** Otherwise the result is **stale**. This one rule covers a press, a restart while a
  page waited, and a turn made while OCR was Off.
- **A stale page, OCR setting Automatically:** its OCR text layer is removed, a running read of
  that page is cancelled, and it is queued at the front; it is read as it is now shown
  (`renderForOcr` gives the turned picture, F-044). The new result goes through the existing
  `ocr:save` and replaces `ocr\<key>\page-<n>.json`; the old file stays until the new one is
  complete. This happens when the turn changes, when the book opens, and when the setting changes
  to Automatically.
- **A stale page, OCR setting Off:** nothing is read; the old text stays, drawn in its place by
  F-044's geometry, until the setting is Automatically again.
- **Several presses:** the page is read once, for the turn it has when it reaches the front of
  the queue; a result whose turn is no longer the page's turn is thrown away, never saved.
- **Text pages** (the page kind F-024 detects) are never read by OCR, turned or not.
- **Read-only or `changed` book:** the button works as F-044's setter does (session only for a
  read-only file); OCR follows the turn the page is shown with.

## Acceptance criteria
- AC-1 (turn and turn back): Given `rotated.pdf` open in single-page mode at page 1, when I press
  that page's `Turn page` button once, then the page box is landscape (4 : 3 within 1 px) and
  `pageTurns()` is `[{ page: 1, turn: 90 }]`; after the second and third press the turn is 180 and
  270; after the fourth, `pageTurns()` is `[]`, `books\<key>.json` holds no item for page 1 and a
  screenshot equals `rotated-ref/page-1.png` (F-002 AC-5's tolerance). Given `outline.pdf` with
  [2, 3] shown, when I press the button of page 3, then only page 3 has a turn. Given 12 presses
  within 3 s, then the turn is 0 and F-044's `renders()` reports `running: 0`.
- AC-2 (findable, and out of the way): Given `outline.pdf` with [2, 3] shown and the pointer
  outside both pages, then both buttons have `opacity: 0`. When the pointer is anywhere over page
  3, then page 3's button has `opacity: 0.4` and page 2's `0`; within the 72 × 72 px top outer
  corner area of page 3, or with keyboard focus on the button, `opacity: 1` (each value read
  300 ms after the pointer or focus change, or with reduced motion, where there is no fade). The
  button is 8 px inside the page box in the page's **top outer corner**: in `outline.pdf` [2, 3]
  page 2 (left) top left and page 3 (right) top right; in `rtl.pdf` [2, 3] page 2 (right) top
  right and page 3 (left) top left; a single or centered page top right. In Light, Sepia and Dark
  its icon has a contrast of at least 3:1 on its paper fill at full strength (ink style, UI).
- AC-3 (keyboard and names): Given `outline.pdf` with [4, 5] shown and `Margin notes` off, when I
  press `Tab` from the last control of the rail, then focus goes to page 4's button (first in
  reading order), then page 5's, then the bar's first control; a focused button is fully visible
  with the focus ring, and `Enter` or `Space` turns its page. With `Margin notes` on, each page's
  button comes directly before that page's place in F-066's `Tab` order across margins and pages.
  Given focus on page 5's button and `Enter` (page 5 becomes wide: [4] and [5] are now alone and
  [5] is shown), then page 5's button still has focus and a second `Enter` turns it to 180°. The
  `aria-label` and tooltip are `Turn this page (page <label>)` with the label from F-040's
  `usePageLabels`: page 4 of `outline.pdf` gives `Turn this page (page 1)`; in `two-pages.pdf`
  (no labels) page 2 gives `Turn this page (page 2)`.
- AC-4 (it never gets in the way): Given a page whose link layer has a link area covering the
  page's top outer corner (a unit test of the page layers with a fake link; no fixture has such a
  link), when I click the button, then the page turns, `followLink` is not called and F-045's
  preview does not open while the pointer is on the button. Given `highlight-text.pdf` with a
  text selection on page 2, a press on the button starts no new selection and the selection is
  still there; given `scanned.pdf`, a press starts no area drag (F-009). Given `Margin notes` on
  at Fit spread, then no button's box overlaps a slip (the slips stand in the margins, the button
  inside the page). Given F-041's fullscreen with `outline.pdf` at 1280 × 800: each button's box
  is the same with the rail and the bar shown **and** hidden; with the pointer resting on a
  button for 2 s its box does not change, the rail and the bar stay hidden (the button is more
  than 48 px from the left edge), and a click then turns the page. Given the Library over the
  book, or `broken-page.pdf` page 7 (it cannot be drawn), then that page has no button; the other
  pages of `broken-page.pdf` do. Given `links.pdf` with page 3 turned 90°, then F-045's preview of
  page 1's link to page 3 has a landscape canvas.
- AC-5 (a turned scan is read again): Given `upside-down-scan.pdf` (new fixture) with OCR on
  Automatically and both pages read, then a search for S1's whole sentence finds nothing on page
  2. When I press page 2's button twice (180°) and the page has been read again
  (`ocr\<key>\page-2.json` has a later `createdAt`), then the same search finds S1 on page 2,
  the mark sits on the sentence (its box is inside the page box and equals the OCR text layer's
  word boxes within 2 px), and selecting it and pressing `H` makes a text highlight. Page 1's
  file is byte-identical (only the turned page is read again).
- AC-6 (while it waits): Given `upside-down-scan.pdf`, both pages read, and the test hook's
  `setOcrDelay(5000)` (holds the next recognition), when I press page 2's button twice, then page
  2 has no OCR text layer, F-019's chip counts it as not done, and `page-2.json` is still the old
  file (same bytes). When the delay ends, the new result replaces it. Given two presses 100 ms
  apart with no delay set, then `ocrSaves()` reports exactly one save for page 2 since the first
  press and the saved file holds `turn: 180`. Given a text page (`highlight-text.pdf` page 2),
  then a press queues no OCR (`ocrSaves()` unchanged after 2 s, no file in `ocr\<key>\`).
- AC-7 (a stale result is never kept for good): Given `upside-down-scan.pdf` with both pages read
  and `setOcrDelay(60000)`, when I press page 2's button twice and close the app before the page
  is read again, then after the next start with the book open (no delay) `page-2.json` gets a
  later `createdAt` and `turn: 180`, and the search for S1's whole sentence finds it on page 2.
  Given the OCR setting Off, when I turn page 2 by 180°, then no file changes and the old OCR
  text layer is still there; when I then set OCR to Automatically, then page 2 is read again and
  `page-2.json` holds `turn: 180`. Given a `page-1.json` without a `turn` field (written before
  F-046) and page 1 not turned, then page 1 is not read again (its file is byte-identical after
  10 s). `ocr:save` rejects a `turn` that is not 0, 90, 180 or 270 (unit test).

`upside-down-scan.pdf` is a **new generated fixture**: 2 pages of 432 × 648 pt, each one grayscale
JPEG (200 dpi) with no text layer and no `/Rotate`; page 1 is `ocr-text.pdf`'s page 1 upright,
page 2 is `ocr-text.pdf`'s page 2 (S1 and S2) drawn turned by 180°. Added to
`scripts/generate-fixtures.mjs`, `FIXTURES.md` and `verify-fixtures`.

## Data and interfaces
- **No new IPC channel, no preload change, no field in the book's file** beyond F-044's.
- **OCR page file** (`ocr\<key>\page-<n>.json`, `OcrPage`): new optional field `turn: 0 | 90 |
  180 | 270`; a file without it counts as 0. `format` stays 1 (a field with a default; old files
  are read unchanged). `OcrSaveInput` gains `turn` (the turn the picture was read at); main
  checks it in `ocr-rules.ts` and writes it. `ocr:get` returns it with the page.
- OCR queue: `isStale(page)` (recorded turn differs from the shown turn), `requeue(page)` (cancels
  a running read of that page, puts it first); a result is saved only if its turn is still the
  page's turn.
- **Test hook (test mode only):** F-044's `pageTurns()` and `renders()`; new `setOcrDelay(ms)`
  (delays the next recognition by `ms`, one-shot, like F-013's `setOutlineDelay`) and
  `ocrSaves()` (returns the number of `ocr:save` calls per page in this session).
- **Input map:** no key and no wheel. One pointer row at Gate 2: "Click on a page's `Turn page`
  button → turns that page 90° clockwise".

## UI
- **`Turn page` button:** a 36 px icon button (lucide `RotateCw`, 20 px) in the ink style
  (`docs/design/margin/buttons.md`: paper fill, ink icon, 1 px edge, corner 4, the stitched focus
  ring; 36 px is Margin's size for every control), in the top outer
  corner of each shown page, 8 px inside the page box.
  **Opacity:** 0 when the pointer is not over its page; 0.4 while the pointer is over its page
  (there, but quiet); 1 in the page's 72 × 72 px corner area, on hover of the button and on
  keyboard focus. Fade 150 ms (`--duration-fast`); none with reduced motion.
  It lies above the link layer, the text layer and the highlight layer, and below the rail, a
  panel on the left and the View menu.
- **In F-041's fullscreen (a book shown):** the button never moves when the rail and the bar come
  and go. Nothing lies over the top of the pages in Margin, so the old "toolbar height + 8 px"
  rule is gone. The pointer on the button counts as "over the page": it calls the rail in only
  within the rail's own 48 px edge zone (F-061 AC-6). In a window so narrow that the rail, when
  shown, covers a left page's corner, the rail is on top and the button is reachable again when
  the rail steps back, and by `Tab`.
- While the page is drawn again the previous image stays (F-044); with reduced motion there is no
  turning motion.
- No toast. A scanned page that is being read again shows F-019's chip as for any page in the
  queue; nothing else.
- Light, Sepia and Dark, focus ring; follows the `ui-design` skill.

## Edge cases
- Single-page mode: one page, one button, top right
- A wide page alone (centered): top right
- A page so small on screen that the 72 px corner covers most of it (zoomed far out): the rule is
  the same; the button is 32 px
- Zoomed in with the page's top corner scrolled out of view: the button is with the corner, out
  of view; scrolling brings it back (the page's own place, not the window's)
- A turn of a page whose pair partner then stands alone: F-044's pairing; focus stays on the
  turned page's button
- A scanned page turned while OCR of another page runs: that read finishes; the turned page is
  next
- A scanned page turned while its own OCR runs: that read is cancelled and the page is queued
  again (The rules)
- The app closes while a turned page waits, or OCR was Off when it was turned: the page is stale
  and is read again at the next chance (AC-7)
- Mixed books (`mixed-scanned.pdf`): only its scanned pages are read again
- A turned scanned page in a read-only book: read again, saved to the OCR cache (the cache is not
  the book's state file; F-019's rules decide whether it can be written)
- Both reading directions: AC-2

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (four presses, one page of a spread, 12 fast presses) | `rotated.pdf`, `rotated-ref/page-1.png`, `outline.pdf` |
| AC-2 | e2e (three opacities read after 300 ms, the named corners in both directions, contrast in three themes, reduced motion) | `outline.pdf`, `rtl.pdf` |
| AC-3 | e2e (Tab order, Enter and Space, focus kept after the page becomes wide, labels with and without page labels) | `outline.pdf`, `two-pages.pdf` |
| AC-4 | unit (page layers with a fake link under the corner: no follow, no peek) + e2e (selection kept, no area drag, no overlap with a margin slip, fullscreen place with the rail and the bar shown and hidden and the pointer resting 2 s, Library, broken page, peek canvas) | `highlight-text.pdf`, `scanned.pdf`, `outline.pdf`, `broken-page.pdf`, `links.pdf` |
| AC-5 | e2e (search before and after, highlight on the re-read text, other page's file unchanged) | `upside-down-scan.pdf` (new) |
| AC-6 | unit (queue: requeue, a result for an older turn is dropped) + e2e (`setOcrDelay`, two fast presses and `ocrSaves()`, text page) | `upside-down-scan.pdf` (new), `highlight-text.pdf` |
| AC-7 | unit (`isStale`; file without `turn`; main's check of `turn`) + e2e (restart while waiting; Off then Automatically; old file not read again) | `upside-down-scan.pdf` (new) |

**Tier guess:** ordinary; it touches the OCR queue and adds one checked field in `src/main/ocr`
(full-tier review).

## Specs and files updated at Gate 2
- `docs/features/F-019-ocr.md`: `turn` in the page file; a result is done only when its turn is
  the page's turn; a stale page is read again and its file replaced.
- `docs/features/F-004-navigation.md` "Input map" and `docs/releases/v0.2.md`: the pointer row.
- `docs/features/F-045-link-peek.md`: "no preview while the pointer is on the `Turn page` button".
- `test-fixtures/FIXTURES.md`: `upside-down-scan.pdf`.

## Decisions (Gate 1, 2026-12-20)
Decided by the product-owner agent (`docs/reviews/po-decisions-v0.10.md`); advisor advice taken
for 1, planner advice for 3.
1. The control is a corner button on each page, shown faintly (40%) whenever the pointer is over
   that page and fully in the corner or on focus; it stays clear of F-041's toolbar. (2026-12-26,
   Margin revision: there is no toolbar; the button is drawn in the ink style.)
2. No shortcut key; clockwise only.
3. The OCR re-read is part of this feature and uses the existing `ocr:save`.
4. Every OCR result records its turn, and a result is done only when that turn is the page's
   turn (review blocker): a turned page must never keep text that was read upside down for good.
   This costs one optional field in the OCR file and one check in main.
5. In fullscreen the button has one fixed place below the toolbar's height, so it never moves
   under the pointer. (2026-12-26, Margin revision: it keeps one fixed place, the page's corner;
   the height rule is gone with the toolbar.)
