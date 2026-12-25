# Code review: F-062 Book record

## Round 1 — 2026-12-25
Verdict: APPROVED (0 blocking, 1 non-blocking)

Reviewed `git diff main...HEAD` (from the merge base: `main` has moved on since the branch started).

### Checks
Reported by the pipeline after the last change; not re-run here, except `check-ac`.

| Check | Result |
|---|---|
| build / typecheck / lint / check-pins | pass |
| unit | 1460/1460 |
| e2e `margin-record` | 6/6, and 18/18 with `--repeat-each=3` |
| e2e, the other nine listed specs | 92/92 |
| regression suite | 88/88 |
| check-ac F-062 | pass, all 7 ACs (re-run) |
| Builder's commit `0c47b16` changes no test file | confirmed |
| Broken-code check | not run (speed first); no broken version tried here: the tests for the allow-list, the sender, the damaged file and "nothing written" assert those directly |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F062_AC1_selectThenOpen` | ring, 360 px, rows keep place, double-click also at 640 x 480, Escape order in fullscreen |
| AC-2 | yes | `F062_AC2_recordShowsTheBook` | cover made for the selected book only, after its title was read; offset form |
| AC-3 | yes | `F062_AC3_latestThreeHighlights` | damaged file and folder listing unchanged |
| AC-4 | yes | `F062_AC4_recentMissingUnreadable` | saved page and highlights compared before and after Remove |
| AC-5 | yes | `F062_AC5_*` (unit) | allow-list before any read, sender, size limit, share path, log line |
| AC-6 | yes | `F062_AC6_showAll` | |
| AC-7 | yes | `F062_AC7_narrowAndKeyboard` | |

The moved steps in `margin-library.spec.ts` (`F060_AC3`, `AC4`, `AC5`) follow the spec's changed rule and keep
their checks of saved data; the checks dropped are those of the two buttons that left the spine.

The three spec defaults in the plan (cached cover of a missing book, focus on the main button under
900 px, a collapsed row reaching to the selected spine) are built as planned. The product-owner
confirms them at Gate 2.

### Findings
1. **The Input map doesn't list the new controls** (non-blocking)
   - Where: `docs/features/F-004-navigation.md` ("Input map"); the behaviour is in `src/renderer/src/features/library/book-record.tsx` and `spine.tsx`
   - Problem: `Escape` now closes the record first, and `Enter` or a click on a Margin spine selects. `CLAUDE.md` asks for the map to be updated; F-062's "Specs updated at Gate 2" list leaves F-004 out.
   - Suggested fix: the product-owner adds F-004 to the Gate 2 spec updates.

Added to the plan's "Gaps for the QA team": the app's `networkKey` wiring has no test.
