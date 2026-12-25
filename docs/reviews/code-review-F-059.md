# Code review: F-059 Bottom bar

## Round 1 — 2026-12-25
Verdict: APPROVED (0 blocking, 1 non-blocking)

Reviewed `git diff main..HEAD`. The builder's commit (df4bbf7) changes no test file. No broken-code
check ran (speed first). I tried no broken version of my own: the feature writes no saved data and
adds no IPC, main or preload code.

### Checks
Results from the pipeline's run after the last change; not re-run, except `check-suites`.

| Check | Result |
|---|---|
| typecheck / lint / build | pass |
| unit | pass, 1448/1448 (197 files) |
| e2e (listed specs) | 89 passed, 1 failed: `F039_AC6_relocateAndRestore` (saved position page 4, not 1). All F059 tests plus F039_AC6 with `--repeat-each=3`: 24/24. It runs in Classic and the diff does not touch position saving: recorded as intermittent, outside this change |
| regression | pass, 85/85 |
| check-ac / check-pins | pass (7/7 ACs) / pass |
| check-suites (run here) | 1 problem: F-059 has no regression case yet. The pipeline's "Regression cases" step adds it (plan: AC-1's test); it must be in before the merge |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes (`margin-bar.tsx`, `book-view.tsx`) | `F059_AC1_barAlwaysThere` | |
| AC-2 | yes (`flex-row-reverse`; keys and wheel untouched) | `F059_AC2_rightToLeft` | |
| AC-3 | yes (`lib/scrubber.ts`, ordered sources, CSS tokens) | `F059_AC3_marksColourPerColumnAndOrder`, `F059_AC3_markColourContrast`, `F059_AC3_marksInHighlightColour` | |
| AC-4 | yes | `F059_AC4_goToAndBack` | |
| AC-5 | yes; a press on the track still takes no focus | `F059_AC5_trackAtRestAndInUse` | |
| AC-6 | yes (one `indicator` overlay, arrows inside it; F-041's rules also cover the ribbon's `pointer-events-auto`) | `F059_AC6_fullscreenBarStepsBack` | |
| AC-7 | yes (CSS offsets, `truncate`) | `F059_AC7_messagesAboveAndNarrow` | OCR chip offset: accepted gap |

Classic: arrows, indicator row and scrubber drawing are unchanged apart from a `data-page` attribute
on bookmark flags. The narrowed `F058_AC7_nothingMoves` matches the product-owner's decision 4.

### Findings
1. **Regression case not in `e2e/regression.json` yet** (non-blocking)
   - Where: `e2e/regression.json`
   - Problem: `check-suites` fails for F-059 until the case is added.
   - Suggested fix: add AC-1's test with `npm run regression:add` in the pipeline's next step.
