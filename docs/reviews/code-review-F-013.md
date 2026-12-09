# Code review: F-013 Table of contents

## Round 2 (re-check after merging main) — 2026-11-22
Verdict: APPROVED (0 blocking, 0 new non-blocking)

Diff reviewed: `git diff main...HEAD`, and the three commits since the first round-2 review
(85c0324): c442419 (docs only: ROADMAP, backlog, click-through, spec status), the merge of `main`
5c6fe4c, and 05a7c76 (one backlog line). The merge was clean except `docs/backlog.md`; it touched no
file that F-013 changed (`app-events.ts`, `app.tsx`, `contents-panel/`, `highlights-panel/`,
`pdf/`, `panel-store.ts`, `input-map.ts`), so the reviewed F-013 code is unchanged. The builder's
commits (9a990d7, 66c0fd3) changed no test file; the test files the merge brought in
(`highlight-memory.spec.ts`, `reopen.spec.ts`, `highlight-rules.test.ts`, `highlights.test.ts`,
`window-state.test.ts`) come from `main`'s own reviewed batches. Broken-code spot-check skipped
(simple tier).

### Checks
From the run after the last change (not re-run, except the one test below).

| Check | Result |
|---|---|
| build / typecheck / lint | pass |
| unit | pass, 848/848 |
| e2e contents-panel, highlights-panel, links, themes, settings, library-open | pass, 64/64 (final run) |
| e2e contents-panel `--repeat-each=3` | pass, 30/30 |
| check-ac F-013 / check-pins | pass |
| e2e `F025_AC6_hoverCursorAndTooltip` `--repeat-each=3` (re-run here) | pass, 3/3 |

The first full e2e run had 5 failures that passed in the final run. Four also passed alone. The
fifth, `F025_AC6_hoverCursorAndTooltip`, failed once more alone, so I checked it: F-013's only
change near it is `page-links.ts`, where `resolveTarget` now calls the new `resolveDestination`.
`resolveExplicit` never returns null, so the added `?? NOT_FOUND` changes no result, and the
`pageNumber: 1` it passes isn't read on that path. The test passed 3/3 here. I agree these were
load timing from the other team's runs, not a code problem.

### AC coverage
Unchanged from round 1: all four ACs implemented and tested.

### Findings
None new.

### Fixed since the previous round
- 1. `Ctrl+Shift+C` opens the contents panel while the library is shown over a book: **fixed**,
  and still fixed after the merge (`app-events.ts:94`).
- 2-4. Non-blocking (hook log line, limit log count, chevron tooltip): still open, in
  `docs/backlog.md` as the "fast lane F-013 review leftovers" item.

## Round 2 — 2026-11-22
Verdict: APPROVED (0 blocking, 0 new non-blocking)

Diff reviewed: the round-1 fix commit 66c0fd3 against the round-1 state, plus `git diff main...HEAD`
for context. The builder's fix touched only `src/renderer/src/app-events.ts` (and put the review
file back to its round-1 text, which the tester's commit 6bc094c had overwritten; the file now
matches ad7df5a). No test file was changed by the builder: the new e2e checks came from the
tester's commit 6bc094c. Broken-code spot-check skipped (simple tier).

### Checks
From the run after the last change (not re-run here; nothing in the diff gave a reason to doubt them).

| Check | Result |
|---|---|
| build / typecheck / lint | pass |
| unit | pass, 848/848 |
| e2e contents-panel, highlights-panel, links, themes, settings, library-open | pass, 64/64 |
| check-ac F-013 | pass |
| check-pins | pass |

### AC coverage
Unchanged from round 1 (all four ACs implemented and tested). F-011 AC-3 now holds again with
F-013 in place: `Ctrl+Shift+C` opens nothing while the library covers a book.

### Findings
None new.

### Fixed since the previous round
- 1. `Ctrl+Shift+C` opens the contents panel while the library is shown over a book: **fixed**.
  `app-events.ts:94` returns after `preventDefault()` when `library.getState().shown`; the
  no-book and other-modal guards stay. Tests: the extra assertions in F-011's AC-3 loop
  (`e2e/library-open.spec.ts:114-115`, both directions, panel hidden and button
  `aria-pressed="false"`) and the new `F011_AC3_ctrlShiftCOpensNoContentsPanelOverLibrary`
  (`e2e/library-open.spec.ts:147`). The same guard was added to the `Ctrl+Shift+H` branch
  (`app-events.ts:87`), as round 1 allowed; it matches F-011 AC-3's "keys blocked" and the
  highlights-panel and library-open specs still pass.
- 2. `failNextOutline` hook writes the asserted log line itself: still open, non-blocking (backlog).
- 3. Limit log line undercounts what was left out: still open, non-blocking (backlog).
- 4. Chevron button has no tooltip / hand-styled: still open, non-blocking (backlog).

## Round 1 — 2026-11-22
Verdict: CHANGES REQUESTED (1 blocking, 3 non-blocking)

The builder's commit (9a990d7) changed no test file: no `*.test.ts`, no `e2e/` file, and no
`pdf/test-support/` file. The fake engine's outline options came from the tester's commit.

### Checks
Results from the run after the last change (not re-run here, as the brief says). Nothing in the diff
needed a check run to settle a doubt.

