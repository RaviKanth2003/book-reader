# Code review: F-000 Local storage layer

## Round 2 — 2026-11-20
Verdict: APPROVED (0 blocking, 2 non-blocking)
Decision (2026-11-21, learner, Gate 2): F-000 done. The `DataCloneError` behavior is accepted and added to the spec; the missing tests (findings 1 and 2) go to the backlog.

Reviewed `git diff e551599..HEAD`: the learner's spec update (46d4b05), the tester's polish tests
(2f2a6bc, 106 new tests, no existing test changed) and the builder's fixes (16a9e5e, no test
files touched). Judged against the updated spec ("Data and interfaces" and the new AC-3 sentence).
No UI, so the ui-design checklist doesn't apply.

### Checks
| Check | Result |
|---|---|
| typecheck | pass (exit 0) |
| lint | pass (exit 0, no warnings) |
| unit (`npm test`) | pass: 185/185 (13 files), run 3 times, no flakes |
| e2e (`npm run test:e2e`) | pass: 2/2 (smoke + `F000_AC7_secondLaunchHandsPathToRunningWindow`), run twice |
| check-pins | pass |
| check-ac -- F-000 | pass: 7 of 7 ACs have a test |

I also ran a small Node probe on this machine (outside the repo) to confirm two facts the fixes
rely on: `copyFile(…, COPYFILE_EXCL)` onto an existing file fails with code `EEXIST` on Windows,
and `FileHandle.sync()` fails with `EPERM` on a handle opened `'r'` but works on `'r+'`. So the
`'r+'` comment in `storage-fs.ts:40` is right, and `ensureBackup`'s `EEXIST` check matches what
Windows really returns.

### AC coverage (changes since round 1)
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | unchanged | + `F000_AC1_tmpWrittenAndFlushedBeforeRename`, `_writeFileDurableSyncsAfterWriteAndBeforeClose`, `_writeFileDurableClosesAndRejectsWhenSyncFails` | The fsync is now proven against a mocked `node:fs/promises`: write → sync → close, and close on a failed sync |
| AC-2 | unchanged; `save` now copies `data` at call time (`storage.ts:276`) | + `_waitHappensBeforeEachRetry`, `_noWaitAfterLastFailedAttempt`, `_retryWaitsUntilTheSleepFinishes`, `_defaultSleepWaitsTheListedMilliseconds`, `_changeAfterCallingSaveDoesNotReachTheWrite`, `_changeWhileSaveWaitsInQueueDoesNotReachTheWrite`, `_failedSaveFailedNoticeStillRejectsWithSaveError` | Each would fail on the round 1 behavior it targets (un-awaited sleep, sleep after the rename, reading `data` in the queue, a shallow copy) |
| AC-3 | yes: the new sentence. `unreadable()` (`storage.ts:205-210`) records read-only defaults, warns, then sends `unreadable`; used for a failed read (`:220`) and a failed keep-aside (`:232`) | + `_existingFileThatCannotBeReadIsLeftUnchanged` (EACCES/EBUSY/EPERM/EIO), `_fileThatIsAFolderIsLeftUnchanged`, `_damagedFileThatCannotBeRenamedIsLeftUnchanged` (6 attempts, the 5 waits), `_damagedFileRenameFailsWithOtherErrorIsLeftUnchanged`, `_damagedFileWhenNameSearchFailsIsLeftUnchanged`, `_corruptNameUsesOneTimestamp`, device-name tests, notice-delivery tests | Exact notice text, bytes unchanged, no extra files, save rejected and bytes still unchanged afterwards: all asserted |
| AC-4 | yes: `ensureBackup` (`storage.ts:152-166`) + exclusive, fsynced `copyFile` (`storage-fs.ts:37-52`) | + `_backupCopyFailsFileUnchangedReadOnly`, `_backupNameSearchFailsFileUnchangedReadOnly`, `_migratedDataReturnedWhenWriteFails`, `_existingBackupNeverOverwritten`, `_backupFinishedBeforeMigratedFileReplacesOriginal`, the four "one backup" tests, `_copyFileRefusesToReplaceAnExistingFile`, `_copyFileFlushesTheBackupBeforeResolving`, `_copyFileRejectsWhenTheFlushFails` | Two of the builder's safety branches are untested (finding 2) |
| AC-5 | unchanged | + `F000_AC5_failedReadOnlyNoticeStillReadOnly` | |
| AC-6 | unchanged | | |
| AC-7 | unchanged ("last one wins" was already the behavior) | + `_lastPdfArgumentWins`, `_lastPdfWinsEvenWhenOtherArgumentsFollow`, `_lastPdfIsResolvedAgainstWorkingDirectory` | |
| Test isolation (spec line) | `storageDir` (`app-storage.ts:19-21`) | `F000_isolation_*` (4 tests in `app-storage.test.ts`) | Both branches, plus a real save through `getAppStorage()` with `electron` mocked, asserting the other folder stays empty |

