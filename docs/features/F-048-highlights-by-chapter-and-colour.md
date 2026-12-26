---
id: F-048
title: Highlights panel by chapter and colour
release: v0.11
status: done (review)
depends_on: [F-010, F-013, F-016, F-029, F-038, F-040, F-047]
---

Drafted 2026-12-20 by the product-owner agent (ROADMAP v0.11 "Study"; learner 2026-12-20: "yes draft
v0.11 specs too").
Gate 1: decided by Fable (product-owner agent) in the learner's place on 2026-12-20, after spec
review round 1 and the planner's, advisor's and code-reviewer's advice
(`docs/reviews/po-decisions-v0.11.md`).
Gate 2: product acceptance **Accept**, product-owner agent, 2026-12-25 (merged as `052bead`; same
file, "F-048 Gate 2"). No full e2e condition: since 2026-12-25 the learner says when the full suite
runs; this feature's tests are in the suites (`e2e/highlights-chapters.spec.ts`, 9 tests; 3 of them
in the regression suite).


## User story
As a reader with many highlights in one book, I want the highlights panel to show them under their
chapters and to show only the colours I pick, so that the long flat list reads like study notes
and I can look at, say, only the pink ones (backlog 2026-11-22 "grouping by chapter once F-013's
outline exists" and 2026-11-27 "filter or group by colour"; feature ideas 2026-11-29, "Best of the
parked list" 5: "turns a long flat list into study notes"; product spec §1 "find them again").

## Build order / shared files
- **v0.11 build order, Team B (ROADMAP schedule, learner 2026-12-25), one after the other: F-047 → F-048 → F-049.** F-048 is second. (Built on 2026-12-25 in the Team C worktree, after F-047
  was in `main`; the order was kept.)
- **Chapters are F-038's, not a second rule:** `chapterList(outline, pageCount)` and
  `chapterAt(chapters, page)` from F-038's `lib/scrubber.ts` ("Chapters (the rule both parts use)"
  in `docs/features/F-038-page-scrubber.md`: the shallowest outline level with at least 2 page
  entries). F-048 calls them and adds no chapter logic of its own. The outline is F-013's, loaded
  the way F-038 loads it for the indicator (no second outline request per book).
- **Page labels are F-040's:** the rows keep their labels from `usePageLabels(doc)`; F-048 adds no
  label or offset code.
- **Colours are F-016's:** the five `HIGHLIGHT_COLORS`, the names in `COLOR_LABELS` and
  `displayColor` (`lib/highlight-color.ts`; an unknown stored colour counts as Sunny). The swatch
  look is the one F-016's pill row uses.
- **Files changed:** `features/highlights-panel/highlights-panel.tsx`, `panel-rows.tsx`,
  `use-panel-rows.ts`, `use-row-focus.ts`; `lib/highlight-order.ts` (grouping and filtering as pure
  functions); `lib/panel-window.ts` (the list now has rows of two heights: **F-048 owns this
  change; F-049 and F-050 use the file as F-048 leaves it or add a function of their own**).
