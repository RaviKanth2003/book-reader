---
id: F-044
title: Turn a page by hand, step 1: the turn in the page pipeline
release: none
status: dropped
depends_on: [F-002, F-003, F-008, F-009, F-012, F-019, F-020, F-025, F-030, F-031, F-032]
---

> **Dropped (learner, 2026-12-26).** "Okay after this version 12. whatever features you have I think you
> can remove I don't require. Rather than adding new ideas or feature." Not built and no longer planned.
> The file is kept as history; nothing below is a plan. What follows v0.12 is the closing version,
> `docs/releases/v1.0-closing.md`.

Gate 1: decided by Fable (product-owner agent) in the learner's place on 2026-12-20
(`docs/reviews/po-decisions-v0.10.md`). The first draft was too large for one pipeline run
(planner: about 14 files, every drawing path), so it was **split**: F-044 is the turn itself
(saved, drawn, followed by everything on the page); **F-046** is the reader's button and the OCR
re-read. Spec review round 2: ready for approval; its findings are applied.

**Revised for Margin on 2026-12-26** (product-owner agent; learner the same day: "Also for the
already existing features in the v13 you can do margin revision"). Margin is the
only look (F-067). The turn itself has no control and no look of its own, so one thing changes:
**margin slips (F-065, F-066) follow a turned page** (new AC-8, one Edge case, one test row).
AC-1 to AC-7 are unchanged. `status` is back to `draft`: **Gate 1 again before the build**; the
build comes after F-066 has merged (shared `lib/margin-slips.ts`), never beside it.

## User story
As a reader of scanned books, I want a page that was scanned sideways or upside down to be shown
upright and stay that way for that page, so that "every page is shown whole: not cropped,
stretched or rotated the wrong way" also holds for files that are wrong themselves (product spec,
Principle 6; idea 9 in `docs/reviews/feature-ideas-2026-11-29.md`; learner 2026-12-20: v0.10
"Reading comfort", fourth in the list). F-044 makes the app able to hold and draw a turn for one
page; F-046 gives the reader the button.

## Build order / shared files
- **v0.10 build order:** Team A, after v0.9: F-041 → F-042 → **F-044 → F-046**. F-044 starts when
  F-042 (Team A) and F-045 (Team B) are merged and is **built alone**: it changes how every page
  is drawn, so nothing else builds beside it. F-042 and F-045 are not dependencies; the order is
  about shared files (`book-state.ts`, `ipc.ts`, the preload, `book-view.tsx`, `pdf/`).
- **The idea that keeps it small:** highlights, links, search marks and OCR words are stored in
  **unrotated PDF user space** and drawn through one frame, `PageGeometry` (`rotation`, view box,
  origin; `lib/link-geometry.ts` `linkBox`, `lib/highlight-geometry.ts` `boxToPdfRect`). If the
  turn is added to `/Rotate` **inside `pdf/`**, every one of them follows with no data change. No
  saved highlight and no OCR file is rewritten.
- **Files F-044 changes (checked by grep 2026-12-20):** `src/renderer/src/pdf/pdf-api.ts` (the
  places that read `page.rotate`: the `pageSizeFromView` calls at lines ~327, ~597 and ~666,
  `getPageRotation` ~404, `geometryFromView` ~411, and the `getViewport` calls of `renderPage`,
  `renderTextLayer`, `renderForOcr` and the detail path ~589, ~779, ~901), `pdf/types.ts` and
  `pdf/engine.ts` (a viewport with a rotation), `features/book-spread/load-page-sizes.ts` and
  `book-view.tsx` (sizes change, spreads re-pair), `features/page-canvas/` (F-032's
  `detail-drawer.ts` draws turned), `src/main/book-state/book-state.ts`,
  `src/main/ipc/book-state-ipc.ts`, `src/shared/ipc.ts`, `src/preload/index.ts`,
  `stores/open-book-store.ts`, `e2e/helpers/book-state.ts`, the test hook.
- **Left to F-046:** the `Turn page` button, reading a turned scanned page again by OCR, the new
  fixture `upside-down-scan.pdf`, the peek check.
- No new dependency, no new CSS token, no key, no visible control.

## Scope
In:
- A turn of 90, 180 or 270 degrees (clockwise) for one page, saved per book and page in the
  book's own `books\<key>.json`, applied when the book opens and at once when it changes
