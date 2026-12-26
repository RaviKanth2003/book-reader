---
id: F-060
title: Shelf rows of spines
release: v0.12
status: done (review)
depends_on: [F-011, F-012, F-027, F-030, F-058]
---

## User story
As a reader, I want my Library to look like a shelf: rows of book spines whose width and band show how
far I am in each book, so that I find the book I am reading at a glance.

Learner, 2026-12-25: "Yes I'm good with the UI design." Step 3 of 11
(`docs/design/margin/plan.md`). In the Margin look only; Classic and Japanese keep the card grid.

The learner closed the feature scope the same day, so this is the shelf **without** reading status
(F-056) and **without** shelves of my own (F-057, built in v0.12; F-056 in v0.13).

## Build order and shared files
- After F-058. May run beside **F-059** (reader). Shared: `styles.css` only; each feature adds one
  block of its own at the end. Never beside another feature that changes `features/library/` or
  `src/main/library/`.
- Files (the planner confirms): `features/library/*` (new spine, row and header components beside
  `library-card.tsx`, `recent-*.tsx`, `folder-pills.tsx`, which stay for Classic; `cover-queue.ts`),
  `features/open-book/drop-overlay.tsx` and `empty-state.tsx`, `src/main/library/library.ts` and
  `src/main/book-state/` (the position read), `src/shared/ipc.ts` (`LibraryBook` gains two optional
  fields), new `lib/spine.ts` (colour, width, band, row of a book: pure), `styles.css` (the cloth
  texture).
- Design sources, later wins: `docs/design/margin/textures.md` (A), `screens.md` part 2,
  `buttons.md`. Drawings to open: `DetailLibrary`, `DetailLibraryDark`, `DetailFirstStart`,
  `DetailTextures`. A drawing shows the end state: tabs, the title search, `New shelf`, shelf rows,
  `Show all` and the record are not part of this feature.
- **If the planner still finds it too large for one run**, the grey blanks and the empty-shelf
  drawing move to F-062; today's empty state and messages then stay, in Margin colours, so nothing
  is unreachable. The planner says so before the build; the product owner moves the lines.

## Scope
In (Margin look):
- Header: today's `Books / Notebook` tabs, then `Add folder`, `Rescan`, `Open a file`; it stays while
  the page scrolls. The visible heading `Library` comes with the rail (F-061)
