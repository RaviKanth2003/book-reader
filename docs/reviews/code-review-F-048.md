# Code review: F-048 Highlights panel by chapter and colour

## Round 2 — 2026-12-25
Verdict: APPROVED (0 blocking, 4 non-blocking)

The builder's commits (2334c87, 8059486, e6966a5) changed no test file. Since round 1: one line of app code
(`highlights-panel.tsx`, the panel title) and one test commit (870bc4b).

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (run after the last change, from the brief) |
| unit | pass (191 files, 1421 tests; from the brief) |
| e2e listed specs | 126 passed, 1 failed: `F016_AC7_thousandNotedUpdateTimeAndLogClean`, timing only (505.7 ms, limit 500) |
| e2e `highlights-chapters.spec.ts` | pass, `--repeat-each=3` 24/24 (brief); 8/8 again in a copy during this review |
| regression | 72/73 (brief): `F011_AC3_clickAndEnterOpenABookFromTheLibrary` failed, outside this change; passed 1/1 alone during this review |
| check-pins / check-ac F-048 | pass / pass (7 of 7 ACs) |

### Fixed since the previous round
- 1, `Highlights (0 of 0)` in the empty state: fixed. With the old line put back, `F048_AC7_emptyStateWithFilterOn` fails
  (`"Highlights (0 of 0)"`).
- 2, swatch colours not asserted: fixed. With every swatch `--highlight-sunny`, `F048_AC3_colourFilter` fails on Mint.
- 3 (refocus for late headers has no test): unchanged, non-blocking.

### AC coverage
AC-1 to AC-7 implemented; each AC's test asserts the scenario the AC describes. No AC test found that passes with
that scenario wrong. AC-7's empty state now holds with a filter on.

### Broken versions tried (copy of the worktree, F-048 e2e spec)
| Broken version | Result |
|---|---|
| Delete focus picked from all rows, not the shown ones | caught (`F048_AC4_listStaysTrue`) |
| Area highlights ignore the colour filter | passed all 8: finding 1 |
| Opening another side panel clears the filter | passed all 8: finding 2 |
| Showing the library over the open book clears the filter | passed all 8: finding 2 |

The three that passed need a special case added on purpose and fall outside the ACs' scenarios; the code is right.

### Findings
1. **No test filters an area highlight** (non-blocking): every highlight in the F-048 tests is a text one. The panel
   sends all rows through `filterRows`, which takes only the colour.
2. **"Kept while the book stays open" is tested only through `Ctrl+Shift+H`** (non-blocking): nothing opens another
   panel or the library in between.
3. **A failed outline can leave a stale focus note** (non-blocking, by reading; not reproduced)
   - Where: `highlights-panel.tsx`, the `contentsStore.subscribe` in the focus-note effect.
   - Problem: it notes the focused row on any new `entries` array. When the outline fails, the chapters don't change,
     so the note is not used up; the next list change (a press on a colour button) could then pull the focus back to
     that row. It needs a row to hold the focus at the moment the outline fails.
   - Suggested fix: note only when the entries the panel uses change.
4. **The broken-code table has no row for the two round-1 rules** (non-blocking): swatch colours, and the empty state
   with a filter on. Both were broken again in this round and are caught.

## Round 1 — 2026-12-25
Verdict: CHANGES REQUESTED (2 blocking, 1 non-blocking)

The builder's commits (2334c87, 8059486) changed no test file.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (run after the last change, from the brief) |
| unit | pass (191 files, 1421 tests; from the brief) |
| e2e `highlights-chapters.spec.ts` | pass 7/7 (brief, and again in a copy during this review) |
| earlier listed e2e specs / regression | 125 passed, 1 failed (F048_AC7, test problem, fixed since) / 73/73 (from the brief) |
| check-pins / check-ac F-048 | pass / pass (7 of 7 ACs) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F048_AC1_*` (unit, e2e) | |
| AC-2 | yes | `F048_AC2_*` | finding 3 |
| AC-3 | yes | `F048_AC3_*` | finding 2: the swatch colours are not asserted |
| AC-4 | yes | `F048_AC4_listStaysTrue` | |
| AC-5 | yes | `F048_AC5_*` | |
| AC-6 | yes | `F048_AC6_*` | |
| AC-7 | no: empty state with a filter on | `F048_AC7_lookStatesAndLogs` | finding 1 |

### Findings
1. **Empty state reads `Highlights (0 of 0)` when a colour is pressed** (blocking)
   - Where: `src/renderer/src/features/highlights-panel/highlights-panel.tsx`, `filtered` / `count` / `title`.
   - Problem: `filtered` is true whenever a colour is pressed, even with no highlight at all. Press Pink, delete the
     last highlight from its row: the panel shows F-010's empty state (no colour row, so nothing to unpress) under
     `Highlights (0 of 0)`. AC-7 says the empty state shows no colour buttons and looks as before F-048
     (`Highlights (0)`). Confirmed with a probe test in a copy of the worktree.
   - Suggested fix: use the `m of n` form only when there is at least one highlight.
   - Failing test first: yes (AC-7: filter on, delete the last highlight, expect `Highlights (0)`; Undo brings
     back the row and `(1 of 1)`).
2. **No test asserts the swatch colours** (blocking, test file)
   - Where: `e2e/highlights-chapters.spec.ts`, `F048_AC3_colourFilter` / `F048_AC7_lookStatesAndLogs`.
   - Broken version that passes all 7 e2e tests: in `colour-filter-row.tsx` line 33, `var(--highlight-${colour})`
     changed to `var(--highlight-sunny)`. All five buttons are yellow; only their accessible names differ.
   - Suggested fix: for each button, assert the round fill's background colour equals the token
     `--highlight-<colour>` (F-016's swatch look, AC-3 "F-016's swatch order"). The code itself is right.
3. **The refocus for late headers has no test that needs it** (non-blocking)
   - Where: `highlights-panel.tsx`, the `contentsStore.subscribe` in the focus-note effect.
   - Problem: replacing its `note()` with nothing passes all 7 tests. With `outline.pdf`'s five rows the focused
     row never leaves the mounted window. It matters only when about a dozen headers arrive above the focused row
     of a long list. AC-2's own scenario is covered, so this can go to the backlog.

### Broken versions tried (copy of the worktree, F-048 e2e spec)
| Broken version | Result |
|---|---|
| All swatches filled with `--highlight-sunny` | passed: finding 2 |
| Outline arrival no longer notes the focused row | passed: finding 3 |

Checked by reading, against existing assertions: a row click that clears the filter would fail AC-4 (row E is
clicked under Pink and the list must then empty); dropping "Show all" from the delete-focus target would fail AC-4.
