---
id: F-057
title: Shelves of my own
release: v0.12
status: done (review)
depends_on: [F-011, F-030, F-031, F-060, F-061, F-062, F-069, F-070]
---

Revised 2026-12-25 by the product-owner agent for the Margin Library (was: v0.13, a "Shelf" filter
menu after F-056). Gate 1: `ready` the same day, without a spec-review round (learner: "pushing this
version as quickly as possible"). Revised again the same day for the **Piles** look (`docs/design/margin/library-piles.md`, part 7,
and the drawing `PilesDrag`): books lie in piles, the drop shows a gap where the book will lie, and
`Drop here for a new shelf` is in the header. Where this text says "spine" or "row", read "lying
book" and "shelf" as F-069 builds them. **Checked against the merged code on 2026-12-26** (`main` at
`f6fcfca`: F-060, F-061, F-062, F-069 and F-070 as built); the result is under "Checked against the
merged code" and the spec is corrected where it differed. The data part (names, limits, files, IPC rules) is the
one Gate 1 passed on 2026-12-25 (`docs/reviews/po-decisions-v0.12.md`); only what the reader sees
is new.

## User story
As a reader with many PDFs, I want to make shelves, name them, and drag my books onto them, so
that I sort my Library by theme or genre and find a group of books at a glance.

Learner, 2026-12-25: "Is it possible for me to sort out the shelves. where I can give the name and
drag them and put it there. ofcourse recently open books will be at the top. but they also appear
in the shelf. sort out like where I can it tell it belongs to this theme or genre." Then: "yes add
my own shelves with dragging to this version". In the Margin look only; Classic and Japanese get
no shelves (they leave with F-067 and F-068).

