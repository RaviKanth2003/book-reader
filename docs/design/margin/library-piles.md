# Margin Library: Piles (learner's choice, 2026-12-25)

The learner asked for "more designs ... I really like how we are representing it has a real life
library shelf", saw four, and chose: "piles looks awesome. UI agent can refine it or if it wants to make
any improvements it can do it".

**The look:** books lie flat in piles on shelf boards, so every title reads without tilting the head. The
book being read lies open at its page.

Drawings, in `docs/design/pitches/2026-12-25-library-looks/piles-final/`: `Piles`, `PilesDark`,
`PilesSepia`, `PilesDrag`, `PilesFew`, `PilesNarrow` (860 px). The first `Piles` one folder up is older.

**Replaces:** all of `library-2.md`; `screens.md` part 2's rows and spine; the look of the spine in F-060
(upright, band, 150 px); the layout in F-069; the drag's look and the drop plank in F-057. The record
(`screens.md` part 3), the rail and the words in the specs stay.

**Not in this version:** reading status and ordering by hand. Nothing here leaves room for them.

## 1. Grid

- Side padding 40 px from 900 px window width, 20 px below it. Header, 20 px, then the rows, 44 px apart (30 px until batch-20: room for a lifted pile and its drag frame).
- Everything stands on one grid of columns, one pile a column. Column gap 24 px, column at least 236 px:
  `columns = max(1, floor((W + 24) / (236 + 24)))`, `column = (W - 24 * (columns - 1)) / columns`, where
  `W` is the width inside the padding. Gives 4 at 1280, 3 at 860, 2 at 640, 6 at 1920.
- With the record (360 px) open, `W` is the room left beside it: 3 columns at 1280.
- A pile starts 8 px inside its column and is `column - 16` wide (252 px at 1280).
- **Shelves flow like words:** each takes as many columns as it has piles; one that doesn't fit starts the
  next row. The last shelf of a row runs on to the right edge, so no row ends in the air.