- F-047's `J`/`K` walk every highlight and are not changed here (F-047 Decisions 4).
- F-048 adds **no IPC, no saved data, no key, no CSS token** (the swatches use F-016's tokens).

## Scope
In:
- Chapter headers in the highlights panel: each chapter that holds highlights gets one header
  (title and count) above its rows; rows stay in F-010's order
- A colour filter: five colour buttons in the panel; pressed ones limit the list to those colours;
  none pressed shows everything
- The count in the panel header follows the filter (`Highlights (2 of 5)`)
- Books without chapters, outline still loading or failed, `changed` book, read-only file, empty
  and "no match" states
- One quiet line under the colour row naming F-047's keys: `J / K: next / previous highlight`

Out (goes to `docs/backlog.md`):
- Collapsing a chapter; sticky headers that stay at the top while their rows scroll (Decisions 2)
- A filter for "with a note only", a text filter inside the panel, sort options (the Notebook,
  F-051, has a text filter across books)
- Grouping **by** colour (the filter covers the need; Decisions 4)
- Remembering the filter across restarts or per book (Decisions 3)
- The filter changing anything outside the panel: the page still draws every highlight, F-038's
  scrubber dots, F-017's export and F-047's keys use all of them
- Chapter headers in the Markdown export (F-017) and in the bookmarks panel (F-039)
- A switch to turn grouping off (Decisions 1)

## The rules
- **Group of a row** = `chapterAt(chapters, page of the row's first part)`. A cross-page highlight
  (F-029) that starts on a chapter's last page belongs to that chapter.
- Rows on pages before the first chapter come first and have **no header** (Decisions 5).
- A chapter with no (shown) highlight has no header. Headers are in page order, as the rows are.
- **Header text:** `<chapter title> · <n>`, n = the rows under it now (after the filter); the
  separator is F-038's ` · `. A title that doesn't fit is cut with an ellipsis on one line; the
  header's `title` attribute holds the whole title.
- A book with no chapters by F-038's rule (no outline, or no level with 2 page entries): the flat
  list, exactly as before F-048.
- **Filter:** each colour button is a toggle. No button pressed → every row. One or more pressed →
  rows whose `displayColor` is one of the pressed colours. A cross-page highlight has one colour
  (its first part's, F-029).
- The filter is kept in memory while the book stays open (closing and opening the panel keeps it)
  and is cleared when another book opens or the book closes. Nothing is saved.

## Acceptance criteria
Fixture for AC-1, AC-3 to AC-5: `outline.pdf` (chapters by F-038's rule: Preface 2-3, Part One 4-7,
Part Two 8-8) with five text highlights written to its highlights file before launch: X on page 1
(Sunny), A on page 2 (Sunny), C on page 5 (Mint), E on page 6 (Pink), D on page 8 (Sunny).

- AC-1 (chapter headers): Given the fixture above, when I open the highlights panel, then the list
  reads, top to bottom: row X; header `Preface · 1`; row A; header `Part One · 2`; rows C, E; header
  `Part Two · 1`; row D. The panel header reads `Highlights (5)`. Each row's page text is unchanged
  from F-010/F-040 (X: `Cover · page 1`).  A click on row E jumps and selects as before F-048 (F-010
  AC-2). Each header has `role="heading"` and `aria-level="3"`.
- AC-2 (no chapters, late or failed outline): Given `highlight-text.pdf` (no outline) with two
  highlights, then the panel shows the two rows and no header, as before F-048. Given
  `java precisely.pdf` (it has chapters by F-038's rule: one root entry, the chapters on the level
  below, the first on page 4) with two highlights on pages 2 and 3, once its outline has arrived,
  then the panel shows the two rows and no header: both are before the first chapter (Decisions 5).
  Given `outline.pdf` and the test hook's
  outline delay (`setOutlineDelay`), then the rows show at once without headers and the headers of
  AC-1 appear when the outline arrives, with the same rows in the same order and the focused row
  still focused. Given the outline load fails (`failNextOutline`), then the flat list stays, and no
  toast or dialog appears.
- AC-3 (colour filter): Given the fixture and the panel open, then five colour buttons show in
  F-016's swatch order, none pressed. When I press `Pink`, then the list is header `Part One · 1`
  and row E, the panel header reads `Highlights (1 of 5)` and the Pink button has
  `aria-pressed="true"`. When I also press `Mint`, then rows C and E show under `Part One · 2` and
  the header reads `Highlights (2 of 5)`. When I press both again (none pressed), then AC-1's list
  and `Highlights (5)` are back. When I press `Lavender` only (no such highlight), then no row or
  chapter header shows, the panel header reads `Highlights (0 of 5)`, the body reads `No Lavender highlights in this
  book.` with a button `Show all`, and `Show all` clears the filter and moves the focus to the first row.
- AC-4 (the list stays true while I work): Given `Pink` pressed (row E shown), when I select E on
  the page and press `1` (Sunny), then E leaves the list, the body reads `No Pink highlights in this book.`
  with `Show all`, E stays selected on the page and `document.activeElement` is the same element
  as before the key (the page, not a panel row). Given the focus on row E in the panel and `1`
  pressed, then the focus moves to `Show all` (or, when other rows are left, to the row F-010's
  `focusAfterDelete` picks for a deleted row). Given `Sunny`
  pressed, when I add a Sunny highlight on page 5 (the test hook), then it appears under
  `Part One · 1` without closing the panel; when I delete row A from its row button, then
  `Preface` loses its header (no rows left) and F-008's Undo brings row and header back. Given
  `Pink` pressed and highlight C (Mint) clicked on the page, then C is selected on the page, the
  filter is unchanged and no row is marked. With any filter on, the page still draws all five
  highlights (`highlightBoxes()` count unchanged) and F-017's export file holds all five.
- AC-5 (how long the filter lasts): Given `Pink` pressed, when I close the panel and open it again
  (`Ctrl+Shift+H` twice), then Pink is still pressed. When I open `two-pages.pdf` and then
  `outline.pdf` again, or restart the app, then no button is pressed. No file in the data folder
  changes because of the filter (byte-identical `highlights\<key>.json`, `books\<key>.json`,
  `settings.json`).
- AC-6 (long lists and keys): Given `outline.pdf` with 5,000 highlights written before launch
  (625 per page, mixed colours), when I open the panel and scroll to the end, then at every stop at
  most 40 row or header elements are mounted (F-010 AC-6's bound, headers included), the last row
  is reachable, and pressing `Mint` shows the filtered list within 300 ms of the click (measured in
  the page). `ArrowDown`/`ArrowUp` in the list move the focus from row to row and never stop on a
  header; `Tab` order is: export button, close button, the five colour buttons, the list (F-010's header order, unchanged).
- AC-7 (look and states): The colour buttons are at least 24 × 24 CSS px, each with the accessible
  name `Show only <Colour> highlights` and `aria-pressed`; a pressed one has a ring in `--accent`;
  the focus ring is `--focus-ring`. Chapter headers are headings (not buttons) in `--text-muted`,
  `--text-xs`. With no highlights (F-010's empty state), while loading, for a `changed` book and
  when the load failed, the colour buttons are not shown and those states look as before F-048. A
  read-only file: the filter works (it saves nothing). Whenever the colour row shows, a line under
  it in `--text-xs` `--text-muted` reads exactly `J / K: next / previous highlight`. In a 640 × 480 window in Light,
  Sepia and Dark the five buttons fit on one line inside the 320 px panel and no header text
  overlaps a count. No log line holds a chapter title or highlight text (D10).
  (Changed by F-067, 2026-12-26: in the Margin panel (F-063 AC-2) the colour buttons are 36 px, 4
  px apart; the chosen one has a 2 px `--text` frame; there is no hairline under the filter; the
  hint `J / K to move` stands at the right; chapter headers are 13 px, weight 600, in `--text`.)

## Data and interfaces
- **No IPC, no preload, no saved data.**
- `lib/highlight-order.ts` (pure, unit-tested with tables):
  - `filterRows(rows, colours: ReadonlySet<HighlightColor>)` — empty set = all
  - `groupRows(rows, chapters): PanelItem[]` with `PanelItem = { kind: 'header'; title; count } |
    { kind: 'row'; row }` in display order (the rules above; no chapters → rows only)
- `lib/panel-window.ts`: a window over items of two fixed heights (row 76 px as today; header
  height set by the planner), still pure, unit-tested (first, last, overscan, 5,000 items).
- Filter state: a small store or panel state keyed to the open document; reset where F-013 and
  F-014 reset theirs on document change.
- **Test hook:** `panelRows` (existing) returns the shown rows after the filter; a new
  `panelHeaders()` returns `{ title, count }[]` in order (test mode only).

## UI
- Panel, top to bottom: the header (`Highlights (n)` or `Highlights (m of n)`, export, close), the colour row (five swatch buttons, 8 px gaps, left-aligned), the keys line (`J / K: next /
  previous highlight`), the list.
- A chapter header is one quiet line: title left, count right, a hairline above it (not above the
  first item of the list). It scrolls with the list.
- The "no match" state: the sentence in `--text-muted` and a ghost button `Show all`.
- No animation when the filter changes (rows simply change); three themes; keyboard first
  (`ui-design` skill; write the UI against it at build time).
- Right-to-left books: the panel stays on the right and its text follows F-010 (`dir="auto"` on
  titles); the order is page order in both directions.

## Edge cases
- Outline entries that point nowhere (broken, web): skipped by F-038's rule
- Two chapters on the same page: F-038's rule (the first in document order); all rows of that page
  sit under it
- A highlight on a page above `pageCount` or a `changed` book: unchanged from F-010 (hidden)
- A filter on, then the last matching highlight is deleted: the "no match" state; Undo brings the
  row back
- A filter on and the panel closed: nothing on the page shows that a filter is on (it only changes
  the panel)
- A highlight added in a colour that isn't shown: it is drawn on the page and counted in `n`, not
  listed
- Very long chapter titles, titles in right-to-left script: one line, ellipsis, whole title in
  `title`
- The export button exports every highlight with a filter on (AC-4)
- Single-page mode, zoom, fullscreen (F-041): no effect on the panel's content
- A turned page (F-044) changes neither chapter nor colour

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`groupRows`: before first chapter, empty chapter, pair on a chapter edge) + e2e (list order, headers, jump) | `outline.pdf`, `highlight-text.pdf` |
| AC-2 | unit (no chapters → rows only) + e2e (no outline, rows before the first chapter of a one-root-entry outline, delayed and failed outline) | `highlight-text.pdf`, `java precisely.pdf`, `outline.pdf` |
| AC-3 | unit (`filterRows`: none, one, two, unknown stored colour = Sunny) + e2e (press, counts, empty state, `Show all`) | `outline.pdf` |
| AC-4 | e2e (recolour, add, delete + Undo, select on page, `highlightBoxes()`, export file) | `outline.pdf` |
| AC-5 | e2e (close/open panel, other book, restart; data folder bytes) | `outline.pdf`, `two-pages.pdf` |
| AC-6 | unit (window over two heights) + e2e (5,000 highlights: mounted count, 300 ms, arrow keys, Tab order) | `outline.pdf` |
| AC-7 | e2e (sizes, names, states, read-only file, 640 × 480 in three themes, log search) | `outline.pdf`, `two-pages.pdf` |

**Tier guess:** ordinary; renderer only, so the review may run on Sonnet.

## Specs and files updated at Gate 2 (done 2026-12-25)
- `docs/features/F-010-highlights-panel.md`: the list has chapter headers and a colour filter
  ("changed by F-048"); its AC-6 bound now counts headers.
- `docs/features/F-016-*.md` Out line "filter or group by colour": done here.
- `docs/features/F-038-page-scrubber.md`: `chapterList` has a second caller.

## Decisions (Gate 1, 2026-12-20)
Decided by the product-owner agent in the learner's place (`docs/reviews/po-decisions-v0.11.md`).
1. Grouping is always on when the book has chapters; no switch.
2. Headers are neither sticky nor collapsible in v0.11.
3. The filter lasts while the book is open (memory only).
4. Filter by colour only; no grouping by colour.
5. Rows before the first chapter have no header.
6. Several colours can be pressed at once.
7. The keys hint is one visible line under the colour row, one spelling (also in F-047).
8. `lib/panel-window.ts`: F-048 adds the two-height window as a **new function** and leaves
   `visibleRange` as it is, so F-049 and F-050 never wait for or collide with it (planner).

## Decisions during the build (2026-12-25)
Decided by the product-owner agent (`docs/reviews/po-decisions-v0.11.md`, "F-048 questions during
the build").
9. `java precisely.pdf` **has chapters** (F-038 Decision 10: one root entry, 24 page entries below,
   the first on page 4). AC-2's "1 outline entry: no chapter level" was a wrong reading of the
   fixture and is corrected: its two highlights are on pages 2 and 3, before the first chapter, so
   no header shows. No rule changed.

## Decisions (Gate 2, 2026-12-25)
Decided by the product-owner agent (`docs/reviews/po-decisions-v0.11.md`, "F-048 Gate 2").
10. Three rare cases stay without a test (`docs/accepted-gaps.md`): an area highlight under the
    colour filter, the focus after an outline that fails while a row holds the focus, and the focused
    row of a long list when many headers arrive above it. One case gets a test (backlog, fast lane):
    the filter is kept when another side panel or the Library is opened in between.

## Open questions
None.

## Changed by F-063 (2026-12-26)
In the Margin look the five colour buttons are 36 px with a 16 px square in the bar's mark colours, the chosen one framed, with the hint `J / K to move` at the right; chapter headers are 13/600 and keep `· n`.
