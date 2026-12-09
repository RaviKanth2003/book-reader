# Code review: F-030 Relocate book

## Round 2 — 2026-11-28
Verdict: APPROVED (0 blocking, 3 non-blocking carried over)

Reviewed: `git diff main...HEAD` (the branch's own changes; a two-dot diff also shows newer `main`
commits as deletions, which are not part of F-030). New since round 1: tester `0c2adb6`, builder `cf79b1e`.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass / pass / pass, reported by the pipeline after the last change |
| unit | pass, 138 files / 1125 tests, reported; `relocate.test.ts` re-run in a temp copy: 22/22 |
| e2e | pass, the 9 listed specs 75/75; `relocate.spec.ts` with `--repeat-each=3` 24/24 (not flaky), reported |
| check-pins / check-ac F-030 | pass / pass (5 of 5 ACs have a test), reported |
| Builder commit `cf79b1e` touches no test file | yes (only `src/main/relocate/relocate.ts`); the 2 new rows are in the tester's `0c2adb6` |
| Mutation spot-checks (temp copy outside the repo) | finding-1 fix removed (`hl === null ? true`) → only the new `F030_AC3_refusesTargetWithHighlights` row fails (`done` instead of `has-highlights`); `keyOf(chosen.path)` put back before the check → the new UNC `F030_AC5_refusesBadArguments` row fails (`keyOf` saw the UNC path); `fileSize(chosen.path)` before the check → the same row fails (`fileSize` called with the UNC path). The tests fail for the right reason |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F030_AC1_movesBothFilesAndFollowsSession`, `F030_AC1_reconnectsMovedBook` | |
| AC-2 | yes | `F030_AC2_refusesOtherBookAndCancel` | |
| AC-3 | yes | `F030_AC3_replacesEarlierTargetFile`, `F030_AC3_refusesTargetWithHighlights` (now also the "old book has no highlights file" row) | |
| AC-4 | yes | `F030_AC4_failedWriteIsUndone`, `F030_AC4_stopAfterEachStepThenRetryEndsDone`, `F030_AC4_restoreAsideNeverReplacesAFile`, 3 e2e | |
| AC-5 | yes | `F030_AC5_refusesBadArguments` (now with the UNC row), `F030_AC5_refusedCallLogsNoPath` | |

### Findings
No new findings. The fixes are small and in the right place:
- `relocate.ts:213-223`: the page's `identity.path` is compared with main's remembered dialog answer as
  text only (`===` or `spellingOf`, which resolves with an identity realpath, so no disk access);
  `newKey`, `fileSize` and the step 5/6 writes now use the remembered `target`, never the page's string.
- `relocate.ts:259-266`: with no old highlights file, the new key's highlights file is loaded and 1 or more
  highlights answer `has-highlights` before anything is written (nothing to undo); 0 highlights carry on
  as before.

### Fixed since the previous round
- 1. "Already has highlights" refusal skipped when the old book has no highlights file: fixed
- 2. Page's `identity.path` reaches the file system before it is checked: fixed
- 3. Cancelled dialog keeps the earlier chosen file as the allowed target (non-blocking): still open, backlog
- 4. Any rejection shows "a saved file couldn't be written" (non-blocking): still open, backlog
- 5. Unknown fields of the old files are not copied (non-blocking): still open, accepted in the plan's risks

## Round 1 — 2026-11-28
Verdict: CHANGES REQUESTED (2 blocking, 3 non-blocking)

### Checks
| Check | Result |
|---|---|
| build | pass (exit 0; only rolldown "use client" warnings), reported by the pipeline |
| typecheck / lint | pass / pass, reported by the pipeline |
| unit | pass, 138 files / 1123 tests, reported; F-030 files re-run in a temp copy: 70/70 |
| e2e | pass, full suite 353 (10.1 min), reported |
| check-pins / check-ac F-030 | pass / pass (5 of 5 ACs have a test), reported |
| Builder commit `e981bad` touches no test file | yes (tests only in `b142b65`, the tester's) |
| Mutation spot-checks (temp copy outside the repo) | no undo in step 4/5 → both `F030_AC4_failedWriteIsUndone` rows fail; no `fileSize` check → the AC-5 size row fails; no step 7 → `F030_AC1_…` and 4 retry tests fail; no equal-copy check → the step 5 and step 6 retry tests fail. The tests fail for the right reason |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F030_AC1_movesBothFilesAndFollowsSession`, `F030_AC1_reconnectsMovedBook` | |
| AC-2 | yes | `F030_AC2_refusesOtherBookAndCancel` | |
| AC-3 | partly | `F030_AC3_replacesEarlierTargetFile`, `F030_AC3_refusesTargetWithHighlights` | Refusal missed when the old book has no highlights file (finding 1) |
| AC-4 | yes | `F030_AC4_failedWriteIsUndone`, `F030_AC4_stopAfterEachStepThenRetryEndsDone`, `F030_AC4_restoreAsideNeverReplacesAFile`, 3 e2e | |
| AC-5 | partly | `F030_AC5_refusesBadArguments`, `F030_AC5_refusedCallLogsNoPath` | The page's `identity.path` reaches the disk before the check (finding 2) |

