---
id: F-042
title: Facing-pages shift
release: none
status: dropped
depends_on: [F-003, F-012, F-021, F-030, F-031, F-037, F-038, F-039, F-040]
---

> **Dropped (learner, 2026-12-26).** "Okay after this version 12. whatever features you have I think you
> can remove I don't require. Rather than adding new ideas or feature." Not built and no longer planned.
> The file is kept as history; nothing below is a plan. What follows v0.12 is the closing version,
> `docs/releases/v1.0-closing.md`.

Gate 1: decided by Fable (product-owner agent) in the learner's place on 2026-12-20
(`docs/reviews/po-decisions-v0.10.md`). The one question that was the learner's, the new line in
D17, was answered "okay" on 2026-12-20; D17 in `ROADMAP.md` now holds it.

**Revised for Margin on 2026-12-26** (product-owner agent; learner the same day: "Also for the
already existing features in the v13 you can do margin revision"). Margin is the only look
(F-067). What the feature does is unchanged; **the switch is the View menu item `Shift pages by
one`** (F-061), no longer a toolbar toggle, and the indicator's words are read from the bottom bar
(F-059). Changed: Build order "Control", Scope, AC-2, AC-5, AC-6, UI, the test plan's AC-2 row and
Decision 6. `status` is back to `draft`: **Gate 1 again before the build**
(`docs/design/margin/plan.md`, "After the migration").

## User story
As a reader of a PDF that has no cover page or an extra blank page, I want to shift the pairing by
one page for that book, so that the two pages that face each other in the printed book face each
other on my screen, and a figure across two pages is not split over two spreads (product spec,
Principle 1 "Feels like a book"; idea 2 in `docs/reviews/feature-ideas-2026-11-29.md`; learner
2026-12-20: v0.10 "Reading comfort", second in the list).

## Build order / shared files
- **v0.10 build order:** Team A, after v0.9: F-041 → **F-042** → F-044 → F-046. F-042 is second.
  F-041 is not a dependency: the two only share `toolbar.tsx`, `ipc.ts` and the preload, so they
  are built one after the other.
- **After v0.9 (F-040 and F-039):** the switch is one more field of `books\<key>.json`, the file
  F-040 (`pageOffset`) and F-039 (`bookmarks`) extend. F-042 follows the route they leave:
  `src/main/book-state/book-state.ts` (`FIELDS`, a setter beside `setDirection`),
  `src/main/ipc/book-state-ipc.ts`, `src/shared/ipc.ts` (`BookState`, `BookStateLoadResult`),
  `src/preload/index.ts`, `src/renderer/src/stores/open-book-store.ts`,
  `e2e/helpers/book-state.ts`. Never in parallel with a feature that touches these.
- **The pairing itself:** `src/renderer/src/lib/spreads.ts` `computeSpreads` (today
  `(pageSizes, direction, mode)`) gets the shift as an input; its one caller is
  `features/book-spread/book-view.tsx` (line 184). `spreadIndexForPage` and `spreadModeFor` are
  unchanged. Everything that reads spreads (F-004 navigation, F-024 prefetch, F-037
  `isSamePlace`, F-038 pages left, F-039 "first page of the shown spread", F-040 "lower page of the
  spread") reads the result and needs no change of its own.
- **Control:** one item in F-061's View menu (`features/rail/`, built from the shared menu
  component), under the reading-direction group. Never beside a feature that changes the View
  menu.
- No new dependency, no new CSS token, no new key.

## Scope
In:
- One saved switch per book, `facingShift` (default off)
- With the switch on, pairing starts at page 1: pages 1-2, 3-4, ... instead of the cover alone and
  then 2-3, 4-5
- The View menu item `Shift pages by one`, with a state the reader can see
- The reading position stays the same page when the switch changes (D16)
- Both reading directions; the saved switch is carried by relocate (F-030) and backup/restore
  (F-031), because both copy the whole `books\<key>.json`

Out (goes to `docs/backlog.md`):
- A shift that starts at a chosen page, or more than one shift per book (a book with a plate
  section): one switch for the whole book
- Changing what a wide page does: it is still alone and pairing still starts again after it
  (Decisions 2)
- Inserting a blank page, hiding a page, or reordering pages
- Guessing the shift from the PDF (page labels, `/PageLayout`): the reader decides
- A default for all books in Settings
- A keyboard shortcut (set once per book)

## The rule (D17 with the switch)
`computeSpreads(pageSizes, direction, mode, shift)`:
- `single` mode: unchanged (one page per spread); the switch has no visible effect but stays
  usable and saved.
- `spread` mode, `shift` off: exactly today's result (cover alone, then pairs).
- `spread` mode, `shift` on: **the cover is not special.** Pairing starts at page 1 with the same
  loop D17 uses from page 2 today: a wide page is alone and centered; a page whose partner would be
  wide, or the last page without a partner, is alone on the side it would have had in a pair;
  pairing starts again after a page shown alone.
- Sides: a pair's first page is on the reading-start side (left in `ltr`, right in `rtl`), as
  today. With the shift on, page 1 is therefore on the reading-start side.
- `pages` are the same in both directions, as today.

Examples (portrait pages unless said):
| Book | Shift off (today) | Shift on |
|---|---|---|
| `one-page.pdf` | [1] | [1] |
| `two-pages.pdf` | [1], [2] | [1, 2] |
| `outline.pdf` (8) | [1], [2, 3], [4, 5], [6, 7], [8] | [1, 2], [3, 4], [5, 6], [7, 8] |
| `highlight-text.pdf` (4; page 4 is wide as shown) | [1], [2, 3], [4] | [1, 2], [3], [4] |
| `wide-middle.pdf` (7; page 4 wide) | [1], [2, 3], [4], [5, 6], [7] | [1, 2], [3], [4], [5, 6], [7] |

`wide-middle.pdf` is a **new generated fixture**: 7 pages of 432 × 648 pt with "Page *n*"
headings, except page 4, which is 648 × 432 pt (landscape, no `/Rotate`); no page labels, no
outline. Added to `scripts/generate-fixtures.mjs`, `FIXTURES.md` and `verify-fixtures`.

## Acceptance criteria
- AC-1 (the pairing): Given the table above, when `computeSpreads` runs with `shift` off and on, in
  `ltr` and `rtl`, then `pages` equal the table, in a pair the first page's side is `left` in `ltr`
  and `right` in `rtl`, a wide page's side is `center`, and with `shift` off the result is deeply
  equal to today's for every fixture in the table (unit test; today's F-003 unit tests pass
  unchanged).
