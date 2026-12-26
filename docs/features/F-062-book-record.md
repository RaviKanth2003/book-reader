---
id: F-062
title: Book record
release: v0.12
status: done (review)
depends_on: [F-011, F-012, F-027, F-030, F-050, F-058, F-060]
---

Drafted 2026-12-25 by the product-owner agent from `docs/design/margin/plan.md` (F-062).
Gate 1: `ready`, product-owner agent, 2026-12-25, after the last check against F-058 and F-060 as
merged (`3ec3d4e`); see "Decisions (Gate 1)". It needs nothing of F-059 and starts before it merges.
Spec review round 1 applied 2026-12-25 (`docs/reviews/spec-review-margin-2.md`): findings 1, 5 to 10
and 17 to 19, all accepted.

## User story
As a reader, I want one click on a spine to show me that book: its cover, where I am and my last
highlights, with one button to go on reading, so that I can look along my shelf without opening
every book.

Learner, 2026-12-25: "Yes I'm good with the UI design"; question 3 of `screens.md` ("One click opens
the record, not the book? Yes; double-click opens"). Step 5 of 11 (`docs/design/margin/plan.md`).
In the Margin look only; Classic and Japanese keep the cards.

## Build order and shared files
- **Starts now** (2026-12-25): F-058 and F-060 are in `main`. It may run beside **F-059** (bottom
  bar): they share only `styles.css`, one block each at its end. **F-061** (rail) starts after
  F-059 merges and so builds on this feature or beside its end; the split below keeps them apart.
  Never beside another feature that changes the rows, the spines or `src/main/notebook/`.
- **Who owns what in the Library (both specs say the same):** F-062 owns the rows (`shelves.tsx`),
  the spines (`spine.tsx`), the new record, `cover-queue.ts`, `features/library/index.ts` and main
  (`src/main/notebook/`, `src/shared/ipc.ts`, the preload). Because it is built first, F-062 also
  moves the `Books / Notebook` choice out of `library-view.tsx`'s local state (`useState` there
  today) into `stores/library-store.ts`, with a `showNotebook()` setter, and changes nothing else
  in `library-view.tsx` but reading it and placing the record; AC-3's Notebook line calls that
  setter. F-061 then uses the same setter and owns `library-screen.tsx`, the header,
  `library-button.tsx`, `back-to-book-button.tsx` and `notebook-tabs.tsx`. Shared, each adds its
  own lines: `styles.css` (one block each at the end), `stores/library-store.ts`,
  `e2e/helpers/library.ts`.
- **As merged in F-060** (read at `3ec3d4e`): a spine is a `<button data-book-card data-spine>`
  whose click calls `openFromLibrary(book.path)`; a Recent spine is wrapped in `data-recent-card`
  with the hover button `Remove from recent` on it and, when missing, `Relocate book…` under it.
  This feature changes the click to "select", removes those two buttons from the spine and puts
  them in the record; the `data-` names stay, so `e2e/helpers/library.ts` keeps working.
  `openFromLibrary` hides the Library only for a book that was already open; `Continue` and the
  double-click use it as it is.
- Design sources: `screens.md` parts 2 and 3, `buttons.md`. Drawings to open: `DetailLibrary`,
  `DetailLibraryDark`, `DetailNarrow`. A drawing shows the end state: the status button, the shelf
  chips and `Add to a shelf` are not part of this feature.
- The grey blanks and the empty-shelf drawing were built in F-060; nothing of them moves here.

## Scope
In (Margin look):
- One click or `Enter` on a spine selects it (ink ring) and opens its record at the right; a
  double-click, or `Enter` again, opens the book
- The record: cover, title, file name, where I am, `Continue on page 42` or `Start reading`, the
  latest three highlights and a line to the Notebook, `Remove from recent`
- Missing and unreadable books in the record; `Remove from recent` and `Relocate book…` move from
  the spine (F-060) into the record
- A read of one book's highlights in main, read-only as F-050's
- `Show all <n>` for a row longer than two lines (moved here from F-060)
Out:
- The status button: F-056. Shelf chips and `Add to a shelf`: F-057 (F-056 in v0.13; F-057 in v0.12 since 2026-12-25, built after F-069)
- Opening a highlight from the record, and the Notebook opened at that book: F-051
- Contents in the record (`screens.md` question 6: only if sized S; it was sized M): not built
- Covers anywhere else; changing or deleting a highlight from the record

