---
id: F-069
title: Library in piles (Reading now, then the shelves)
release: v0.12
status: done (review)
depends_on: [F-011, F-012, F-027, F-058, F-060, F-062]
---

Rewritten 2026-12-25 by the product-owner agent for the **Piles** look; the earlier text (upright
spines of different heights, `library-2.md`) is replaced. Gate 1: `ready` the same day, no
spec-review round (learner: "pushing this version as quickly as possible"). Built in Team C right
after F-062 merges; it does not wait for F-061. The pictures of the open book's two pages and the
chapter line are **F-070**, built right after this.

## User story
As a reader, I want my Library to look like books lying in piles on shelves, with the book I am
reading lying open on top and one button to go on, so that I read every title without tilting my
head and am back in my book with one press.

Learner, 2026-12-25: "I really like how we are representing it has a real life library shelf",
then, of four looks: "piles looks awesome. UI agent can refine it or if it wants to make any
improvements it can do it". In the Margin look only; Classic and Japanese keep the cards.

## Build order and shared files
- **Team C: F-062 → F-069 → F-070 → F-057.** All change the Library's rows and books. Never beside
  one of them. It may run beside F-061 (rail), which owns `library-screen.tsx` and the header;
  shared with it, own lines each: `styles.css` (one block at the end), `e2e/helpers/library.ts`.
- Files (the planner confirms): `features/library/shelves.tsx`, `spine.tsx` (it becomes the lying
  book), a new `reading-now.tsx`, `lib/spine.ts` and a new pure `lib/piles.ts`, the selection and
  `Show all` code of F-062, `styles.css`. **No change in main, the preload, `src/shared/ipc.ts` or
  the cover queue.**