- AC-2 (the switch in the app): Given `outline.pdf` open at page 4 in a 1600 × 900 window (spread
  [4, 5] shown), when I open `View` on the rail and choose `Shift pages by one`, then the spread
  [3, 4] is shown, the item shows it is on (the ink frame of F-061 AC-3 and
  `aria-checked="true"`), the menu stays open, `openBookStore`'s current page is still 4 and the
  bar's page numbers name pages 3 and 4. When I choose it again, then [4, 5] is shown and the
  current page is still 4. Given `rtl.pdf` at page 1 with the switch on, then [1, 2] is shown with
  page 1 on the right. Given an 800 × 900 window (single pages, F-003 AC-7) with the switch on,
  then one page per spread is shown as today and the item is still usable and on; widened to
  1600 × 900, the shifted pairs appear. Given a 640 × 480 window with a book open, then the View
  menu with the new item is fully inside the window (F-061 AC-3's rule). With the keyboard: the
  arrow keys reach the item, `Enter` or `Space` switches it, and no page turns while the menu is
  open.
- AC-3 (saved with the book): Given `outline.pdf` with the switch on, when I close the app and
  start it again and open the book, then `books\<key>.json` holds `facingShift: true`, the spread
  with the saved page is paired with the shift, and the toggle is pressed. Given `two-pages.pdf`
  opened next, then its switch is off (the switch belongs to one book). Given a `books\<key>.json`
  with `facingShift: "yes"` written before launch, then the book opens with the switch off, one
  log line names the field, and the file's other fields are used as saved. Given `outline.pdf`
  with the switch on, after F-031's backup and restore into an empty data folder, and after
  F-030's relocate to a copy of the file under another name, then the book opens with the switch
  on.
- AC-4 (main's rules): `book-state:set-facing-shift(bookKey, shift)` rejects a `bookKey` that is not
  a book loaded in this session and a `shift` that is not a boolean, and accepts only the main
  window's page as sender (unit test, the `setDirection` cases). Given a `changed` book (D4
  fingerprint mismatch), then the stored switch is not applied on load (off), and setting it keeps
  the old file aside and saves into a fresh one, as `setDirection` does. Given a read-only file
  (newer `schemaVersion`), then the switch changes for the session, nothing is written, the file is
  byte-identical, and no second toast appears (F-012's toast on open already said so).
- AC-5 (bookmarks follow the new spreads): Given `outline.pdf` with the switch on and [5, 6]
  shown, when I press `B` (F-039), then the bookmark is on page 5 (the first page of the shown
  spread). Given a bookmark made on page 2 with the switch off (spread [2, 3]), when I turn the
  switch on, then the bar's bookmark ribbon (F-059) is on while [1, 2] is shown (any shown page
  counts).
- AC-6 (the bar, the page-number control and Back follow the new spreads): Given `outline.pdf` with
  the switch on and [5, 6] shown, then the bar's chapter line (F-059) reads
  `Part One · 1 page left` (Part One ends at page 7; pages left are counted from the shown
  spread's last page, 6) and its page numbers name pages 5 and 6 by their labels, 2 and 3. Given
  `highlight-text.pdf` (no labels) with the switch on and [1, 2] shown, then
  `Set printed page number…` in go-to-page (F-040, F-059) reads `PDF page 1 is printed page` (the
  lower page of the shown spread). Given `outline.pdf` with the jump history `[2]` (F-037) and the
  switch turned on while [1, 2] is shown, then no `Back to page` button is on the bar (the entry
  is on screen) and the history is still `[2]`: turning the switch is not a jump.
- AC-7 (cross-page highlights and links land right): Given `highlight-text.pdf` with a cross-page
  highlight on S3 (pages 2 and 3; F-029 pair, added through the test hook) and the switch on
  ([1, 2] then [3]), then each half is drawn on its own page in its own spread (one test). Given
  `links.pdf` with the switch on ([1, 2], [3, 4], [5]), when I click page 1's link to page 3, then
  [3, 4] is shown (one test).

## Data and interfaces
- `books\<key>.json`: new field `facingShift: boolean`, default `false`, validator "exactly a
  boolean". A new field with a default: **no `schemaVersion` bump** (CLAUDE.md conventions).
- IPC `book-state:set-facing-shift(bookKey: string, shift: boolean): Promise<{ facingShift:
  boolean; readOnly: boolean }>`; `BookStateLoadResult` gains `facingShift` (`false` for a
  `changed` book). Preload: `setBookFacingShift`.
- Store: `openBookStore.facingShift`, set from `book-state:load` and from the setter's result;
  `book-view.tsx` passes it to `computeSpreads`.
- Log lines name the short book key only (D10).
- **Test hook:** the existing shown-pages reading the e2e suite uses for F-003; nothing new.

## UI
- One item in the View menu (F-061), directly under `Left to right | Right to left`: the words
  `Shift pages by one`, shown as on with the menu's ink frame and `aria-checked` (a checkbox item
  of the shared menu component; no icon of its own, no custom art). The menu stays open after the
  choice, as for zoom, theme and direction. `View` shows only with a book (F-061), so with the
  Library over the book or with no book there is no item.
- The change is instant; no toast, no animation. Light, Sepia and Dark; focus ring.

## Edge cases
- Odd and even page counts: the table (the last page is alone only when it has no partner)
- A book whose page 1 or 2 is wide: page 1 alone, then pairing starts again, as the loop says
- Mixed page sizes (`mixed-sizes.pdf`): pairs [1, 2], [3, 4], [5, 6]; F-003's size rules for a pair
  are unchanged
- A wide page mid-book: pairing starts again after it in both settings, so after a wide page the
  two settings can give the same pairs again (`wide-middle.pdf`: [5, 6] in both). This is D17
  unchanged; the reader who needs the shift after a wide page has no control for it (Out,
  Decisions 2)
- F-044 (turn a page by hand, built after): a turned page can become wide or stop being wide; the
  pairing is this same function run on the new sizes (the wide-page rows of the table above are the
  proof; F-044 adds no pairing rule)
- Scanned and two-up scans (`two-up-scan.pdf`, all wide): every page alone in both settings
- Book loading, Library shown: no toggle
- Very large books (`javabook.pdf`): `computeSpreads` is one pass over the sizes, as today

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`computeSpreads` table, both directions, off equals today) | sizes of `one-page.pdf`, `two-pages.pdf`, `outline.pdf`, `highlight-text.pdf`, `wide-middle.pdf` (new) |
| AC-2 | e2e (menu item on and off, current page kept, RTL side; 800 × 900 then 1600 × 900; the menu inside a 640 × 480 window; keyboard) | `outline.pdf`, `rtl.pdf` |
| AC-3 | e2e (restart, per book, bad stored value, backup/restore, relocate) | `outline.pdf`, `two-pages.pdf` |
| AC-4 | unit (main validation, sender, `changed`, read-only) + e2e (read-only file byte-identical) | `two-pages.pdf` |
| AC-5 | e2e (bookmark page; ribbon after the switch) | `outline.pdf` |
| AC-6 | e2e (pages left, go-to "PDF page", jump history) | `outline.pdf`, `highlight-text.pdf` |
| AC-7 | e2e (one test per fixture: cross-page pair; link jump; plus the wide page in the app) | `highlight-text.pdf`, `links.pdf`, `wide-middle.pdf` (new) |

