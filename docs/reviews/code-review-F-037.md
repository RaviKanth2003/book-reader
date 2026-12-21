# Code review: F-037 Back after a jump

## Round 1 — 2026-12-21
Verdict: APPROVED (0 blocking, 2 non-blocking)

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (reported after the last change; not re-run) |
| unit | pass (171 files, 1272 tests; reported) |
| e2e (8 specs) | pass (82 of 82; reported) |
| check-ac F-037 / check-pins | pass (all 7 ACs have a test; all pinned) |

Full e2e is not run on the branch (pipeline decision of the learner, 2026-12-21). Broken-code spot-check skipped (not a hard feature).
Builder commits (cb4fb61, b997789) changed no test file. The tester's commit 071f783 changed two tests after the builder's report: the e2e theme loop now picks the theme in Settings (the toolbar group is hidden below 800 px), and a unit expectation was corrected to the spec's rule (cut to 11 characters ending in an ellipsis). Neither weakens a test.

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | `jumpToPage` called from followLink (link, contents), search, go-to, highlights; one call per click | F037_AC1 e2e, jump.test, follow-link.test | pass |
| AC-2 | `backTarget` / `popTo` / `push` same-spread rule; goBack records nothing | F037_AC2 e2e, jump-history.test | pass |
| AC-3 | no non-jump path calls `jumpToPage` | F037_AC3 e2e | pass |
| AC-4 | `decideBackKey`: Shift/Ctrl/Meta, repeat, modalOpen, no target, Alt+Right; always prevented, also with no book | F037_AC4 e2e, input-map.test | pass (settings and link question both covered) |
| AC-5 | history cleared when `document` changes (`startJump`); button hidden over the library | F037_AC5 e2e | pass |
| AC-6 | cap 50 in `push`; clamp with `[jump] origin clamped` in `goBack` | jump-history.test, jump.test | unit only, as the test plan says |
| AC-7 | label from the page labels (F-040 offset applies through them); `backLabel` cut; title with `(Alt+Left)`; row reverses in rtl | F037_AC7 e2e, jump-history.test | pass |

### Findings
1. **Misplaced comment in the highlights panel** (non-blocking)
   - Where: `src/renderer/src/features/highlights-panel/index.ts` ~line 49
   - Problem: the comment "Over the library (F-011) the jump would be out of sight: the library closes first." now sits above the new `jump` entry instead of `hideLibrary`. Misleads the next reader.
   - Suggested fix: move the comment back above `hideLibrary`.
2. **Stale diagram line in jump-to-highlight.ts** (non-blocking)
   - Where: `src/renderer/src/features/highlights-panel/jump-to-highlight.ts` line 3
   - Problem: the line reads "jump(page) (F-037: the shared jump) (F-004's go-to rule; ...)", two parentheticals back to back; unclear.
   - Suggested fix: tidy to one short phrase.

No blocking findings. Security baseline untouched (renderer only, no IPC, no network, no saved data). No log line holds book text or labels.

### Fixed since the previous round
- First round: nothing to compare.
