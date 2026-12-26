---
id: F-047
title: Next and previous highlight keys
release: v0.11
status: done (review)
depends_on: [F-004, F-008, F-010, F-016, F-029, F-037]
---

Drafted 2026-12-20 by the product-owner agent (ROADMAP v0.11 "Study"; learner 2026-12-20: "yes draft
v0.11 specs too").
Gate 1: decided by Fable (product-owner agent) in the learner's place on 2026-12-20, after spec
review round 1 and the planner's, advisor's and code-reviewer's advice
(`docs/reviews/po-decisions-v0.11.md`).
Gate 2: product acceptance **Accept**, product-owner agent, 2026-12-25 (merged as `9a9b8bf`; same
file, "F-047 Gate 2"). No full e2e condition: since 2026-12-25 the learner says when the full suite
runs; this feature's tests are in the suites (`e2e/highlight-keys.spec.ts`, 9 tests).


## User story
As a reader revising a book, I want one key that takes me to my next highlight and one that takes me
to the previous one, each leaving that highlight selected, so that I can walk my highlights in
reading order and add a note or change a colour without opening the panel and clicking every row
(feature ideas 2026-11-29, idea 5: "revising a book means walking my highlights in order; today each
one needs the panel open and a click"; product spec §1 "find them again").

## Build order / shared files
- **Build order (ROADMAP schedule, learner 2026-12-25):** F-047 → F-048 → F-049. F-047 is built on
  Team B beside F-039; all it needs from v0.9 is F-037's `jumpToPage`, which is in `main`.
- **The order it walks is F-010's**, unchanged: `sortRows` in `src/renderer/src/lib/highlight-order.ts`
  (page → top edge as shown → `createdAt` → `id`); a cross-page highlight (F-029) is one stop, placed
  by its first part. F-047 adds a pure `stepRow(rows, shownPages, selectedId, dir)` next to it and
  no second order.
- **The jump is F-010's**, unchanged: `createHighlightJumper().jump(id)` in
  `features/highlights-panel/jump-to-highlight.ts`, which after F-037 goes through
  `jumpToPage(page, 'highlight')` (`features/navigation/jump.ts`), then `select(id)` and `reveal`.
  F-047 calls it and never calls `setCurrentPage` or `jumpToPage` itself.
- **The keys** join `decideHighlightKey` in `src/renderer/src/lib/highlight-keys.ts` (two new
  decisions) and the handler that already acts on its result (`features/highlights`).
- The ordered rows exist today only inside the open panel (`usePanelRows`,
  `features/highlights-panel/use-panel-rows.ts`). F-047 needs them with the panel closed: **one
  always-on source of the row order** (rows, page geometries read the way `usePanelRows` reads
  them today) that both the panel and the keys read, so they can never disagree. **F-048 changes
  the panel's rows right after, so F-047 must not move panel code F-048 does not expect** (one team
  builds them in a row for this reason).
- **Geometry rule (Decisions 6):** a step uses the page geometries known at the press and counts
  every other page as unrotated, exactly as the panel's first paint does. The source starts
  reading them when the book's highlights load, not when the panel opens.
- Other shared files: `docs/features/F-004-navigation.md` and `docs/releases/v0.2.md` (Input map).
- F-047 adds **no IPC, no saved data, no CSS token, no button**.

## Scope
In:
- Two keys: `J` goes to the next highlight, `K` to the previous one, in the highlights panel's order
  (Decisions 1)
- The highlight reached is **selected** (F-008), its page is shown and, in a zoomed spread, it is
  scrolled into view (F-010's reveal), so `N`, `1`-`5`, `Delete`, `S` act on it at once
- Works with the highlights panel open or closed, on text and area highlights, in both reading
  directions (never mirrored: it follows page order)
- At either end a toast says so; no wrap-around. A book with no highlights says so in a toast
- A step to another spread is one F-037 jump (`'highlight'`), so `Alt+Left` goes back

Out (goes to `docs/backlog.md`):
- Buttons for the two steps (in the panel header or beside the indicator) (Decisions 3)
- Next/previous **bookmark** keys (F-039 Out pointed here; the learner did not ask for them:
  Proposals 1)
- Walking only the highlights of one colour or only those with notes (F-048's filter is a view of
  the panel; Decisions 4)
- Wrap-around from the last highlight to the first
- Walking the matches of a search (that is `F3`, F-014)

## Where a step starts
- **A highlight is selected** (it is always on the shown spread: any page change deselects, F-008):
  `J` goes to the row after it in the order, `K` to the row before it.
- **Nothing is selected:** `J` goes to the first row whose page is **at or after the first page of
  the shown spread**; `K` goes to the last row whose page is **at or before the last page of the
  shown spread**. So on a spread that has highlights, the first press selects one on it.
- "Page" of a row = the page of its first part. A cross-page highlight is reached once, on its first
  part's page, and both parts then look selected (F-029).
- No such row → the end toast, and nothing else changes.
- A selected id that is **any part** of a row counts as that row (a pair selected by a click on
  its second part steps from the pair). A selected id that is in no row counts as nothing selected.

## Acceptance criteria
Fixture for AC-1 to AC-3 and AC-6: `outline.pdf` (8 pages; left-to-right spreads [1], [2, 3],
[4, 5], [6, 7], [8]) with four text highlights written to its highlights file before launch
(`e2e/helpers/highlights-file.ts`): A and B on page 2 (A higher on the page), C on page 5, D on
page 8.

- AC-1 (next walks the book): Given page 1 current and nothing selected, when I press `J` four
  times, then after each press the selected highlight is A, B, C, D in that order and the shown
  spread is [2, 3], [2, 3], [4, 5], [8]. When I press `J` a fifth time, then D is still selected,
  [8] is still shown and one toast reads `This is the last highlight.`
- AC-2 (previous walks back): Given D selected on [8], when I press `K` three times, then C, B, A
  are selected in that order on [4, 5], [2, 3], [2, 3]. When I press `K` again, then A stays
  selected and one toast reads `This is the first highlight.` Pressing the same key five more times
  at an end shows no second toast while the first is up (one toast, not a stack).
- AC-3 (start with nothing selected): Given [4, 5] shown and nothing selected, when I press `J`,
  then C is selected and the spread is unchanged; from the same start `K` also selects C. Given
  [6, 7] shown and nothing selected, `J` selects D (on [8]) and `K` selects C (on [4, 5]). Given
  [1] shown and nothing selected, `K` shows `This is the first highlight.` and selects nothing.
- AC-4 (the selection is usable, a pair is one stop): Given `highlight-text.pdf` (spreads [1],
  [2, 3], [4]) with a highlight on S1 (page 2), a cross-page highlight on S3 (pages 2-3, F-029) and
  one on S4 (page 4), page 1 current, when I press `J` three times, then the stops are S1, the S3
  pair (its page-2 part is the selected id; both parts are drawn selected) and S4: three stops, not
  four. Given the S1 stop, when I press `3`, then S1 has the third colour (F-016) and stays
  selected; when I press `N`, then its note editor opens; given the editor closed and `Delete`
  pressed, then S1 is deleted with F-008's Undo toast, nothing is selected, and the next `J` selects
  the S3 pair (the start rule, from the shown spread). Given the S3 pair selected by a click on its
  page-3 part, when I press `J`, then S4 is selected (not S1 or the pair again).
- AC-5 (key rules): Given a book with highlights, then `J` and `Shift+J` step forward, `K` and
  `Shift+K` step back; with `Ctrl`, `Alt` or `Meta` held they do nothing; with focus in a text
  input (go-to-page, the search box, a note editor) they type as normal; on a focused button or a
  panel row they step; a `keydown` with `repeat: true` does nothing (one step per press); while
  `modalOpen` (settings, the library over a book) or the link question (F-028) is open they do
  nothing; with no book open they do nothing and show no toast. Given `rtl.pdf` (right to left)
  with highlights on pages 2 and 6, page 1 current, then `J` selects the page-2 one and then the
  page-6 one (page order, not mirrored).
- AC-6 (Back, zoom and states): Given page 1 current, when I press `J` (to A on [2, 3]), then
  `getJumpHistory()` is `[1]` and the button `Back to page Cover` shows; a second `J` (to B, same
  spread) adds no entry; `Alt+Left` returns to page 1. Given zoom 200% and A selected, when I press
  `J` to D, then D's first rectangle is inside the reading area's visible box (F-010 AC-2's reveal
  check). Given the highlights panel open, then the row of the highlight reached is marked as it is
  for any selected highlight (F-010), and the keys work the same with the panel closed. Given a
  highlights file with `schemaVersion` 999 (read-only), then the keys step and select as above and
  the file is byte-identical afterwards.
- AC-7 (nothing to walk): Given `two-pages.pdf` with no highlights, when I press `J` or `K`, then
  one toast reads `This book has no highlights yet.` and nothing else changes. Given a `changed`
  book (F-007 AC-4: its old highlights are hidden), then the same toast. Given highlights still
  loading (the test hook's load delay), then the keys do nothing, show no toast and are not queued
  (after the load, nothing is selected). No log line holds highlight text, a note or a book title
  (D10).

## Data and interfaces
- **No IPC, no preload, no saved data.** Renderer only; no `schemaVersion` change.
- `lib/highlight-order.ts` (pure): `stepRow(rows, shownPages, selectedId, dir: 1 | -1):
  { id: string } | 'end'` over the rows in panel order (the "Where a step starts" rule). Unit tests
  with a table: selected in the middle, at each end, nothing selected on a spread with and without
  highlights, a pair, a pair selected by its second part's id, two highlights on a
  rotated page with and without its geometry known, an empty list, a selected id that is in no row
  (treated as nothing selected).
- `lib/highlight-keys.ts`: `decideHighlightKey` gains the decisions `'next'` and `'previous'`
  (`j`/`J`, `k`/`K`; `noModifier`; not on `repeat`; not in a text input; not while `modalOpen`). They
  need **no** selection and **no** `canChange` (nothing is saved). The context gains `highlightStatus: 'loading' | 'none' | 'ok' |
  'changed'` (today's `enabled` can't tell loading from none): `loading` → null; `none`, `changed`
  or `ok` with no rows → the no-highlights toast.
- Toast texts: `This is the last highlight.`, `This is the first highlight.`,
  `This book has no highlights yet.` (info toasts, 4 s, the place F-008's toasts use). The three share one
  notice group (`notices-store`'s group rule, ADV-01), so a press while one is up replaces it and
  never stacks.
- **Test hook:** none new; the tests read the selected id from the highlights store and
  `getJumpHistory()` (F-037).
- **Input map rows (added at Gate 2 to `docs/releases/v0.2.md` and F-004's table):**
  `J` → "Goes to the next highlight in page order and selects it (both reading directions, not
  mirrored; a toast at the last one; no `Ctrl`, `Alt` or `Meta`; `Shift+J` acts as `J`; typing in a
  text input keeps `J`; works on a focused button; a repeat does nothing; nothing while `modalOpen`
  or while the link question is open)"; `K` → the same for the previous highlight.
  **Clash check (grep 2026-12-20):** the single letters taken are `H`, `N`, `S`, `D` and `1`-`5`
  (`lib/highlight-keys.ts`), `B` (F-039, ready); `J` and `K` appear in no `key ===` test in
  `src/renderer/src` and in no row of F-004, F-006, F-008 to F-010, F-013, F-014, F-016, F-022,
  F-035 to F-046. `Ctrl+J`/`Ctrl+K` are not rows and stay unused. v0.9 and v0.10 add `Alt+Left`
  (F-037), `B` and `Ctrl+Shift+B` (F-039), `F11` (F-041) and `Alt` + click (F-045): none clash.

## UI
- No new control. The only new things on screen are the three toasts (plain text, no icon beyond the
  toast's own; three themes; `ui-design` skill).
- The step itself looks like a click on a panel row: the page turns as any jump does (no extra
  animation; reduced motion: nothing to disable) and the highlight has F-008's selected outline with
  its pill row.
- The keys are named where the reader meets the highlights: F-048 adds the quiet line `J / K:
  next / previous highlight` under the panel's colour row (F-048 AC-7; Decisions 3).

## Edge cases
- Book closed, library shown, loading: keys inert (AC-5, AC-7)
- Two highlights at the same place on a page: F-010's order (`createdAt`, then `id`) decides; each
  is one stop
- A highlight on a page whose geometry isn't read yet (rotated page): the order may settle a moment
  later, as in the panel; a step uses the order known at the press
- A text or area selection (not yet a highlight) exists: the step clears it, as every page change
  and every highlight selection does (F-008)
- The meaning popup (F-036) or link peek (F-045) is open: the step closes it the way a page change
  or a new selection does today; no rule of its own
- After `Delete` nothing is selected, so the next step starts from the shown spread (AC-4); after
  Undo the restored highlight is not selected (F-008), same rule
- Single-page mode: the same rules with one shown page
- Fullscreen (F-041): the keys work; the toast shows as other toasts do there
- A turned page (F-044): the order is whatever F-010's order is after F-044; no rule here
- Many steps in a row: one F-037 entry per change of spread, like a run of search steps (F-037
  Decisions 2); the 50-entry cap holds (Decisions 2)
- Reading direction: the keys follow page order in both (AC-5)

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`stepRow` forward, end) + e2e (four steps and the end toast) | `outline.pdf` |
| AC-2 | unit (`stepRow` back, end) + e2e (three steps, end toast, one toast only) | `outline.pdf` |
| AC-3 | unit (start rule table) + e2e (nothing selected on [4, 5], [6, 7], [1]) | `outline.pdf` |
| AC-4 | unit (a pair is one row) + e2e (three stops; colour, note, delete, next step) | `highlight-text.pdf` |
| AC-5 | unit (`decideHighlightKey`: modifiers, repeat, text focus, `modalOpen`) + e2e (settings open, link question open, go-to focus, no book, right to left) | `outline.pdf`, `links.pdf`, `rtl.pdf` |
| AC-6 | e2e (`getJumpHistory()`, Back, reveal at 200%, panel open and closed, read-only file bytes) | `outline.pdf` |
| AC-7 | e2e (no highlights, `changed` book, load delay; log search for a seeded highlight text) | `two-pages.pdf`, `highlight-text.pdf` |

**Tier guess:** simple; renderer only, so the review may run on Sonnet.

## Specs and files updated at Gate 2 (done 2026-12-25)
- `docs/features/F-004-navigation.md` "Input map" and `docs/releases/v0.2.md`: the `J` and `K` rows.
- `docs/features/F-010-highlights-panel.md`: "the panel's order is also the order of `J`/`K`".
- `docs/features/F-039-bookmarks.md` Out line "Next/previous bookmark keys (v0.11 ...)": point it at
  the backlog line instead.

## Proposals for the learner (not in this spec)
1. Next/previous **bookmark** keys, as F-039's Out line suggested for v0.11. You asked for highlight
   keys only, so they are a backlog line until you say otherwise.

## Decisions (Gate 1, 2026-12-20)
Decided by the product-owner agent in the learner's place (`docs/reviews/po-decisions-v0.11.md`).
1. The keys are `J` (next) and `K` (previous): single letters like the other highlight keys, with
   the same limit (on a non-Latin keyboard layout they can't be typed, as `H`, `N`, `S`, `D`, `B`).
2. A long walk records one Back entry per change of spread (F-037's rule for search steps).
3. No buttons in v0.11; F-048 shows the keys in the highlights panel.
4. The keys walk every highlight; F-048's colour filter does not change them.
5. Toast texts: `This is the last highlight.` / `This is the first highlight.` / `This book has no
   highlights yet.`, one notice group.
6. Order with the panel closed: one always-on row source; geometries known at the press, unrotated
   otherwise.
7. Any part of a pair counts as its row.

## Decisions (Gate 2, 2026-12-25)
Decided by the product-owner agent (`docs/reviews/po-decisions-v0.11.md`, "F-047 Gate 2").
8. After a failed highlights load (F-007: one log line, status `none`, the book shows no highlights)
   the keys show `This book has no highlights yet.` Accepted as built: the keys say what the page and
   the panel already show. A true message for a failed load belongs to F-007 and is a backlog line.

## Open questions
None.

## Changed by F-065 (2026-12-26)
In the Margin look while note margins show (F-065), the highlight that `J` or `K` selects has a 2 px ink ring round its slip; if that slip was folded into a `+n` button it is brought out and another is folded. The order (page order, not mirrored) and the toasts are unchanged.

## Changed by F-066 (2026-12-26)
In the Margin look while note margins show, `N` on the selected highlight turns its slip into the note editor (F-066) instead of opening the popover; if another editor is open, its text is saved first, and while that save fails `N` does nothing. In the editor's box `J`, `K`, `N`, `M`, `H`, the digits and `Delete` type or do nothing else, as in the popover.
