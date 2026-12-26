---
id: F-051
title: Notebook, step 2 - filter box and open the book at a highlight
release: v0.12
status: done (review)
depends_on: [F-001, F-007, F-010, F-011, F-012, F-014, F-030, F-037, F-050, F-058, F-061, F-063, F-064]
---

Drafted 2026-12-20 by the product-owner agent (ROADMAP v0.11 "Study"; learner 2026-12-20: "yes draft
v0.11 specs too"). Second half of the Notebook; F-050 reads and lists.
Checked against F-050 as built (product-owner, 2026-12-21, F-050 Gate 2): the share-path form in
allow rule 3, the group titles in AC-1 and the test hook names below now match the merged code.
Gate 1: decided by Fable (product-owner agent) in the learner's place on 2026-12-20, after spec
review round 1 and the planner's, advisor's and code-reviewer's advice
(`docs/reviews/po-decisions-v0.11.md`).

**Revised for Margin and moved to v0.12 on 2026-12-26** (product-owner agent; learner the same
day, on adding it to v0.12: "yes to all three, go with your recommendations"). What it does is
unchanged; where it sits and how it looks follow F-064's Notebook screen. Checked against `main`
at `b509453`; **F-063 and F-064 must merge first: "Check again before the build" at the end.**
Gate 1 again the same day, no spec-review round (`docs/reviews/po-decisions-v0.12.md`).
**The condition of its place in v0.12:** if it has not merged when F-066 merges, it goes back to
v0.13 and F-067 does not wait for it.

**Corrected on the plan, 2026-12-26** (product-owner agent, "Decisions on the plan" at the end):
AC-5's password case (the app has no password entry), the groups' counts while filtering (AC-1),
and the Notebook's heading line, which keeps only `Back to <title>` (AC-7).

**In the Margin look only.** Classic and Japanese keep F-050's Notebook (no filter box, rows are
text, `Ctrl+F` does nothing there); they leave the app at F-067 and F-068.