- The turn is on top of the PDF's own `/Rotate`; everything drawn on the page turns with it: the
  page image (also F-032's sharp detail above fit), the text layer and text selection, highlights
  (text and area), cross-page highlights, link areas, search marks, the OCR text layer
- The spread follows the new size (a page turned sideways can become wide and stand alone, D17)
- Main's setter with its checks; the saved field is carried by relocate (F-030) and backup/restore
  (F-031)
- **The PDF file is never written** (product spec §6: no editing; D4: the fingerprint, page count
  and file size that identify the book stay as they are)

Out (F-046):
- The reader's control (in F-044 a turn is set through the app's own api: tests use the test hook
  or write the saved file before launch)
- Reading a turned scanned page again by OCR

Out (goes to `docs/backlog.md`):
- Turning all pages, a page range, or "every odd page" in one go
- Turning by other angles, straightening a skewed scan, cropping, mirroring
- Saving the turn into the PDF, or exporting a corrected PDF
- The Library cover of a book whose page 1 is turned (covers are made from the file alone)
- Detecting sideways pages automatically

## The rules
- **Turn** is 0, 90, 180 or 270 (clockwise, added to `/Rotate` modulo 360). 0 is "no entry".
- **Reading position:** the current page stays the same page (D16); the spread holding it is shown
  after the pairing is worked out again. The zoom mode is kept; a fit mode fits the new spread.