**Tier guess:** ordinary; small. Touches `src/main` and IPC (full-tier review).

## Specs and files updated at Gate 2
- `ROADMAP.md` D17: done at Gate 1 (learner 2026-12-20); nothing left to change there.
- `docs/features/F-003-book-spread.md`: the spread rule gains the switch; `CLAUDE.md` needs no
  change.
- `docs/features/F-021-direction-per-book.md` / F-012: `facingShift` in the list of fields of
  `books\<key>.json`.
- `test-fixtures/FIXTURES.md`: `wide-middle.pdf`.

## Decisions (Gate 1, 2026-12-20)
Decided by the product-owner agent (`docs/reviews/po-decisions-v0.10.md`), except 1.
1. D17 gains the line "A book with 'Shift pages by one' on (F-042) pairs from page 1: its first
   page is not shown alone as a cover" (learner, 2026-12-20: "okay").
2. After a wide page, pairing starts again the same way in both settings (D17 unchanged). Tracking
   left and right pages through the whole book is a backlog line.
3. The switch is a toolbar toggle beside the reading direction. (Replaced by 6.)
4. No shortcut key.
5. The toggle stays usable in single-page mode.
6. (Product owner, 2026-12-26, Margin revision) The switch is the View menu item
   `Shift pages by one` under the direction group: Margin has no toolbar, and the Margin plan
   places it there. It is set once per book, so one more menu line costs the reader nothing.