## Build order and shared files
- **Team C, now** (F-062, F-069, F-070 and F-061 are merged). It runs beside Team B's F-063
  (accepted, merging), F-064 and F-065. **F-051 follows it in Team C** (learner, 2026-12-26;
  both change `src/main/library/` and `stores/library-store.ts`).
  Never beside another feature that changes `features/library/`, `src/main/library/` or
  `src/main/book-state/`.
  - Shared with F-063: `styles.css` only (a block of its own at the end).
  - Shared with F-064: `styles.css`. F-064 reads `spineColour` in `lib/spine.ts`: this feature
    does not change that function (its rules go into the new `lib/shelf-rows.ts`).
  - Shared with F-065: `src/shared/ipc.ts` (its one `Settings` field; this one's own block),
    `src/main/saved/app-files.ts` and `saved-fields.ts` (one settings field each), `styles.css`.
    The second to merge takes `main` first.
- **Kept whole** (`docs/orchestration.md`, the split rule; product owner, 2026-12-26): "shelves
  from the record" would be useful alone, but dragging is not, both parts change the same
  Library files, no second team is free, and a second run would push F-051 past its condition.
  The risk is handled inside the one run: **the planner puts the data part first** (rules, main,
  IPC, the scan, with their unit tests), then the record, then the drag.
- **Tier: hard** (it writes saved data and changes `src/main`, IPC, the preload, and what backup,
  restore and relocate carry). The broken-code check covers the data rules only (AC-8, AC-9).
- **No longer after F-056.** Reading status stays in v0.13 and fits itself to this feature: no
  status tabs, no status filter and no card "More" menu here.
- Files (the planner confirms): new `src/main/shelves/` (rules pure), `src/main/saved/app-files.ts`
  and `saved-fields.ts` (one main-only settings field), `src/main/book-state/book-state.ts` (one
  field in `FIELDS`, one setter, `shelfIds` in F-060's position read), `src/main/library/` (scan
  result), `src/shared/ipc.ts` and the preload (own block), `features/library/shelves.tsx`,
  `spine.tsx`, the record (F-062), a new `shelf-name-dialog.tsx` and drag code,
  `stores/library-store.ts`, a new pure `lib/shelf-rows.ts`, `styles.css`. As merged, the
  Library's files are `features/library/shelves.tsx`, `shelf.tsx`, `spine.tsx`,
  `reading-now.tsx`, `book-record.tsx`, `library-view.tsx` (the header), `shelf-keys.ts`,
  `shelf-hook.ts`, `shelf-empty.tsx`.
- Design sources, they win over older text: `docs/design/margin/library-piles.md` (part 7 the
  drag, part 4 the shelf name, part 6 the empty shelf) and the drawing and picture `PilesDrag` in
  `docs/design/pitches/2026-12-25-library-looks/piles-final/`; `screens.md` part 3 (the record's
  `Shelves` block); `buttons.md`.

## Scope
In (Margin look):
- Make a shelf and name it; rename it; delete it, with Undo
- Drag a book onto a shelf; the same from the book's record without dragging
- A book can stand on several shelves; take it off a shelf again
- Own shelves are real rows of spines; Reading now stays on top
- A folder's shelf keeps the books not sorted yet
- Saved so that backup, restore and relocate carry shelves and what is on them
Out (goes to docs/backlog.md):
- Ordering the books on a shelf by hand; ordering the shelves by hand (they stand A to Z)
- Shelves inside shelves; shelves made by themselves (from folders, authors or PDF metadata)
- Dragging several books at once; dragging a folder's shelf; dragging with touch
- Shelves in the Notebook or in the open book; moving or renaming a PDF file (never: files stay
  where they are)
- Reading status and its tabs (F-056); sorting or searching the Library (parked backlog line)

## Acceptance criteria
- AC-1 (make a shelf; where it stands): Given a library folder `Books` with `two-pages.pdf`,
  `highlight-text.pdf` and `outline.pdf` and no shelves, when I press `New shelf` in the header,
  type "Java" and press `Enter`, then a shelf `Java` · `0 books` stands above the folder shelves,
  drawn as they are (shelf line, plank, name under it), empty, with the words `Drag a book here.`
  on it. Shelves of my own stand after Reading now and `Recent` (F-069) and before the folder
  shelves, A to Z by name, ignoring case. After a restart the shelf is there.
- AC-2 (drag a book onto a shelf): Given AC-1, when I press on the `outline.pdf` spine, move the
  pointer more than 6 px and let go over the `Java` shelf (its books, its plank or its label),
  then `outline.pdf` lies on `Java`, the label reads `1 book`, and the folder shelf no longer
  shows it and reads `2 books not on a shelf · <path>`. While I drag: a copy of the book hangs
  8 px right of and below the pointer; the book itself stays in its pile at 40%; the shelf under
  the pointer has a 2 px dashed ink frame, 6 px outside its piles, board and name; and inside it
  the books above the new book's place lift by 34 px and a dashed, book-sized gap opens exactly
  where the book will lie (shelves keep the scan's order: not "last dropped on top"). Only that
  pile moves; no board, name or other shelf moves. On an empty shelf the dashed place lies on the
  board; on a shelf that has the book already, or when the place is among books hidden by `Show
  all`, there is the frame and no gap. After the drop the piles are divided again (F-069's
  `piles`), and the dropped book has the focus and is scrolled into view. `Escape`, or letting go anywhere else, changes nothing. A press and
  release within 6 px is still one click (the record opens, F-062), and a double-click still
  opens the book. The PDF file is not moved, renamed or written.
- AC-3 (several shelves; move, add, take off): Given shelves `Java` and `Reference` and
  `outline.pdf` on `Java`, when I drag it from `Java` onto `Reference`, then it stands on
  `Reference` only (a drag from one of my shelves to another moves it). When I drag it with
  `Ctrl` held, then it stands on both. A drag from Reading now, `Recent` or a folder's shelf adds
  the book and leaves it where it was in Reading now and `Recent`. When I drag a book from one of
  my shelves onto a folder's shelf, then it leaves the shelf it was dragged from; a book on no
  shelf of mine stands on its folder's shelf again. A book on `Java` that I am reading stands in
  Reading now and on `Java`.
- AC-4 (the record, without dragging): Given `outline.pdf` selected (F-062), then its record has a
  block `Shelves`: a chip for each shelf the book is on, and `Add to a shelf`, which opens in
  place a list of all my shelves as checkboxes and, last, `New shelf…`. Ticking and unticking puts
  the book on and takes it off at once and the list stays open; `New shelf…` opens the name box
  and puts the book on the new shelf. Everything in AC-1 to AC-3 except a drag's look can be done
  with `Tab`, `Space` and `Enter` alone. A missing or unreadable book's record has no `Shelves`
  block.
- AC-5 (a new shelf by dropping; scrolling): Given a drag in progress, then the header's four
  buttons become one dashed place, 44 px high and as wide as they were, with the words `Drop here
  for a new shelf`; the header stays in view while the Library scrolls and nothing below shifts
  when the drag starts or ends. Letting go on it opens the name box, and "Save" makes the shelf with that book on it ("Cancel" changes nothing). Given a
  Library taller than the window, when the pointer is within 48 px of the top or bottom of the
  scrolling area during a drag, then the Library scrolls that way until the pointer leaves the
  zone or the end is reached; the wheel also scrolls during a drag.
- AC-6 (rename and delete): Given the shelf `Java` with one book, then beside its label stand two
  quiet icon buttons, `Rename shelf` and `Delete shelf`. Rename opens the name box with the name
  in it; after "Java books" and `Enter` the label and the record show the new name, the book is
  still on it and the shelves are in A to Z order. Delete removes the shelf, its book stands on
  its folder's shelf again, no PDF, book file or highlight is touched, and the message `Deleted
  the shelf "Java books". Your books are untouched.` offers `Undo` for as long as F-011's "folder
  removed" message does; `Undo` brings the shelf back with its books, also when I put that book on
  another shelf in between. When `Undo` would make a 31st shelf or a second shelf of the same
  name, nothing changes and the message says `Couldn't bring back "Java books": you already have
  30 shelves.` or `…: another shelf has that name now.` After the message is gone, or after a
  restart, the shelf stays deleted.
- AC-7 (names and limits): Given the name box, then a name is trimmed, runs of spaces become one,
  control characters and bidirectional override or isolate characters (one case with U+202E) are
  removed, and it is refused inline when empty (`Give the shelf a name.`), over 40 characters
  (`Use at most 40 characters.`) or equal to another shelf's name ignoring case (`You already
  have a shelf with that name.`); `Escape` or "Cancel" closes the box with nothing changed. With
  30 shelves `New shelf` and `New shelf…` are disabled and the header's buttons stay during a
  drag (no drop place), with the hint
  `Book Reader can keep up to 30 shelves.` A name such as `<img src=x onerror=alert(1)>` or Hebrew
  text is shown as plain text and runs nothing.
- AC-8 (carried with the data): Given `outline.pdf` on `Java` and `Reference` and `two-pages.pdf`
  on `Reference`, when I back up, remove the app data and restore (F-031's e2e steps), then both
  shelves and their books are back. Given `outline.pdf` (opened once) is moved and relocated
  (F-030's e2e steps), then the book at the new path is on the same shelves. Given a library
  folder is removed and added again, its books are on their shelves again. Given `settings.json`
  holds, written by the test, two valid shelves and one item with a number as its name, then the
  two valid shelves are shown, the bad item is not, and it is still in the file after another
  shelf is made.
- AC-9 (rules in main): `shelves:create`, `shelves:rename`, `shelves:delete`, `shelves:restore`
  and `shelves:set-book` reject a non-string or invalid name (AC-7's rules, checked again in
  main), an id that isn't one of the saved shelves (for `restore`: one main deleted in this
  session), a 31st shelf, a path the latest scan or Recent didn't return or whose file no longer
  exists, an `on` or `off` that isn't a saved shelf's id, and a read-only book or settings file;
  each refusal changes nothing on disk or in memory and writes one log line (channel and reason),
  and the page shows the message named in UI and puts the spine back. `saved:patch` with
  `shelves` from the page is refused, like `libraryFolders` (F-011 AC-5). Two `shelves:create`
  calls sent together give two shelves with different ids. What a drag carries is never trusted:
  main gets a path and ids and checks them as above. `main.log` holds no shelf name, book path or
  title.
- AC-10 (it looks like the design): measured at 1280 x 800, Light, with two shelves of mine and
  one folder, each shelf of mine passes F-069's AC-1 and AC-3 measurements (boards of a row at one
  height, the lowest book's foot on the shelf line, books touching, the name under the board).
  `New shelf` is the first button of the header's group, 36 px. No pile has a hole after a book
  left it. During a drag only books of the target pile move, by 34 px; the source book keeps its
  place; every board stays where it was (0 px). The test saves two pictures
  (`test-results/margin-shelves.png` and `margin-shelves-drag.png`); at Gate 2 the ui-designer
  agent holds them beside `Piles` and `PilesDrag` and lists every difference, and the product
  owner decides each.

## Data and interfaces
- **Shelf definitions:** `settings.json` → `shelves: Array<{ id: string; name: string }>` (id a
  UUID made by main; default `[]`), a **main-only** field like `libraryFolders`: left out of the
  renderer's field lists, so `saved:patch` refuses it. A new field with a default: no
  `schemaVersion` bump.
  - **Lenient field, strict items** (F-007's way for highlights): the field is valid when it is
    an array; each item is checked when read (`isShelf`: UUID id not seen before, name passing
    AC-7's rules; at most the first 30). An invalid item is not shown and stays in the file, so
    one bad item from a restored or hand-edited file never empties the list.
  - Create, rename, delete and restore run one after the other in one queue.
- **What is on a shelf:** `books\<key>.json` → `shelfIds: string[]` (default `[]`, at most 30,
  each a UUID), declared in the book file's `FIELDS`. F-031's backup and restore carry whole
  files (and `settings.json`), and F-030's relocate copies every declared field, so neither
  feature's code changes.
- **A never-opened book put on a shelf** gets a book file with `shelfIds` and no `book` identity
  (the key is the scan's own). Every reader of the file accepts that (code-reviewer, 2026-12-25,
  for F-056: load, `recent()`, backup, restore, the Notebook); the identity is added by the first
  saved page and the field is kept. Such a file has no page, so its spine stays "never opened"
  (F-060) and the book is not in Reading now (F-069). **Read again on the merged code,
  2026-12-26: it holds, with one change to make** ("Checked against the merged code", point 4):
  `positions` leaves out every file without a page count, so it must still hand on `shelfIds`
  for such a file, without a `page` or `pageCount`.
- **Every write is a `patch`** with `rejectOnSaveFailure: true`, in the file's queue; no file is
  rewritten whole, and a damaged or read-only file is refused, never replaced.
- **Stale ids:** an id in `shelfIds` with no shelf of that id is not shown and not counted; it
  is dropped the next time that book's shelves are changed, **except the ids of shelves deleted
  in this session**, which are kept so that Undo is exact. Deleting a shelf therefore changes
  only `settings.json` (one write).
- **Rules** (pure, `src/main/shelves/shelf-rules.ts`, unit-tested): `cleanShelfName(name)`,
  `checkShelfName(name, existing)`, `isShelf`, limits, `shelvesOf(bookFile, shelves)`.
- **Scan:** `LibraryBook` and `RecentBook` gain `shelfIds` (already filtered to live shelves),
  read in the same pass as F-060's `page` and `pageCount` and F-070's `direction` (one read of a
  book file, not two); `LibraryScan` gains `shelves`. "`page` and `pageCount`: both set, or both
  absent" stays true; `shelfIds` may be there without them.
- **IPC** (each: sender check, argument rules, read-only check, then one `patch`;
  `shelves:create` with a path checks that both files can be written before it writes either,
  settings first; replies carry a `reason` on refusal: `'not-listed' | 'missing' | 'read-only' |
  'save-failed' | 'limit' | 'name-taken' | 'invalid'`):
  `shelves:create(name, path?) → { shelves, shelfIds? }` (with a path: the new shelf also gets
  that book), `shelves:rename(id, name) → Shelf[]`, `shelves:delete(id) → Shelf[]`,
  `shelves:restore(id) → Shelf[]`,
  `shelves:set-book(path, { on?: id, off?: id }) → { shelfIds }` (one patch, so a move is one
  write: never a moment on neither shelf). A path must be in the library allow-list (F-011: the
  latest scan plus Recent) and its file must exist.
- **Renderer, pure** (`lib/shelf-rows.ts`, unit-tested): `shelfRows(scan, shelves)` → my shelves
  A to Z with their books, and each folder's books that are on no live shelf; a shelf's books in
  the order of `scan.books` (one list for all folders, so no merging rule is needed), then
  the books that are only in Recent, in Recent's order;
  `dropResult(from, to, ctrl)` → `{ on?, off? }` (AC-3's table).
- **Dragging:** the planner picks pointer events or HTML drag and drop. Either way: it starts
  only after 6 px with the primary button; the window's file drop (`use-file-drop.ts`, which
  reacts to `Files` only) is not triggered by it and still works; nothing a drop carries is
  used but the path the page already had.
- **Logging:** `[shelves] created | renamed | deleted | restored (<n> shelves)`, `[shelves] book
  <key first 8>: on | off | moved`; never a name, path or title (stricter than D10 asks, on
  purpose).
- **Test hooks:** `libraryShelves()` (names, book file stems, in the order shown).

## UI
Follows `docs/design/margin/` and the `ui-design` skill's Margin part.
- **A shelf of mine** is a shelf as F-069 draws it, flowing along the row with the others. Under
  the board: the name (15/600), then `3 books` (13 px, muted), then the two quiet 36 px icon
  buttons `Rename shelf` and `Delete shelf` (shown on hover and focus of the shelf, always
  reachable with `Tab`; the shelf's books are one `Tab` stop, F-069). A long name is cut
  with an ellipsis; the full name shows on hover.
- **A folder's shelf** counts what stands on it: `2 books not on a shelf · <path>`; with none
  left: an empty plank and `Every book here is on a shelf.` Its `Remove folder` button stays.
- **An empty shelf of mine:** one column wide, the board with 96 px of free room above it and
  `Drag a book here.` in muted text standing on it.
- **A drag:** as `PilesDrag` and the notes' part 7; AC-2 and AC-5 give the measured parts. With
  `Ctrl` held the copy shows a small `+`. No animation; `Escape` or a drop elsewhere puts
  everything back.
- **Name box:** a small `ui-design` Dialog (Margin: a question slip), title `New shelf` or
  `Rename shelf`, one 36 px text field with the focus in it, "Save" (filled) and "Cancel"; `Enter`
  saves, `Escape` cancels; AC-7's messages show under the field in the danger colour, tied with
  `aria-describedby`.
- **Record:** the `Shelves` block stands after the page line and the main button, before the
  highlights: chips (36 px, with the punched hole), `Add to a shelf` (second button), the
  checkbox list opening in place under it.
- **States:** no shelf of mine (nothing but the `New shelf` button; the Library is as F-069 left
  it); empty shelf; a refused change (`Couldn't change the shelf "<name>". Book Reader's settings
  can't be written.` or `Couldn't put this book on the shelf. Rescan the library and try
  again.`, and the spine or tick goes back); success (the rows change; a message only for
  delete).
- Light, Sepia and Dark by tokens; keyboard and focus ring as everywhere.

## Edge cases
- A book on a shelf whose folder was removed or can't be reached, and that is not in Recent: not
  shown and not counted; nothing is deleted, and it is back when the folder is.
- A book in Recent that is in no library folder: it can be put on a shelf (from Reading now,
  `Recent` or its record); taken off its last shelf it stands in `Recent` only, as before.
- A missing or unreadable book can't be dragged or shelved (main refuses a path whose file is
  gone). A shelved book whose file goes missing is not shown on the shelf; relocate brings it
  back (AC-8).
- A `changed` book (F-007 AC-4): it keeps its shelves until it is opened; opening keeps the old
  book file aside (F-012) and the book is on no shelf. Accepted; it is a different book.
- A never-opened book on a shelf whose file is then moved: relocate doesn't apply (no Recent
  entry); put it on the shelf again at its new place.
- A book in two library folders has one set of shelves; a copy at another path is another book (D4).
- A backup made before this feature has no `shelves`: restore gives no shelves, no error.
- Backup (F-031) holds at most 2,000 files; each shelved book has a book file (backlog line,
  "needs a decision").
- Two shelves renamed to each other's names: needs a third name in between (the name rule).
- A long shelf uses F-062's `Show all <n>`; a drop on a shortened shelf works.
- A drag that leaves the window, or the window losing focus during a drag: the drag ends, nothing
  changes.
- The selected book (record open) is dragged: the record stays open and its chips follow.
- A book that stands in several places (Recent, two of my shelves): the ring is on the copy I
  clicked; if that copy goes, on the first place the book still stands.
- A book open in this session whose file was replaced (`changed`): its first shelf change keeps
  the old book file aside first, as a saved page does (F-012).
- Dropping a book on a shelf it is already on: nothing changes, no message.

## Test plan
The test builds its library folders in its temp folder from copies of generated fixtures. One new
spec file, `e2e/margin-shelves.spec.ts`. **This writes saved data, so nothing here is left as a
gap:** every refusal in AC-9 and every path in AC-8 has a test. **F-062's and F-069's Margin tests
change where this feature changes the rule** (a folder shelf's label and count; the record's
blocks; the header's buttons): the tester moves or rewrites those steps and names each in the
report. The builder edits no test.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`shelfRows`: order, A to Z) + e2e | two-pages.pdf, highlight-text.pdf, outline.pdf |
| AC-2 | e2e (drag by pointer steps; frame, lifted books and gap; click and double-click still work; file untouched: size and time) | outline.pdf |
| AC-3 | unit (`dropResult` table) + e2e (move, `Ctrl` add, from Reading now, back to the folder) | two-pages.pdf, outline.pdf |
| AC-4 | e2e (keyboard only: chips, tick list, `New shelf…`) | outline.pdf |
| AC-5 | e2e (the header's drop place and name box; nothing below shifts; edge scrolling with 40 copies) | one-page.pdf, outline.pdf |
| AC-6 | unit (delete and restore keep `shelfIds`) + e2e (rename, delete, Undo, restart) | outline.pdf |
| AC-7 | unit (`cleanShelfName`, `checkShelfName`, limits) + e2e (inline messages, 30 shelves, markup name, Hebrew name) | two-pages.pdf |
| AC-8 | unit (`isShelf`, a bad item kept; a file without identity) + e2e (backup and restore, relocate, folder removed and added, hand-written settings) | two-pages.pdf, outline.pdf |
| AC-9 | unit (argument rules per channel, the queue, one patch for a move) + e2e (refusals through the preload, `saved:patch`, log search) | two-pages.pdf |
| AC-10 | e2e (measurements; the two pictures) | as AC-1 |

Light only in e2e. Regression case: AC-2's drag test and AC-8's backup-and-restore test.
Click-through lines (added at Gate 2): "Make a shelf, drag three books onto it, drag one to
another shelf, take one off in its record; restart: everything is where you put it" and "hold a
picture of your shelves beside `piles-final/Piles.png`, and one taken while dragging beside `PilesDrag.png`".

## Checked against the merged code (product owner, 2026-12-26, `main` at `f6fcfca`)
The five points below were read on the merged code; this is what was found. The planner starts
from here.

1. **The record (F-062, laid out anew in F-070):** `book-record.tsx` has, top to bottom: cover
   with title, file name and page line beside it; the full-width main button; `Latest
   highlights`; `All <n> highlights in the Notebook`; `File` with the path; `Remove from recent`
   at the foot. **`Shelves` goes between the main button and `Latest highlights`**, as the UI
   part says. A missing book's record has `Relocate book…` as its main button and gets no
   `Shelves` block. The selection is `{ path, fromRecent }` in `stores/library-store.ts`, and a
   book's key is `recent|<path>` or `folder|<path>` (`bookKey` in `spine.tsx`): **both must
   learn a third place, "on shelf <id>"**, because one book can now stand in several places.
   A book selects in its `onClick` (`useShelfBook`, which also arms the double-click with
   `setPendingOpen`): **a press that became a drag must swallow that click and arm nothing.**
2. **Shelves and piles (F-069, F-070):** `shelves.tsx` builds the list (Reading now, `Recent`,
   then one shelf a folder); my shelves go between `Recent` and the folders. `shelf.tsx` draws
   one shelf for both kinds (a `folder` prop marks a folder's shelf; `shelfCount` in
   `lib/spine.ts` writes `3 books`; `Show all <n>` and the one `Tab` stop are there). `piles`
   cuts a list into piles of 5 to 8 by file name, so a drop runs it again for the target shelf
   and only piles near the new book change. Drag sources: a lying book (`spine.tsx`), the open
   book's button and the pile beside it (`reading-now.tsx`); `Continue reading` is not one.
   The page pictures (F-070) are not touched. AC-10 reuses F-069's AC-1 and AC-3 measurements.
3. **The header (F-061):** `library-view.tsx`, already sticky, wraps on a narrow window; its
   group is `Add folder`, `Rescan`, `Open a file`. With `New shelf` first they are the "four
   buttons" of AC-5.
4. **Saved data (decided on this code):** a book file without an identity is safe. Its readers:
   `load` (a null stored `book` counts as the same book; the page is 1), `recent()` (only for
   paths in Recent, which have an identity), `keepLastBookPage` (adds the identity and page: as
   wanted), relocate (`{ ...old, book }`: every declared field is copied, so `shelfIds` follows;
   a file without an identity is treated as "no file", which is the edge case above), backup and
   restore (whole files, version from `BOOK_STATE_FILE`), the Notebook (reads `pageOffset`
   only), F-062's highlights read (highlights files only). **One thing differs:** `positions`
   in `book-state.ts` drops a file whose page count is 0, so a never-opened shelved book would
   lose its `shelfIds` in the scan. The pass must return them for such a file, without `page`
   or `pageCount`; a file with neither is still left out. `positions` reads only keys that have
   a file or a loaded entry (`storedKeys`), 32 at a time: unchanged. A shelf change goes through
   the book's own queue and entry (`entryOf`), so a book open in this session sees it.
5. **`use-file-drop.ts`** still reacts to `Files` only.

The list that was checked:
1. F-062: the record's order of blocks and where `Shelves` goes; the selection in the store; that
   a press that becomes a drag does not also select.
2. F-069 and F-070: the shelf and pile components and the name line; `piles` and `flowShelves`
   (a drop divides the piles again); the `Recent` shelf, the pile beside the open book and the
   open book itself as drag sources; `Show all` by boards; the one `Tab` stop a shelf; AC-1's and
   AC-3's measurements, reused by AC-10.
3. F-061: the header's button group, for `New shelf` and for the drop place that takes the
   group's room during a drag. **F-061 must be merged before this build**; F-069 and F-070 do not
   need it.
4. F-060's position read in main (`positions`), to carry `shelfIds` in the same pass, and the
   code-reviewer's statement that every reader accepts a book file without an identity, on the
   code as it is then (F-062's highlights read included).
5. `use-file-drop.ts` still reacts to `Files` only.

## As merged in F-061 (2026-12-25)
- The Library header in Margin (`library-view.tsx`) is sticky and holds, in this order: `Back to
  <title>` (over an open book), the `h1` `Library`, then `Add folder`, `Rescan`, `Open a file`.
  `New shelf` goes first in that button group; during a drag the group's room is the drop place.
- `Tab` starts at the rail (56 px, at the left of every screen), then the header.
- No menu component is needed here, but one exists now (`components/ui/menu.tsx`).
- The rail's `Notebook` button calls `showNotebook()`, which also shows the Library screen.

## As built in F-069 (2026-12-25)
Names for "Check again before the build", point 2: `features/library/shelf.tsx` (a shelf with its
boards and name line), `shelves.tsx`, `spine.tsx` (the lying book), `reading-now.tsx`,
`shelf-keys.ts` and `shelf-hook.ts` (the one `Tab` stop and the arrow keys); in `lib/piles.ts`:
`gridColumns`, `piles`, `flowShelves`, `readingNow`, `moveInShelf`. A drop must run `piles` again
for the target shelf and keep the roving `Tab` stop on the dropped book.

## As built (Gate 2, product owner, 2026-12-26)
Accepted: `docs/reviews/po-decisions-margin.md`, "F-057 Gate 2". Where the text above differs, this
part is the rule.
- **Refusals (AC-9):** a refused call answers `{ ok: false, reason }`; only a wrong sender rejects
  (Electron drops an error's extra fields on the way to the page).
- **`shelfIds` is read leniently**, like `shelves`: any array is valid, each item is checked when
  read, and a bad item stays in the file.
- **A book dropped on `Drop here for a new shelf` is added** to the new shelf, also when it was
  dragged from one of my shelves (it stays on the old one). A drag with `Ctrl` onto a folder's
  shelf, and a drag from `Java` to `Reference` when the book is on both, change nothing.
- **`n books not on a shelf`** stands on a folder's label only once I have a shelf of mine; before
  that the label is F-069's.
- **No folder and no Recent book:** the Library is F-069's empty screen, without a header, and my
  shelves are not shown; they are back with the first folder or book.
- **Relocate onto a file that already stands on a shelf at its new place:** F-030's rule holds.
  The old book's data (with its shelves) is written and the file that was there is kept on disk
  as `.replaced-…`; a shelf mark made at the new place before the relocate is not carried over.
- **A damaged book file** is checked before it is loaded and refused as read-only: nothing is
  renamed. Opening the book recovers it (F-012); then it can be put on a shelf.
- **`Tab` with the record open:** from the last control of the shelves it goes on to the rail and
  the header (before, it went round between the record and the shelves). `Shift+Tab` back from the
  header goes into the record and skips the controls after the chosen book; forwards reaches them.
- **A refused `New shelf` with a book** (dropped, or `New shelf…` in the record) says `Couldn't put
  this book on the shelf. Rescan the library and try again.` also when the reason is a file that
  can't be written; with 30 shelves it says the limit hint. Without a book it names the shelf
  (`Couldn't change the shelf "<name>". …`). When the shelf was made but the book's file couldn't
  be saved, the shelf stays and the same book message shows.
- **A long shelf name** is cut with an ellipsis before its count; the count is always whole.
- **Not as drawn, fast lane:** during a drag onto the tallest pile of a row the lifted books and
  the dashed frame reach the name line of the shelf above (`docs/backlog.md`).

## Decisions
Learner, 2026-12-25: at most 30 shelves; a name has at most 40 characters; deleting a shelf shows
Undo instead of "Are you sure?" ("yes to all"). The same day: shelves with dragging, in this
version (words above).

Product owner, 2026-12-25 (data: `docs/reviews/po-decisions-v0.12.md`; the rest decided here, the
reader's everyday use first):
1. A book can be on several shelves; shelf names live in `settings.json` and what is on a shelf in
   each book's file; one bad shelf item never empties the list (as decided for v0.13).
2. **A folder's shelf shows only the books not yet on a shelf of mine.** That is what makes
   dragging feel like sorting: the pile gets smaller. Nothing is lost: taken off its last shelf, a
   book is back on its folder's shelf.
3. **A drag between two of my shelves moves; `Ctrl` adds.** It is what a hand does with a book;
   the record's tick list is the plain way to have a book on several shelves.
4. **A book leaves a shelf** by unticking it in the record, or by dragging it back to a folder's
   shelf.
5. **My shelves stand A to Z**, after Reading now and `Recent`, before the folders. No hand
   ordering of shelves or of books on a shelf: each needs saved order data and its own drag rule.
6. **A new shelf** comes from the header's `New shelf`, from the record, or by dropping a book on
   `Drop here for a new shelf`, which takes the place of the header's buttons during a drag
   (ui-designer: always in reach, and nothing below shifts).
9. **The drop shows where the book will lie** (a gap in the pile), because a shelf keeps the
   scan's order; hand ordering stays out.
7. Rename and Delete are two icon buttons beside the shelf's label, and the tick list opens in
   place: no menu component is needed, so nothing waits for another feature's menu.
8. Reading status (F-056) fits itself to this later; this spec no longer mentions it.

Product owner, 2026-12-26 (after the check against the merged code):
10. Kept whole, hard tier, the data part first in the plan (Build order).
11. A never-opened book may get a book file without an identity; `positions` hands on its
    `shelfIds` (point 4).
12. The selection and a book's key learn "on shelf <id>"; the ring is on the copy that was
    clicked.

## Open questions
None.
