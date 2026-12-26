---
id: F-049
title: Search result list with snippets
release: v0.11
status: done (review)
depends_on: [F-010, F-014, F-020, F-037, F-039, F-040, F-048]
---

Drafted 2026-12-20 by the product-owner agent (ROADMAP v0.11 "Study"; learner 2026-12-20: "yes draft
v0.11 specs too").
Gate 1: decided by Fable (product-owner agent) in the learner's place on 2026-12-20, after spec
review round 1 and the planner's, advisor's and code-reviewer's advice
(`docs/reviews/po-decisions-v0.11.md`).
Plan decisions 2026-12-25 (product-owner, same file, "F-049 plan decisions"): AC-2, AC-3, AC-5, AC-6 and
AC-7 reworded; the timed samples and the memory comparison are replaced by simpler checks
(learner 2026-12-25, `docs/accepted-gaps.md`).
Gate 2: product acceptance **Accept**, product-owner agent, 2026-12-25 (same file, "F-049 Gate 2").
The merge is the main session's, once this feature's app specs and the regression suite pass on the
merged branch. The full e2e is not a condition of this acceptance; the learner approved it for right
after this merge ("after 49 you can do the e2e", 2026-12-25).


## User story
As a reader searching a long book, I want to see every match in one list, each with its page and
the words around it, and jump to the one I mean, so that I don't have to step through 140 matches
one by one to find the right place (backlog 2026-11-22 "Search: a list of all results with
snippets", F-014 Out; feature ideas 2026-11-29, "Best of the parked list" 3: "stepping through 140
matches one by one is the slowest part of finding something").

## Build order / shared files
- **v0.11 build order, Team B (ROADMAP schedule, learner 2026-12-25), one after the other: F-047 → F-048 → F-049.** F-049 is third. It
  needs v0.9 in `main` (F-037, F-039, F-040); it does not need F-047 or F-048 for behaviour, only
  for the shared files below.
- **The matches are F-014's, unchanged:** the same pass (`runSearch` in `lib/search-runner.ts`), the
  same order (page, then place in the page's text), the same 1,000-match cap (`MAX_MATCHES`), the
  same skipped and failed page counts, F-020's OCR pages included. The list shows exactly the
  matches the count in the search box counts. F-049 adds a `snippet` to each match **when it is
  found** (the page text is at hand then); it never reads a page a second time for the list.
- **Letter case:** the pass searches text that `normalizeText` (`lib/search-text.ts`) lowercased.
  A snippet must show the page's own letters, so it is cut from the un-lowercased text of the same
  page (`normalizeText`'s `map` says where a match sits in the original items). **Decided at Gate 1 on the planner's advice:**
  the snippet is cut **in the runner, at the moment a match is found**, while that page's text is
  in memory. `normalizeText` gains `display: string[]`, one entry per character of `text` holding
  that character before lowercasing (an empty string for the extra units of a character that
  lowercasing made longer), so `display.slice(a, b).join('')` is the page's own spelling of any
  part of `text`. The runner's `getText(page)` returns `{ text, display }` (today a string) for a
  text page and for an OCR page alike; `doc.getPageText` in `pdf/` hands both out from the one
  extraction it already does. `display` is used for the page being searched and then dropped: it
  is not kept in the store or in any cache (`RunnerDeps.getText` and `pdf/`'s signature change;
  F-014's callers of `getPageText` take `.text`). No second text extraction per page.
- **The jump is F-014's one jump point**, which F-037 routes through `jumpToPage(page, 'search')`
  (`features/search/index.ts`, the `jumpSeq` subscriber): a row click sets the current match and
  bumps `jumpSeq`, like `Enter` and `F3`. F-049 adds no second jump point.
- **The dock is F-010's:** `sidePanel` in `stores/panel-store.ts` gains `'search'` (after F-039 it
  is `'none' | 'highlights' | 'contents' | 'bookmarks'`); one panel at a time.
- **Row labels are F-040's** `usePageLabels(doc)`; the windowed list uses `lib/panel-window.ts` as
  F-048 leaves it (rows of one height, 76 px).
- Files changed: `lib/search-runner.ts`, `lib/search-text.ts` (a pure `snippetOf`),
  `stores/search-store.ts`, `features/search/index.ts`, `search-box.tsx`, a new
  `features/search/results-panel.tsx`, `stores/panel-store.ts`, the place the dock is drawn.
- F-049 adds **no IPC, no saved data, no key, no CSS token**.

## Scope
In:
- A "Search results" panel in the right-hand dock, opened and closed by a list button in the
  search box
- One row per match: the page (label and number, as highlight rows show it) and a snippet of the
  page's text around the match, with the match marked
- A click or `Enter` on a row makes it the current match and shows its page (one F-037 jump)
- The row of the current match is marked and kept in view while I step with `Enter`, `F3` or the
  box's buttons
- Rows appear while the search is still running; the list follows a new query, a closed box and
  another book
- Running, no-match, capped, skipped-page and failed-page states

Out (goes to `docs/backlog.md`):
- Search across books; regular expressions, whole-word and match-case options (the rest of the
  2026-11-22 backlog line stays)
- Grouping the results by chapter; sorting by anything but page order
- A key that opens the list (Decisions 2)
- Opening the list automatically on every search (Decisions 3)
- Snippets that run across a page break; a match that runs from one page onto the next (F-014 Out)
- Copying or exporting the result list
- Searching inside highlights or notes (the Notebook's filter, F-051, does that across books)

## The snippet
- Taken from the same page as the match, from the text in reading order with whitespace runs
  collapsed to one space and soft hyphens removed (as F-014 joins it), **in the page's own letter
  case**.
- Up to **30 characters before** the match and up to **60 after** it. A side that is cut starts
  (or ends) at a word boundary when a space lies inside the window, and gets `…`; a side that
  reaches the start or end of the page text gets none.
- The match itself is shown whole when it is at most 80 characters; a longer one (the query may
  be 200) is cut to 80 characters with `…`, and then no "after" part is shown.
- OCR pages (F-020): the same rule over the OCR words as F-020 joins them.
- A snippet is at most 180 characters. It is kept in memory only, with the match, and is gone when
  the query changes or the box closes.

## Acceptance criteria
- AC-1 (the list shows what the count counts): Given `outline.pdf` (8 pages, each with the heading
  "Page *n*"), the search box open and the query `Page 6`, when the search has finished and I
  press the box's list button, then the dock shows the panel `Search results (1)` with exactly 1 row
  (`outline.pdf` has one heading per page) and the box's count reads `1 of 1`; the row has the page
  text `3 · page 6`
  (the form highlight rows use, labels from F-040) and a snippet in which `Page 6` is inside a
  `<mark>` and is spelled with its capital `P` although I typed it in any case (`page 6` gives the
  same snippet). The list button has `aria-pressed="true"` while the panel is open; pressing it
  again closes the panel and the search box stays open.
- AC-2 (a row is a jump): Given the query `Page` in `outline.pdf` (at least one match on each of
  the 8 pages), page 2 current, the panel open, when I click the first row of page 6 (or focus it
  and press `Enter`), then [6, 7] is shown, the box's count reads that match's number
  (`searchState().current`), the match has F-014's current-match mark on the page, the row has
  `aria-current="true"`, and `getJumpHistory()` is `[2]` (one click, one entry; F-037). A click on
  a row whose page is already shown changes the current match and adds no entry (the test clicks a
  row of page 7 while [6, 7] is shown: the spread's other page). When I then press
  `F3`, then the next row is the current one and, if it was outside the list's view, it is
  scrolled into view; `Shift+F3` goes back the same way.
- AC-3 (the list follows the search): Given `javabook.pdf` and the query `the`, the panel open,
  then rows appear while the search is still running: in **one sample**, read in the page in a
  single step at the first moment the list has a row, the box shows its running spinner, the row
  count equals `searchState().count` and the rows are in page order (changed 2026-12-25: was five
  samples 200 ms apart; a unit test with fake progress proves "rows = count, page order" after
  every progress step, where timing cannot spoil it). When the cap
  is reached, then the list holds exactly 1,000 rows, the count is 1,000 and the list ends with the
  line `Showing the first 1,000 matches.` When I change the query, then the list is empty at once and fills with the new
  matches; a query with no match shows `No matches` in the panel; clearing the input shows `Type
  in the search box to see results here.` When I close the search box (`Escape` in the box, or its
  close button), then the panel closes too; when I open the box again (`Ctrl+F`), then the panel
  opens with it (the list is remembered for the session); after I close the panel with its own
  button or the box's list button and open the box again, the panel stays closed. When another book opens, then the box and
  the panel are closed and no row of the old book is left; `Ctrl+F` in the new book follows the
  same memory. After an app restart the list is closed.
  (Changed by F-067, 2026-12-26: the list is part of the one Search panel (F-063 AC-3); the count
  stands in the panel's count line. Closing the panel ends the search, and the field is empty when
  it opens again, as closing the box always did (F-063 decision 3): "the list was open" is no
  longer kept apart.)
- AC-4 (scanned and failed pages): Given `mixed-scanned.pdf` with OCR set to `off` and the query
  `Page`, then the rows are those of the text pages only (pages 1, 2, 5) and the panel repeats the
  box's note about skipped pages (the same sentence as F-014/F-020 show in the box). Given
  `ocr-text.pdf` after its pages were read by OCR (the test's `forceOcr`), when I search a word of
  S1, then its row shows a snippet made of the OCR words of that line with the match marked.
  Given `broken-page.pdf` and the query `Page`, then page 7 has no row, the other nine pages have
  theirs, and the failed-page note shows as in the box.
- AC-5 (the snippet rule): unit tests of `snippetOf(text, start, end, display)` (`display` is the page's own
  letters, see "Letter case") with a table: a match in the
  middle of a long line (30 before, 60 after, both cut at spaces, `…` on both sides: `before` starts with `…` and `after` ends with `…`, and the 180 limit counts them); at the very
  start and the very end of the page text (no `…` on that side); a page whose text has no space
  for 100 characters (cut at the character limit); a match of 120 characters (cut to 80 with `…`,
  nothing after); a match over a line break in the PDF (one space in the snippet); mixed case in
  the page and lower case in the query (the page's case shown); a ligature and a soft hyphen in
  the page text (the snippet shows the readable letters and the mark covers the whole match);
  Hebrew text from `rtl.pdf` (the mark covers the matched letters; the element has `dir="auto"`).
  Every result is at most 180 characters.
- AC-6 (dock, focus and keys): Given a window at least 900 px wide and the highlights panel open, when I open the result list, then
  the highlights panel closes (one panel at a time) and `renderedPages()` lists the same pages as
  before; opening Contents, Highlights or Bookmarks from the toolbar **or with `Ctrl+Shift+C`,
  `Ctrl+Shift+H`, `Ctrl+Shift+B`** closes the result list, opens that panel and leaves the search
  box open with its matches (pressing the same key again closes that panel, as today). **Below 900 px the older rule stays** (one side tool in a narrow
  window, ADV-07): opening one of those three panels closes the search box, and the list with it;
  the result list itself is the one panel that may be open beside the box there. When I then
  press the box's list button again, then the result list is back with the current match's row
  marked and in view. With the focus in the list, `ArrowDown`/`ArrowUp` move from row to
  row, `Home`/`End` go to the first and last row and do not turn the page (as F-010's rows do), `Enter` acts as a click, and `Escape` closes the
  panel and puts the focus back in the search input (the box stays open; a second `Escape` there
  closes the box, F-014). `Escape` is a step back, not a choice: the list is still remembered and
  comes back the next time the box opens (only the two buttons change the memory). The panel is not modal: page keys, the wheel, `Ctrl+G`, `F3`, `J`/`K`
  and `Alt+Left` keep working beside it. With no book open there is no list button.
  (Changed by F-067, 2026-12-26: one panel at a time on the left, at every width (F-063 AC-1,
  AC-4); there is no separate box that stays open beside another panel.)
- AC-7 (size, look, logs): Given AC-3's 1,000 rows, then at most 40 row elements are mounted
  with the list scrolled to the top, the middle and the end (F-010 AC-6's bound). No memory
  comparison (changed 2026-12-25): what the list keeps is bounded by rule, at most 1,000 snippets
  of at most 180 characters (AC-3, AC-5), and at most 40 rows are drawn. Rows are 76 px high: the page text on one line, the snippet on at most two lines,
  the mark in the search-mark colour F-014 uses. In a 640 × 480 window (one theme, Light: the
  positions don't depend on the theme, and the panel adds no colour of its own)
  the panel lies over the page's right edge as F-010's panel does below 900 px, and the search
  box, which also sits at the top right, is not covered by it and does not cover the panel's
  header (their boxes don't overlap). After a search for `zebra-quartz-7` and for `Page`, no log
  file holds the query or any snippet text (D10).
  (Changed by F-067, 2026-12-26: matches on the page are ink outlines (F-063 AC-5).)

## Data and interfaces
- **No IPC, no preload, no saved data.**
- `lib/search-text.ts`: `snippetOf(text, start, end, display)` (pure; the rule above) returning
  `{ before: string; match: string; after: string }` so the row never builds HTML from page text
  (React text nodes and one `<mark>`; no `dangerouslySetInnerHTML`).
- `lib/search-runner.ts`: `SearchMatch` gains `snippet`. The runner's memory rule holds: no page
  text is kept after its page was searched, only the snippets.
- `stores/search-store.ts`: `listOpen: boolean` (Decisions 3): false at app start, set by the list
  button and the panel's close button, **not** reset when the box closes or another book opens
  (opening the box with `listOpen` true opens the panel); `setCurrent(index)`
  for a row click (bumps `jumpSeq`, like `step`). `Escape` in the list hides the panel and leaves
  `listOpen` as it is.
- `stores/panel-store.ts`: `SidePanel` gains `'search'`.
- **Test hook:** `searchRows()` returns `{ page, pageText, before, match, after, current }[]`: one
  entry per match (all of them, not only the rows drawn) while the panel is open, `[]` while it is
  closed (test mode only); `searchState()` is unchanged.

## UI
- **Search box:** one more icon button, lucide `List`, between the count and the "Previous match"
  button; `aria-label` and tooltip `Show results list (12 matches)` / `Hide results list` (the number is
  the box's count; `Show results list` alone with no matches); `aria-pressed`. No badge on the
  button: the count stands right beside it in the box.
  Shown whenever the box is open.
- **Panel:** F-010's dock (320 px, right; over the page below 900 px), header `Search results
  (n)` with the box's count and a close button. Rows like highlight rows without the colour dot:
  page text in `--text-muted`, the snippet under it, the match in a `<mark>`. The current row has
  the `--accent` bar F-010 uses for its selected row.
- The search box and the panel both sit at the top right: when the panel is open the box moves to
  the left of the panel (the reading area got narrower, the box stays in the reading area's top
  right). Below 900 px, where the panel lies over the page, the box sits left of the panel too.
- States: running (the rows so far plus the box's spinner; the panel adds none), no matches, no
  query, capped (the last line), skipped/failed pages (the box's note repeated as a quiet last
  line).
- No animation beyond F-010's panel slide (none with reduced motion). Three themes, keyboard
  first, focus ring (`ui-design` skill).

## Edge cases
- Many matches on one page: one row each, in the page's text order; their snippets may overlap
- A match found on a page whose label is long ("Cover"): the page text is cut with an ellipsis,
  never the snippet's mark
- The current match is on the shown spread's other page: the row is current; no page change
- A page turn by any other route: the list and its current row don't change (F-014's rule: the
  current match stays until I step or click)
- The Back button (F-037) after a row click: returns to the origin; the list and the current row
  stay
- The search is cancelled by a new query while rows are arriving: no row of the old query is left
- Right-to-left text and books: snippets are in logical order with `dir="auto"`; the panel stays
  on the right; the list is in page order in both directions
- A turned page (F-044): the snippet is text and doesn't change; the mark on the page follows F-044
- Fullscreen (F-041): the panel and box behave as the other dock panels do there
- Book closed, library shown over the book: the panel hides with the search box, as F-014's box does

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (button, panel, row count = box count, page text, mark, case) | `outline.pdf` |
| AC-2 | e2e (click, `Enter`, current row, `getJumpHistory()`, `F3` / `Shift+F3`, scroll into view) | `outline.pdf` |
| AC-3 | unit (store: rows cleared on query, close, reset; rows = count after every progress step) + e2e (one running sample, cap line, new query, no match, close, other book) | `javabook.pdf` (tagged `@slow` for the cap), `outline.pdf`, `two-pages.pdf` |
| AC-4 | e2e (OCR off, OCR words, failed page) | `mixed-scanned.pdf`, `ocr-text.pdf`, `broken-page.pdf` |
| AC-5 | unit (`snippetOf` table) | none (strings; Hebrew sample from `rtl.pdf`'s heading) |
| AC-6 | e2e (one panel at a time, arrow keys, `Escape` order, keys beside the panel, no book) | `outline.pdf` |
| AC-7 | e2e (mounted rows, 640 × 480 boxes in Light, log search) | `javabook.pdf` (`@slow`), `outline.pdf` |

**Tier guess:** ordinary; renderer only. The `pdf/` text question (letter case) is the one risk.

## Specs and files updated at Gate 2 (done 2026-12-25)
Each carries a "changed by F-049, 2026-12-25" note; F-013's `sidePanel` line too.
- `docs/features/F-014-search.md`: Out line "a list of all results with snippets" → built in
  F-049; the box has a list button; `Escape` in the list goes to the box first.
- `docs/releases/v0.2.md` Input map: the `Escape` row gains "with focus in the results list:
  closes the list and returns to the search box".
- `docs/features/F-010-highlights-panel.md` / F-039: the dock has one more panel.

## Decisions (Gate 1, 2026-12-20)
Decided by the product-owner agent in the learner's place (`docs/reviews/po-decisions-v0.11.md`).
1. The list lives in the right-hand dock (advisor agreed); one panel at a time.
2. No key for the list.
3. The list never opens on a first search; once I open or close it, that choice is kept for the
   session (memory only) and applies each time the box opens.
4. Snippet: 30 characters before, 60 after, at most 180 in all, `…` inside the cut side.
5. One row per match.
6. Snippets are cut in the runner from `display` (planner); `getText` returns `{ text, display }`.
7. Coming back to the list shows the current match's row in view (advisor). The match count goes
   in the list button's name and tooltip, not a badge (the box shows the count beside it).

## Decisions on the plan (2026-12-25)
Decided by the product-owner agent (`docs/reviews/po-decisions-v0.11.md`, "F-049 plan decisions").
8. Below 900 px ADV-07's one-side-tool rule stays; AC-6's "the box stays open" holds from 900 px up.
9. `Escape` in the list does not change the list's memory; only the list button and the panel's
   close button do.
10. `snippetOf` takes `display` as a fourth argument; `searchRows()` gives every match's row data.
11. AC-3 takes one sample while the search runs (was five, 200 ms apart); AC-7 has no memory
    comparison and checks the 640 × 480 positions in one theme (learner 2026-12-25: "I want to relax
    with test cases which are very rare or those gaps which are fine for me").

## Decisions (Gate 2, 2026-12-25)
Decided by the product-owner agent (`docs/reviews/po-decisions-v0.11.md`, "F-049 Gate 2").
12. The plan's sixteen proposed gaps: fifteen stay without a test (`docs/accepted-gaps.md`, eleven
    lines). One gets a test (backlog, fast lane, tests only): Back after a row click keeps the list
    and its current row.
13. "The matches are F-014's, unchanged" stays the rule. The two small differences the review found
    (a Greek final sigma, an accent in its own text item) are not written into F-014: they are a
    backlog fix, and an accepted gap until it is picked up.

## Open questions
None.

## Changed by F-063 (2026-12-26)
In the Margin look the results are the lower part of the one Search panel: a row shows the page's label alone at the left and the snippet with the match underlined. `listOpen` is used in Classic and Japanese only.