## User story
As a reader who remembers a note or a sentence but not the book it was in, I want to type a few
words in the Notebook and see only the highlights and notes that hold them, then click one to open
its book at that highlight, so that a half-remembered thought takes me back to the page it came
from (feature ideas 2026-11-29, idea 7: "a filter box over highlight text and notes. A click opens
the book at that highlight").

## Build order / shared files
- **v0.12, Team C, after F-057 has merged and after F-064 has merged** (Team B). It runs beside
  F-065 or F-066 (Team B) and never holds F-067 (the condition above).
  - It needs **F-064's code**: the filter box and the row buttons are built into its Notebook
    column (`features/notebook/notebook-view.tsx`, its row heights, `styles.css` block,
    `e2e/helpers/notebook.ts`), and F-064 also changes `app-events.ts`.
  - It needs **F-063's code** only for `Ctrl+F` (`app-events.ts`: in Margin the key opens the
    Search panel); F-063 merges before F-064.
  - After F-057, same team: both change `src/main/library/` (F-057 the scan result, this
    `allow-list.ts` and `library.ts`) and `stores/library-store.ts`.
  - Shared with F-065: `app-events.ts` or `lib/input-map.ts` (its `M` and `Escape` step, this
    one's `Ctrl+F` rule: own lines) and `styles.css` (a block each). With F-066: `styles.css`
    only. The second to merge takes `main` first.
- **Not split:** the filter alone is S and opening alone is M, but both rebuild the same row and
  no third team is free.
- **Opening a book is the Library's path, not a new one:** `library:open` (`src/main/ipc/library-ipc.ts`
  → `library.open(path)` in `src/main/library/library.ts`), which accepts only the exact path
  strings main handed out (`src/main/library/allow-list.ts`: the latest scan plus `extraPaths()`,
  today F-012's Recent books). **F-051 adds one more part to that list: the `path` strings of the
  latest `notebook:load` answer.** The page sends a path back unchanged and never builds one. The
  code-reviewer checked this at Gate 1 (a saved or restored highlights file can bring any path, as
  Recent can): safe with the rules under "The allow rule" below, which are part of this spec.
- **The jump is F-010's:** once the book is open and its highlights are loaded,
  `highlightJumper.jump(id)` (`features/highlights-panel/jump-to-highlight.ts`), which goes through
  F-037's `jumpToPage(page, 'highlight')`, selects and reveals. F-051 adds no second jump and no
  `from` argument (F-037 decision 8).
- **The filter text rules are F-014's:** `normalizeQuery` / `normalizeText` in `lib/search-text.ts`
  (NFKC, lower case, whitespace runs as one space, soft hyphens dropped, 200 characters).
- Files changed (the planner confirms): `features/notebook/` (`notebook-view.tsx`,
  `app-notebook.ts`, `notebook-rows.ts`), `stores/notebook-store.ts` (filter and opened row, memory
  only), new pure `lib/notebook-filter.ts`, `features/open-book/book-opener.ts` (a target
  highlight for the next open), `src/main/library/allow-list.ts` and `library.ts`,
  `src/main/notebook/` (the checked paths), `app-events.ts` or `lib/input-map.ts`, `styles.css`,
  the e2e helper `notebook.ts`. `stores/library-store.ts` only if the planner needs it.
- F-051 adds **no new IPC channel, no saved data, no CSS token**. One key rule (`Ctrl+F` on the
  Notebook, Decisions 2).

## Scope
In:
- A filter box above the Notebook list: rows whose highlighted text or note holds what I typed;
  a book title that holds it keeps all of that book's rows
- The count line follows the filter; books without a matching row are hidden
- A row is a button: click or `Enter` opens its book at that highlight, selected and in view
- The page I was on in that book is one `Back` away (F-037)
- For the rest of the session the Notebook remembers my filter text and the row I opened, so the
  rail's `Notebook` brings me back to where I was (memory only)
- Missing file, changed file, a highlight that no longer exists, and a book that fails to open
- The Notebook's heading line shows only `Back to <title>`: no `Add folder`, no `Open a file`
  there (backlog 2026-12-26, taken in here)

Out (goes to `docs/backlog.md`):
- Searching the books' own text across books (F-014 searches one open book)
- Regular expressions, whole-word or match-case options; filtering by colour, date or book
- Marking the matched words inside a row (Decisions 4)
- Relocating a Missing book from a Notebook row (F-030 decision 1 keeps it on the Recent card)
- Saving the filter or the tab across restarts (the Library starts on `Books`, D20 unchanged)
- Opening a second book beside the first (D11: one book at a time; the row's book replaces it)
- Classic and Japanese (revision 2026-12-26)
- Entering a password for a protected PDF: out of scope since F-001; a row of such a book
  answers with F-001's message (AC-5)
- The record's `All 14 highlights in the Notebook` opening the Notebook at that one book: it
  shows the whole Notebook, as F-062 built it (backlog)

## The rules
- **Match:** the filter text, normalized, is found (as a substring) in the row's normalized text,
  or its normalized note, or its book's normalized title, or its file name without `.pdf`. The text searched is what
  `notebook:load` sent (a highlight's first 600 characters, F-050; the whole note).
- An empty or whitespace-only filter shows everything. The filter runs 150 ms after the last
  keystroke, in the page, over the loaded list; it makes no IPC call.
- **Opening a row:**
  1. The row's book is **already the open book** → the Library hides and F-010's jump runs.
  2. Otherwise the book opens through `library:open` exactly as a Library card opens it (same
     errors, same Recent update, same saved page), and **then** the jump runs once the book's
     highlights are loaded. The origin of that jump is the book's saved page, so `Back to page
     <saved>` shows when the highlight is on another spread.
  3. If the highlight is not in the opened book's highlights (deleted since, or the book is
     `changed`), the book stays on the page it opened at and a toast says so.

## The allow rule (code-reviewer, Gate 1)
1. The Notebook's part of the allow-list holds **exact strings**, only those of the **latest**
   `notebook:load` answer, and is empty at app start. The strings come only from main's own parse
   of the highlights files; the page can add none.
2. Before a path goes on the list (and into the answer as openable) main checks it:
   `isAbsoluteBookPath` (`src/main/saved/last-book.ts`), the path length cap there, a name ending
   in `.pdf` (any case), no NUL character.
3. **A network share path never goes on the Notebook's part** (F-050 `place: 'network'`, and the
   same test: the first two characters are each `\` or `/`, so `//nas/…` and `\/nas\…` count as
   `\\nas\…`; changed by F-050, 2026-12-21, review finding 3). If the Library scan or Recent already holds that exact string, it is
   allowed by those parts as today, and the row opens.
4. `library:open` stays allow-only. A missing or changed file goes through the same `readBook`
   checks as a Recent book (stat, size cap, fingerprint) and gives Recent's errors.
5. `library:open` and `notebook:load` both check the sender (`fromPage`); `notebook:load` refuses
   any argument (F-050 AC-4).
6. Logs hold counts and reasons only, never a path, title or text (D10).

## Acceptance criteria
The tests write the highlights files before launch, as in F-050. Group names follow F-050's Book
title rule: a book in the library folder shows the Library's cached title (`Outline`, `Highlight
text`), any other its file name without `.pdf`; where an AC below says the book `outline`, the
test names the group as F-050's tests do (wait for the titles with `settleTitles`). The filter
ignores case, so the typed words below match either form.


- AC-1 (filter over text, notes and titles): Given `highlight-text.pdf` with a highlight on S1
  with the note `Ask Maria about this` and one on S4 without a note, and `outline.pdf` with one
  highlight on page 5 with the note `maria again`, when I type `MARIA` in the filter box and wait
  150 ms, then two rows show (S1's and the `outline` one), each under its book, the count
  line reads `2 of 3 highlights`, and the groups' counts read `1 of 2 highlights` and `1 of 1
  highlight` (with an empty box they read `2 highlights` and `1 highlight`, as F-050 has them). When I type a word that S4's text holds and S1's does not (the
  test takes it from `HIGHLIGHT_TEXT.S4` in `scripts/lib/fixture-spec.mjs` and checks S1 lacks it),
  then exactly 1 row shows, S4's, under its book. Typing `pdf` matches no row (the file name is
  matched without `.pdf`). When I type `outline`, then every row of the book `outline` shows
  (the title matched) and no other book. Typing `ask   maria` (three spaces) matches as `ask
  maria`. Fewer than 150 ms after a keystroke the list has not changed yet.
- AC-2 (no match, clearing, keys): Given a filter with no matching row, then the list is replaced
  by `No highlights or notes match "<what I typed>".` and a `Clear` button. `Clear`, the box's X
  button, or `Escape` with the focus in the box empty the box and show the whole list again
  (a non-empty box: only cleared). `Escape` in an **empty** box does what `Escape` does on the
  Library: with a book open behind it, it returns to the book (F-011 AC-3); with none, nothing.
  With the Notebook shown, `Ctrl+F` puts the focus in the filter box and selects its text, and the
  book's own search box does not open behind the Library (`searchState()` is unchanged, also with
  a book open behind). With the Library's books shown, with or without a book behind, `Ctrl+F` opens
  nothing, as F-011 AC-3 says today; with a book shown it opens the Search panel (F-063). Typing `h`, `j`, `b` or `1` in the box types the letter and does
  nothing else.
- AC-3 (a row opens its book at the highlight): Given no book open, `highlight-text.pdf` saved at
  page 1 (`books\<key>.json`) with a highlight on S4 (page 4), when I click S4's row in the
  Notebook (or focus it and press `Enter`), then the book opens, the spread with page 4 is shown,
  the S4 highlight is selected (`N` opens its note editor), `getJumpHistory()` is `[1]` and the
  button `Back to page 1` shows; pressing it returns to page 1. Given the highlight is on the
  saved page's own spread (S1 on page 2, saved page 2), then the highlight is selected and no Back
  button shows. The scroll into view in a zoomed spread is F-010's reveal, reached through
  the same `jump` call and proven by F-010 AC-2; F-051 adds no zoom case (a book opens at
  `defaultZoom`, F-006).
- AC-4 (the open book, and coming back): Given `highlight-text.pdf` open at page 1 and the Library
  hidden by the Notebook (opened from the rail), when I click its S4 row, then the Library hides, the book
  is not opened again (the opener's open count, read through the test hook, is the same as before
  the click), page 4 is shown with S4
  selected and the history is `[1]`. Given another book open (`two-pages.pdf`), when I click S4's
  row, then `highlight-text.pdf` replaces it (D11) and AC-3's result holds. When I then press
  the rail's `Notebook`, then the Notebook shows with my filter text still in the box and the
  S4 row in view. `Ctrl+L` is not changed (F-061 AC-5): from the book it shows the Library's
  books, and on the Notebook or the Library's books over a book it returns to the book. After an
  app restart the box is empty. (Corrected 2026-12-26, during the build.)
- AC-5 (books that can't follow): Given a `Missing` book's row (F-050 AC-3), when I click it, then
  no book opens, the Notebook stays, and a toast reads `Can't open old-book.pdf: the file isn't
  at <folder> any more. If it is in Recent, use "Relocate book…" there.` Given a row of
  `highlight-text.pdf` after the file was replaced by `two-pages.pdf` under the same name
  (`changed`), when I click it, then the book opens with F-007's changed-file warning as today, on
  page 1, nothing is selected and a toast reads `That highlight isn't in this book any more.`
  Given the Notebook shown with S4's row, when the test removes S4 from `highlights\<key>.json`
  on disk (the book is not open) and I then click the row, then the book opens at its saved page,
  nothing is selected and the same toast shows. Given a `Network drive` book's row (F-050 AC-3),
  when I click it, then no book opens and a toast reads `Can't open far.pdf from the Notebook: it
  is on a network drive. Open it once from the Library, then it opens from here too.` Given a row of
  `password.pdf`, when I click it, then the row answers as its Library card does: F-001's toast
  `"password.pdf" is password-protected. Password-protected PDFs aren't supported yet.` shows, no
  book opens (a book that was open stays open on its page), the Notebook is shown, and no
  "isn't in this book" toast follows. (Corrected 2026-12-26: the app has no password entry;
  F-001 has it out of scope.)
- AC-6 (only paths main handed out): Given the Notebook loaded, when the page calls `library:open`
  with a `path` from that answer, then it is accepted; with the same path in another spelling
  (other case, a `..` part), with a path that was in an **earlier** answer but not the latest, or
  with `C:\Windows\win.ini`, then it is refused as today (`not-allowed`) and nothing is read.
  Before any `notebook:load` in this session, a path that is only in a highlights file is refused.
  A highlights file whose `book.path` is not an absolute path, is over the path length cap, holds
  a NUL character, does not end in `.pdf`, or starts with `\\` (a network share that is in
  neither the scan nor Recent) never puts a path on the list. Only the network share has rows to
  click (they answer with AC-5's `Network drive` toast); the other four are files F-050 already
  refuses (`checkBookIdentity`), so they show no rows, and the list's own check of them is a
  second guard proven by the unit test alone. (Corrected 2026-12-26, during the build.)
- AC-7 (look and keyboard): Given the Notebook in Margin at 1280 x 800, then the filter box
  stands in F-064's 720 px column, under the count line and above the first group, as wide as
  the column less its 32 px padding at each side: 36 px high, a 1 px control border, 4 px
  corners, a search icon at its left and, when not empty, an X button at its right (the
  drawing `DetailNotebook`). It has the accessible name `Filter highlights and notes`, the
  placeholder `Filter highlights and notes` and `dir="auto"`. `Tab` order: the rail, `Back to
  <title>` (with a book open), the filter box, its X (when not empty), then the rows; `ArrowDown` in the box moves the focus to the
  first row; `ArrowUp`/`ArrowDown` move between rows across book groups. A row is one button
  with F-064 AC-2's values unchanged (so the mounted-rows bound holds), the accessible name
  `<book title>, <page text>: <first 80 characters of the text or "Area highlight">`, the
  stitched focus ring, the pointer cursor and the soft fill on hover. Given F-050 AC-7's
  15,000 rows, when I type one letter, then the filtered list shows within 300 ms after the
  150 ms wait (measured in the page). After AC-1, no log file holds the filter text, a highlight
  text, a note or a title (D10). The heading line of the Notebook holds no `Add folder` and no
  `Open a file` button, with or without a book open; with a book open `Back to <title>` stands
  at its right as F-064 placed it. On the Notebook `Ctrl+O` still opens the file dialog and the
  chosen book opens; the Library's books keep all their header buttons.

## Data and interfaces
- **IPC:** no new channel. `library:open`'s allow rule gains the latest `notebook:load` paths (kept
  in main, replaced by each load, empty at start). `NotebookBook.path` (F-050) is that string. Main
  puts a path on the list only by "The allow rule" above.
- **Renderer:**
  - `lib/notebook-filter.ts` (pure): `filterNotebook(books, query)` → the books and rows that match,
    with counts; unit-tested (text, note, title, empty query, normalization, 15,000 rows).
  - The row's open carries a target `{ highlightId }`; after the book's
    highlights reach `ok`, it calls `highlightJumper.jump(id)` or shows the "not in this book"
    toast. A target is dropped if the open fails or another book opens first. Where the target
    is kept is the planner's choice (the plan: `features/notebook/open-row.ts`; the opener only
    counts its opens).
  - Notebook view state (memory only): `filter`, `lastOpenedRowId`. (Revision 2026-12-26: no
    remembered tab; in Margin the Notebook is the rail's own screen.)
- **Saved data:** none.
- **Input map row (added at Gate 2):** `Ctrl+F` → "with the Notebook shown: focus the Notebook's
  filter box; otherwise unchanged (F-014: opens the search box when a book is shown)". **Clash
  check (grep 2026-12-20):** `isSearchKey` (`lib/input-map.ts`) is the only `Ctrl+F` handler;
  `openSearch` returns at once when no book is open, and D20 hides Search while the Library covers
  the reading area. F-011 AC-3 pins "`Ctrl+F` opens nothing" on the Library; that stays true on the Books tab and
  gains the Notebook exception (AC-2). `lib/input-map.ts` is also changed by F-037, F-038 and
  F-041 (planner): F-051 builds after them.
- **Test hook:** F-050's `notebookRows()` (`{ bookTitle, pageText, text, note, color }`) returns
  the filtered rows; F-050's `setNotebookDelay(ms)` and `failNextNotebookLoad(reason?)` stay; `notebookState()` gains
  `filter`; the opener exposes its open count (test mode only).

## UI
- The filter box sits in F-064's column under the count line, above the list (AC-7): the Margin
  field with a lucide `Search` icon and an X button when not empty. Tokens, not literal colours.
- Rows become buttons with the pointer cursor and F-010's row hover; a `Missing` book's rows look
  the same and answer with AC-5's toast (they are not disabled: the reader learns why).
- No spinner for the filter (it is instant); the count line is `aria-live="polite"`.
- While a book opens from a row, the Library hides as it does for a card.
- Margin in Light, Sepia and Dark by its tokens; reduced motion: nothing to disable.

## Edge cases
- The filter text is found only beyond a highlight's first 600 characters: no match (the list
  holds the first 600; F-050's cap). Accepted and written here so nobody is surprised
- A filter typed while the list still loads: applied when the list arrives
- The list is reloaded on every visit (F-050): the filter is applied to the new list; a remembered
  row that is gone is simply not scrolled to
- Clicking two rows quickly: the second click wins; the first target is dropped
- The row's book is open but its highlights are still loading: the jump waits for them
- The row's book is open and `changed`: toast `That highlight isn't in this book any more.`
- A cross-page highlight: opens at its first part's page (F-029), both parts selected
- An area highlight row: opens and selects the area highlight the same way
- Reading direction: the opened book uses its own saved direction (F-021); nothing here mirrors
- Back after the open: one entry (the saved page); the history belongs to that book and is cleared
  when another opens (F-037 AC-5)
- F-040: the Notebook row may say `Page 13` while the opened book's indicator says `xii`; the PDF
  page is the same (D16)
- Fullscreen (F-041): opening from the Notebook keeps the window's fullscreen state, as a Library
  card does

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`filterNotebook` table) + e2e (text, note, title, spaces, the 150 ms wait) | `highlight-text.pdf`, `outline.pdf` |
| AC-2 | e2e (no match, `Clear`, X, `Escape`, `Ctrl+F` on each screen, letters typed) | `highlight-text.pdf` |
| AC-3 | e2e (open at highlight, selection, `getJumpHistory()`, Back, same spread, reveal at 200%) | `highlight-text.pdf` |
| AC-4 | e2e (open book not reopened, other book replaced, the rail's `Notebook` back to my filter and row, `Ctrl+L` from the book, restart) | `highlight-text.pdf`, `two-pages.pdf` |
| AC-5 | e2e (missing, changed, deleted highlight, network drive, the password message) | synthetic highlights file, `highlight-text.pdf`, `two-pages.pdf`, `password.pdf` |
| AC-6 | unit (allow-list part: latest answer only, exact strings, path checks) + e2e (page-side `library:open` calls) | `highlight-text.pdf` |
| AC-7 | unit (15,000-row filter time) + e2e (names, Tab and arrow order, 300 ms, log search, the heading line's buttons, `Ctrl+O`) | synthetic highlights files (`@slow` for 15,000) |

**Revision 2026-12-26, lighter rule:** the e2e tests of AC-1 to AC-7 are one new spec file,
`e2e/margin-notebook-filter.spec.ts`, started in the Margin look, Light only; the unit tests stay
as listed. The Classic specs (`notebook`, `notebook-many`, `library`, `search`) stay unedited.
**Merged Margin tests that this feature changes, for the tester to update** (the builder edits
no test): in `e2e/margin-screens.spec.ts` `F064_AC1` ("no filter box is drawn") and `F064_AC2`
("rows are text, not buttons"); also in `F064_AC1` the line that expects `Open a file` on the
Notebook (now: not there, and no `Add folder`), and in `e2e/margin-rail.spec.ts` `F061_AC5` the
click on `Open a file` on the Notebook with no book open (now `Ctrl+O` there; what it proves, a
file opens from the Notebook of an empty Library, stays). Only these three tests. Regression
case: AC-3's test.

**Tier guess:** ordinary, with one main-process change (the allow-list part) that needs the
top-tier review.

## Specs and files updated at Gate 2
- `docs/features/F-064-notebook-and-settings-screens.md`: AC-1 (the filter box) and AC-2 (rows
  are buttons); decision 11 and "As built" (the heading line keeps only `Back to <title>`);
  `F-050`: the same two lines, "in Margin".
- `docs/features/F-061-rail-and-view-menu.md` AC-5: "the header's `Open a file`" is the Library's
  books; on the Notebook a file opens with `Ctrl+O` or a drop.
- `docs/features/F-011-library.md`: `library:open` also accepts the Notebook's paths; the Library
  remembers its tab for the session; **AC-3** and its e2e: "`Ctrl+F` opens nothing, except on the
  Notebook tab, where it focuses the filter box"; `Escape` in the Notebook's non-empty filter box
  clears it first.
- `docs/features/F-014-search.md` and `docs/releases/v0.2.md` Input map: the `Ctrl+F` row.
- `docs/features/F-037-back-after-jump.md`: "the library open is not a jump" stays true; an open
  from a Notebook row is an open **followed by** a `'highlight'` jump.
- `CLAUDE.md` Electron security baseline, by the learner, if the code-reviewer wants the allow
  rule named there.

## Decisions (Gate 1, 2026-12-20)
Decided by the product-owner agent in the learner's place (`docs/reviews/po-decisions-v0.11.md`).
1. A row opens the book at its saved page and then jumps: the page I was reading is one Back away.
2. `Ctrl+F` on the Notebook tab focuses the filter box; nowhere else on the Library does it act.
3. The Library remembers the tab, the filter and the opened row for the session only.
4. Matched words are not marked in the rows in v0.11.
5. A matching book title (or file name without `.pdf`) keeps all of that book's rows.
6. A `Missing` row answers with a toast that points to "Relocate book…" on the Recent card.
7. The allow rule is the code-reviewer's six points; network share paths are left out of the
   Notebook's part (no network contact from browsing notes, D1).
8. `Escape` in an empty filter box is the Library's `Escape`.

## Check again before the build (F-063, F-064 and F-057 merged)
1. `features/notebook/notebook-view.tsx` as F-064 left it: the column, the count line, the row's
   parts and test ids, the row height the windowed list uses.
2. `app-events.ts`: where `Ctrl+F` is decided after F-063 (on `main` at `b509453`:
   `isSearchKey`, which returns when the Library is shown) and the `Escape` steps after F-064.
3. `stores/library-store.ts`: `show()` and `hide()` set `tab` back to `'books'`; the filter and
   the opened row therefore live with the Notebook, not with the tab.
4. `src/main/library/allow-list.ts` (`createAllowList(extraPaths)`) and `library.ts` after F-057
   and F-070.
5. `book-record.tsx`'s `All <n> highlights in the Notebook` still calls `showNotebook()`: it
   keeps doing so; a remembered filter is shown in the box, so the reader sees why rows are few.

## Decisions (Margin revision, Gate 1, 2026-12-26)
Decided by the product-owner agent; checked against `docs/process.md` §4. The 2026-12-20
decisions above stand except 3, and 2 reads "the Notebook screen" for "the Notebook tab".
1. **Margin only.** Classic and Japanese leave two features later; building the box twice would
   buy nothing.
2. **The rail's `Notebook` brings me back** to my filter and row (was: `Ctrl+L` and a remembered
   tab). `Ctrl+L` stays as F-061 AC-5 has it.
3. **The row keeps F-064's sizes**; only the whole row becomes a button.
4. **The record's line is not changed** (Out): a filter by title would also show other books'
   rows that hold the word.
5. **After F-057 and F-064, in Team C, beside F-065 or F-066**; back to v0.13 if it is not
   merged when F-066 merges (learner, 2026-12-26).

## Decisions on the plan (product owner, 2026-12-26)
`docs/plans/F-051-plan.md`, "Spec problems"; `docs/reviews/po-decisions-v0.12.md`.
1. **A `password.pdf` row answers as its Library card does**: F-001's message, no book opens,
   the Notebook stays. AC-5 asked for a password flow the app never had (F-001 Out: "Entering a
   password to open a protected PDF"; `lib/open-messages.ts`). Password entry would be new scope:
   the learner's to ask for, not built here.
2. **The filter box stays under the count line** (AC-7), though `DetailNotebook` draws it above:
   F-064 built and tested the heading and count line as one block, and the count is the box's
   answer either way. A difference from the drawing, accepted.
3. **Counts while filtering:** the count line is `2 of 3 highlights` (AC-1; the drawing's
   `, in 3 books` is left out: the groups on screen show it). Each group's count reads
   `<shown> of <all> highlights` while a filter is applied, as the drawing has it, so a title
   match that keeps a whole book reads `14 of 14 highlights`.
4. **Where the target lives is the planner's** (`open-row.ts`): no behaviour differs.
5. **The Notebook's heading line loses `Add folder` and `Open a file` in this feature** (the
   backlog line of 2026-12-26, "before F-051 or in it"; F-064 decision 11 waited only for F-057,
   now merged). They belong to the books; `Ctrl+O`, a drop and the rail's `Library` remain.
   Three merged tests change for it (Test plan).

## Decisions during the build (product owner, 2026-12-26)
The tester's two questions; `docs/reviews/po-decisions-v0.12.md`. Wording only: nothing built
and no committed test changes.
1. **AC-6: only a network share's rows can be clicked.** A highlights file with a relative,
   too long, NUL or non-`.pdf` `book.path` is refused whole by F-050 and shows no rows, so there
   is no click to answer. Security rule 2 keeps its checks as a second guard (unit test).
2. **AC-4: `Ctrl+L` is F-061 AC-5's, unchanged.** Over a book it returns to the book from the
   Notebook; from the book it shows the Library's books. The rail's `Notebook` is the way back
   to the filter and row.

## As built (Gate 2, product owner, 2026-12-26)
**Accepted 2026-12-26; merged a022707.** `po-decisions-v0.12.md`, "F-051 Gate 2".
- **Different from the drawing `DetailNotebook`, accepted:** the filter box stands under the
  count line (decision 2 on the plan); the count line reads `3 of 4 highlights`, without
  `, in 3 books` (decision 3); a row says `Page 4` (F-040's form, as F-064 has it).
- **The Notebook's paths are a list of their own in main**, read only when a book is opened
  (`library:open`). Reading a file, covers, titles, shelves and "is this path known" still accept
  only the scan and Recent, so a path that stands only in a highlights file can open its book and
  nothing else. Loads that overlap are joined, so an older answer never replaces a newer one.
- **The filter text and the opened row live with the Notebook** (memory only); the record's
  `All <n> highlights in the Notebook` therefore shows a remembered filter in the box.
- **With no rows (empty, failed, loading) there is no filter box**, so `Ctrl+F` does nothing
  there.
- **A double click on a row** ends as one click does (the book may be opened once more; the
  second jump wins); not tested yet (backlog, QA team).

## Open questions
None.
