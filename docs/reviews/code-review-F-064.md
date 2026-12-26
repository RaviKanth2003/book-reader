# Code review: F-064 Notebook and Settings as screens

## Round 1 — 2026-12-26
Verdict: APPROVED (0 blocking, 1 non-blocking)

Diff reviewed: `git diff main...HEAD` (merge base 1e9b2b3; `main` has since taken F-057).

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (from the pipeline) |
| unit | 1479 passed, 1 failed: `F029_AC6_pairOverLimitRefusedWhole`, known timeout |
| listed e2e | 117 passed, 2 failed: `F031_AC3` (known), `F031_AC2` (outside the change). Both re-run here because this change refactors Settings: 2 of 2 passed |
| regression | 104 of 105; `F059_AC4_goToAndBack`, known |
| `F058_AC1` x20 | 20 passed |
| check-ac / check-pins | pass (7 of 7 ACs) / pass |
| builder's commits (b5ee0d8, 786eacf) | no test file changed |
| broken-code check | not run (speed first). No broken version tried: no saved data or security path looked untested |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F064_AC1_notebookColumn` | Header buttons kept (decision 11) |
| AC-2 | yes | `F064_AC2_groupsAndRows`, `F064_AC2_marginWindowStaysSmall` | Rows in flow with measured heights |
| AC-3 | yes | `F064_AC3_settingsIsAScreen` | Keys guarded by `modalOpen`, as with the dialog |
| AC-4 | yes | `F064_AC4_blocks` | |
| AC-5 | yes | `F064_AC5_everythingStillWorks` | Saved values read back; `Escape` closes only the restore question; read-only file unchanged |
| AC-6 | yes | `F064_AC6_narrowAndFullscreen` | |
| AC-7 | yes | `F064_AC7_classicAndPictures` | Drawing comparison is Gate 2 (ui-designer) |

The changed Margin tests (`margin-look`, `margin-rail`, `margin-panels`, `margin-open-book`) follow the spec's
new behaviour; none is weakened for Classic or Japanese.

Data and security: no main, preload, IPC or saved-file change. The settings controls call the same store
setters as before; nothing new is loaded from the network (the font pre-load reads the app's own fonts).

### Findings
1. **Merge with F-057** (non-blocking)
   - Where: `src/renderer/src/styles.css` (end of file)
   - Problem: `main` took F-057 after this branch started and also added to `styles.css`; the two end blocks
     may conflict. `library-view.tsx` on `main` still has `NotebookView` as a direct child of the header's
     wrapper, so the `:has` rule for the column still applies.
   - Suggested fix: keep both blocks when merging and run `margin-screens` after it.

Small gaps are listed in the plan under "Accepted gaps" and "Gaps for the QA team".
