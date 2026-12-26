---
id: F-050
title: Notebook, step 1 - every book's highlights and notes in one list
release: v0.11
status: done (review)
depends_on: [F-000, F-007, F-010, F-011, F-012, F-016, F-023, F-027, F-029, F-030, F-031, F-040]
---

Drafted 2026-12-20 by the product-owner agent (ROADMAP v0.11 "Study"; learner 2026-12-20: "yes draft
v0.11 specs too"). The Notebook is split in two pipeline runs: **F-050** reads the saved data and
shows the list; **F-051** adds the filter box and opening a book at a highlight.
Gate 1: decided by Fable (product-owner agent) in the learner's place on 2026-12-20, after spec
review round 1 and the planner's, advisor's and code-reviewer's advice
(`docs/reviews/po-decisions-v0.11.md`).

Gate 2: product acceptance **Accept**, product-owner 2026-12-21 (merged as `2bf39ac`;
`docs/reviews/po-decisions-v0.11.md` "F-050 Gate 2"). The spec below reads as built: see
Decisions 10 to 17. One proof is still owed: AC-7's `@slow` e2e (`e2e/notebook-many.spec.ts`) has
not run yet; it runs alone with the next full e2e on `main`.

## User story
As a reader who highlights in many books, I want one place that lists the highlights and notes of
every book, grouped by book, so that I can read back what I marked without opening each book in
turn (feature ideas 2026-11-29, idea 7: "I remember writing a note but not in which book.
Highlights can only be seen with their book open"; product spec §1 "find them again").

## Build order / shared files
- **v0.11, Team B, one after the other: F-050 → F-051**, beside Team A's F-047 → F-048 → F-049.
  F-050 shares no behaviour with Team A's three. Shared files with them: `lib/panel-window.ts`
  (**F-050 adds its own function for its list and never edits `visibleRange` or F-048's
  function**, planner) and nothing else.
- **F-050 can start as soon as F-040 is in `main`** (it reads `pageOffset`), while the rest of v0.9
  and v0.10 build: its other shared files are `src/shared/ipc.ts` and `src/preload/index.ts` (a new
  block in each, as F-043 has) and `features/library/library-view.tsx` (the header). The planner
  confirmed this at Gate 1: start right after F-040 merges, on the second team.
- **Main reads through the storage layer, read-only.** Today no code lists the `highlights\`
  folder except F-031's backup (`listOriginals` in `src/main/data/backup.ts`: exact names only, so
  `.tmp`, `.bak`, `.corrupt-…`, `.changed-…` and relocate's kept-aside files never count). The
  Notebook uses the same name rule and reads each file the way the Library reads a book's saved
  page for its cards: `storage.peek` (`src/main/storage/storage.ts`; `recentOne` in
  `src/main/book-state/book-state.ts` is the pattern, gap-report-v0.3 finding 6). **A file is never
  written, migrated, given a `.bak`, or kept aside because the reader looked at the Notebook.**
- **The open book counts as it is now:** for a book whose highlights are loaded in this session,
  main answers from the loaded entry in `src/main/highlights/highlights.ts` (so a highlight added
  a second ago is there), not from a stale read of the file.
- **Item checks are F-007's:** `splitValid` and the pair rule (`shared/highlight-pairs`); colours
  and notes are narrowed as `displayColor` / `displayNote` do (`lib/highlight-color.ts`).
- New: `src/main/notebook/` (the reader, pure parts unit-tested), `src/main/ipc/notebook-ipc.ts`,
  `src/renderer/src/features/notebook/`, a store for the loaded list.
- F-050 adds **no saved file, no setting, no key, no CSS token, no dependency**.

## Scope
In:
- A `Books | Notebook` switch at the top of the Library screen; `Notebook` shows the list in place
  of the folders, Recent row and book grid
- One IPC call that returns every saved highlight, grouped by book
- Groups: one per book that has at least one highlight, the book with the newest highlight first;
  inside a group the rows are in page order
- Rows: colour, page, the highlighted text (or `Area highlight`), the note
- Books whose file is gone are still listed, marked `Missing` (their highlights are the reader's
  notes; D4: orphaned data is never deleted)
- Loading, empty, failed, unreadable-file and too-many states; a windowed list
- The list is loaded each time the Notebook is shown and dropped when it is left

Out (goes to `docs/backlog.md`):
- The filter box and opening a book from a row: **F-051**
- Changing anything from the Notebook: deleting, recolouring, editing a note (read-only view)
- Bookmarks (F-039) in the Notebook (Proposals 1)
- "Export highlights of all books at once" (backlog 2026-11-27; Proposals 2)
- A colour filter or chapter headers in the Notebook (F-048 has them inside one book)
- Printed page labels that live inside the PDF (`xii`): the Notebook never opens a PDF, so it
  shows page numbers, with F-040's saved offset when the book has one (Decisions 4)
- Relocating a Missing book from the Notebook (F-030 keeps it on the Recent card; Decisions 5)
- Covers in the Notebook; sorting options; an index or database (the files are read each time)
- A key that opens the Notebook (Decisions 2)

## The rules
- **Which files:** every `highlights\<key>.json` whose name is exactly 32 hex characters plus
  `.json`. At most 2,000 files are read (F-031's entry cap): with more, the 2,000 with the newest
  modification time; the others are counted in `filesLeftOut` and the last line reads `Some books
  were left out.` No `highlights\` folder at all (a fresh data folder) is the empty list, not a
  failure (Decision 15). A file over 16 MB is not parsed and counts as unreadable (the caps below cut the
  answer, not the parse, so the file size bounds main's memory).
- **A book is listed** when its file can be read, has a valid `book` identity and at least one
  valid highlight. A file that can't be parsed, is not a saved file, has a `schemaVersion`
  **lower** than the app's (opening the book itself migrates it), or has valid highlights but no
  valid `book` counts as **unreadable** (one number for the screen; the file is left exactly as it
  is). A file that parses at the app's version or newer and has **no valid highlight** is skipped
  silently, with or without a valid `book`: there is nothing to show or lose (Decision 11). A
  listed name that can no longer be read when its turn comes (it vanished meanwhile) also counts
  as unreadable. A file with a
  `schemaVersion` above the app's is read if its items pass the checks (reading changes nothing).
  The line is `1 book's highlights couldn't be read.` or `<n> books' highlights couldn't be read.`
- **A row** is one highlight; a cross-page highlight (F-029) is one row with both pages. Items
  that fail F-007's checks are skipped.
- **Order:** books by their newest `createdAt`, newest first (ties: file name, then key). Rows by
  page, then top edge as on an unrotated page, then `createdAt`, then `id` (`sortHighlights` with
  no page geometry: the Notebook has no PDF open; a rotated page may order two rows on it
  differently from the panel, accepted).
- **Book title:** the title the Library shows for that file when one is cached (F-027), else the
  file name without `.pdf`. Main reads F-027's `titles.json` with `storage.peek` (read-only, never
  written here) and applies the same sensible-title rule the Library applies.
- **Page text:** `Page 13`, or `Pages 13–14` for a pair; when the book's `books\<key>.json` (read
  the same read-only way) has a `pageOffset` other than 0, the form highlight rows use for an
  offset book (F-040's `applyPageOffset` with no PDF labels and the saved `pageCount`: `1 · page
  3`, a pair `ii–1 · pages 2–3`).
- **Caps for one answer** (planner at Gate 1: sensible; about 12 MB at the very worst, real data
  is kilobytes), applied in main before the answer is sent: text cut to 600
  characters per row with `…`, a note whole (at most 2,000, F-016); at most 20,000 rows and
  5,000,000 characters of text and notes in all. Rows are counted in display order; the first row
  that would pass a cap and every later row are left out and counted. A book whose rows were all
  cut is left out of `books`; `truncated` reports the cut (Decision 12).
- **Where the file is (`place`):** each listed book's path is checked as the Recent row checks
  it, at most 8 checks at a time, each cut off after 1 s: `'ok'`, or `'missing'` (not there, not
  checkable, or cut off). **A path on a network share (its first two characters are each `\` or `/`:
  `\\nas\…`, `//nas/…`, `\/nas\…`; Windows reads them all as a share) is never touched by
  the Notebook** unless the exact same string is already in the Library's scan or in Recent (the
  reader chose it there): otherwise its `place` is `'network'`, no check is made (no network
  contact because the reader looked at the Notebook; D1, code-reviewer) and its badge is `Network
  drive`.

## Acceptance criteria
The tests write `highlights\<key>.json` (and `books\<key>.json` where said) before launch with
`e2e/helpers/highlights-file.ts`; a book that only needs to be *listed* needs no PDF on disk.

- AC-1 (the list): Given saved highlights for `highlight-text.pdf` (two text highlights on pages 2
  and 3, the newer made at 10:00) and for `outline.pdf` (one on page 5, made at 11:00), when I
  open the Library and press `Notebook`, then the list shows the group `outline` with `1
  highlight` first, then `highlight-text` with `2 highlights`, each row under its book in page order, and the count line reads
  `3 highlights in 2 books`. (Reworded at Gate 2, Decision 13: the group names follow the Book
  title rule. In the e2e both books are in the library folder, so the Library has cached their PDF
  titles and the groups read `Outline` and `Highlight text`; a book the Library never showed
  reads as its file name without `.pdf`, as `old-book` in AC-3.) When I press `Books`, then
  the Library is as before (folders, Recent, grid). Given a book open and the Library shown over
  it (`Ctrl+L`), the same switch and list are there.
- AC-2 (what a row shows): Given `highlight-text.pdf` with a Mint highlight on S1 (page 2) with
  the note `check this`, a cross-page highlight on S3 (pages 2-3) and `scanned.pdf` with an area
  highlight on page 4, then the S1 row shows a Mint dot, `Page 2`, S1's text and, on its own line
  with a note icon, `check this`; the S3 row shows `Pages 2–3` and the pair's text as the highlights panel
  shows it (one row, not two); the area row shows `Page 4` and `Area highlight`. Given
  `books\<key>.json` for `highlight-text.pdf` with `pageOffset: 2` and a highlight on page 3, then
  that row's page text is `1 · page 3` and the S3 pair's is `ii–1 · pages 2–3` (F-040's form, as
  the highlights panel shows it). A highlight whose
  stored colour is unknown shows the Sunny dot; a stored note that is not a string shows no note.
- AC-3 (missing books, kept-aside files): Given a highlights file whose `book.path` is
  `<tmp>\gone\old-book.pdf` (no such file) with two highlights, then its group shows `old-book`,
  a `Missing` badge and both rows. Given a highlights file whose `book.path` is
  `\\nas\books\far.pdf` (in neither the scan nor Recent), then its group shows the badge `Network
  drive` and main made no file-system call for that path (the reader's fake fs in the unit test
  records none). Given 20 listed paths whose check never answers (unit, stubbed), then the answer
  comes within 4 s with all 20 as `'missing'`. Given files named `<key>.corrupt-20261201-101500.json`,
  `<key>.changed-20261201-101500.json`, `<key>.json.tmp` and `<key>.bak` in `highlights\`, then
  none of them adds a group or a row. Given a book relocated with F-030 (the old key's file was
  kept aside), then the book is listed once, under its new path.
- AC-4 (looking never changes a file; the call is closed): Given a `highlights\<key>.json` that is not valid JSON,
  one with `schemaVersion` 999 holding one valid highlight, one with `schemaVersion` 0 (older
  format) and two good files, when I show the Notebook and leave it, then the list holds the two
  good books and the version-999 book; the line `2 books' highlights couldn't be read.` shows
  under the list (the damaged one and the older-format one, which the book's own open migrates
  later; with one such file the line is `1 book's highlights couldn't be read.`); **every file under the data folder is byte-identical to before and no file was added**
  (no `.corrupt-`, `.bak` or `.tmp`); no toast appears. When I later open the damaged book
  itself, then F-007's own damaged-file handling runs as it always did. `notebook:load` called
  with any argument, or from a sender that isn't the main window's page (`fromPage`), is refused
  and reads no file; its answer holds only the fields listed under "Data and interfaces", no text
  over 600 characters and no note over 2,000.
- AC-5 (fresh every time): Given `highlight-text.pdf` open, when I add a highlight on page 3,
  press `Ctrl+L` and `Notebook` within the same second, then the new highlight is in the list.
  When I go back to the book, delete it, and show the Notebook again, then it is gone. Given a
  backup made with five highlights (F-031), one of them deleted afterwards, and the backup
  restored (the app restarts), then the Notebook shows five again.
- AC-6 (states, switch, look, logs): Given no highlights file at all, then the Notebook shows `No highlights yet.
  Highlights and notes from all your books will be listed here.` Given the load takes over
  300 ms (the test hook's delay), then three shimmer groups show until it ends, and nothing
  before 300 ms. Given the load fails (the test hook makes `notebook:load` reject), then the body
  reads `Couldn't read your highlights. <reason>` with a `Try again` button that loads again.
  Given I leave the Notebook while it loads, then no error or toast appears and the next visit
  loads anew. The switch is a tab list (`role="tablist"`, two tabs, `ArrowLeft`/`ArrowRight` move
  between them, focus ring `--focus-ring`) and stays in view while the list scrolls; after an app
  start the Library shows `Books` (F-051 remembers the tab within a session). In a 640 × 480
  window in Light, Sepia and Dark, and in the Japanese look (F-033), a group header's title, count
  and badge are on one line without overlap. After AC-2, no log file holds a highlight's text, a
  note, a book title or a path; the load logs counts and reasons only (`[notebook] 3 books, 5
  highlights, 0 unreadable`) (D10).
- AC-7 (many highlights): Given three highlights files with 5,000 highlights each (text of 200
  characters, paths that don't exist), when I show the Notebook, then the first rows are on
  screen within 3 s, at most 40 row or header elements are mounted at any scroll position, the
  last row is reachable, and the renderer's memory is at most 100 MB above the Library's
  (`app.getAppMetrics()`); after I press `Books`, the store holds no rows (`notebookState().rows`
  is 0). Given five such files (25,000), then 20,000 rows are listed and the last line reads
  `Showing 20,000 of 25,000 highlights.`
## Data and interfaces
- (Changed by F-062, 2026-12-25.) A second, read-only reader of the highlights files:
  `notebook:book(path)` answers one book's count, its latest three highlights and its
  `pageOffset` for the Library's record. It takes a path from the library allow-list, follows this
  spec's read rules (the loaded entry, else a peek; a network path is not touched) and writes
  nothing. `notebook:load` is unchanged.
- **IPC:** `notebook:load` (renderer → main, no arguments) →
  ```ts
  interface NotebookLoadResult {
    books: NotebookBook[]
        /** Files left out because they couldn't be read. */
    unreadable: number
    /** Files beyond the 2,000-file cap. */
    filesLeftOut: number
    /** Set when a cap cut the list: rows sent and rows that exist. */
    truncated: { shown: number; total: number } | null
  }
  interface NotebookBook {
    key: string            // 32 hex, the file's name
    path: string           // the saved `book.path`
    fileName: string
    title: string | null   // F-027's cached title, or null
        place: 'ok' | 'missing' | 'network'

    pageOffset: number     // F-040, 0 when none
    pageCount: number      // the saved identity's page count; the page text rule needs it (Decision 10)
    rows: NotebookRow[]
  }
  interface NotebookRow {
    id: string
    page: number           // 1-based PDF page (D16)
    lastPage: number       // = page, or the second page of a pair
    kind: 'text' | 'area'
    text: string | null    // null for an area; cut to 600 characters
    color: HighlightColor
    note: string | null
    createdAt: string
  }
  ```
  One load runs at a time: a second call while one runs gets the same answer. The handler checks
  the sender (`fromPage`) like every other handler.
- **Preload:** `loadNotebook(): Promise<NotebookLoadResult>`.
- **Saved data:** none. Nothing is cached on disk; D5's choice is unchanged (JSON files, no index).
  D5's trade-off cell names the Notebook since 2026-12-20 (Decisions 1).
- **Renderer:** `features/notebook/` with a store `{ status: 'idle' | 'loading' | 'ok' | 'failed';
  result }`; cleared when the Notebook is left. The list is windowed with two fixed heights: group header
  48 px, row 76 px (F-010's row height), through F-050's own function in `lib/panel-window.ts`.
- **Test hook:** `notebookState()` → `{ status, books, rows, unreadable, truncated }` (counts) and
  `notebookRows()` → the listed rows' `{ bookTitle, pageText, text, note, color }` in display
  order; a delay and a fail-next switch for the load, `setNotebookDelay(ms)` and
  `failNextNotebookLoad(reason?)` (test mode only). Both switches live in the renderer's hook and
  wrap the preload call; main has no test hook, and `notebook:load`'s argument and sender checks
  are unit-tested on the handler (Decision 14).

## UI
(Changed by F-061, 2026-12-25: in the Margin look the `Books | Notebook` tabs are not drawn: the rail has a `Library` and a `Notebook` button, and the heading of the screen is `Library` or `Notebook`. `showNotebook()` in the library store also shows the Library screen, so the rail opens the Notebook over an open book. Classic and Japanese keep the tabs.)

- **Switch:** two tabs, `Books` and `Notebook`, **in the place of the Library's heading**
  (advisor: the tabs are the heading; the active one is filled), pinned at the top of the
  Library's scroll area so they stay in view (the whole header row is pinned). The `Library`
  heading stays in the page for screen readers and as the focus target over a book
  (`h2#library-heading`, visually hidden; Decision 16). `Add folder`, `Rescan`
  and `Open a file` stay in the header; `Rescan` is hidden on the Notebook tab.
- **Count line** under the tabs, `--text-muted`: `3 highlights in 2 books`; not shown while
  loading or empty.
- **Group header:** the book's title (one line, ellipsis, `dir="auto"`, full title in `title`),
  its count (`12 highlights`) in `--text-muted`, and the `Missing` badge F-012's Recent card uses, or `Network drive` in the same look.
- **Row:** F-010's row look: the colour dot, the page text, then the text (two lines, or one line
  when there is a note) and the note (one line, lucide `StickyNote` icon, `--text-muted`). In
  F-050 a row is plain text, not a button (F-051 makes it one).
- The list is one column, at most 720 px wide, centred in the Library's area; it scrolls inside
  the Library's scroll area.
- States as in AC-6; the `couldn't be read` and `Showing … of …` lines are quiet last lines in
  `--text-xs` `--text-muted`.
- Three themes and the Japanese look; keyboard first; no animation beyond the shimmer (none with
  reduced motion).

## Edge cases
- The same PDF saved under two paths (a copy): two books, two groups (D4: a book is its path)
- A book whose file changed since (`changed`, F-007): the Notebook can't know without opening the
  PDF and lists the saved highlights; opening the book warns as today
- A highlights file with `highlights: []`, or only invalid items: not listed, not "unreadable"
  (also when its `book` is not valid; Decision 11)
- No `highlights\` folder yet: the empty state, no error (Decision 15)
- A `books\<key>.json` that is damaged or missing: offset 0; the file is not touched
- A stored `pageOffset` on a book that has printed labels inside the PDF (only by a hand edit;
  F-040 doesn't offer the control there): the Notebook shows the offset form; accepted
- Library with no folder and no Recent book (F-001's empty state shows instead of the Library):
  no switch, so no Notebook; it appears once a book was opened
- An unplugged drive letter: `missing` after at most 1 s per check, 8 at a time (the rules)
- A network share path: `network`, never checked, unless the Library scan or Recent already holds it
- More than 2,000 highlights files: the rule above (`filesLeftOut`, `Some books were left out.`);
  unit test with 2,001 names in a fake folder
- Two quick visits: one load at a time; the second visit shows the second load's answer
- Text in right-to-left script: `dir="auto"` per row
- Restore pending (F-031, before the restart): the Notebook shows the files as they are now
- Reading direction of a book plays no part here

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (group and book order) + e2e (switch, groups, counts, with a book open) | `highlight-text.pdf`, `outline.pdf` |
| AC-2 | unit (row mapping: pair, area, colour, note, offset text) + e2e | `highlight-text.pdf`, `scanned.pdf` |
| AC-3 | unit (file-name rule; network path never touched; checks that never answer) + e2e (missing path, kept-aside names, relocate) | synthetic highlights files; `highlight-text.pdf` copy for relocate |
| AC-4 | unit (reader over a fake storage: never calls `load`, `save`, `keepAside`; handler: argument and sender refused; 16 MB file not parsed; 2,001 files) + e2e (data folder hashed before and after; answer shape) | synthetic highlights files |
| AC-5 | e2e (add, delete, backup and restore with `e2e/helpers/backup.ts`) | `highlight-text.pdf` |
| AC-6 | e2e (empty, delay, failure + retry, leave while loading; tabs, pinned switch, 640 × 480 in themes and the Japanese look, log search) | none; `two-pages.pdf`, `highlight-text.pdf` |
| AC-7 | unit (caps: 20,000 rows, 5,000,000 characters, 600 per text) + e2e `@slow` (15,000 and 25,000 rows, mounted count, time, memory) | synthetic highlights files |


**Tier guess:** hard: a new main module reading every saved file, a new IPC channel and a new
screen. Review on the top tier (main + IPC + saved data).

## Specs and files updated at Gate 2
- `docs/features/F-011-library.md`: the Library has a `Books | Notebook` switch (done at Gate 2,
  2026-12-21).
- `docs/features/F-007-*.md` / `F-023`: one more reader of `highlights\`, read-only (done at
  Gate 2, 2026-12-21; also F-012, F-027 and F-040, whose files and rules the Notebook reads, and
  F-001's test hook list).
- `docs/features/F-031-backup-restore.md`: nothing to back up for the Notebook (it saves nothing)
  (done at Gate 2, 2026-12-21).
- `docs/features/F-051-notebook-filter-and-open.md`: brought in line with F-050 as built (the
  share-path form, the titles, the hook names; done at Gate 2, 2026-12-21).
- `CLAUDE.md` Architecture (`src/main/notebook/`), by the learner (still open).

## Proposals for the learner (not in this spec)
1. Bookmarks (F-039) as rows in the Notebook: you asked for "all highlights and notes"; a bookmark
   has neither text nor note, so it is left out. Say so if you want them listed.
2. "Export highlights of all books at once" (backlog 2026-11-27) fits the Notebook screen as one
   button; the ideas file placed it with the Notebook. Not asked for v0.11, so it stays in the
   backlog.

## Decisions (Gate 1, 2026-12-20)
Decided by the product-owner agent in the learner's place (`docs/reviews/po-decisions-v0.11.md`).
1. **D5 wording, answered by the learner ("ok", 2026-12-20):** D5's trade-off cell in
   `ROADMAP.md` now ends "The Notebook (F-050) reads every highlights file read-only when shown;
   still no index". D5's choice is unchanged (JSON files, read each time).
2. The Notebook lives on the Library screen as `Books | Notebook` tabs in the heading's place,
   pinned (advisor); no toolbar button, no key.
3. Rows in page order inside a book; books newest first.
4. PDF page numbers, with F-040's saved offset; no labels from inside the PDFs.
5. Books whose file is gone are listed with `Missing`; relocating stays on the Recent card.
6. Read-only in v0.11.
7. Caps: 2,000 files, 16 MB a file, 20,000 rows, 600 characters of text a row, 5,000,000
   characters in all (planner).
8. Seven ACs: the IPC part of the old AC-8 is in AC-4, its look and log part in AC-6.
9. A network share path is never checked or opened from the Notebook unless the Library scan or
   Recent already holds it (code-reviewer; D1).

## Decisions (Gate 2, 2026-12-21, product-owner; `po-decisions-v0.11.md` "F-050 Gate 2")
10. `NotebookBook` has `pageCount` (plan Spec problem 1): F-040's page text needs it and the
    renderer builds the text.
11. Unreadable or empty (plan Spec problems 2 and 3): a file with no valid highlight is skipped
    silently, even when its `book` is not valid; unreadable is "can't be parsed, not a saved file,
    older `schemaVersion`, over 16 MB, vanished, or valid highlights with no valid `book`".
12. A book whose rows were all cut by a cap is not in `books` (plan Spec problem 4).
13. AC-1's group names follow the Book title rule (review round 2, finding 1): the Library's
    cached title wins, as for any book the reader sees in the grid.
14. The load's test switches are in the renderer only (plan Spec problem 5).
15. No `highlights\` folder is the empty list.
16. The header row is pinned as a whole and keeps a visually hidden `Library` heading (plan Spec
    problem 6): focus over a book and F-011's tests are unchanged.
17. A share path is recognised in every slash form (review round 1, finding 3): the rule's purpose
    is "no network contact because I looked at my notes" (D1), so `//nas/…` counts as `\\nas\…`.

## Open questions
None.

## Changed by F-064 (2026-12-26)
In the Margin look the Notebook is a white column 720 px wide on the desk colour. Each book's group starts with a 6 x 32 px block in the book's cloth colour (the Library's colour for it), its title, and at the right its count and `Missing` or `Network drive`. A row has a 12 px square in the highlight's mark colour, the text at 15 px (up to two lines), a note on its own line, and the page at the right in Mono; rows are at least 44 px and as high as they need (measured), not one fixed height, and the windowed list still mounts at most AC-6's bound. Data, order, caps and every sentence are unchanged; Classic and Japanese look as before.

## Changed by F-051 (2026-12-26)
In the Margin look only: a filter box stands under the count line, and each row is a button that opens its book at that highlight (F-051). While a filter is applied the count line reads `<shown> of <all> highlights` and each group's count the same for its book; books without a matching row are hidden. The heading line holds only `Back to <title>`. Within a session the Notebook remembers the filter text and the opened row (not a tab); after a restart the box is empty. `NotebookBook.path` of the latest `notebook:load` answer may be sent to `library:open` (never a network share path). Classic and Japanese: rows stay plain text with no filter box, as above.