- **Pairing:** `computeSpreads` runs unchanged on the new sizes (with or without F-042's switch);
  F-044 adds no pairing rule.
- **Drawing:** the old drawing of that page is cancelled and released before the new one starts
  (CLAUDE.md PDF.js rule: cancel a render task before starting another on the same canvas); the
  other page of the spread is not drawn again unless its box changed size.
- **OCR text already read** keeps its place: its word rects are in PDF space and are drawn through
  the same geometry. F-044 does not read a page again (F-046 does).
- **`changed` book (D4 mismatch):** stored turns are not applied; setting one keeps the old file
  aside and starts a fresh one, as every field of this file does.

## Acceptance criteria
- AC-1 (the page is drawn turned): Given `rotated.pdf` with `pageTurns: [{ "page": 1, "turn": 90 }]`
  written into its `books\<key>.json` before launch, when the book is open in single-page mode at
  page 1 (300 × 400 pt, `/Rotate 0`), then the page box is landscape (width : height = 4 : 3
  within 1 px) and a screenshot of the page equals `rotated-ref/page-1.png` turned 90° clockwise
  by the test, with the tolerance F-002 AC-5 uses. Given page 2 (`/Rotate 90`) with turn 90, then
  its box is portrait (the turn is added to the file's own: 180). A unit test with the fake
  engine proves every `getViewport` call for a turned page gets `/Rotate + turn` modulo 360 and
  that `getPageSizes`, `getPageRotation` and `getPageGeometry` answer for the sum.
- AC-2 (set, remembered, and the file is untouched): Given `highlight-text.pdf` open, when the
  test hook's `setPageTurn(2, 90)` and `setPageTurn(3, 180)` run, then within 500 ms both page
  boxes have their turned shape (page 2 landscape, page 3 portrait), and after closing the app, starting it and opening the book they are still turned,
  `books\<key>.json` holds `pageTurns: [{ "page": 2, "turn": 90 }, { "page": 3, "turn": 180 }]`,
  `book-state:load` answered `status: "ok"` (not `changed`), and the SHA-256 and modified time of
  `highlight-text.pdf` are the same as before the first turn. `setPageTurn(2, 0)` removes the
  item for page 2. Given `two-pages.pdf` opened next, then no page is turned (turns belong to one
  book). Given a backup made with F-031 and restored into an empty data folder (the steps of
  F-031's own e2e test), and given the file copied to `moved.pdf`, the original deleted and the
  book relocated with F-030 (the steps of F-030's own e2e test), then in both cases `pageTurns()`
  equals the list above after the book is opened.
- AC-3 (the spread follows): Given `outline.pdf` with F-042's switch off (its default, D17's
  cover rule) at page 4 in a 1600 × 900 window (spreads [1],
  [2, 3], [4, 5], [6, 7], [8]), when page 4 is turned by 90°, then page 4 is shown alone and
  centered (wide, D17), the current page is 4, and the spreads are [1], [2, 3], [4], [5, 6],
  [7, 8]; turned to 180° the spreads are the original ones. The same in `rtl` (`rtl.pdf`, page 4:
  [4] alone, then [5, 6]). At "Fit spread" the turned page is no larger than the reading area.
- AC-4 (marks stay on their words): Given `highlight-text.pdf` with a text highlight on S1 and a
  cross-page highlight on S3 (pages 2 and 3, added through the test hook), when page 2 is turned
  by 90°, then each drawn highlight box equals `linkBox` of its saved rects with the geometry's
  rotation 90 (within 1 px), the highlights file is byte-identical, and the highlights panel row
  still jumps to page 2. When I then select S2 on the turned page and press `H`, the saved rects
  equal S2's line boxes in `HIGHLIGHT_TEXT` within 1 pt (the same rects as on the unturned page).
  Given `links.pdf` with page 1 turned 90°, then the link area for page 3 is at `linkBox`'s place
  and a click goes to page 3. Given a search for `Page 2` on a turned page 2 (`outline.pdf`), the
  match mark's box equals the text layer span's box within 2 px.
- AC-5 (zoom, themes, no leftovers): Given `highlight-text.pdf` page 2 turned 90° at 200% zoom,
  then F-032's detail canvas (`page-detail`) and its backdrop have the same box within 1 px and
  the detail shows the turned page (F-032's own comparison and tolerance). In Dark the turned
  canvas has `--page-filter`. Given 12 `setPageTurn` calls on one page within 3 s (90, 180, 270,
  0, ...), then at the end `window.__bookReaderTest.renders()` reports `running: 0` and one
  canvas for that page, and the page is drawn with the last turn.
- AC-6 (scanned pages): Given `scanned.pdf` with an area highlight on page 2 (test hook) and the
  page turned 180°, then the area box is drawn at `linkBox`'s place for rotation 180, and a new
  area drag on the turned page saves a rect that, with the turn set back to 0, is drawn on the
  same picture content (its box equals `linkBox` of the saved rect at rotation 0 within 1 px).
  Given `ocr-text.pdf` with OCR on Automatically, page 2 read, then page 2 turned 90°: the OCR
  text layer's word boxes equal `linkBox` of the stored word rects at rotation 90 within 2 px,
  `ocr\<key>\page-2.json` is byte-identical, and a search for a word of S1 still finds it on
  page 2.
- AC-7 (rules of the saved field): `book-state:set-page-turn(bookKey, page, turn)` rejects a book
  not loaded in this session, a page that is not a whole number from 1 to the book's page count,
  a turn other than 0, 90, 180 or 270, and any sender but the main window's page (unit test). A
  stored `pageTurns` that is not a list, or items with a bad page, a bad turn or a repeated page,
  are ignored one by one with one log line each time the file is loaded (no book text, D10); the
  valid items are applied. Given a `changed` book, stored turns are not applied and a turn keeps
  the old file aside first. Given a read-only file (newer `schemaVersion`), the turn applies for
  the session, nothing is written and the file is byte-identical. Given `broken-page.pdf`, when
  `setPageTurn(7, 90)` runs (page 7 cannot be drawn), then the turn is saved and page 7's error
  placeholder box is landscape.
- AC-8 (margin slips follow, Margin revision): Given `highlight-text.pdf` at 1600 × 900, Fit
  spread, `Margin notes` on (F-065), with a text highlight on S1 with a note and one on S2 without
  (both page 2), then each slip is level with its highlight's first line as F-065 AC says. When
  page 2 is turned by 180°, then each slip is level with the first drawn line of its highlight on
  the turned page (F-065's own tolerance), stands in the margin on that page's side, and the two
  slips have changed their order from top to bottom; hovering a slip still outlines its own
  highlight. When page 2 is turned by 90° (it becomes wide and is shown alone, AC-3), then its
  slips are placed by F-065's rule for the spread now shown, none overlaps the page or another
  slip, and no slip of page 3 is shown. Turned back to 0°, the slips are where they were at the
  start (within 1 px). With `Margin notes` off, the note badge (F-065) sits on the turned
  highlight's box. (Unit: `lib/margin-slips.ts` gets the turned boxes; e2e for the three turns.)

## Data and interfaces
- `books\<key>.json`: new field `pageTurns: Array<{ page: number; turn: 90 | 180 | 270 }>`,
  default `[]`, sorted by page, one item per page (so never more items than the book has pages). A new field with a
  default: **no `schemaVersion` bump**.
- IPC `book-state:set-page-turn(bookKey: string, page: number, turn: 0 | 90 | 180 | 270):
  Promise<{ pageTurns: PageTurn[]; readOnly: boolean }>` (0 removes the item);
  `BookStateLoadResult` gains `pageTurns` (`[]` for a `changed` book). Preload: `setBookPageTurn`.
- Store: `openBookStore.pageTurns`, set from `book-state:load` and from the setter's result, and
  one action `turnPage(page, turn)` that F-046's button calls.
- `pdf/`: the open document takes the turns (`setPageTurns(turns)` or an argument of the calls;
  the planner decides). After that `getPageSizes`, `getPageRotation`, `getPageGeometry`,
  `renderPage`, `renderTextLayer`, `renderForOcr` and the detail drawing all answer for
  `/Rotate + turn`. Only `pdf/` imports `pdfjs-dist` (unchanged).
- **Test hook (test mode only):** `pageTurns()` returns the list in the store;
  `setPageTurn(page, turn)` calls the store action; `renders()` returns
  `{ running: number, canvasesByPage: Record<number, number> }`.

## UI
- None of its own: no button, no toast, no new state. While a page is drawn again after a turn
  the previous image stays until the new one is ready, so the page is never blank (F-006's
  never-blank rule). Three themes: the page filters apply as to every page.

## Edge cases
- A page that is `/Rotate 90` in the file and turned 270: 0, shown as its unrotated box
- Mixed page sizes and a pair of two turned pages: F-003's size rules for a pair, unchanged
- A two-up scan turned 90°: becomes portrait and may pair with its neighbour; that is the rule
- Page 1 turned sideways: wide, alone and centered (cover rule and wide rule agree)
- F-039 bookmarks, F-040 page numbers, F-037 history, F-038 scrubber: they hold page numbers and
  are not affected; the spread they name follows the new pairing
- F-017 export and the highlights panel order (`lib/highlight-order.ts`) use the geometry, so the
  order of the highlights on a turned page follows the page as shown
- F-045's peek draws through `pdf/`, so it shows a turned page turned (checked in F-046)
- A broken page (`broken-page.pdf` page 7): a turn is saved and the error placeholder takes the
  turned size (AC-7)
- OCR running or queued when a turn changes: F-044 changes nothing in the queue (F-046 does)
- Very large books: one page is drawn again; the sizes of the other pages are not read again
- Both reading directions: AC-3; nothing else differs
- Margin notes on and a page turned: the slips use the page's drawn boxes after the turn (AC-8);
  a turn never changes a note or its saved place.

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (viewport rotation, sizes, geometry with the fake engine) + e2e (stored turn, reference image turned in the test) | `rotated.pdf`, `rotated-ref/page-1.png` |
| AC-2 | e2e (hook sets, restart, file hash and mtime, per book, backup/restore, relocate) | `highlight-text.pdf`, `two-pages.pdf` |
| AC-3 | unit (`computeSpreads` with turned sizes) + e2e (wide after a turn, both directions, fit) | `outline.pdf`, `rtl.pdf` |
| AC-4 | unit (`linkBox` / `boxToPdfRect` round trip at each rotation: exists, extended) + e2e (text highlight, pair, new selection, link, search mark) | `highlight-text.pdf`, `links.pdf`, `outline.pdf` |
| AC-5 | e2e (200% detail canvas, Dark filter, 12 fast changes and `renders()`) | `highlight-text.pdf` |
| AC-6 | e2e (area highlight turned and turned back; OCR words on a turned page, cache file unchanged) | `scanned.pdf`, `ocr-text.pdf` |
| AC-7 | unit (main validation, stored-value rules, sender) + e2e (`changed`, read-only, broken page) | `two-pages.pdf`, `broken-page.pdf` |
| AC-8 | unit (`lib/margin-slips.ts` with turned boxes) + e2e (slips at 180°, at 90° alone, back at 0°; badge with margins off) | `highlight-text.pdf` |

**Tier guess:** hard (every drawing path; `src/main` and IPC). Full-tier review.

## Specs and files updated at Gate 2
- `docs/features/F-002-render-pipeline.md`: "rotation = `/Rotate` plus the reader's turn".
- `docs/features/F-003-book-spread.md`: "sizes are after `/Rotate` and the turn".
- F-012 / F-021: `pageTurns` in the list of fields of `books\<key>.json`.

## Decisions (Gate 1, 2026-12-20)
Decided by the product-owner agent (`docs/reviews/po-decisions-v0.10.md`); planner advice taken
for 1 and 2.
1. Split in two: F-044 (this spec) and F-046 (button and OCR re-read).
2. OCR text read before a turn stays as it is in F-044; reading again is F-046, through the
   existing `ocr:save`, which already replaces a page's file.
3. Clockwise steps only; no shortcut key; the Library cover does not follow a turn (backlog).
4. No fixed item limit: one item per page is the limit.