### Data-safety walk-through (round 2)
- **`ensureBackup`** (`storage.ts:152-166`): walks `.v1.bak.json`, `-2`, `-3`, …. An existing
  backup with the same text ends the search (no new copy); a different one moves on; a free name
  gets an exclusive copy; `EEXIST` from that copy (the existence check raced) moves on; any other
  error rejects, which `load` turns into `migration-failed` + read-only. A partial backup left by a
  crash has different content, so it is never mistaken for a good one: the next launch makes a
  fresh copy beside it. Reading an existing backup that fails (for example `EACCES`) also rejects:
  safe. Never migrates without a backup; never overwrites one. Correct.
- **Exclusive + fsynced `copyFile`** (`storage-fs.ts:37-52`): `COPYFILE_EXCL` makes "never
  overwritten" a property of the file system, not of the `exists` check. The flush uses `'r+'`
  because Windows needs write access to flush (confirmed above). `copyFile` sits outside the
  `try`, so an `EEXIST` never reaches the `unlink`: an existing backup can't be deleted by this
  code. Correct.
- **Delete on a failed flush (the builder's own choice): sound, keep it.** The file was just
  created by this call (exclusive create), so the `unlink` can only remove our own copy. If the
  flush failed, the copy may not be on disk. Left in place, it would look valid, and the next
  launch's "same content" check would reuse it as the backup. Deleting it makes this launch a
  `migration-failed` (read-only, file unchanged) and the next launch copy again. If the `unlink`
  fails too, the leftover can be reused later without a confirmed flush; that needs two failures in
  a row and is acceptable. The branch has no test, though (finding 2).
- **Notices can't change `load`:** every outcome now records the state before notifying
  (`storage.ts:195-252`), `createStorage` wraps the sink in a try/catch (`:72-78`), and the real
  sink catches around both `log` and `push` (`notices.ts:36-46`). The failing-notify tests cover
  every notice kind, and each would have failed on the round 1 order.
- **Outbox keeps undelivered messages** (`outbox.ts:31-44`): it sends `queue[0]` and removes it
  only after the send returns. A throw leaves it and everything after it queued, in order, and
  nothing is sent twice (`F000_AC3_failedDeliveryKeepsNoticeQueued`). The warning doesn't log the
  payload (it can hold a path). Two limits, not findings: a queued message is retried only on the
  next `push` or `attach`, and a message whose send always throws would hold back everything after
  it. Both payloads are plain strings, so a send that always fails isn't realistic.
- **Nothing broken:** migration still records `readOnly: false` before its write (R7, unchanged
  in effect), read-only and not-loaded saves still reject before touching disk, and the per-name
  queue is unchanged.

### The builder's deviation: `save` rejects with `DataCloneError`
**Acceptable.** `save` now runs `structuredClone` on the fields when it is called (`storage.ts:276`).
Data that can't be cloned (a function, a symbol, a DOM-like object) makes `save` reject with a
`DataCloneError` (it's an `async` function, so it rejects rather than throws). Before, `JSON.stringify`
silently dropped those fields. A loud failure for what is a programmer error is better than a
silently thinner file, and it matches how `structuredClone(defaults)` already behaves in `load`.
Nothing is written and no notice is sent, which is right: it isn't a disk problem. Two side
effects worth knowing: the error comes before the not-loaded and read-only checks, and a class
instance loses its prototype in the copy, so a `toJSON` method on it is no longer used (I checked:
`{ p: new P() }` with `P.prototype.toJSON` was written as `"P!"` before and is now written as
`{ "x": 1 }`). Storage data are plain objects by design, so neither matters today. But the spec
doesn't say any of this (finding 1).

### Findings
1. **`save`'s rejection for data that can't be copied isn't in the spec and has no test** (non-blocking)
   - Where: `src/main/storage/storage.ts:274-276`; spec "Data and interfaces" (the "`save` takes a copy" line)
   - Problem: this is behavior beyond the spec. A feature author (F-005 onward) reading the spec
     would expect a non-JSON field to be dropped, as `JSON.stringify` does, not a rejection with a
     `DOMException`. No test pins it, so a later change could quietly go back to dropping fields.
     The builder's commit doesn't mention the deviation either.
   - Suggested fix: the main session asks the learner to accept it, then adds to that spec line:
     "data must be plain JSON-like values; `save` rejects with `DataCloneError` and writes nothing
     if it can't be copied (for example a function)". The tester adds one test: a field holding a
     function → rejects with `DataCloneError`, the file is unchanged and there's no `.tmp`. (If the
     learner would rather keep the old drop behavior, serialize with `JSON.stringify` at call time
     instead of cloning; that also avoids the double work for large data such as highlights.)

2. **Two of the builder's backup safety branches can be broken without a test failing** (non-blocking)
   - Where: `src/main/storage/storage-fs.ts:47-50` (delete on a failed flush); `src/main/storage/storage.ts:162-163` (`EEXIST` → next name); tests `storage-fs.test.ts` `F000_AC4_copyFileRejectsWhenTheFlushFails` and `storage-safety.test.ts:349-366` `F000_AC4_existingBackupNeverOverwritten`
   - Problem:
     - The `fs/promises` mock's `unlink` records nothing, so `_copyFileRejectsWhenTheFlushFails`
       passes with or without the delete. Nor does any test prove that a copy failing with
       `EEXIST` does *not* delete: that is the property that keeps an existing backup alive if
       someone later moves `copyFile` inside the `try`.
     - `_existingBackupNeverOverwritten` checks only that the old backup is unchanged. If the
       catch re-threw every error (no `EEXIST` case), the migration would fail with the old backup
       untouched, and the test would still pass. The "try the next name" half of the spec rule
       isn't proven.
   - Suggested fix: record `unlink` in the mock. Assert `unlink <to>` comes after the failed `sync`.
     Add a case where `copyFile` rejects with `EEXIST` and assert there's no `unlink` and the error
     comes through. In `_existingBackupNeverOverwritten`, also assert that `settings.v1.bak-2.json`
     holds the v1 bytes and that the load returned the migrated data (`readOnly: false`).

### Notes (not findings)
- `ensureBackup` compares decoded text, not bytes (`storage.ts:156`). Two files that differ only
  in invalid UTF-8 sequences would count as the same. They can't hold different data, so this is
  harmless.
- A reused backup isn't flushed again. It was flushed when it was created (and a copy whose flush
  failed is deleted), so this is fine.

