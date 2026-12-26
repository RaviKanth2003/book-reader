# Code review: F-065 Margin notes

## Round 1 — 2026-12-26
Verdict: APPROVED (0 blocking, 1 non-blocking)

Diff reviewed: `git diff main..HEAD` (22dac54).

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (from the pipeline) |
| unit | 1519 passed, after the test fix |
| `margin-notes` e2e x3 | 21 passed |
| listed e2e | 112 passed, 2 failed (`saved-files`: exact settings without `marginNotes`); fixed by the tester, 3 of 3 passed |
| regression | 109 of 110; the one failure is the same `saved-files` test. Not run again: only tests changed since |
| check-ac / check-pins | pass (7 of 7 ACs) / pass |
| builder's commits (517d2b1, 22dac54) | no test file changed |
| tester's changes to merged tests | not weaker: one more rail button, one more settings field, and a 30 s limit on two tests that write many files |
| broken-code check | not run (speed first). No broken version tried: the only saved field has its own unit and e2e tests |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F065_AC1_buttonKeyRemembered`, `_marginNotesField`, `_marginNotesKey` | File read back; bad values count as off and keep the other fields |
| AC-2 | yes | `F065_AC2_marginsAndPageSize`, `_sizeRule` | 469 / 404; same size for every page of the window |
| AC-3 | yes | `F065_AC3_slipsBesideLines`, `_slipWords`, `_slipColours` | |
| AC-4 | yes | `F065_AC4_slipAndHighlight` | Undo checked in the file, note included |
| AC-5 | yes | `F065_AC5_crowdedFold`, `_placePushFold`, `_foldName` | Every id is in exactly one of slips and folds |
| AC-6 | yes | `F065_AC6_whenTheyCannotShow`, `_whenMarginsShow` | |
| AC-7 | yes | `F065_AC7_directionPairClassic` | Drawing comparison is Gate 2 (ui-designer) |

Also read: the slip heights are read in one `ResizeObserver` callback and committed once (no measure-and-write
loop); a slip press closes an open note editor through the editor's own save, as any press outside it; no IPC
channel, preload or logging change; `marginNotes` is validated in main.

### Findings
1. **Dragging a text selection past the page's outer edge runs into the slips** (non-blocking)
   - Where: `src/renderer/src/styles.css`, `[data-slip]`; `features/highlights/margin-slips.tsx` (slips come after every page in the DOM)
   - Problem: tried in the built app. With a slip on page 2, a leftward drag from the middle of a line that ends
     past the page's left edge selects from that point **forwards** to the end of page 3, plus the slip's words
     (`Ctrl+C` would copy the note). `H` then saved a highlight on pages 2 and 3; it held page text only, never
     the note. With no slips (Margin notes off, or on without highlights) the same drag is already wrong: it
     selects from the top of the page. So the fault is older; the slips change what it selects. The wrong
     selection is visible before `H`, and Undo or `Delete` removes the highlight, so nothing saved is lost.
   - Suggested fix: backlog, one item for both: a drag that leaves the page keeps its end on the nearest line of
     that page, and slip text can't be selected. Start with a failing test (drag left from the middle of S3 to
     60 px outside page 2, with and without a slip).
