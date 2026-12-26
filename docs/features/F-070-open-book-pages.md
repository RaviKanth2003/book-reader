---
id: F-070
title: The open book shows its pages
release: v0.12
status: done (review)
depends_on: [F-021, F-027, F-038, F-060, F-069]
---

Written 2026-12-25 by the product-owner agent: the second half of the Piles look
(`docs/design/margin/library-piles.md`, part 5, "The two pages"). Gate 1: `ready` the same day, no
spec-review round. Built in Team C right after F-069.

## User story
As a reader, I want the book lying open in my Library to show the two pages I stopped at, and its
chapter beside it, so that I recognise at a glance where I am before I press `Continue reading`.

Learner, 2026-12-25: "piles looks awesome" (the drawing `Piles`, with the book open at its page).
In the Margin look only.

## Build order and shared files
- **Team C, right after F-069, before F-057.** Never beside F-069 or F-057.
- Files (the planner confirms): `features/library/reading-now.tsx`, `cover-queue.ts` and
  `features/library/index.ts` (one more kind of item), `pdf/` (render two pages, read the
  outline: both exist for covers and Contents), a new pure `lib/open-pages.ts`,
  `src/main/book-state/book-state.ts` and `src/main/library/` (**main changes here**: the scan
  carries one more optional field), `src/shared/ipc.ts`.
- Sources: `library-piles.md` part 5; drawings `Piles`, `PilesDark`, `PilesSepia`.