### Fixed since the previous round
- 1 (AC-2 wait before each retry not proven): **fixed.** The sleep/rename sequence is asserted, a deferred sleep proves the await, and fake timers prove the default 50/100 ms waits.
- 2 (no test proves the fsync): **fixed.** `storage-fs.test.ts` asserts write → sync → close and close on a failed sync.
- 3 ("keep the file safe" branches untested): **fixed.** The new `unreadable` notice is in place, and there are tests for a failed read (4 codes and a folder), a failed keep-aside (EPERM ×6, EACCES, failed name search) and a failed backup (copy, name search). Each asserts read-only, unchanged bytes and a rejected save.
- 4 (backup not durable, `copyFile` could overwrite): **fixed.** `COPYFILE_EXCL` plus an `'r+'` fsync, and the order is tested. Both Windows behaviors were confirmed on this machine. See finding 2 for two untested branches.
- 5 (failed notice delivery changes `load` and loses the message): **fixed.** The state is recorded before notifying, two layers of try/catch are in place, and the outbox removes a message only after the send works. Every notice kind is tested.
- 6 (new backup on every failed launch): **fixed.** A backup with identical content is reused. Tested for a missing step, a throwing step and a failing write, and different content still gets `-2`.
- 7 (timestamp read per candidate): **fixed.** `now()` is read once, and a test with a ticking clock proves it.
- 8 (`storageDir` untested): **fixed.** Both branches are tested, plus real saves through `getAppStorage()`.
- 9 (unsubscribing doesn't tell main): **decided.** Moved to F-001's plan (`docs/backlog.md`, 2026-11-21 entry).
- 10 (`save` reads the object late): **fixed.** A deep copy is taken at call time, and two tests cover it (also a nested change). This brings the `DataCloneError` deviation (finding 1).
- 11 (spec missing built behavior): **fixed.** The spec now covers `StorageNotLoadedError`, the `TypeError`, `unreadable` (R1), R7, the `-N` placement, "last PDF wins" and test isolation.
- 12 (Windows device names accepted): **fixed.** The exact names are rejected, look-alikes (`console`, `com10`, `aux-1`, …) are accepted, and `load`/`save` tests show no files are created.

## Round 1 — 2026-11-20
Verdict: APPROVED (0 blocking, 12 non-blocking)
Decision (2026-11-21, learner, Gate 2): add an `unreadable` notice for plan risk R1; fix findings 1–8, 10, 11 and 12 in one polish round with a quick re-review; finding 9 goes to F-001's plan (backlog).

Reviewed `git diff main...HEAD` on `feature/F-000-local-storage`: plan (d0185bc), tests (ae1ea84),
implementation (4ee8ae4). Judged against the spec, the plan, `CLAUDE.md` and `docs/process.md` §5.
No UI in this feature, so the ui-design checklist doesn't apply.

### Checks
| Check | Result |
|---|---|
| typecheck | pass |
| lint | pass (no warnings) |
| unit (`npm test`) | pass: 79/79 (10 files), run 4 times, no flakes |
| e2e (`npm run test:e2e`) | pass: 2/2 (smoke + `F000_AC7_secondLaunchHandsPathToRunningWindow`), run 4 times, no flakes (AC-7 took 650–800 ms) |
| check-pins | pass |
| check-ac -- F-000 | pass: 7 of 7 ACs have a test |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `storage.ts:180` removes the `.tmp` before reading; save is tmp → fsync → rename (`storage.ts:113-126`, `storage-fs.ts:271-279`) | `F000_AC1_interruptedSaveKeepsOriginal`, `F000_AC1_crashBeforeRenameLeavesOriginal`, `F000_AC1_tmpNeverReadAsData` | Strong. The crash test stops at a rename that never settles, checks the bytes, then loads with a fresh instance. The fsync itself isn't proven by any test (finding 2) |
| AC-2 | yes: `renameWithRetry` (`storage.ts:96-110`) retries only EPERM/EBUSY, 6 attempts, awaits 50/100/200/400/800; on failure it removes the tmp, sends a notice and rejects | `F000_AC2_*` (9 tests) | Attempt counts, delay values, bytes unchanged, tmp gone and exact notice all asserted. The tests don't prove the wait happens *before* each retry (finding 1) |
| AC-3 | yes: `parseStoredFile` (`stored-file.ts:326-339`), rename aside to the first free `.corrupt-` name, `recovered` notice, defaults | `F000_AC3_damagedFileKeptAside` (12 cases, all from the spec's list plus extras), `_corruptNameTakenGetsSuffix`, `_recoveredMessageText`, `_saveAfterRecoveryKeepsCorruptCopy`, `_invalidNameRejected` (6 cases), `_timestampIsLocalTime`, `_validFileAccepted`, `_noticesQueuedUntilRendererSubscribes`, `_noticesAlsoWrittenToConsole` | Exact bytes of the kept file asserted. The branch where the damaged file can't be moved aside is untested (finding 3) |
| AC-4 | yes: backup → `runMigrations` → atomic write; a failure returns read-only defaults with a `migration-failed` notice (`storage.ts:210-232`) | `F000_AC4_migratesV1ToV2`, `_stepsRunInOrder`, `_backupWrittenBeforeMigration`, `_backupNameTakenGetsSuffix`, `_missingStepFails`, `_throwingStepFails`, `_runMigrationsMissingStep`, `_runMigrationsNonObjectResult` | Original bytes unchanged and later save rejected, both asserted. Backup-copy failure untested (finding 3); backup not durable (finding 4) |
| AC-5 | yes: `storage.ts:205-208`, save rejects at `storage.ts:241` | `F000_AC5_newerVersionReadOnly`, `F000_AC5_saveRejectsWithReadOnlyError` | Exact message, unchanged bytes, no `.tmp`, no second notice |
| AC-6 | yes: ENOENT → defaults; `mkdir` only in `writeAtomic` | `F000_AC6_missingFileReturnsDefaults`, `F000_AC6_missingFolderNotCreatedOnLoad`, `F000_AC2_missingFolderCreatedOnFirstSave` | |
| AC-7 | yes: lock + `second-instance` (`index.ts:26-31`), `handleSecondInstance` / `pdfPathFromArgv` (`single-instance.ts`), outbox holds the path until the page subscribes | 8 unit tests in `single-instance.test.ts`, `F000_AC7_outboxQueuesAgainAfterDetach`, e2e `F000_AC7_secondLaunchHandsPathToRunningWindow` | The e2e runs a real second process with the real Chromium argv and an absolute path with spaces. It can't pass by accident: without the shared lock the second process opens its own window and the 10 s exit timer fails the test. Relative-path resolution is covered by a unit test only, which is enough |

### Data-safety walk-through (what I checked and found safe)
- **Atomic write:** tmp written with `open('w')` → `writeFile` → `FileHandle.sync()` → `close`, then
  `rename` (MoveFileEx with replace on Windows). A crash at any point leaves either the old file or
  the new one, never a half-written `settings.json`.
- **Retries and cleanup:** only EPERM/EBUSY from `rename` are retried. `mkdir`, write,
  `JSON.stringify` and other rename errors all go to the same catch, which removes the tmp, sends
  `save-failed` and rejects. The original is never touched on failure.
- **Damaged file:** moved aside with `rename` (same retries), never rewritten. If it can't be moved,
  storage returns read-only defaults, so the next save can't overwrite it (R1, safe).
- **Migration:** the backup comes first, and a failed backup counts as a migration failure. A failed
  step leaves the file unchanged and makes it read-only.
- **Read-only:** every save rejects before touching disk.
- **Queue:** loads and saves of one name share one chain. A rejection doesn't block the chain
  (`storage.ts:79-91`). Because `load` runs in the chain, the leftover-`.tmp` removal can't delete a
  tmp that a save on the same name is writing.
- **R1 (parked for Gate 2):** an unreadable file (`EACCES`, `EBUSY` on read, a failing `stat`) and a
  damaged file that can't be moved aside both give defaults with `readOnly: true` plus a
  `console.warn`. The behavior is safe: the file stays on disk unchanged and saves reject. The
  missing user notice isn't counted against the builder.

### Builder's small choices
- **Ignoring every error when deleting a leftover `.tmp`** (`storage.ts:180`, `:122`): fine. The
  tmp is never read as data, and the next save's `open(…, 'w')` truncates it. The worst case is a
  `.tmp` left on disk, which is harmless.
- **`structuredClone(defaults)`** (`storage.ts:166`): a good choice. A feature that mutates the
  returned defaults can't change the next load's defaults. It throws for defaults that can't be
  cloned (functions), which is a programmer error and shows up at once.
- **Stripping `schemaVersion` from migration output** (`storage.ts:224`): correct. Storage owns the
  version, so a migration can't stamp a wrong one into the file.
- **`getAppStorage()` exported but unused:** acceptable. It's the planned entry point for F-005 and
  later. See finding 8 for the untested `storageDir` beside it.
- **Smoke test moved to a temporary `--user-data-dir`** (`e2e/app.spec.ts`): the plan listed this
  as "a candidate, not part of this spec". It's a test-only change and keeps the smoke test clear of
  the new lock. Accepted.

### Security baseline (IPC and preload)
- The preload exposes only `onStorageNotice` and `onOpenPath` (`preload/index.ts:23-28`), never
  `ipcRenderer`. The IPC event object stays in the preload.
- The main process accepts only two renderer → main messages, both without a payload, and
  ignores any arguments. The sender check is `event.sender !== contents`
  (`subscriptions.ts:17`).
- The storage name check `^[a-z0-9-]+$` runs before any file access in both `load` and `save`
  (`storage.ts:136-149`, `:236`). It rejects `..\x`, `../x`, dots, upper case, spaces and the empty
  string, and the tests prove that no files appear in the folder or its parent.
- The single instance: `app.quit()` runs before anything else in the second process. Chromium's
  added switches start with `-` and are skipped, as is `--user-data-dir=…pdf`. A path with spaces
  works end to end.

### Findings
1. **AC-2 tests don't prove the wait happens before each retry** (non-blocking)
   - Where: `src/main/storage/storage.test.ts:118-150` (`F000_AC2_renameFailsFiveTimesThenSucceeds`, `_renameFailsSixTimesRejects`); `test-utils/storage-harness.ts:48-51`
   - Problem: the recording `sleep` resolves at once and logs into its own array, separate from
     the renames. If the retry loop called `sleep(delay)` without awaiting it, or slept after the
     rename instead of before, the tests would still pass. The default `setTimeout` sleep
     (`storage.ts:63-66`) isn't tested either. The code is correct today (`await sleep(delay)`,
     line 107), but this is the timing clause of AC-2, and only reading the code shows it holds.
   - Suggested fix: log sleeps and renames into one sequence and assert it interleaves
     (`rename, sleep 50, rename, sleep 100, …, rename`). Or make `sleep` return a deferred and
     assert that the rename count stays at 1 until it resolves.

2. **No test proves the fsync** (non-blocking)
   - Where: `src/main/storage/storage-fs.ts:271-279`; `storage.test.ts:228-235` only checks that `writeFileDurable` was called
   - Problem: AC-1's real-world promise (power loss, not just a process crash) depends on
     `handle.sync()` before the rename. Every test would still pass if that line were deleted,
     because the tests use the real port or a spy around it.
   - Suggested fix: add a unit test for `nodeStorageFs.writeFileDurable` that mocks
     `node:fs/promises` `open`. Assert the call order: write → `sync` → `close`, and that `close`
     still runs when `sync` rejects.

3. **The "keep the file safe" branches have no tests** (non-blocking)
   - Where: `src/main/storage/storage.ts:174-177`, `:186-188`, `:196-198`, `:216-220`
   - Problem: three branches keep user data safe only by returning `readOnly: true`: a file that
     exists but can't be read, a damaged file that can't be moved aside after 6 attempts, and a
     backup copy that fails. If any of them were changed to `readOnly: false`, the next save would
     overwrite the user's file, and no test would fail. AC-3's "the damaged content is never
     overwritten" and AC-4's "never migrate without a backup" both rest on these branches.
   - Suggested fix: add three storage tests:
     - `readFile` rejects with `EACCES`: defaults, `readOnly: true`, save rejects with `StorageReadOnlyError`, bytes unchanged.
     - The rename aside fails with `EPERM` every time: same assertions, and `settings.json` still holds the damaged bytes.
     - `copyFile` rejects: a `migration-failed` notice, file unchanged, read-only.

4. **The migration backup isn't durable and `copyFile` can overwrite** (non-blocking)
   - Where: `src/main/storage/storage.ts:216-217`, `src/main/storage/storage-fs.ts:281`
   - Problem: the `.bak` is copied without an fsync, and then the migrated file is fsynced and
     renamed over the original. After a power cut in that window, the original can be gone and the
     backup empty. Also, `copyFile` without `COPYFILE_EXCL` replaces an existing destination; only
     the `exists` check stands between it and an older backup. That race can't happen today
     (single instance, per-name queue), but the port gives no guarantee.
   - Suggested fix: create the backup with exclusive create (`COPYFILE_EXCL`, or read + a durable
     write to a new file with the `wx` flag) and flush it before migrating.

5. **A failed notice delivery can change what `load` returns, and loses the message** (non-blocking)
   - Where: `src/main/storage/storage.ts:199-200`, `:206-207`, `:212-213`, `:123`; `src/main/ipc/outbox.ts:30-32`
   - Problem:
     - `notify` runs before storage records the file's state. If it throws (for example
       `webContents.send` throws between the `isDestroyed` check and the send), `load` rejects even
       though the damaged file was already moved aside, so the user is never told.
     - In `writeAtomic` the throw replaces `StorageSaveError`.
     - `flush` calls `queue.shift()` before `send`, so the message is gone if `send` throws.
   - Suggested fix: record the state before notifying, and make the notice sink unable to throw (a
     try/catch that logs). In `flush`, send first and remove from the queue only after the send
     succeeds.