### Findings
1. **The "already has highlights" refusal is skipped when the old book has no highlights file** (blocking)
   - Where: `src/main/relocate/relocate.ts:256` (`const keepHl = hl === null ? true : await prepareTarget(...)`)
   - Problem: the target's highlights are checked only when the old book has a highlights file. Main
     writes `highlights\<key>.json` only once a highlight is added, so the common case is a book read
     but never highlighted. Then: open the moved file at its new place, add a highlight, relocate the
     Missing card → answer `done`, the new key's books file is replaced (kept aside) by the old page,
     the chosen file's own highlights stay. The spec says refuse: step 4 ("a `highlights\<new key>.json`
     with at least 1 highlight → `has-highlights`, stop", per file of the new key), AC-3's second part
     and decision 4. Confirmed in a temp copy: `seedOld(ctx, 'books')` plus a new-key highlights file
     with 1 highlight returns `{ status: 'done', page: 3, highlightCount: 0 }`.
   - Suggested fix: in step 4, check the new key's highlights file for at least 1 highlight whether or
     not the old book has a highlights file (an equal copy still counts as "left by an interrupted
     relocate" only when the old highlights file exists).
   - Failing test first: yes, a unit row in `relocate.test.ts` (old books file only, new key with 1
     highlight → `has-highlights`, every file byte-identical).

2. **The page's `identity.path` reaches the file system before it is checked** (blocking)
   - Where: `src/main/relocate/relocate.ts:213` (`const newKey = keyOf(chosen.path)`), before the
     `not-chosen` check at 215
   - Problem: `keyOf` is `bookKey`, which runs `realpathSync.native` on the path. Any string that
     passes `checkBookIdentity` (absolute, `.pdf`, UNC allowed) is resolved on disk before main knows it
     is the dialog's file. A page calling `book:relocate(<missing recent>, { path: '\\host\share\x.pdf', … })`
     makes main contact a remote host (SMB, which also sends the Windows credentials hash). That breaks
     the security baseline ("main validates every IPC argument before using it"), hard rule 1 (no
     network), and the plan's own rule ("a page string never reaches the file system"). The other
     handlers check the allow-list (pure string) before `keyOf` (`highlights.load`). Confirmed in a temp
     copy: an injected `keyOf` saw `\\remote-host\share\book.pdf` on the refused call.
   - Suggested fix: compare `identity.path` with the remembered target as text first (same string, or
     `spellingOf` equal) and refuse `not-chosen` before any `keyOf` or `fileSize` call on it; compute
     `newKey` from the remembered target (main's own dialog answer).
   - Failing test first: yes, an AC-5 unit row: identity with a UNC path that isn't the dialog's choice
     → refused `not-chosen`, and an injected `keyOf`/`fileSize` never receives that path.

3. **A cancelled dialog keeps the earlier chosen file as the allowed target** (non-blocking)
   - Where: `src/main/relocate/relocate.ts:123-127`
   - Problem: after a refused relocate (e.g. `different-book`) and a cancelled second dialog, a page
     call may still relocate to the first file. It was the reader's own choice, so low risk.
   - Suggested fix: `targets.delete(oldKey)` on cancel.

4. **Any rejection shows "a saved file couldn't be written"** (non-blocking)
   - Where: `src/renderer/src/features/library/relocate-book.ts:103-106`
   - Problem: a refusal such as `not-missing` (the old file came back between dialog and move) shows
     the save-failure text, which is not the reason. Rare; backlog.

5. **Unknown fields of the old files are not copied** (non-blocking)
   - Where: `src/main/relocate/relocate.ts:188`
   - Problem: `createSavedFile` writes known fields only; the old file is kept aside whole, so nothing is
     lost (D4). Accepted in the plan's risks; noted for F-031, which relies on this move.
