---
id: F-056
title: Reading status in the Library
release: none
status: dropped
depends_on: [F-011, F-012, F-030, F-031, F-042, F-044, F-050, F-051, F-055, F-057, F-060, F-061, F-062, F-069]
---

> **Dropped (learner, 2026-12-26).** "Okay after this version 12. whatever features you have I think you
> can remove I don't require. Rather than adding new ideas or feature." Not built and no longer planned.
> The file is kept as history; nothing below is a plan. What follows v0.12 is the closing version,
> `docs/releases/v1.0-closing.md`.

## User story
As a reader with many PDFs in my library folders, I want each book to show whether I haven't
started it, am reading it or have finished it, and to see only one of those groups, so that the
Library is not one long wall of covers (learner's scope 2026-12-20, v0.12 "shelves and reading
status"; learner 2026-12-25: "I am good with … Shelves and reading status"; feature idea 11: "I
can't separate 'reading now', 'finished' and 'reference'").

Shelves I name myself are F-057; this spec is the status only.
(2026-12-25: F-057 moved to v0.12 and is built first, as real shelf rows with dragging. This spec
is revised to fit it before its own build: its "Before F-057" order, its card "More" menu and
filter row no longer hold.)

**Revised for Margin on 2026-12-26** (product-owner agent; learner the same day: "Also for the
already existing features in the v13 you can do margin revision"). Margin is the only look
(F-067) and the Library is shelves of lying books in piles (F-069, F-057,
`docs/design/margin/library-piles.md`) with the book record at the right (F-062). What a status
means, where it is saved and every rule in main are unchanged. **What changed:**
- the filter row is the **status tabs** under the Library's header, always shown
  (`screens.md` part 2), and a tab filters every shelf;
- "Mark as finished" is on the **book record's status button**; there is no card and no "More"
  menu;
- the Finished mark is on the lying book;
- the **title search** (220 px, beside the tabs) comes with this feature, as the Margin plan says
  (`plan.md`, "After the migration");
- AC-1 to AC-3 and AC-6 are rewritten, AC-7 (title search) is new, AC-4 and AC-5 change only the
  word "card"; Build order, Scope, UI, the test plan and Decisions 5, 7 and 9 to 12 follow.
Where older text below says "card", "All books" or "filter row", read "lying book", "the shelves"
and "status tabs". `status` is back to `draft`: **Gate 1 again before the build**, with the
`ui-designer` for Open question 1.

## Build order / shared files
- **After F-042, F-044 and F-055 are merged** (planner, 2026-12-25): F-042 and F-044 change
  `src/main/book-state/book-state.ts` and say "never in parallel". F-051, F-057, F-061, F-062 and
  F-069 are in `main` since v0.12.
- Files: `src/main/library/` (scan result), `src/main/book-state/book-state.ts` (one field in
  `FIELDS`, one setter), `src/main/ipc/library-ipc.ts` or `book-state-ipc.ts`,
  `src/shared/ipc.ts` and the preload (own block), the Margin Library's files as F-069 and F-057
  left them (header, shelves, lying book, `Reading now`), F-062's book record,
  `stores/library-store.ts`, new pure `lib/reading-status.ts`, `e2e/helpers/book-state.ts`. It
  uses F-061's menu component unchanged for the record's status button.
- Not beside F-055, nor beside anything that changes the Library or the book record.

## Scope
In:
- Three statuses, worked out per book: **Not started**, **Reading**, **Finished**
- "Mark as finished" / "Mark as not finished" on the book record's status button (F-062)
- Status tabs with a count per status under the Library's header; a tab filters every shelf
- A mark on Finished lying books
- A title search beside the tabs (Margin plan)
- Saved in the book's own file, so backup, restore and relocate carry it
Out (goes to docs/backlog.md):
- Finished set by itself when the last page is reached (learner 2026-12-25: Finished is only set
  by hand)
- "Mark as not started" for a book that was opened once (it would have to decide what happens to
  the saved page)
- Status in the Notebook; searching inside books, by file name or by folder from the title search
- A status menu on the lying book itself (right-click, `Shift+F10`): the record is the one place
- Sorting the Library; remembering the search or the tab across restarts
- Dates ("finished on …") shown anywhere; reading statistics, streaks or goals (not calm: feature
  ideas "not now" list)
- Marking several books at once

## Acceptance criteria
- AC-1 (statuses by themselves): Given a library folder holding `two-pages.pdf`,
  `highlight-text.pdf` and `outline.pdf`, none ever opened, when the Library is shown at
  1280 × 800, then under the header stand the tabs `All 3`, `Reading 0`, `Not started 3`,
  `Finished 0`, with `All` chosen (2 px ink frame, `aria-pressed="true"`), and no lying book has
  a Finished mark. When I open `outline.pdf`, go to page 4 and return to the Library (opening
  alone saves its position, F-012), then the tabs read `All 3`, `Reading 1`, `Not started 2`,
  `Finished 0`, and after a restart the same. A book that lies on several shelves counts once.
- AC-2 (finished by hand, on the record): Given AC-1's library, when I select `outline.pdf` (its
  record opens, F-062), then the record's status button reads `Reading`; when I open it and
  choose `Mark as finished`, then within 1 s the button reads `Finished`, the lying book shows
  the Finished mark on every shelf it lies on, the tabs read `Reading 0`, `Finished 1`,
  `books\<key>.json` holds a `finishedOn` date, the book no longer lies open on `Reading now`
  (F-069) and has no progress line. When I choose `Mark as not finished`, the book is Reading
  again, `finishedOn` is `null` and it lies open on `Reading now` again. When I mark
  `two-pages.pdf` (never opened) as finished and then as not finished, then it is Finished and
  then **Not started** again (not Reading). When I mark it as finished, open it, go to page 2
  and restart the app, then it is still Finished, it opens at page 2, and its book file holds
  the book's identity as F-012 saves it. The record's `Continue on page N` / `Start reading`
  button is unchanged by a status. A missing or unreadable book's record has no status button.
- AC-3 (the tabs filter every shelf): Given a library with one book of each status, a shelf of my
  own `Study` holding the Reading and the Finished book, and their folder's shelf, when I choose
  `Finished`, then every shelf (`Recent`, `Study`, the folder) shows only its Finished books, a
  shelf with none and `Reading now` are not shown, and no book or shelf is changed on disk;
  `All` shows everything again. A tab with no book shows its own line (UI) and the other tabs
  stay reachable. When the selected book is hidden by a tab, its record closes. The chosen tab
  lasts until the app closes; a restart starts at `All`. Dragging a book to a shelf (F-057) works as
  without a tab. Every tab is reachable with `Tab`;
  `Enter` or `Space` chooses it; `Escape` closes the record's status menu before it closes the
  record or the Library.
- AC-4 (carried with the book's data): Given `outline.pdf` opened and marked as finished, when I
  back up, remove the app data and restore (F-031's e2e steps), then it is Finished. Given the
  book is moved and relocated from its Missing Recent card (F-030's e2e steps), then the book at
  the new path is Finished. Given the PDF is replaced by another file under the same name (a
  `changed` book, F-007 AC-4), then the card keeps its saved status until the book is opened;
  opening it keeps the old data aside (F-012 saves the position on open) and the book is
  Reading.
- AC-5 (rules): `book-state:set-finished(path, finished)` rejects a non-string path, a path the
  latest scan or Recent didn't return (including `..` spellings), a path whose file no longer
  exists, a `finished` that isn't a boolean, and a book file that is read-only (made by a newer
  version, or it can't be read at all: F-000's `read-only` and `unreadable`); each refusal
  changes nothing on disk or in memory and writes one log line (channel and reason, no path),
  and the page shows the toast `Couldn't change "<file name>". Its saved data was made by a
  newer Book Reader or can't be read.` (for a vanished file: `Couldn't find "<file name>".
  Rescan the library and try again.`). Given a book file that is damaged (`{broken`), then
  F-000's recovery runs as on any load (the file is kept aside, F-012's toast shows) and the
  mark is saved in a fresh file. Given the save itself fails (the test makes `books\` a file),
  then the card goes back to what it was and the toast says `Couldn't save that for "<file
  name>". The disk may be full or the folder locked.` A stored
  `finishedOn` that isn't a date string or `null` reads as `null`. `main.log` holds no book path
  and no title.
- AC-6 (large libraries): Given a library folder with 300 PDFs (copies of `one-page.pdf`), of
  which 150 have a `books\<key>.json` written by the test (100 with an identity, 50 of those
  with `finishedOn`), when the Library is shown, then the lying books appear within 1 s as today
  (F-069) and the tabs' counts (`Not started 200`, `Reading 50`, `Finished 50`) and the Finished
  marks are right within 2 s; no PDF is read for a status; a wheel scroll during those 2 s moves
  the shelves within 200 ms; choosing a tab shows its books within 200 ms. (`@slow`.)
- AC-7 (title search, Margin revision): Given the Library with `outline.pdf`, `two-pages.pdf`
  and `highlight-text.pdf`, when I type `OUTL` into the search box beside the tabs (220 px,
  placeholder `Search titles`), then within 200 ms every shelf shows only books whose shown
  title (F-027) contains those letters in any letter case, shelves with none and `Reading now`
  without a match are not shown, and the tabs' counts do not change. With a tab chosen too, a
  book must match both. When nothing is left, one line says `No book title has "OUTLX".` (the
  typed text; for a tab alone, the tab's own line). `Escape` in the box empties it first; the
  `×` in the box empties it; an emptied box shows everything the tab allows. The search reads no PDF and starts no scan, is not
  remembered after a restart, and the typed text is never logged (D10).

## Data and interfaces
- **Status rule** (pure, `lib/reading-status.ts`, unit-tested):
  `readingStatus({ hasIdentity, finishedOn }) → 'not-started' | 'reading' | 'finished'`: a
  `finishedOn` date → Finished; else the book's file holds a `book` identity (it was opened and
  its position saved at least once) → Reading; else Not started. **A book file without an
  identity is Not started** (code-reviewer and planner, 2026-12-25): such a file exists when a
  never-opened book was marked and unmarked, or put on a shelf (F-057).
- **`books\<key>.json`:** new field `finishedOn: string | null` (ISO 8601 UTC, default `null`),
  declared in the book file's `FIELDS`. A new field with a default: no `schemaVersion` bump.
  F-031's backup and restore carry whole files, and F-030's relocate copies every declared
  field, so neither feature's code changes.
- **A never-opened book marked as finished** gets a book file with `finishedOn` and no `book`
  identity. Every reader of the file accepts that today (code-reviewer, 2026-12-25: load,
  `recent()`, backup, restore, the Notebook). The identity is added by the first saved page
  after its first open (F-012's `setPage`), which keeps the field; AC-2 proves it.
- **Reading the statuses:** main reads the book file of each listed book that has one, by the
  scan's own key, with the storage's `peek` (no saved-file object, no write), about 16 at a
  time, after the folder walk and without opening any PDF. The plan chooses whether statuses
  arrive with `library:scan` or in a second answer, as long as AC-6 holds. `LibraryBook` gains
  `status`.
- **IPC:** `book-state:set-finished(path: unknown, finished: unknown) → { ok: true, status } |
  { ok: false, reason: 'not-listed' | 'missing' | 'read-only' | 'save-failed' }` (a refusal is
  a value, as in `HighlightReply`; the page picks the toast from the reason); the save uses
  `patch` with `rejectOnSaveFailure: true`, so a failed save leaves memory as it was; sender
  check; the path must be in the library allow-list (F-011: latest scan plus Recent) and the
  file must exist; the setter checks read-only itself (a `patch` on a read-only file does not
  reject); per-book queue; `patch`. Main sets the date (the page never sends one).
- **Renderer:** `library-store` holds the filter (`'all' | status`, memory only) and the counts;
  the filter never starts a scan.
- **Logging:** `[library] status: finished (<key first 8>)`; never a path or title (D10).
- **Test hooks:** `libraryCards()` gains `status`; `libraryFilter()`.

## UI
Margin only. Sources, they win over older text: `docs/design/margin/screens.md` part 2 (header,
tabs, search, "Tab or search") and part 3 (the record), `buttons.md` (tabs and search 36 px, the
chosen tab framed, the record's status as a menu button), `library-piles.md` (the lying book).
```
│ Library                          [New shelf] [Add folder] [Rescan] [Open a file]  │
│ [All 9] [Reading 3] [Not started 4] [Finished 2]              [Search titles    ] │
│ Reading now · 2 books                                                             │
│ Recent ...   Study ...   D:\Books\Classics ...        (shelves of lying books)    │
```
- **Status tabs:** under the header, always shown, in the order `All`, `Reading`, `Not started`,
  `Finished`, each with its count; 36 px, paper fill, the chosen one with the 2 px ink frame and
  `aria-pressed`. They stay with the header while the page scrolls.
- **Title search:** 220 px, at the right of the tabs' line, placeholder `Search titles`, a `×`
  when it holds text. Under 900 px window width it goes below the tabs, full width.
- **Tab or search:** hides the other books, and shelves and boards left empty (`Reading now`
  too). Nothing left: `No book title has "whale".` for a search; for a tab alone
  `No books are marked finished yet.`, `You aren't reading any of these books yet.` or
  `Every book here has been started.`
- **Book record (F-062):** the status button stands where the drawing has it, between the page
  line and the main button: a 36 px menu button (F-061's menu component) reading `Not started`,
  `Reading` or `Finished`; its menu has one item, `Mark as finished` or `Mark as not finished`.
  The page line keeps F-062's words. Not on a missing or unreadable book's record.
- **Finished mark on a lying book:** Open question 1 (the Piles drawings have none). Whatever
  the mark is, it has the tooltip and accessible name "Finished", at least 3:1 on all eight
  cloths in Light, Sepia and Dark, and a Finished book has no progress line (F-069 AC-3).
- **States:** loading (counts show "…" until statuses arrive; the books are already there);
  empty (the lines above); error (AC-5's toasts; the record's button goes back to what it was);
  success (the mark, the button and the counts change, no toast).
- Light, Sepia and Dark, keyboard, the stitched focus ring, reduced motion. Follows the
  `ui-design` skill.

## Edge cases
- A book in two library folders has one card (F-011) and one status.
- The same PDF copied to two paths is two books (D4), each with its own status.
- A book whose state file is from a newer version or can't be read: Not started or Reading as
  far as it can be read, and "Mark as finished" is refused with AC-5's toast. A damaged file
  reads as Not started until F-000's recovery has run (AC-5).
- A folder is removed: its books leave the counts; their files and statuses stay (F-011 AC-4).
- 5,000 books (F-011's limit): statuses are read for the listed books only; no AC beyond AC-6.
- A book marked finished and then read again: it stays Finished until I unmark it.
- A book opened once by accident stays Reading ("Mark as not started" is Out).
- A never-opened book that was marked and whose file then goes missing has no Recent card, so
  F-030's relocate doesn't apply; its mark stays with the old path (D4: never deleted).
- After a relocate, the old data wins: a mark made on the new path's card before relocating is
  kept aside with that card's file (F-030's rule for existing data).
- Backup (F-031) holds at most 2,000 files. Each marked book has a book file, as each opened
  book has; a library with more marked and opened books than that gets F-031's "too big"
  message. Accepted here; raising the limit is a backlog line.
- Right-to-left books and reading direction: nothing differs.
- The Library over an open book (F-011 AC-3): marking the open book works; its position isn't
  touched.

## Test plan
The test builds its library folders in its temp folder from copies of generated fixtures.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`readingStatus`, counts, a book on several shelves counted once) + e2e | two-pages.pdf, highlight-text.pdf, outline.pdf |
| AC-2 | unit (setter; file without identity is Not started; first saved page keeps the field) + e2e (record's status button, mark on every shelf, `Reading now`) | outline.pdf, two-pages.pdf |
| AC-3 | unit (filter and counts) + e2e (tab over `Recent`, a shelf of mine and a folder; empty tab, record closes, drag, keyboard, restart) | two-pages.pdf, highlight-text.pdf, outline.pdf |
| AC-4 | e2e (backup and restore, relocate, replaced file) | outline.pdf, one-page.pdf |
| AC-5 | unit (argument rules, read-only, stored value) + e2e (refusals through the preload, vanished file, log search) | two-pages.pdf |
| AC-6 | e2e (`@slow`) | one-page.pdf (300 copies) |
| AC-7 | unit (title match, with a tab) + e2e (search, nothing left, `Escape`, with a tab, log search) | two-pages.pdf, highlight-text.pdf, outline.pdf |

## Open questions
1. **How does a Finished lying book look?** The Piles drawings have no status
   (`library-piles.md`: "Not in this version: reading status"), and the old spine's "full band,
   check at the foot" belongs to the upright spine that Piles replaced. Recommended: a small
   check stamp at the book's right end, where 18 px are kept free, in the binding's stamp colour.
   **Advice needed: `ui-designer`** (a drawing in the three themes) before Gate 1.
2. **`Reading now` and a book read to its last spread** (for the learner, with Gate 1): F-069
   takes a book on its last spread off `Reading now`, while its status here stays Reading until
   I mark it (Decision 1, learner: Finished is only set by hand). Recommended: keep both as they
   are; the `Reading` tab then shows it on its shelves, and one click on the record marks it.

## Decisions
Learner, 2026-12-25 ("yes to all"):
1. **Reading sets itself; Finished is only set by hand.** `End`, a jump to the index or a peek at
   the last page must not mark a book finished.

Product owner, 2026-12-25 (reasons and whose advice: `docs/reviews/po-decisions-v0.12.md`):
2. The three names are "Not started", "Reading" and "Finished" ("To read" would call every PDF
   in a folder something I plan to read).
3. The filter is not remembered after a restart: the Library opens on `All`, so a book never
   seems to be missing.
4. Reading means "opened and its position saved at least once", not "a book file exists"
   (code-reviewer, planner).
5. (Replaced by 9.) The filter row is hidden until a book is Reading or Finished, and is drawn quieter than the
   folder pills (advisor): a new Library looks as it does today.
6. Statuses are read from the book files, not from a new index file (planner): one truth, and
   backup and relocate need no change.
7. Builds after F-055, which owns the shared menu component (spec review).

Product owner, 2026-12-26, Margin revision (learner: "Also for the already existing features in
the v13 you can do margin revision"):
9. The status tabs are always shown, with zero counts too, as the agreed drawing has them
   (`screens.md` part 2): in Margin the tabs' line also holds the title search, so it is there
   anyway and must not jump when the first book is opened. Replaces 5.
10. A tab and the search filter every shelf, `Recent` included, and hide what is left empty
    (`screens.md`: "Tab or search: hides other spines and empty rows"). Before, Recent was not
    filtered; in Piles one rule for every shelf is easier to trust.
11. Marking is on the book record only (the Margin plan: "no card More menu"): the record is
    where everything about one book already is. A book marked finished leaves `Reading now`.
12. The title search is part of this feature (Margin plan). Titles only, nothing remembered, no
    key of its own. Decision 7 no longer holds: the menu component is F-061's.