6. **A failed migration makes a new backup on every launch** (non-blocking)
   - Where: `src/main/storage/storage.ts:216`
   - Problem: while a migration keeps failing (or its write keeps failing, R7), each start copies
     the same old file to another `settings.v1.bak-N.json`. No data is lost, but the files pile up
     in the user's folder.
   - Suggested fix: skip the copy when a backup with identical bytes already exists, or record the
     behavior in the spec as accepted.

7. **The `.corrupt-` timestamp is taken again for each candidate name** (non-blocking)
   - Where: `src/main/storage/storage.ts:194`
   - Problem: `now()` is called inside the loop. If the second changes during the search, names
     come out mixed, such as `…-143005.json`, `…-143005-2.json`, then `…-143006-3.json`. They are
     still unique, just odd.
   - Suggested fix: read `now()` once before the loop.

8. **`storageDir` (keeps tests away from real data) has no test** (non-blocking)
   - Where: `src/main/app-storage.ts:19-21`
   - Problem: this function is what keeps e2e runs out of the real `%APPDATA%\BookReader\`, and
     what puts the app's data there in normal use. It's pure but untested, and `getAppStorage` has
     no caller yet. If the two branches were swapped, nothing would notice until F-005.
   - Suggested fix: add a unit test for both branches.

9. **Unsubscribing in the page doesn't tell main** (non-blocking, for F-001)
   - Where: `src/preload/index.ts:17-19`, `src/main/ipc/subscriptions.ts`
   - Problem: the function returned by `onOpenPath`/`onStorageNotice` only removes the listener.
     Main stays attached, so if a component unsubscribes and nothing else listens, later messages
     go to a page with no listener and are lost instead of queued.
   - Suggested fix: say in the `BookReaderApi` comment that F-001 should subscribe once at the app
     root, or send an unsubscribe message that detaches the outbox when the last listener leaves.

10. **`save` reads the caller's object when its turn in the queue comes, not when it's called** (non-blocking)
    - Where: `src/main/storage/storage.ts:243`
    - Problem: if the caller changes the object after calling `save` and before the queued write
      runs, the later state is written. That's usually harmless, but it's less predictable than
      "save writes what I passed".
    - Suggested fix: copy the fields (or serialize them) synchronously in `save`, before queuing.

11. **The spec doesn't yet describe some built behavior** (non-blocking; Definition of Done item)
    - Where: `docs/features/F-000-local-storage.md`, "Data and interfaces"
    - Problem: the spec doesn't mention these, all agreed in the plan:
      - `StorageNotLoadedError` (save before load, R2)
      - the `TypeError` for a bad `currentVersion`
      - R1's read-only defaults
      - R7 (migrated data used when its write fails)
      - the `-N` placement in `.bak` names (`settings.v1.bak-2.json`)

      Process §5 requires the spec to match what was built.
    - Suggested fix: once the learner decides R1 at Gate 2, the main session adds these lines to
      the spec.

12. **The name check accepts Windows device names** (non-blocking)
    - Where: `src/main/storage/stored-file.ts:310`
    - Problem: `con`, `nul`, `aux`, `prn`, `com1`–`com9` and `lpt1`–`lpt9` pass
      `^[a-z0-9-]+$`. On Windows, `nul.json` can resolve to a device, so writes would silently go
      nowhere. Names are developer constants, so the risk is low.
    - Suggested fix: reject those names in `isValidStorageName` and add them to
      `F000_AC3_invalidNameRejected`.

### Notes (not findings)
- `docs/backlog.md:22` is dated `2026-11-21`; it should be 2026-11-20 (from the planner's commit).
- For F-001: `book:open-path` passes any argument that ends in `.pdf`, including UNC paths
  (`\\server\share\x.pdf`) and device paths (`\\?\…`). Reading a UNC path would touch the
  network (hard rule 1). F-001's `readBook` validation should reject them.

### Fixed since the previous round
- (first round)