- All boards of a row are at one height; the tallest pile sets it.
- **A shelf with more piles than columns** takes whole boards. After two boards: `Show all 112`
  (F-062's rule, "lines" are now boards; the selected book stays among those shown). The first board
  has the name; each later one says `Classics, continued`; the button stands at the last one's name.

## 2. Which book lies where

- **Order:** top to bottom in a pile, then the next pile to the right. A shelf of mine and a folder use
  the scan's order (file name, F-011). `Recent`: newest on top, missing ones last, so at the bottom.
- **Pile height:** up to 8 books lie in one pile. More are divided into piles of 5 to 8: from the books
  at places 6 to 9 of what is left, the one with the lowest hash of its **file name** starts the next
  pile; repeat until 8 or fewer are left.
- **Why not simply 8 each:** then one new book pushes a book out of every pile after it. This way piles
  find their old borders again. Tried with 3,000 random shelves: adding one book to 112 changes 2.2
  piles on average (8.5 with full piles); at 300 books 2.3 (19.3). In one case in a hundred it is
  9 or more.
- The division does not depend on the window: resizing moves whole piles, never books between piles.
- Pure function `piles(books)` with unit tests; use the mixed hash (FNV-1a, then its bits mixed), because
  plain FNV-1a differs little between similar names.

## 3. A lying book

| Part | Value |
|---|---|
| Thickness | Never opened (page count unknown): 32, 34 or 36 px by title hash. Opened: `32 + pageCount / 100`, at most 44 |
| Length | Pile width less 0, 10 or 20 px, by title hash |
| Indent | Centred, moved -4, 0 or +4 px by title hash, kept inside the pile |
| Corners | 2 px; a 1 px darker line at the foot separates books; no gap between them |
| Title | 14/600 on an 18 px line, one line, ellipsis; 20 px from the left edge, 18 px free at the right |
| Stamps | A double line 8 px from the left edge; in 3 of 4 bindings also at the right |
| Binding | By title hash: plain, title on a paper label, two stamps (twice) |
| Cloth | F-060's texture A, unchanged |
| Progress | A 4 px line along the foot, full length: white on black 65%, filled from the left by page / page count. Only between page 1 and the last spread; none for a finished or never opened book |

Length, indent, thickness and binding come from the title, never from the place in the pile: a book looks
the same on every shelf and every day. This is the calmer amount: ends differ by at most 14 px, against
33 in the first drawing.

**Cloth colours:** F-060's five with white titles, and three new ones: `#2B3034` (white title, 13.3:1),
`#DDDCD4` (title `#14171A`, 13.1:1), `#B7C4C9` (`#14171A`, 10.1:1). In Dark the two light ones are
dimmer: `#A9A8A1` (7.5:1) and `#97A3A8` (7.0:1). On light cloth the texture is weaker: 9, 6, 6 and 4%
in place of 24, 17, 13 and 8. Eight colours change the colour of today's books once.

| Token | Light | Sepia | Dark |
|---|---|---|---|
| Desk, ink, muted, control border | the Margin tokens | the Margin tokens | the Margin tokens (ink `#D9D9D9`, not `#F2F2F2`) |
| Shelf line 2 px | ink | ink | ink |
| Plank 9 px under it | `#A9ADA6` | `#B3A584` | `#262626` |
| Paper label on a book, its text | `#F5F5F1`, `#14171A` | `#F3EAD3`, `#2B2416` | `#D9D9D9`, `#14171A` |
| Edge of each book | none | none | 1 px `#5E5E5E` |

## 4. Shelf name

Under the board, 36 px high: name 15/600, then the count 13 px muted. A folder adds ` · <path>` when its
shelf is two columns or wider; on one column the path shows on hover and focus of the name.
`Rename shelf` and `Delete shelf`, or a folder's `Remove folder`, are 36 px icon buttons after the count,
shown on hover and focus of the shelf (drawn on Sea stories) and always reachable with `Tab`.

## 5. Reading now

One board, the full width: the open book, the text, and from 4 columns the other books being read as a
pile in the last column (at most 4, newest on top). With fewer columns those lie on `Recent`. The count
still names all being read. Nothing being read: the section is not drawn and the shelves start the screen.

- **Open book:** 2 pages of 176 x 248 px, 1 px fold, 6 px of the book's own cloth around them; foot on the
  shelf line. Two columns or fewer: pages 120 x 169 px. At the outer edges thin lines, 2 px each, show
  the pages lying at each side: left `1 + round(4 * read)`, right `1 + round(4 * (1 - read))`; mirrored
  in a right-to-left book.
- No ribbon: in this app a ribbon means "bookmarked".
- **Text**, 28 px to its right, up to 24 px before the last column: title 32/600 on at most two lines,
  chapter (muted), `Page 212 of 635` (Mono 14), a 6 px line the whole width, `Continue reading` (44 px,
  the one filled button).
- One click on the open book selects it (record), a double-click opens it, as every book.

### The two pages: the cheapest build that looks right

1. **Where:** the cover queue's own load of the current book, which F-069 already does for the chapter
   line. From that one document: chapter, then the two pages, then destroy it. Still one document at a
   time; no new load. F-069's covers in Reading now are no longer needed, so this replaces work.
2. **Which pages:** page 1 alone; else an even page with the next one, an odd page with the one before;
   with F-042's shift, when built, the other way round. If either page is wide, or the partner doesn't
   exist, only the saved page. Page sizes of the whole book are **not** read, so in a book with wide pages
   the neighbour may differ from the reader's own spread. Accepted.
3. **Size:** each page fitted into 352 x 496 px (twice the drawn size), centred on its paper.
4. **Kept** in memory for the session, for one book, by path and page. Nothing on disk: the picture
   changes at every reading. A new page or book replaces it.
5. **Theme:** the reader's own `--page-filter`, so Sepia is tinted and Dark is black with light text.
   Changing the theme makes no new picture.
6. **Direction:** the scan's answer needs one more optional field, `direction`, from the book file it
   already reads for `page`. Right-to-left: the first page lies at the right.

| State | Shown |
|---|---|
| Not ready, or slow | The open book at full size with two empty sheets; no shimmer, no spinner. The text and `Continue reading` work at once. Pictures appear in place; nothing moves |
| Longer than 15 s | The render is cancelled and the sheets stay empty for this session, so titles behind it in the queue go on |
| Can't be drawn, though the file opens | The sheets with the book's title, 16/600, centred on the page at the reading side |
| Only one page to show (page 1, a wide page, no partner) | The page on its own side, the other side plain cloth like the inside of a cover. A wide page across both sides, fitted |
| A book of one or two pages | Never here: it counts as finished once opened (F-069) and lies on `Recent` |
| File missing or unreadable | Never here; it lies on `Recent` or its folder's shelf |

The picture is hidden from screen readers; the button is `Moby-Dick, page 212 of 635`.

## 6. States of a book

| State | Look |
|---|---|
| Hover | 1 px ink line around the book, nothing moves; the full title and file name in F-060's tip, under the book |
| Focus | Stitched ring (dashed 2 px, 2 px outside), above its neighbours |
| Selected | 2 px ink ring outside, above its neighbours; the record opens (360 px, right). Under 900 px the record covers the screen |
| Selected and focus | Both, as elsewhere in Margin |
| Missing | A sheet in the paper colour, 1 px dashed ink edge, 34 px high, no cloth; title, warning icon 16 px, `Missing`. At the bottom of `Recent`, so it never reads as the newest. Actions in the record |
| Unreadable | The same sheet with the danger icon and the reason word (`Damaged`), in its own place in the order |
| Cover in the record still loading | F-062's shimmer; the pile doesn't change |

In Dark the sheet is black with a light dashed edge, not white as F-060 built it: a white slab would be
the brightest thing on a black screen.

When the record opens the columns get fewer and whole piles may move. The page then scrolls so that the
selected book keeps its height in the window. A double-click opens the first click's book (F-062).

**Shelf states:** empty shelf of mine: 96 px of room and `Drag a book here.` on the board. Folder with
everything sorted: `Every book here is on a shelf.` Folder without PDFs or unreachable, and the empty
Library: F-060's words, on a board. Waiting for the first scan: one board with 3 grey sheets, 34 px, in
each column.

## 7. Dragging (F-057, `PilesDrag`)

- The book stays in its pile at 40%. A copy, same size and colours, hangs 8 px right of and below the pointer.
- **Target:** a 2 px dashed ink frame, 6 px outside the shelf's piles, board and name. Inside, the books
  above the new book's place lift by 34 px and a dashed book-sized gap opens exactly where it will lie, so
  the drop shows the truth: shelves are in A to Z order, not "last dropped on top". Only that pile moves,
  upward into the free room above it; no board, name or other shelf moves. No animation.
- On an empty shelf the dashed place lies on the board and the sentence goes. On a shelf that has the book
  already: the frame, no gap. If the gap falls among books hidden by `Show all`: the frame, no gap.
- **New shelf:** the header's four buttons become one dashed place, 44 px high and as wide as they were:
  `Drop here for a new shelf`. The header stays in view while scrolling, so it is always in reach and
  nothing below shifts when a drag starts. With 30 shelves the buttons stay.
- `Escape` or a drop elsewhere puts everything back. After a drop the piles are divided again (part 2);
  the dropped book has the focus and is scrolled into view.

## 8. Keyboard

- `Tab`: header, `Continue reading`, the open book, the pile beside it, then for each shelf its books
  (**one stop**) and its name's buttons. The stop is the book last focused there, else the first one. With
  100 books in a folder a `Tab` stop each would be unusable.
- In a shelf: `Up` and `Down` along the pile, going on into the pile before or after; `Left` and `Right` to
  the next pile at about the same height from the board; `Home` and `End` first and last book shown. At the
  ends nothing happens.
- `Enter` selects, `Enter` again opens. With the record open, `Tab` goes from the book to the record, then
  to the next stop after the book.
- The arrows turn no page while the Library is shown (as today). Add them to F-004's input map.

## 9. Titles from right to left, Chinese, Japanese

Each title takes its own direction (`dir="auto"`) and starts at its own side: a Hebrew title starts 18 px
from the right edge, its ellipsis at the left. Stamps and progress stay as they are. Chinese and Japanese
titles lie as a normal line, so F-060's gap about upright letters is gone.

## 10. Measure these (1280 x 800, Light, unless said)

1. The lowest book of every pile, and the open book: foot within 1 px of the top of the shelf line.
2. Books in a pile touch: 0 to 1 px between them, no overlap.
3. All boards of a row at the same height, within 1 px; the last board ends within 1 px of the right edge.
4. Four columns at 1280, three at 860, two at 640; the first pile starts 8 to 22 px from the board's edge.
5. No pile higher than 8 books; no book thinner than 32 or thicker than 44 px; ends in a pile differ by at
   most 14 px.
6. Each book's length, indent, thickness and colour are the same after a restart, after `Rescan`, and on
   every shelf it lies on.
7. Unit: `piles` keeps order, loses nothing, gives 5 to 8 for each pile but the last; adding one book to a
   fixed list of 112 names changes at most 3 piles.
8. Resize 1280 to 860: the same books share a pile.
9. The open book's outer size is the same before, during and after its pictures; nothing else moves.
10. During a drag: only books of the target pile move, by 34 px; the source keeps its place; boards within 0 px.
11. Text at least 4.5:1 on all eight cloths and the labels, in Light, Sepia and Dark (unit, token table).
12. `Tab` stops on one book in each shelf, not on every book.
13. Save pictures beside `Piles`, `PilesDrag` and `PilesNarrow`; list every difference at Gate 2.

## 11. Margin rules that change (`ui-design/margin.md`)

- Rule 3, "dashes on a control mean nothing else" but focus: dashed also means a place that is empty or
  waiting (missing book, drop place). F-057 and F-060 already did this; write it down.
- Rule 1 keeps its words, with eight cloths in place of five. All other rules stay.
- "Spine" in the older texts now means the lying book. The Notebook's colour block uses the same cloth, so it
  needs an edge (1 px, control border) for the two light ones.