## Acceptance criteria
- AC-1 (select, then open): Given the Library in Margin with `outline.pdf` in a folder row, when I
  click its spine once, then the spine has a 2 px ink ring and `aria-pressed="true"`, the record
  opens at the right, 360 px wide, the rows keep their place beside it, and the book is not opened.
  When I click another spine, then the ring and the record move to it. When I double-click a
  spine, or press `Enter` on a focused spine twice, then the book opens at its saved page (the
  first `Enter` selects it and focus stays on the spine). The second click of a double-click opens
  the book of the first click wherever it lands (the event's click count, not its target): the
  record opening may have moved the rows or, under 900 px, covered them. A single click on the
  spine already selected keeps the record; only a double-click or `Enter` opens. `Escape` or the
  record's `Close` button closes the record and focus returns to its spine. Over an open book the
  first `Escape` closes the record only; the next returns to the book, and only a later one leaves
  fullscreen (the record takes the key before the window's listener and marks it used). The record is not remembered: it is closed
  when the Library shows again and after a restart.
- AC-2 (what the record shows): Given `DeepWork.pdf` left on page 95, selected, then the record
  shows from top to bottom: the cover, 96 x 136 (a shimmer until it is made); the title (F-027) on
  at most three lines; the file name; `Page 95 of 190`; a filled 44 px button `Continue on page
  95`, which opens the book there. Given a book never opened: `Not started` and `Start reading`.
  Where the book has a printed-page offset (F-040), `Page N of M`, `Continue on page N` and the
  highlight rows use F-040's form, from the `pageOffset` the new call returns; the PDF's own labels
  are not read for a closed book (as in the Notebook today). The cover shows also for a book whose
  title was read a moment ago (tested on such a book). No cover image is drawn
  anywhere but in the record, and a cover is made only for the selected book.
- AC-3 (latest highlights): Given `highlight-text.pdf` with five highlights written before launch,
  one with a note, when I select it, then under `Latest highlights` the three newest show, newest
  first, each with its colour square, its text on at most two lines (`Area highlight` for an area)
  and its page, and under them the line `All 5 highlights in the Notebook`, which shows the
  Notebook. Given a book with one to three highlights: those, and no line. Given none: `No
  highlights yet.` While they load a quiet shimmer of three lines; if the read fails, `Highlights
  can't be shown.` and the rest of the record stays. The rows are text, not buttons.
- AC-4 (Recent, missing, unreadable): Given a book that stands in Recent, then the record ends with
  a quiet `Remove from recent`, which removes it from Recent with today's result; the record stays
  when the book also stands in a folder row and closes when it does not. No `Remove from recent`
  button is on a spine any more. Given a Recent book whose file is gone, then its record shows the
  `Missing` badge and `Relocate book…` in place of the main button, with today's words and results
  (F-030); its cover is the cached one, else the placeholder, without a shimmer (none can be
  made). Given `corrupt.pdf`, selected, then the record shows the danger icon and today's reason
  word, no cover, and the main button gives today's message.
- AC-5 (the read in main): unit tests of the new call: given the path of a book the last scan or
  Recent returned, it answers the count, the latest three highlights of that book (text cut as
  F-050 cuts it) and its `pageOffset`; given a path that is not a string, a path outside that
  allow-list, or a sender other than the main window's page, it rejects and reads nothing; a damaged highlights file is left byte-for-byte as it
  is and gives the "can't be shown" answer; nothing is written; a book on a network path is never
  touched (F-050's rule); the one log line holds no title, path or highlight text (D10).
- AC-6 (`Show all`): Given a folder with 40 books in a 900 px wide window in Margin, then its row
  shows two lines of spines and the button `Show all 40`; a click shows every spine and the button
  reads `Show fewer`; focus stays on the button. A row that fits in two lines has no button. The
  choice is not remembered.
- AC-7 (narrow and keyboard): Given a 640 x 480 window, when I select a spine, then the record
  covers the Library's body at full width with `Close` in view, and closing it returns to the rows
  at the same scroll place; a double-click there opens the book (AC-1). At full width the rows
  behind the record are `inert`: `Tab` stays in the header and the record. Beside the rows (900 px
  and wider) `Tab` goes spine, record (main button first, `Close` last), next spine. Every control
  has a visible focus ring.

## Data and interfaces
- **One new IPC call** (name by the planner, in the `notebook:` group): argument the book's
  **path** (the page has no key: `LibraryBook` and `RecentBook` carry none); answer `{ count,
  latest: { color, text, page, kind }[], pageOffset }` (at most three; `pageOffset` as
  `NotebookBook.pageOffset`, F-050) or a "can't be shown" result. Main accepts the path only by
  `library.isKnownPath` (the allow-list of `library:open`), derives the key itself (the scan's own
  key; for a Recent book outside the folders without touching a network path), reads only that
  book's highlights file and its offset, checks the sender, never writes, and follows F-050's read
  rules (the loaded entry for a book open in this session, else a peek). A preload function for it; nothing else new.
- No saved data, no `schemaVersion` change, no new setting, no key.
- Covers: F-011's cover cache and `library:get-cover` / `library:save-cover` as they are; in Margin
  the cover queue makes a cover for the selected book only (F-060 turned cover making off there).
  The cover request is accepted for a path the queue already handled as a title item (today
  `enqueue` ignores a path it has `seen`, and `features/library/index.ts` keeps the path in
  `titleOnly`, so the queue would read the title again: the request must clear both) and goes to
  the front of the queue.
- Page and page count come from F-060's scan fields; the title from F-027.
- `Continue` and a double-click open through `library:open`, as a spine does today.

## UI
Follows `docs/design/margin/` and the `ui-design` skill's Margin part.
- Record: paper, a 1 px hairline at its left, 24 px padding; `Close` 36 px at the top right; title
  15/600; file name and page muted, numbers in Mono; the main button alone on its line, 44 px (the
  screen's one main action); `Remove from recent` quiet, 36 px, last.
- Selected spine: 2 px ink ring outside the spine; with focus the stitched ring shows as well.
- States: loading (cover and highlight shimmers), no highlights, read failed, missing, unreadable,
  success: as in the ACs. Errors keep today's words.

## Edge cases
- `Rescan` with a record open: it stays if the book is still listed, else it closes.
- The selected book is removed from Recent and stands in no folder: the record closes, focus goes
  to the next Recent spine.
- A book open in this session: its page is the session's latest (F-060's rule) and its highlights
  come from the loaded entry (F-050's rule).
- A title of more than three lines: an ellipsis, the full title on hover.
- The Library over an open book: the record works the same; `Continue` on the open book returns to it.
- Read-only storage: `Remove from recent` behaves as today.
- Sepia and Dark: tokens only; looked at in the click-through.

## Test plan
Lighter rule: one test per AC in one new spec file (`e2e/margin-record.spec.ts`); rare cases go to
the plan's "Accepted gaps". The Classic library tests stay unedited. **F-060's Margin tests change
where this feature changes the rule** (one click no longer opens; `Remove from recent` and
`Relocate book…` are in the record): the tester moves those steps and names them in the report;
F-060's regression case becomes "a double-click opens the book".

| AC | Test type (unit / e2e / manual) | Fixture from test-fixtures/FIXTURES.md |
|---|---|---|
| AC-1 | e2e (click, ring, another spine, click on the selected one, double-click also at 640 x 480, `Enter` twice, `Escape` over an open book, focus) | `outline.pdf`, `two-pages.pdf` |
| AC-2 | e2e (an opened and a never-opened book; cover made for the selected book only) | `DeepWork.pdf`, `one-page.pdf` |
| AC-3 | e2e (five highlights written before launch; none) | `highlight-text.pdf`, `one-page.pdf` |
| AC-4 | e2e (remove from recent; a deleted file and relocate; damaged) | `two-pages.pdf` (two copies), `corrupt.pdf` |
| AC-5 | unit (main: answer with `pageOffset`, refusals by path, damaged file untouched, no write, network path, log line) | none (temp files) |
| AC-6 | e2e (40 copies at 900 px) | `one-page.pdf` |
| AC-7 | e2e (640 x 480: rows inert, `Tab` in header and record; 1280: spine, record, next spine) | `outline.pdf` |

Light only in e2e. Regression case: AC-1's select-then-open test.

## Changed by F-069 (2026-12-25)
The ring is on a lying book or on the open book. `Show all <n>` counts boards, not lines: a shelf
shows two boards, then the button (AC-6). When the record opens and the columns get fewer, the
page scrolls so that the selected book keeps its height in the window. The record itself, the
double-click rule and the narrow window are unchanged.

## Gate 2 (2026-12-25)
Product acceptance **Accept**, product-owner agent (`docs/reviews/po-decisions-margin.md`, "F-062
Gate 2"). The merge is the main session's, once this feature's app tests pass on the branch with
F-059 merged in. No full e2e during the migration (plan rule 3).
- **The plan's three defaults are confirmed:** (1) `library:get-cover` returns the book's saved
  cover when the file is gone (it reads only `covers\`, same channel and allow-list), so a missing
  book's record shows its cover (AC-4); (2) under 900 px, where the rows behind the record are
  `inert`, focus goes to the record's main button, so `Enter` twice still opens the book (AC-1
  with AC-7); (3) a collapsed row always shows at least up to the selected spine (AC-6).
- The new call is `notebook:book` (by path).
- The plan's "Accepted gaps" are in `docs/accepted-gaps.md`; its "Gaps for the QA team" are
  backlog lines `→ QA team`.
- Specs brought up to date ("changed by F-062, 2026-12-25"): F-004 (Input map) and
  `docs/releases/v0.2.md`, F-011, F-012, F-030, F-050, F-060.

## Specs updated at Gate 2 (done 2026-12-25)
F-011 (a click selects; covers), F-012 (`Remove from recent`), F-030 (where Relocate sits), F-050
(a second reader of the highlights files), F-060 (AC-4, AC-5, its regression case).

## Decisions (Gate 1, 2026-12-25)
Decided by the product-owner agent. Spec review: `docs/reviews/spec-review-margin-2.md`, round 1,
all findings applied; no second round (learner, 2026-12-25: "pushing this version as quickly as
possible"). Checked against `docs/process.md` §4: passes; every dependency is done.
1. The first `Enter` selects and focus stays on the spine, so `Enter` twice opens the book, as the
   design says.
2. The Notebook line shows only with more than three highlights: it names a count beyond what is
   listed.
3. An unreadable book keeps its main button, which gives today's message, as its spine does.
4. One new IPC call for one book, by path, accepted through `library.isKnownPath` (the notebook
   module in main already has that check). `notebook:load` reads every book's file and is not used
   for this. The code review confirms the read rules at its normal place, not before the build.
5. Nothing here needs F-059: the record is on the Library, where the bar is hidden. F-062 starts
   now; F-061 after F-059.
6. F-062, being first, moves the `Books / Notebook` choice into the store (Build order).

## Open questions
None.

## Changed by F-070 (2026-12-26)
The record has the `DetailLibrary` layout: title, file name and page beside the cover, the main button
the full width, `Remove from recent` at the foot. Looks only; every button, word and rule above stands.

## Changed by F-057 (2026-12-26)
- The record has a block `Shelves` between the main button and `Latest highlights`: a chip for each
  shelf the book is on, `Add to a shelf` with a tick list opening in place, and `New shelf…`. A missing
  or unreadable book's record has none.
- A book can stand in several places, so the selection and a book's key know three: Recent, its
  folder, or "on shelf <id>". The ring is on the copy that was clicked; if that copy goes, on the first
  place the book still stands. A press that became a drag selects nothing and arms no double-click.
- `Tab` from the last control of the shelves goes on to the rail and the header (no longer round
  between record and shelves). `Shift+Tab` back from the header enters the record.

## Changed by F-051 (2026-12-26)
Scope Out's "Opening a highlight from the record, and the Notebook opened at that book: F-051": F-051 did not build either (its Out; a backlog line). `All <n> highlights in the Notebook` still shows the whole Notebook; if a filter was typed earlier in the session, it is still in the box.