- **Sources, they win over every older text:** `docs/design/margin/library-piles.md` (the
  ui-designer's build notes; parts 1 to 6, 8 and 9 are this feature) and the drawings and pictures
  in `docs/design/pitches/2026-12-25-library-looks/piles-final/`: `Piles`, `PilesDark`,
  `PilesSepia`, `PilesFew`, `PilesNarrow`. Values not repeated here are taken from the notes.
  Drawn but not this feature: the rail and the heading `Library` (F-061), the page pictures and
  the chapter line (F-070), `New shelf`, shelves of my own and `PilesDrag` (F-057).

## Scope
In (Margin look):
- The grid of columns, one pile a column; shelves that flow along a row like words
- Books lying flat in piles of at most 8; how a lying book looks; eight cloth colours
- **Reading now**: the current book lying open (two sheets with its title), its title, page,
  progress and `Continue reading`; the other books being read as a pile beside it
- The `Recent` shelf, the folders' shelves, the shelf name under the board
- States: hover, focus, selected, missing, unreadable, empty, waiting
- Keyboard: one `Tab` stop a shelf, arrow keys inside it
- `Show all <n>` after two boards
Out:
- The two page pictures on the open book, the chapter line, right-to-left open books: F-070
- Shelves of my own and dragging: F-057. Reading status: F-056 (v0.13)
- The record's content and actions: F-062, used as built
- Ordering books or shelves by hand; any saved data; any new setting

## Acceptance criteria
- AC-1 (grid and flow): Given two library folders of 30 and 3 books in Margin, then the rows stand
  on one grid: 4 columns in a 1280 px window, 3 at 860, 2 at 640 (`columns = max(1, floor((W + 24)
  / 260))`, `W` the width inside the 40 px side padding, 20 px below 900 px; unit-tested on widths, also 3 at 1280 with the record open; a 1920 px window gives 7 today and 6
  once F-061's 56 px rail is there: the formula decides, Gate 2 note 1; with the rail and the scrollbar, 3 columns start at 862 px). Each shelf takes as many columns as it has piles; a
  shelf that does not fit starts the next row; the last shelf of a row runs to the right edge
  (within 1 px). All boards of a row are at one height (within 1 px). Under each shelf: a 2 px ink
  line on a 9 px plank, and under that, 36 px high, the name (15/600) and the count (13 px,
  muted); a folder adds ` · <path>` when its shelf is two columns or wider, else the path shows on
  hover and focus of the name. `Remove folder` stands after the count, on hover and focus of the
  shelf, always reachable with `Tab`.
- AC-2 (piles): Unit tests of the pure `piles(books)`: it keeps the order, loses no book, gives at
  most 8 books a pile and 5 to 8 for every pile but the last; the next pile starts at the book
  with the lowest mixed hash of its file name among places 6 to 9 of what is left (the notes' rule,
  part 2); and one fixed case: adding `Book 010a.pdf` to the list `Book 001.pdf` to `Book 112.pdf`
  changes at most 3 piles. That case guards against "simply 8 each", where every pile after the
  new book changes; it is not a limit for every addition (the notes: 2.2 piles on average, 9 or
  more in one case in a hundred, for example `Book 000.pdf` at the front of this list: 8 of 17).
  No book is lost or reordered in any case. In the
  app: books lie top to bottom in a pile, then the next pile to the right, in the scan's order
  (F-011); no pile is higher than 8; after a resize from 1280 to 860 px the same books share a
  pile.
- AC-3 (a lying book): Given AC-1, then the lowest book of every pile has its foot within 1 px of
  the top of the shelf line, the books of a pile touch (0 to 1 px apart, no overlap), no book is
  thinner than 32 or thicker than 44 px, and the ends of the books in a pile differ by at most
  14 px. A book's length, indent, thickness, binding and cloth come from its title alone: the same
  after a restart, after `Rescan`, and on every shelf it lies on (unit: stable; e2e: one book
  compared across a restart and two shelves). The title lies on one line, 14/600, with an
  ellipsis, and each title takes its own direction (`dir="auto"`). A book between page 1 and its
  last spread has the 4 px progress line along its foot, filled to page ÷ page count; a finished
  or never opened one has none. The title is at least 4.5:1 on all eight cloths and on the paper
  label in Light, Sepia and Dark (unit, token table from the notes' part 3).
- AC-4 (Reading now): Given Recent holds, newest first, `outline.pdf` left on page 4 of 8,
  `DeepWork.pdf` on page 95 of 190, `two-pages.pdf` (read to its end) and a book whose file is
  gone, when the Library shows at 1280 x 800, then `Reading now` · `2 books` is the first board,
  the full width. On it, `outline.pdf` lies open: two sheets of 176 x 248 px with 6 px of the
  book's cloth around them and its foot on the shelf line; the sheet at the reading side (the side of the saved page: an even page left, an odd page right;
  Gate 2 note 3) carries the book's title, 16/600, centred (until F-070 puts the pages there). Beside it: the title
  (32/600, at most two lines), `Page 4 of 8` (Mono), a 6 px progress line, and the one filled
  44 px button `Continue reading`, which has the focus when the Library shows and opens the book
  at its saved page on a click or `Enter`. `DeepWork.pdf` lies in the last column as a pile (at
  most 4 books, newest on top). A book is "being read" when it is in Recent, its file is found and
  readable, and `page < pageCount − 1` (unit-tested rule). With 3 columns or fewer there is no
  pile beside the open book and those books lie on `Recent`; at 2 columns or fewer the sheets are
  120 x 169 px. With nothing being read the section is not drawn, the shelves start the screen and
  the first book has the focus.
- AC-5 (Recent and the states): Given AC-4, then a shelf `Recent` · `2 books, 1 can't be found`
  follows Reading now: every Recent book that Reading now does not show, newest on top, missing
  ones at the bottom; not drawn when there is none. A missing book is a sheet in the paper colour
  with a 1 px dashed ink edge, 34 px high, its title, a warning icon and `Missing`; an unreadable
  one the same with the danger icon and its reason word, in its own place in the order. In Dark
  the sheet is black with a light dashed edge. Nothing stands on or under a book: its actions are
  in the record (F-062). A folder without PDFs or one that can't be reached shows F-060's words
  on a board; the empty Library is F-060's, on a board; before the first scan's answer one board
  shows 3 grey sheets of 34 px in each column.
- AC-6 (select, open, keyboard): Given AC-1, when I click a lying book or the open book once, then
  it has a 2 px ink ring above its neighbours and F-062's record opens; the columns get fewer,
  whole piles may move, and the page scrolls so that the selected book is at the same height in
  the window as before (within 2 px). A double-click, or `Enter` twice, opens the book (F-062's
  rules, unchanged). Hover draws a 1 px ink line around the book and shows the full title and file
  name in a tip under it; nothing moves. `Tab` stops at: the header, `Continue reading`, the open
  book, the pile beside it, then for each shelf **one** book (the one last focused there, else the
  first) and its name's buttons. Inside a shelf `Up` and `Down` go along the pile and on into the
  pile before or after; `Left` and `Right` go to the next pile at about the same height above the
  board; `Home` and `End` go to the first and last book shown; at the ends nothing happens. No
  arrow key turns a page or scrolls the book behind the Library.
  (Changed by F-067, 2026-12-26: the first `Ctrl+L` after a book opens: when `Continue` appears
  and the focus is still where the Library put it, the focus goes to `Continue`.)
- AC-7 (`Show all`): Given a folder of 112 books at 1280 px, then its shelf takes two boards, the
  second named `Classics, continued`, and beside that name stands the button `Show all 112`; a
  click shows every board and the button reads `Show fewer`; focus stays on the button. A shelf
  that fits on two boards has no button. With the record open the selected book is always among
  those shown (F-062's rule; its "lines" are boards now).
- AC-8 (it looks like the drawings): the e2e run saves three pictures of the app,
  `test-results/margin-piles.png` (1280 x 800, Light, the fixture Library of AC-1 and AC-4),
  `margin-piles-narrow.png` (860 px) and `margin-piles-dark.png`. At Gate 2 the ui-designer agent
  holds them beside `Piles`, `PilesNarrow` and `PilesDark` and lists every difference; the product
  owner decides each (fix, backlog or accepted). The measurements of AC-1 and AC-3 are the part a
  test can check; the pictures are the part only eyes can.

## Data and interfaces
- **No saved data is read in a new way or written, no IPC, no main change, no new dependency.**
  Everything comes from the scan as F-060 left it (`recent`, `page`, `pageCount`) and F-027's
  titles.
- `lib/piles.ts`, pure and unit-tested: `gridColumns(width)`, `piles(books)` (mixed FNV-1a of the
  file name, the notes' part 2), `flowShelves(shelves, columns)` (rows, boards, `continued`),
  `readingNow(recent, columns, unreadable)` → `{ current, pile, rest, count }` (the third argument,
  the paths known to be unreadable, was added in the build: Gate 2 note 4), `isBeingRead`,
  `moveInShelf` (the arrow keys).
- `lib/spine.ts`: `spineColour` picks from eight cloths; new `bookLook(title, pageCount?)` →
  thickness, length step, indent, binding. F-060's `spineWidth`, `bandHeight` and `titleLines`
  are no longer used in Margin.
- The open book is drawn without any document load; F-070 adds the load, the pictures, the
  chapter and the direction.
- F-062's store (`selected`, `tab`, `showNotebook`), record and cover request are used as built.
- Test hook: `libraryShelves()` → for each shelf its name, boards and piles (file stems in order).

## UI
`library-piles.md` parts 1 to 6, 8 and 9, and the drawings. In short: desk colour behind; ink
shelf line on a plank; cloth books with a double stamp line, some with a paper label; no shadow,
no animation; the stitched focus ring; Dark books have a 1 px `#5E5E5E` edge and ink `#D9D9D9`.
States: waiting, empty Library, empty or unreachable folder, nothing being read, one book being
read, missing, unreadable, hover, focus, selected, selected with focus: as in the ACs and the
notes' part 6.

## Edge cases
- A book of one or two pages counts as finished once opened: it lies on `Recent`, never open.
- The current book is the one open under the Library: `Continue reading` returns to it. (If the
  book under the Library is on its last spread it is finished and lies on `Recent`; another book
  lies open then, and `Back to book` is the way back. Gate 2 note 2.)
- A book being read also lies on its folder's shelf.
- Eight cloths in place of five: every book's colour may change once, at the update.
- A title that is Hebrew, Chinese or Japanese lies as a normal line; a Hebrew one starts at the
  right (F-060's accepted gap about upright letters falls away).
- A long title beside the open book: two lines and an ellipsis; the full title on hover.
- A pile's order does not depend on the window: a resize moves whole piles only.
- Thousands of books: `Show all` keeps the first view to two boards a shelf.
- Read-only storage, the 5,000-book message, `Rescan`: unchanged.

## Test plan
Lighter rule: one e2e test per AC in one new spec file (`e2e/margin-piles.spec.ts`), plus the unit
tables; rare cases go to the plan's "Accepted gaps". Nothing is saved, so nothing here needs the
strict rule. **F-060's and F-062's Margin tests change where this feature changes the rule** (the
label column, upright spines, width and band, `Recent` as the first row, the first focus, `Tab`
through every spine, `Show all` counting lines): the tester moves or rewrites those steps, keeps
every check of saved data, weakens nothing for Classic or Japanese, and names each in the report.
The builder edits no test.

| AC | Test type (unit / e2e / manual) | Fixture from test-fixtures/FIXTURES.md |
|---|---|---|
| AC-1 | unit (`gridColumns`, `flowShelves`) + e2e (columns at three widths, flow, boards, names) | two temp folders of copies of `one-page.pdf`, plus `outline.pdf`, `long-title.pdf` |
| AC-2 | unit (`piles`: the table and the 112 names) + e2e (pile height; resize keeps piles) | as AC-1 |
| AC-3 | unit (`bookLook`, `spineColour`, contrast table) + e2e (feet, touching, sizes, same after a restart) | as AC-1, `rtl.pdf` |
| AC-4 | unit (`readingNow`) + e2e (open book, text, focus, `Enter` opens at the page; 860 px; nothing being read) | `outline.pdf`, `DeepWork.pdf`, `two-pages.pdf` (two copies) |
| AC-5 | e2e (Recent's members and order; missing and damaged sheets; blanks) | as AC-4, `corrupt.pdf` |
| AC-6 | e2e (click, ring, scroll kept, double-click; one `Tab` stop a shelf; arrows, `Home`, `End`) | as AC-1 |
| AC-7 | e2e (two boards, `continued`, `Show all`, `Show fewer`) | 112 copies of `one-page.pdf` |
| AC-8 | e2e (saves the three pictures) + manual (ui-designer at Gate 2) | as AC-1 and AC-4 |

Light only in e2e, except AC-8's Dark picture. Regression case: AC-4's `Continue reading` test.
Click-through line (added at Gate 2): "Hold the app's Library in Margin beside the picture
`piles-final/Piles.png` (and Dark beside `PilesDark.png`): books lie in piles on the boards, the
book you read lies open, names are under the shelves."

## Gate 2 (2026-12-25)
Product acceptance **Accept**, product-owner agent (`docs/reviews/po-decisions-margin.md`, "F-069
Gate 2"). Results on the final app code (builder and verifier): unit 1,469 of 1,469, typecheck,
lint, pins, check-ac 8 of 8, regression 94 of 94, `margin-piles` and `margin-library` 14 of 14
each after four test faults were fixed by the tester. Pictures of the app were held beside the
drawings in Light and Dark by the main session: matching, except what F-061 (rail, header) and
F-070 (pages, chapter) bring.
1. Columns: the formula decides. "6 at 1920" holds with the rail; 7 without it.
2. `Continue reading` goes to the book that lies open; a book on its last spread is not that book.
3. "Reading side" is the saved page's side: even left, odd right (page 1 right).
4. `readingNow` takes the unreadable paths as a third argument.
- The review's note (focus on the heading after `Remove from recent` on the open book) is a
  backlog fix, fast lane.
- The plan's gaps are in `docs/accepted-gaps.md`, two of them as backlog lines `→ QA team`.

## Specs updated at Gate 2 (done 2026-12-25)
Not touched before then (F-062 is merging as built):
- F-060: the upright spine, its width and band, the label column and AC-1 to AC-5's looks are
  replaced by the lying book; its words and its scan fields stay.
- F-062: the ring is on a lying book; `Show all` counts boards; the page scrolls to keep the
  selected book's height; under 900 px unchanged.
- F-004 "Input map": new rows for the Library in Margin: `Tab` stops once a shelf; `Up`, `Down`,
  `Left`, `Right`, `Home`, `End` move between books; they turn no page while the Library shows.
- F-011, F-012 (where Recent is), F-027; `docs/design/margin/library-2.md` and `screens.md` part
  2 are marked as replaced.

## Decisions (Gate 1, 2026-12-25)
Decided by the product-owner agent.
1. **Split in two.** The notes call the whole look L. F-069 is everything that needs no document
   load: grid, piles, lying books, Reading now, states, keyboard. F-070 is the two page pictures,
   the chapter line and the direction field. F-069 alone must not look unfinished, so the open
   book's reading-side sheet carries the book's title: the look the notes give a book whose pages
   can't be drawn.
2. **Being read = recent, found, readable, not on the last spread** (no reading status before
   F-056). The open book and at most 4 more in a pile from 4 columns; the rest lie on `Recent`,
   so every recent book has one place above the folders and its record.
3. **`Continue reading` opens at once and has the first focus.** A click on any book, the open one
   too, selects it (F-062); a double-click opens.
4. **One `Tab` stop a shelf**, arrow keys inside (ui-designer): a stop a book would be unusable
   with 100 books.
5. **From the notes' part 10:** points 1 to 9, 11 and 12 are in AC-1 to AC-6; point 10 (the drag)
   is F-057's; point 13 (the pictures) is AC-8, judged by the ui-designer at Gate 2.
6. Checked against `main`: `shelves.tsx` and `spine.tsx` as F-060 built them, and F-062's plan
   (`selected`, `spinesInLines`, the record). F-062's code is read again by the planner once it
   has merged; nothing here depends on a name of its.

## Open questions
None.

## Changed by F-070 (2026-12-26)
The open book's sheets show pictures of the two saved pages when ready, and the chapter stands under
the title; the sheet with the title is what shows before that, and for good when the pictures are slow
or fail. A right-to-left book lies the other way round, its page-edge lines mirrored.

## Changed by F-057 (2026-12-26)
- Shelves of my own stand between `Recent` and the folders' shelves, A to Z, drawn as every shelf; an
  empty one is one column wide with `Drag a book here.` on its board.
- Once I have a shelf of mine, a folder's shelf shows only the books that are on none of them and its
  label reads `2 books not on a shelf · <path>`; with none left: an empty board and `Every book here is
  on a shelf.` With no shelf of mine the folder shelves are as above.
- A lying book, the open book and the pile beside it can be dragged (press and move more than 6 px);
  `Continue reading` can't. A click and a double-click work as before.
- Under a shelf's name stand two icon buttons, `Rename shelf` and `Delete shelf`, shown on hover and
  focus. A long name is cut before the count.