- Rows: `Recent` (at most 12, F-012's order), then one row for each library folder; a book may stand
  in both
- The spine: size, upright title, one of five colours fixed by the title, cloth texture A, the two
  states "never opened" and "opened", missing and unreadable files
- Page and page count for every scanned book that has a saved position (today only Recent has them)
- Titles (F-027) read for spines near the view without making a cover
- Loading, empty Library, first start, empty folder, unreachable folder, the drop zone
- A click opens the book, as a card does today
Out:
- Status tabs with counts, the Finished spine, the title search: F-056 (v0.13)
- Shelves of my own, `New shelf`: F-057 (built in v0.12, 2026-12-26). A row's More menu: not built
- One click selects and opens the book record; covers; the latest highlights: F-062
- `Show all <n>` for a long row: F-062. Until then a row wraps over as many lines as it needs, as
  the card grid does today
- The rail and the Notebook's place: F-061, F-064. The `Books / Notebook` tabs stay where they are
- The author, anywhere (`agreed-base.md`)

## Acceptance criteria
- AC-1 (rows): Given two library folders with books and two books in Recent, when the Library shows
  in Margin, then there is a `Recent` row first and then one row a folder, in the order the folders
  have today. Each row starts with a 150 px label column: the folder's name, and under it
  `Folder · <path>`, cut in the middle when too long, the full path on hover. A book stands in the
  row of the longest library folder path that holds it (with `D:\Books` and `D:\Books\SciFi` both
  added, a book in SciFi stands only in the SciFi row), and also in Recent when it is recent. No
  cover image is drawn and no folder pill.
- AC-2 (a book never opened): Given a book with no saved position, then its spine is 150 px tall and
  40 px wide, without a band, with the title upright in white, 13 px, on at most two lines and then
  an ellipsis (`long-title.pdf`); the full title shows on hover and on focus. Its colour is one of
  `#2F4A5C`, `#7A2E3A`, `#3D5A3A`, `#6B4E2E`, `#4B3F72`, the same one for the same title after a
  restart. Until the PDF's title is read, the spine shows F-027's cleaned file name
  (the colour follows the shown title, so it may change once, when the title is first read; plan
  decision 3).
- AC-3 (a book I have opened): Given `DeepWork.pdf` (190 pages) left on page 95, then its spine is
  33 px wide by the rule under UI, and a band in the spine's lighter colour (table under UI) covers
  its lower half (pages read ÷ page count, within 2 px). Given `javabook.pdf` (1,313 pages) opened,
  its spine is 64 px wide. A spine under 32 px wide shows its title on one line. Given a book I
  opened and then removed from Recent, its spine in the folder row still has its width and band.
- AC-4 (open, mouse and keyboard): Given the Library in Margin, when it shows, then the first Recent
  spine has the focus, as the first card today. When I click a spine, or press `Enter` on a focused
  spine, then the book opens at its saved page, as from a card today. `Tab` reaches the header
  buttons, then the spines in row order. Each spine is a button whose name is
  `<title>, page 95 of 190` or `<title>, not started`. A missing spine adds `, missing`; an
  unreadable one is `<title>, <reason word>` (plan decision 2, 2026-12-25).
- AC-5 (missing and unreadable files): Given a Recent book whose file is gone, then its spine is
  white with a dashed ink edge and a warning icon at the foot; a small `Remove from recent` button
  shows on the spine on hover and on focus (as on every Recent spine, missing or not: today's
  Recent card has it on every card; plan decision 1, 2026-12-25), and `Relocate book…` stands under it, both reachable by
  keyboard, with today's words and results. Given `corrupt.pdf` in a library folder, then once its
  title was tried its spine is white with the danger icon and today's reason word (`Damaged`; the
  others are `Password-protected`, `Not a PDF`, `Can't be read`), and opening it gives today's
  message.
- AC-6 (waiting and nothing to show): Given the Library shown over an open book before the first
  scan's answer, then one row of six grey spine blanks shows; with no book open the screen stays
  plain until the answer, as today; a later scan (a new visit, `Rescan`) leaves the spines in place
  until its answer. Given no library folder and no Recent book, then the screen shows one empty
  shelf line, `Your shelf is empty.`, a filled 44 px `Open a file`, `Add a library folder` on its own
  line, and the drop hint. A folder without PDFs shows `No PDF files here yet.` and `Rescan`; an
  unreachable folder a warning icon and F-011's message under its label. While a file is dragged
  over the window in Margin: a 2 px dashed ink frame and `Drop to open`.
- AC-7 (themes): Given Margin in Light, Sepia and Dark, then the white title is at least 4.5:1 on
  each of the five spine colours and the five band colours, and in Dark each spine has a 1 px
  `#5E5E5E` edge.

## Data and interfaces
- `LibraryBook` (the scan's answer) gains optional `page` and `pageCount`, absent when the book has
  no saved position. A new optional field: no `schemaVersion` bump. The page sends nothing new, so
  the allow-list, the refusals and the log line do not change.
- How main reads them (spec review 2026-12-25, measured): list the `books` folder once and read only
  the files whose key is in the scan, using the scan's own `book.key`; never `recentOne` for each
  book (it resolves the path and checks the file again). For a book open in this session the loaded
  entry is used (its last page may not be on disk yet), else `storage.peek`, which never renames,
  writes or notifies. The new `LibraryDeps` entry is optional, so today's test setups still compile.
  Measured: 5,000 scanned and 500 opened books, 221 to 263 ms; the cost follows the books I have
  opened.
- In Margin a failed title read sets the book's failure reason, as a failed cover does today
  (`cover-queue.ts`); in Classic a title-only failure still changes nothing.
- The row of a book is a pure function in the renderer (the longest library folder path that holds
  it); the scan's list is unchanged.
- Test mode only: `BOOK_READER_E2E_SCAN_DELAY` (milliseconds, at most 10,000) delays the scan's
  answer for AC-6's test; it is read only in the e2e test mode and never in a normal start (plan
  decision 5).
