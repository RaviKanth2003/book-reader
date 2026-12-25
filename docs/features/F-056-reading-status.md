---
id: F-056
title: Reading status in the Library
release: v0.13
status: ready
depends_on: [F-011, F-012, F-030, F-031, F-042, F-044, F-050, F-051, F-055]
---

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

## Build order / shared files
- **After F-051, F-042 and F-044 are merged** (planner, 2026-12-25): F-042 and F-044 change
  `src/main/book-state/book-state.ts` and say "never in parallel"; F-051 changes
  `src/main/library/` and `features/library/`. **After F-055** (it builds the shared menu
  component this spec's "More" menu uses). **Before F-057**, same team (same files).
- Files: `src/main/library/` (scan result), `src/main/book-state/book-state.ts` (one field in
  `FIELDS`, one setter), `src/main/ipc/library-ipc.ts` or `book-state-ipc.ts`,
  `src/shared/ipc.ts` and the preload (own block), `features/library/library-view.tsx`,
  `library-card.tsx`, `stores/library-store.ts`, new pure `lib/reading-status.ts`,
  `e2e/helpers/book-state.ts`. It uses F-055's `components/ui/menu.tsx` unchanged.
- Not beside F-055 or F-057.

## Scope
In:
- Three statuses, worked out per book: **Not started**, **Reading**, **Finished**
- "Mark as finished" / "Mark as not finished" on a book's card in "All books"
- A status filter over "All books" with a count per status
- A small mark on Finished cards
- Saved in the book's own file, so backup, restore and relocate carry it
Out (goes to docs/backlog.md):
- Finished set by itself when the last page is reached (learner 2026-12-25: Finished is only set
  by hand)
- "Mark as not started" for a book that was opened once (it would have to decide what happens to
  the saved page)
- Status on Recent cards and in the Notebook; a progress bar or percentage on "All books" cards
  (F-011 Out, stays)
- Opening the card's menu with a right-click or `Shift+F10`
- Shelves (F-057); sorting or searching the Library (parked backlog line)
- Dates ("finished on …") shown anywhere; reading statistics, streaks or goals (not calm: feature
  ideas "not now" list)
- Marking several books at once

## Acceptance criteria
- AC-1 (statuses by themselves): Given a library folder holding `two-pages.pdf`,
  `highlight-text.pdf` and `outline.pdf`, none ever opened, when the Library is shown, then no
  filter row is shown (there is nothing to tell apart) and no card has a mark. When I open
  `outline.pdf` and return to the Library (opening alone saves its position, F-012), then the
  filter row shows `All (3)`,
  `Not started (2)`, `Reading (1)`, `Finished (0)`, and after a restart the same.
- AC-2 (finished by hand): Given AC-1's library, when I open the "More" button on the
  `outline.pdf` card and choose "Mark as finished", then the card shows the Finished mark within
  1 s, the row reads `Reading (0)`, `Finished (1)`, and `books\<key>.json` holds a `finishedOn`
  date. When I choose "Mark as not finished", the book is Reading again and `finishedOn` is
  `null`. When I mark `two-pages.pdf` (never opened) as finished and then as not finished, then
  it is Finished and then **Not started** again (not Reading). When I mark it as finished, open
  it, go to page 2 and restart the app, then it is still Finished, it opens at page 2, and its
  book file holds the book's identity as F-012 saves it.
- AC-3 (filter): Given a library with one book of each status, when I choose `Reading`, then
  "All books" shows only that book and its heading reads "Reading (1)"; `All` shows the three
  again and the heading reads "All books (3)". A filter with no book shows its own line (UI) and
  the other filters stay reachable. When the row disappears while a filter is chosen (I unmark
  the only Finished book while `Finished` is chosen, and no book is Reading), then the filter
  goes back to `All` and every book is shown. The Recent row is not filtered. The chosen filter lasts
  until the app closes; a restart starts at `All`. Every filter button and each card's "More"
  button is reachable with `Tab`; in the "More" menu arrow keys move, `Enter` chooses, and
  `Escape` or a click outside closes it, before `Escape` closes the Library.
- AC-4 (carried with the book's data): Given `outline.pdf` opened and marked as finished, when I
  back up, remove the app data and restore (F-031's e2e steps), then it is Finished. Given the
  book is moved and relocated from its Missing Recent card (F-030's e2e steps), then the card at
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
  with `finishedOn`), when the Library is shown, then the cards appear within 1 s as today
  (F-011 AC-2) and the counts (`Not started (200)`, `Reading (50)`, `Finished (50)`) and the
  Finished marks are right within 2 s; no PDF is read for a status; a wheel scroll during those
  2 s moves the grid within 200 ms. (`@slow`.)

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
```
│ Library   [Books | Notebook]              [Add folder] [⟳ Rescan] [Open a book]   │
│ Recent ──                                                                          │
│ All (17) · Not started (9) · Reading (5) · Finished (3)                            │
│ All books (17)                                                                     │
│ ┌✓────⋯┐ ┌─────⋯┐ ┌─────⋯┐    ✓ = Finished mark, top-left of the cover             │
│ │cover │ │cover │ │cover │    ⋯ = "More" button, top-right, on hover and on focus  │
│ └──────┘ └──────┘ └──────┘                                                         │
```
- **Filter row:** above "All books", four text buttons with their counts, quieter than the
  folder pills (no fill; the chosen one is underlined in `--accent` and has `aria-pressed`).
  Shown only when at least one listed book is Reading or Finished; when it is hidden the filter
  is `All` (AC-3). The heading under it becomes the chosen status's name and count.
- **Card:** a "More" icon button (MoreHorizontal) at the cover's top-right, where a Recent card
  has its remove button, shown on hover and whenever the card or the button has focus,
  `aria-label` "More for <title>". Its menu has one item now: "Mark as finished" or "Mark as not
  finished" (F-057 adds shelves to it). The Finished mark is a small Check badge on `--success`
  at the cover's top-left with the tooltip "Finished"; error covers (F-011 AC-5) show no "More"
  button.
- **States:** loading (counts show "…" until statuses arrive; cards are already there); empty
  (a filter with no book: `No books are marked finished yet.`, `You aren't reading any of these
  books yet.` or `Every book here has been started.`); error (AC-5's toasts; the card stays as
  it was); success (the mark and counts change, no toast).
- Three themes, both looks (Classic and Japanese), keyboard, focus ring, reduced motion. Follows
  the `ui-design` skill.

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
| AC-1 | unit (`readingStatus`, row shown or hidden) + e2e | two-pages.pdf, highlight-text.pdf, outline.pdf |
| AC-2 | unit (setter; file without identity is Not started; first saved page keeps the field) + e2e | outline.pdf, two-pages.pdf |
| AC-3 | unit (filter and counts) + e2e (filter, empty filter, keyboard, restart) | two-pages.pdf, highlight-text.pdf, outline.pdf |
| AC-4 | e2e (backup and restore, relocate, replaced file) | outline.pdf, one-page.pdf |
| AC-5 | unit (argument rules, read-only, stored value) + e2e (refusals through the preload, vanished file, log search) | two-pages.pdf |
| AC-6 | e2e (`@slow`) | one-page.pdf (300 copies) |

## Open questions
None.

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
5. The filter row is hidden until a book is Reading or Finished, and is drawn quieter than the
   folder pills (advisor): a new Library looks as it does today.
6. Statuses are read from the book files, not from a new index file (planner): one truth, and
   backup and relocate need no change.
7. Builds after F-055, which owns the shared menu component (spec review).
