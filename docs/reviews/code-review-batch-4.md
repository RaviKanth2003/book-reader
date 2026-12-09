# Code review: backlog batch-4 (Team A fast lane)

## Round 1 — 2026-11-22
Verdict: APPROVED (0 blocking, 1 non-blocking)

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (build: only lucide-react "use client" warnings) |
| unit | pass, 115 files, 872 tests |
| e2e (highlights-panel, highlights-errors, search, contents-panel) | pass, 48 of 48 |
| e2e re-run by the reviewer | `F014_AC2_marksMatchTextRangeAndScrollAndThemes` with `--repeat-each=3`: 3 of 3 pass |
| check-pins | pass |

`git diff main..HEAD` also shows `docs/reviews/gap-report-v0.3.md` deleted: that file was added
to `main` (0ec8036) after this branch started; the three-dot diff doesn't touch it, so a merge
keeps it.

### Item coverage
| Item | Done | Test(s) | Notes |
|---|---|---|---|
| highlights-panel-error-state | yes | e2e `F010_AC4_failedLoadShowsErrorState` | Shows a `--danger` icon and a message naming the file when the store is `none` with a book open (learner: message only). The store sets `loading` in the same tick as the book opens, so the error can't flash during a normal open. The new `failNextHighlightsLoad` hook only makes the IPC call reject; the store writes its own log line (unlike batch-3's outline hook) |
| search AC-2 flake | yes | e2e AC-2 (two extra `currentMarkPage` waits) | The race: the "no marks of the old spread" poll passes on an empty list, and the one-shot reads after it ran before the new spread's marks were drawn. The waits come before the reads, and every assertion is still there |
| search focus on close | yes | e2e `F014_AC1_closingReturnsFocusToSearchButton` (button and Escape) | `closeAndRefocus` uses `searchButtonRef`. The test fails without the fix (focus goes to `body`) |
| search "stopped" count | yes | unit `F014_AC3_stoppedStillShowsTheCountWhileStepButtonsWork` | `showsCount` in `lib/`, used by the box. The count shows when stopped with matches, and still hides when stopped with none |
| rename-f3-test | yes | `app-events.test.ts:346` | Name only, body unchanged |
| chevron colour | yes | none (see finding 1) | `text-muted` moved onto the icon; IconButton has no hover text colour, so nothing else changes |
| outline.test comments | yes | — | Checked against the pre-order walk in `outline.ts:96-122`: kept 4,000 + 334 + 666; cut 666 + 1,334 + 2,000 = 4,000, which matches the asserted log |

### Findings
1. **Chevron colour fix has no test** (non-blocking)
   - Where: `src/renderer/src/features/contents-panel/contents-rows.tsx:51`
   - Problem: the fix changes what the user sees, but nothing checks it, so the class could move back to the button without any test failing. Triage put it in a "small" group, so no test was required.
   - Suggested fix: in `contents-panel.spec.ts`, check that the chevron icon's computed colour equals the `--text-muted` token. The new highlights-panel test checks its icon colour the same way.