- No new IPC channel. Spines open books through `library:open` as cards do (F-011's allow-list).
- `lib/spine.ts`, pure: `spineColour(title)`, `spineWidth(pageCount)`, `bandHeight(page, pageCount)`.
- In Margin the cover queue makes no covers (none is shown); it reads titles only.

## UI
(Changed by F-061, 2026-12-25: the Library header in Margin starts with `Back to <title>` over an open book, then the visible heading `Library` (24/600, the `h1`); the `Books / Notebook` tabs are not drawn there. On the empty first screen the `h1` is there for screen readers only.)

Follows `docs/design/margin/` and the `ui-design` skill's Margin part.
- Spine: 150 px tall, 4 px between spines, 4 px corners; title from 18 px below the stamped double
  line at the head, 13 px text on 16 px lines: two lines from 32 px width, one line under it;
  texture A is CSS only and black only, so it can only raise the contrast of the white title.
- Spine and band colours (white on each is at least 4.5:1; the last band value is the product
  owner's, the same step lighter as the four from the drawings):

  | Spine | White on it | Band | White on it |
  |---|---|---|---|
  | `#2F4A5C` | 9.31 | `#506776` | 5.93 |
  | `#7A2E3A` | 9.21 | `#8F4F5A` | 6.12 |
  | `#3D5A3A` | 7.71 | `#5C745A` | 5.12 |
  | `#6B4E2E` | 7.62 | `#836A4F` | 5.07 |
  | `#4B3F72` | 9.32 | `#685E89` | 5.91 |
- Width when opened: `28 + pageCount ÷ 36`, rounded, at most 64 px (65 pages: 30; 190: 33; 641: 46;
  1,313: 64). Never opened: 40 px.
- Row: a 1 px hairline under it; label 15/600, second line muted.
- States: loading (blanks), empty Library, empty folder, unreachable folder, missing, unreadable,
  success: as in the ACs. Errors keep today's words.

## Edge cases
- Chinese and Japanese titles stand upright, letter under letter; a right-to-left title keeps its
  own direction inside the spine. Looked at in the click-through only, and proposed as an accepted
  gap: no fixture has such an Info title.
- Two books with the same title get the same colour; that is fine (the file name is in the hover).
- A book whose saved page is beyond its page count (a changed file): the band is capped at the full
  height; no error.
- A library over F-011's 5,000-book limit shows today's message (F-011's test covers it).
- The Library over an open book, and `Back to book`: unchanged.
- Under 900 px: the label column stays; spines wrap earlier.
- Read-only storage: as today.
- The drop words are `Drop to open` in Margin only, also over an open book; Classic keeps
  `Drop a PDF to open it`.

## Test plan
Lighter rule: one test per AC in one new spec file (`e2e/margin-library.spec.ts`); rare cases go to
the plan's "Accepted gaps". The Classic library, covers, recent, book-titles and relocate tests stay
unedited.

| AC | Test type (unit / e2e / manual) | Fixture from test-fixtures/FIXTURES.md |
|---|---|---|
| AC-1 | unit (row of a book, folder inside a folder) + e2e (two temp folders, as the library tests build them) | `one-page.pdf`, `two-pages.pdf`, `outline.pdf` |
| AC-2 | unit (`spineColour` is stable) + e2e (size, ellipsis, hover title) | `long-title.pdf`, `bad-title.pdf` |
| AC-3 | unit (`spineWidth`, `bandHeight`, one-line rule) + unit (main: the scan carries page and page count, also for a book outside Recent and for a book open in this session) + e2e (one opened book) | `DeepWork.pdf`, `outline.pdf` |
| AC-4 | e2e (first focus, click, `Enter`, `Tab` order, button names) | `outline.pdf` |
| AC-5 | e2e (a Recent file deleted: remove and relocate; a damaged file) | `two-pages.pdf`, `corrupt.pdf` |
| AC-6 | e2e (blanks over a book while a held scan runs; empty Library; empty folder; drop frame) | `outline.pdf` |
| AC-7 | unit (white on the five spine and five band colours; the Dark edge token) | none |

Light only in e2e. The Classic card grid is proven by the existing suite and is not checked again.

Regression case: AC-4's click-opens-the-book test.

## Changed by F-069 (2026-12-25)
The upright spine, its width and band, the 150 px label column, one row a folder and `Recent`
first (AC-1 to AC-3 and "UI") are replaced in Margin by F-069's piles: books lie flat on boards,
`Reading now` is on top, the name stands under each board, and there are eight cloth colours.
What stays: the scan's `page` and `pageCount`, titles read without covers, the words of every
state, missing and unreadable books as white sheets (now lying), the empty Library, the drop
frame. This spec's Margin tests were rewritten by the tester; their saved-data checks are kept.

## Changed by F-062 (2026-12-25)
A click or `Enter` on a spine selects the book and opens its record; a double-click, or `Enter`
again, opens the book (AC-4). `Remove from recent` and `Relocate book…` are in the record, not on
or under a spine (AC-5), so the review's note about the button over a narrow spine is closed. A
row longer than two lines shows `Show all <n>`. This feature's regression case is now "a
double-click opens the book".

## Gate 2 (2026-12-25)
Product acceptance **Accept**, product-owner agent (`docs/reviews/po-decisions-margin.md`, "F-060
Gate 2"). The checks that decide the merge passed at the build commit `110d502` and no code changed
after it, so they are not run again (learner's rule of 2026-12-25, `docs/orchestration.md`). No
full e2e during the migration (plan rule 3).
- **`Remove from recent` on a narrow spine** (code review, finding 1): the 24 px button shows over
  the head of the spine on hover, so a click there takes the book off Recent instead of opening it.
  Accepted until F-062, which is built next and moves the button into the record: no reading
  position is lost, the book stays in its folder row, and opening it puts it back in Recent.
- **`openFromLibrary` hides the Library only for a book that was already open** (the build note,
  all three looks): accepted. A newly opened book hides the Library by itself; the second, late
  hide could close a Library the reader had opened again. No rule of F-011 changes.
- The plan's "Accepted gaps" are in `docs/accepted-gaps.md`; its "Gaps for the QA team" are backlog
  lines `→ QA team`.
- Specs brought up to date ("changed by F-060, 2026-12-25"): F-011, F-012, F-027, F-030.

## Open questions
None. Closed on 2026-12-25 (`docs/reviews/po-decisions-margin.md`, R16 to R26): the width rule
stays (the advisor may ask for another divisor after seeing a real shelf: a backlog line then);
`Remove from recent` and `Relocate book…` sit as on today's Recent card until F-062; `Remove folder`
is a quiet icon button beside the folder's label, with today's Undo message; the scan reads
positions as described under Data.

## Changed by F-070 (2026-12-26)
The scan's `positions` pass carries a third optional field, `direction: 'ltr' | 'rtl'`, from the same
read-only read of the book file as `page` and `pageCount`; a book without a saved direction has none.

## Changed by F-057 (2026-12-26)
The scan's `positions` pass also carries `shelfIds` (the shelves a book is on), from the same read-only
read of the book file. A never-opened book on a shelf has a book file without an identity and without
a page: the pass hands on its `shelfIds` alone, so a scanned book may have no `page` and no `pageCount`.
An older scan result never replaces a newer shelf change on screen.
