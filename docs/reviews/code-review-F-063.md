# Code review: F-063 Panels on the left, one Search panel

## Round 1 — 2026-12-26
Verdict: APPROVED (0 blocking, 2 non-blocking)

Diff read: `git diff main...HEAD` (main has moved since the branch point, so `main..HEAD` also shows
main's newer docs as removed). The builder's commits (`fb36b02`, `5e5b86b`) changed no test file; the
test edits are the tester's, and `6f2f21e` only adds waits. No broken-code check ran. No broken version
tried: the diff touches no saved data, IPC, preload or main code, and page text is still drawn as React
text only.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (reported after the last change) |
| unit | pass, 205 files, 1474 tests |
| e2e `margin-panels` | pass, 7/7 after the test fix |
| e2e other listed specs, regression | builder: 118 passed, 3 failed (F063 AC1 to AC3, fixed by the test fix); regression 97 + 3 passed |
| check-pins / check-ac F-063 | pass / pass (7 of 7) |
| check-suites | run by this review: 1 problem, F-063 has no regression case yet (see finding 1) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F063_AC1_panelOnLeft` | |
| AC-2 | yes | `F063_AC2_rowStyles` | Bookmark rows follow plan spec problem 1 (one label, no second page column): for the PO at Gate 2 |
| AC-3 | yes | `F063_AC3_oneSearchPanel` | |
| AC-4 | yes | `F063_AC4_keysFocusClose`, `F063_AC4_searchDockRules` | Focus follows plan spec problem 3: for the PO at Gate 2 |
| AC-5 | yes | `F063_AC5_outlineMarks`, `F063_AC5_markContrast` | |
| AC-6 | yes | `F063_AC6_narrowAndFullscreen` | |
| AC-7 | yes | `F063_AC7_classicBackAndPictures` | Pictures against the drawing: ui-designer at Gate 2 |

### Findings
1. **No regression case for F-063 yet** (non-blocking)
   - Where: `e2e/regression.json`
   - Problem: `check-suites` fails until one is added. The pipeline has its own step for it after review.
   - Suggested fix: the tester adds `F063_AC4_keysFocusClose` with `npm run regression:add` before the merge.
2. **Changing between Classic and Japanese now ends an open search** (non-blocking)
   - Where: `src/renderer/src/features/search/index.ts`, the settings subscription in `startSearch`
   - Problem: it fires on every look change, but only a change to or from Margin shows search another way.
     The spec leaves Classic and Japanese as they were. The reader presses `Ctrl+F` again.
   - Suggested fix: end the search only when one of the two looks is Margin. Listed in the plan's "Accepted gaps".