| Check | Result |
|---|---|
| build | pass |
| typecheck | pass |
| lint | pass |
| unit | pass (848/848, 112 files) |
| e2e `contents-panel.spec.ts` | pass (10/10; `--repeat-each=3` 30/30, not flaky) |
| e2e contents-panel + highlights-panel + links + themes + settings | pass (59/59) |
| check-ac F-013 | pass (all 4 ACs covered) |
| check-pins | pass |
| verify-fixtures | pass (175 checks, 0 failed) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F013_AC1_flattenOutlineLevelsAndCollapse`, `F013_AC1_sidePanelSwitchOneAtATime`, `F013_AC1_contentsKeyIsCtrlShiftC`, `F013_AC1_buttonAndShortcutListEntriesAndCollapse`, `F013_AC1_springEntryCountMatchesPdfjs`, `F013_AC1_toolbarOneRowAt640x480WithPanel` | Rows, labels, collapse, one panel at a time, Spring 69 / whole tree, Theme group hidden below 800 px (learner decision) |
| AC-2 | yes | `F013_AC2_currentEntryIdTable`, `F013_AC2_clickAndEnterJumpAndMarkCurrent`, `F013_AC2_currentMarkFollowsNavigation` | Current entry is worked out on the fully expanded tree, then shown on the nearest visible ancestor (plan R2) |
| AC-3 | yes | `F013_AC3_noOutlineEmptyStateAndEscape`, `F013_AC3_shimmerAfter300msAndNoBook` | See blocker 1: `Ctrl+Shift+C` still works while the library is shown over a book |
| AC-4 | yes | `F013_AC4_getOutlineTargetsAndTitles`, `F013_AC4_getOutlineLimits`, `F013_AC4_getOutlineFailureRejectsAndIsNotCached`, `F013_AC4_brokenEntryDisabledAndWebEntryAsksFirst`, `F013_AC4_unreadableOutlineShowsErrorAndLogsName`, `F013_AC4_mainLogHasNoOutlineTitles` | Limits and failure are checked at `getOutline` in unit tests (plan spec problem 1). See non-blocking 1 |

### Findings
1. **`Ctrl+Shift+C` opens the contents panel while the library is shown over a book** (blocking)
   - Where: `src/renderer/src/app-events.ts:90-95`. The guard is
     `modal.getState().isModalOpenExcept('library')`, so the library's own `modalOpen` doesn't block
     the key.
   - Problem: F-011 AC-3 says that with the library covering a book, `Ctrl+Shift+C` opens nothing.
     The v0.3 release doc (Cross-cutting, "The library over a book sets `modalOpen`") says the same.
     Before F-013 the key did nothing, so that AC held. Now `toggleContents()` sets `sidePanel` to
     `'contents'`, and `ContentsPanel` (a sibling of `<main>` in `app.tsx:100`) appears next to the
     library. `e2e/library-open.spec.ts:107-113` doesn't notice: it checks only for dialogs, search
     boxes and textboxes, and an `<aside>` is none of those. That spec also wasn't in this run.
   - Suggested fix: when `library.getState().shown` is true, the contents key calls
     `preventDefault()` and does nothing. Keep the other guards. The Toolbar button can stay as it
     is: the spec only covers the key. The `Ctrl+Shift+H` branch just above has the same gap, but
     that gap came with F-010/F-011, not this feature. Fixing it in the same guard is cheap, but this
     round only needs the contents key fixed.
   - Failing test first: **yes**. The tester adds a check that, with a book open and the library
     shown (`Ctrl+L`), `Ctrl+Shift+C` leaves the contents panel hidden and `aria-pressed="false"`.
     It can go in `e2e/contents-panel.spec.ts` under an `F013_AC3_` name, or as an extra assertion
     in F-011's AC-3 test.

2. **The `failNextOutline` hook writes the asserted log line itself** (non-blocking)
   - Where: `src/renderer/src/features/contents-panel/index.ts:73-76`
   - Problem: the "one log line has `FormatError`" assertion in
     `F013_AC4_unreadableOutlineShowsErrorAndLogsName` is met by the hook's own `warn`, not by
     `pdf-api.ts`'s catch. The real path is covered by unit test
     `F013_AC4_getOutlineFailureRejectsAndIsNotCached`, so the AC holds. The e2e log check just
     can't fail.
   - Suggested fix (backlog): put the failure into the document's `getOutline` path, so
     `pdf-api`'s own warn writes the line.

3. **The limit log line undercounts what was left out** (non-blocking)
   - Where: `src/renderer/src/pdf/outline.ts:83-85` and `:95`
   - Problem: `cutByCount` counts only the siblings still waiting in each open frame, and
     `cutByDepth` counts only the direct children at level 17. Their subtrees aren't counted. The
     log line stays counts-only (D10 holds), but the numbers are too low.
   - Suggested fix (backlog): count whole skipped subtrees, with the same iterative walk and a cap.
     Or reword the log line to "at least".

4. **The chevron button has no tooltip and is a hand-styled native button** (non-blocking)
   - Where: `src/renderer/src/features/contents-panel/contents-rows.tsx:37-48`
   - Problem: ui-design's checklist asks for an `aria-label` and a tooltip on every icon-only button,
     and for `components/ui/` to be reused. The chevron has the `aria-label` only.
   - Suggested fix (backlog): add `title` matching the `aria-label`, or use `IconButton` with a small
     size.
