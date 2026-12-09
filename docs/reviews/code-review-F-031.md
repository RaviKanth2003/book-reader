# Code review: F-031 Backup and restore

## Round 2 — 2026-11-28
Verdict: APPROVED (0 blocking, 3 non-blocking carried from round 1)

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass — reported after the last change, not re-run |
| unit | pass, 144 files / 1158 tests (incl. the tester's two new tests) — reported; `data-fs.test.ts` + `data-ipc.test.ts` re-run in a temp copy: 8/8 pass |
| e2e | backup-restore + settings + saved-files + reopen + highlights-export 28/28 — reported. `backup-restore --repeat-each=3`: 17/18 then 18/18, AC1 alone `--repeat-each=8` 8/8: one timing-only flake of `F031_AC1_backsUpEverything`, not caused by this round (the fix only touches the confirm's failure branch, which AC1 never reaches) |
| check-ac F-031 / check-pins | pass — reported |
| Builder commits touch no test file | pass: `2325751` changes only `src/main/data/data-fs.ts`, `src/main/index.ts`, `src/main/ipc/data-ipc.ts`; tests are in the tester's `6fbaab7` |

Mutation spot-check (temp copy of `src/` + `test-utils/` outside the repo, junction to
`node_modules`, own Vite cache dir; copy deleted afterwards, worktree unchanged):

| Mutation | Fails (for the right reason) |
|---|---|
| Confirm's failure branch doesn't call `thawSaves` | `F031_AC6_aFailedPendingWriteThawsSavesAgain` (saves still frozen) |
| `thaw` is a no-op | `F031_AC2_thawWritesAgainAfterAFreeze` (still frozen) |
| `thaw` flips `isFrozen` but writes stay dropped | `F031_AC2_thawWritesAgainAfterAFreeze` (the `sepia` save never reaches the disk) |
| Confirm thaws right after freezing (success path too) | `F031_AC6_aCheckedBackupConfirmsOnceInOrder`, `F031_AC6_aFailedPendingWriteThawsSavesAgain` (call order) |

### AC coverage
Unchanged from round 1; AC-2 adds `F031_AC2_thawWritesAgainAfterAFreeze` and AC-6 adds
`F031_AC6_aFailedPendingWriteThawsSavesAgain`.

### Findings
No new findings. The fix keeps the freeze before `listOriginals` (as round 1 asked), thaws only in
the failure branch, and the wiring is right: the pending file is written through `nodeDataFs`
(never frozen) and the page saves through `savedDataFs`, whose `thaw` `index.ts:441` calls. A
`flushAll` failure rejects before the freeze, so it can't leave saves frozen either.

### Fixed since the previous round
- 1. A failed confirm leaves every later save silently dropped (blocking): **fixed** (`data-fs.ts`
  `thaw`, `data-ipc.ts:194`), with failing-first tests in `data-fs.test.ts` and `data-ipc.test.ts`.
- 2. Release doc lags LD1 and S1 (non-blocking): still open; for the main session
  (`docs/releases/v0.5.md` still has no `failedStarts` row or `too-big` result).
- 3. Unit tests don't separate damaged from newer counts (non-blocking): still open, backlog.
- 4. Main keeps the checked backup after Cancel (non-blocking): still open, backlog.

## Round 1 — 2026-11-28
Verdict: CHANGES REQUESTED (1 blocking, 3 non-blocking)

### Checks
| Check | Result |
|---|---|
| build | pass (only lucide-react "use client" warnings) — reported by the pipeline, not re-run |
| typecheck / lint | pass — reported, not re-run |
| unit | pass, 144 files / 1156 tests — reported; F-031's 6 unit files (29 tests) re-run in a temp copy: pass |
| e2e | pass, full suite 362 (10.9 min) — reported, not re-run |
| check-ac F-031 | pass, all 6 ACs have a test — reported |
| check-pins | pass — reported |
| Builder commits touch no test file | pass: `fe42eb5` and `5a65f11` change only `src/` and the spec's status; tests are in the tester's `d02b1f0` and `b80eac3` |

Mutation spot-check (temp copy of `src/` + `test-utils/` outside the repo, junction to
`node_modules`, own Vite cache dir; copy deleted afterwards, worktree unchanged):

| Mutation | Fails (for the right reason) |
|---|---|
| LD1 stop at `<=` 3 instead of `<` 3 | `F031_AC4_rollbackFailsAtThreeStartsThenStopsAndTellsWhereTheDataIs` |
| UNC session path accepted | `F031_AC3_checkRefusesBadBackups`, `F031_AC6_badPendingFileIsKeptAside: network book path` |
| `data:*` argument check removed | `F031_AC6_refusesArgumentsAndUncheckedConfirm` |
| Backup size/entry limit removed | `F031_AC5_tooBigDataWritesNoBackup` |
| Rollback keeps files not in `originals` | `F031_AC4_failedRestoreRollsBackByteIdentical`, `…crashInTheMiddleOfARollback…` |
| Step 2 moves files step 3 already wrote | `F031_AC2_restoreFinishesAfterAnyCrash` and two AC-4 tests |
| Pick reads the file before the size check | `F031_AC3_fileOverTheCapIsRefusedUnread` |
| Freeze does nothing | `F031_AC2_savesAfterFreezeAreDropped` |
| Bad pending file not kept aside | 12 `F031_AC6_badPendingFile…` cases |
| Newer files counted as damaged | no unit test fails (only e2e `F031_AC5_cancelUnwritableDamagedNewer` asserts the split; see non-blocking 2) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | e2e `F031_AC1_backsUpEverything`; unit `F031_AC1_collectsAllowedFilesAndCounts`, `F031_AC1_messageWording` | exact file keys, parsed equality, suggested name, exact message, 0 blocked |
| AC-2 | yes | e2e `F031_AC2_restoreReplacesDataAfterRestart`; unit `F031_AC2_restoreFinishesAfterAnyCrash`, `F031_AC2_savesAfterFreezeAreDropped` | confirm text, Cancel focus, Escape closes only the confirm, set-aside byte-identical; packaged relaunch is manual M1 (release gate) |
| AC-3 | yes | unit `F031_AC3_checkRefusesBadBackups`, `F031_AC3_fileOverTheCapIsRefusedUnread`; e2e `F031_AC3_invalidAndNewerBackupsChangeNothing` | |
| AC-4 | yes | unit `F031_AC4_*` (5 tests, LD1 included); e2e `F031_AC4_failedRestoreKeepsData` | |
| AC-5 | yes | e2e `F031_AC5_cancelUnwritableDamagedNewer`; unit `F031_AC5_tooBigDataWritesNoBackup` | read-only folder via a missing folder (plan P2) |
| AC-6 | yes | unit `F031_AC6_*` (data-ipc, bad pending file); e2e `F031_AC6_refusedConfirmLogsNoPath` | |

Hard rules and security: no network, no new dependency, every `data:*` handler checks the sender
and refuses arguments, paths only from main's dialogs, restore writes only allowed names under the
storage folder, test hook read only in test mode, log lines carry no path or content. Architecture:
rules in `main/data/backup-rules.ts` as pure functions, wording in `lib/data-messages.ts`. UI: tokens,
`Button` from `components/ui`, spinner after 300 ms with reduced motion, `role="status"` result
line, nested `<dialog>` with Cancel focused.

### Findings
1. **A failed confirm leaves every later save silently dropped** (blocking)
   - Where: `src/main/ipc/data-ipc.ts:185-194` (`freezeSaves()` then `writeRestorePending` fails;
     the comment says "saves stay dropped until the app closes"); `src/main/data/data-fs.ts:51`
     (`freeze` can't be undone); page text `src/renderer/src/lib/data-messages.ts:106`.
   - Problem: if `restore-pending.json` can't be written (disk full, file in use, AV lock), nothing
     restarts and the page says "…Your data is as it was before." The reader keeps reading, but
     every later highlight, note, theme change and reading position is dropped without a notice
     and lost at quit. That is the very data loss F-031 exists to prevent, and the message tells
     the reader all is well. Plan R3 accepted this ("a reader restarts anyway"), but nothing makes
     them restart, and the spec gives the freeze only for "the data is about to be replaced",
     which no longer holds after the failure.
   - Suggested fix: give the freezable fs a way back (a `thaw`), and in the confirm's failure
     branch thaw before rejecting, so saves work again and the message stays true. Keep the
     freeze before `listOriginals` (it must stay there, or a book file created between the listing
     and the restart would be left out of `originals` and removed by a rollback). Failing test
     first: yes, in `data-ipc.test.ts` (a confirm whose pending write fails leaves saves
     unfrozen, e.g. a thaw dep called or a write through the frozen fs reaching the disk) and in
     `data-fs.test.ts` for the thaw itself.

2. **Release doc lags LD1 and S1** (non-blocking)
   - Where: `docs/releases/v0.5.md:52-60` (no `failedStarts` row), `:122` (`data:backup` has no
     `too-big` result). The spec's "Release doc" line requires both. Main session: update the doc.

3. **Unit tests don't separate damaged from newer counts** (non-blocking)
   - Where: `src/main/data/backup.test.ts`. Swapping `newer += 1` for `damaged += 1` in
     `backup.ts:72` passes every unit test; only the e2e catches it. A unit case with one damaged
     and one newer file would catch it in under a second.

4. **Main keeps the checked backup after Cancel** (non-blocking)
   - Where: `src/main/ipc/data-ipc.ts:60,142`. Canceling the confirm on the page leaves up to 25 MB
     parsed in main until the next pick, and a later page-side `data:restore-confirm` still runs it.
     Within the spec ("main keeps the one checked backup"), so backlog.

### Fixed since the previous round
- First round.