## Scope
In:
- The two pages of the current book, drawn on the open book's sheets
- Its chapter under the title
- The book's reading direction for the open book (pages and the thin page-edge lines)
- Slow, failed and one-page states
Out:
- Pictures for any other book; covers on a shelf
- Keeping a picture on disk; page sizes of the whole book (so a wide-page book may show another
  neighbour than the reader's own spread: accepted in the notes)
- Any change to F-069's layout, to the record or to the reader

## Acceptance criteria
- AC-1 (the pages appear in place): Given `outline.pdf` left on page 4, when the Library shows in
  Margin, then the open book first shows F-069's sheets and, when ready, pictures of pages 4 and 5
  on them, each fitted into its sheet and centred. The open book's outer box is the same before
  and after (0 px), and no other element moves. `Continue reading` and the text work before the
  pictures are there. The picture is hidden from screen readers; the open book's button is named
  `<title>, page 4 of 8`.
- AC-2 (which pages): unit tests of `openPages(page, pageCount, sizes, shift)`: page 1 alone; an
  even page with the next one; an odd page with the one before; with a shift (F-042, not built yet: the argument is there and is `false` today), the other
  way round; a wide page (wider than high) alone, across both sheets; no partner (the last page
  of an even count, such as 8 of 8; with a shift the last page of an odd count, such as 7 of 7, and
  page 2, whose partner would be page 1) alone. A page alone lies on its own side and the other side is plain cloth.
- AC-3 (direction): Given `rtl.pdf` left on page 4 with its direction saved as right to left, then
  the first of the two pages lies at the right and the thin page-edge lines are mirrored (left `1
  + round(4 × (1 − read))`, right `1 + round(4 × read)`; left to right the other way round).
  The scan's answer carries `direction` for a book with a saved one. Unit (main): it comes from
  the same read of the book file as `page` (F-060's `positions`), read-only: no load, no write,
  no rename, and a book without a saved direction has no field.
- AC-4 (chapter): Given `outline.pdf` on page 4, then `Part One` (F-038's chapter rule for the
  saved page) stands under the title, muted. A book without chapters, a page before the first
  chapter, or a failed read: no line, and the lines below do not jump when it arrives (its room
  is kept).
- AC-5 (theme): Given Sepia or Dark, then the pictures use the reader's own page filter, so they
  look as the pages do in the reader; changing the theme makes no new picture (the render count
  in the test hook stays the same).
- AC-6 (slow, failed, cheap): Given a render that takes longer than 15 s (the test holds it), then
  it is cancelled, the sheets stay as F-069 drew them for this session, and titles waiting in the
  queue are read. Given a page that can't be drawn, the same sheets, no error message. The load
  is one item of the cover queue: one document at a time, the chapter and both pages from that
  one load, the document destroyed after it. The pictures are kept in memory for one book, by
  path and page; a new page or book replaces them; nothing is written to disk, and no log line
  holds page text, the chapter or the title (D10).

## Data and interfaces
- **Main (read-only, no saved data changes):** `LibraryBook` and `RecentBook` gain an optional
  `direction: 'ltr' | 'rtl'`, read by F-060's `positions` pass from the field F-021 saves in
  `books\<key>.json`. No new IPC channel, no `schemaVersion` change; the allow-list and the log
  line are unchanged.
- **Renderer:** the cover queue gains an item kind for the current book: read the file
  (`library:read`, as for a cover), load it through `pdf/`, read the outline (`chapterList` and
  `chapterAt` from F-038), render the two pages at twice the drawn size (352 x 496 px a page),
  destroy the document. Order in the queue: the selected book's cover (F-062), then this, then
  titles.
- `lib/open-pages.ts`, pure: `openPages(...)` (AC-2), `edgeLines(read, direction)` (AC-3).
- Test hook: `openBookPages()` → `{ pages, direction, chapter, renders, state }`.

## UI
`library-piles.md` part 5 and its state table; nothing else changes.

## Edge cases
- The current book changes while its pictures are being made: the render is cancelled, the new
  book's starts.
- The current book is the one open under the Library: its pictures are made the same way (from
  the file, not from the reader's canvases).
- A scanned book: the page pictures are the scans, filtered as in the reader.
- A password-protected or damaged file is never the current book (F-069's rule).
- Reduced motion: the pictures appear without a fade, always.

## Test plan
One e2e test per AC in `e2e/margin-open-book.spec.ts`, plus the unit tables. The main change is
read-only and has its own unit test (AC-3). F-069's test of the title on the sheet changes for a
book whose pages can be drawn: the tester moves that step and names it.

| AC | Test type (unit / e2e / manual) | Fixture from test-fixtures/FIXTURES.md |
|---|---|---|
| AC-1 | e2e (sheets, then pictures; boxes before and after; the button's name) | `outline.pdf` |
| AC-2 | unit (`openPages` table) | none |
| AC-3 | unit (main: `direction` from the same read, nothing written) + e2e (right to left) | `rtl.pdf` |
| AC-4 | e2e (chapter line; none for a book without chapters) | `outline.pdf`, `DeepWork.pdf` or `two-pages` copies |
| AC-5 | e2e (Sepia and Dark filter; no new render) | `outline.pdf` |
| AC-6 | unit (queue: one document, order, cancel after 15 s with a fake clock) + e2e (held render; log search) | `outline.pdf` |

Regression case: AC-1's test. At Gate 2 the ui-designer holds a picture of the open book beside
`Piles`, `PilesSepia` and `PilesDark`.

## Specs updated at Gate 2
F-060 (the scan's third field), F-021 (a second, read-only reader of `direction`), F-038 (a third
user of the chapter rule), F-069 (the sheets' title is the fallback).

## As built in F-069 (2026-12-25)
- The open book is `features/library/reading-now.tsx`. Its two sheets exist already; the title
  lies on the saved page's side (even page left, odd right), which is the side AC-2's rule gives
  that page, so the pictures replace the sheets without a move.
- `readingNow(recent, columns, unreadable)` and `isBeingRead` are in `lib/piles.ts`; the current
  book is `readingNow(...).current`.
- The thin page-edge lines are drawn left to right today; AC-3 mirrors them.
- A book open in this session may show the last scan's page in Reading now (accepted gap of
  F-069): the pictures use the same page as the text, so the two never disagree.

## Decisions (Gate 1, 2026-12-25)
1. The page pictures, the chapter and the direction are one feature because they share one
   document load; apart from F-069 because they are the only part that loads a document and
   touches main.
2. The 15 s limit, memory only, and "no page sizes of the whole book" are the ui-designer's
   cheapest build that looks right; accepted as written.
3. The pictures use the page filter in CSS, so a theme change costs nothing.

## As built (Gate 2, product owner, 2026-12-26)
- **While the pictures are not ready, and for good when slow or failed, the sheets carry the
  title** (F-069's sheets), not `library-piles.md`'s "two empty sheets": the ACs win.
- **A right-to-left book's sheet title lies at the right for an even page**, before the pictures
  too, so nothing moves when they arrive.
- **With a shift, page 2 is alone** ("page 1 alone" kept). F-042 decides for good; nothing passes
  `true` today.
- **The book record took the `DetailLibrary` layout in this feature** (the backlog line "→ with
  F-070"; looks only, F-062's buttons and words unchanged). It is an exception to "Out: any change
  to the record", made by that line. It has no test and no picture of its own yet: a QA line.
- Known fault, not blocking: after a rescan, waiting for the old queue's cancelled load counts
  against the 15 s (code review finding 1; backlog, fast lane).

## Open questions
None.
