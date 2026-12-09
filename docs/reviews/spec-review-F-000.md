# Spec review: F-000 Local storage layer

## Round 2 — 2026-11-20
Verdict: READY FOR APPROVAL (0 blockers, 1 should, 2 nice)
Decision (2026-11-20, learner): all round 1 and round 2 findings accepted and applied; status set to `ready`.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need from the product spec | pass | "never lose my settings, progress or highlights, even if the app crashes or a file gets damaged": principle 3, criteria 10 and 14 |
| Every AC uses Given / When / Then and is observable | pass | AC-1 to AC-7; results are file contents, return values, notices, the `book:open-path` message |
| No vague words in ACs | pass | AC-2 gives 6 attempts and 50/100/200/400/800 ms; AC-3 gives the name pattern and the exact invalid inputs |
| Error, empty and loading states covered where they apply | pass | AC-2 save failure, AC-3 damaged, AC-4 failed migration, AC-5 newer, AC-6 missing; loading n/a (no UI) |
| Relevant edge cases listed | pass | missing folder, disk full, `.tmp` never read, `-2`/`-3` names; each has a test row |
| Both reading directions considered | n/a | no layout or navigation |
| Anything saved goes through F-000 and follows §8.1 | pass | this is F-000; AC-3, AC-4, AC-5 match §8.1; book identity is out (F-007) |
| Keys, mouse, wheel checked against the input map | n/a | no input |
| Page numbers stored as PDF page indexes | n/a | stores no page data |
| Out of scope is listed | pass | four items under "Out" |
| Test plan maps every AC to a test type and a fixture | pass | all 7 rows; fixtures are created by the tests, plus `Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf`, which exists |
| Dependencies are `ready` or `done` | pass | `depends_on: []` |
| Open questions is empty | pass | "(none)" |

### Findings
1. **A relative PDF path in a second launch is not handled** (should)
   - Where: Data and interfaces, "Single instance"; AC-7
   - Problem: `second-instance` gives `argv` and `workingDirectory`. A launch such as `BookReader.exe book.pdf` from a shell passes a relative path; the spec only says "an argument ending in `.pdf`" is passed on. The builder must decide whether to resolve it, and against what. F-001 reads whatever path it gets.
   - Suggested change: Add "A relative path is resolved against the second process's working directory (the `workingDirectory` argument of `second-instance`) before it is sent" and one row in the AC-7 unit test.
2. **No way to point storage at a test folder** (nice)
   - Where: Data and interfaces, `load` / `save`; Test plan ("fake file system", "empty temp folder")
   - Problem: The tests need a base folder other than `%APPDATA%\BookReader\`; the interface doesn't say how it is set.
   - Suggested change: "The module is created with a base folder (`createStorage({ dir })`); the app passes `%APPDATA%\BookReader\`." The planner can choose the exact form.
3. **`<file>` in the messages and the word "settings"** (nice)
   - Where: Notices table
   - Problem: `<file>` could mean `settings` or `settings.json`, and the `recovered` text says "default settings are used" even when the file holds something else (highlights later). A test asserting the exact text needs one answer.
   - Suggested change: "`<file>` is the file name with `.json`" and "defaults are used" instead of "default settings are used".

### Fixed since the previous round
- 1 (version field, migration failure, `.bak` clash): fixed (AC-3 list of invalid files, AC-4 failure branch, `-2`/`-3` rule)
- 2 (retry count, cleanup): fixed (AC-2 says 6 attempts and removes the `.tmp`)
- 3 (AC-7 hook, edge cases): fixed (restore and focus, no-path launch, non-PDF argument, renderer not ready, shared `--user-data-dir`)
- 4 (notice delivery, wording): fixed (queue until the renderer subscribes, message table, console until F-001)
- 5 (module interface): fixed (`Promise` signatures, name rule, N to N+1, `StorageReadOnlyError`)
- 6 (edge cases without tests): fixed (queue, folder creation, disk full, suffix, `.tmp` are in the test plan)
- 7 (local time, `fsync`): fixed

## Round 1 — 2026-11-20
Verdict: NEEDS CHANGES (1 blockers, 5 should, 1 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need from the product spec | pass | "never lose my settings, progress or highlights, even if the app crashes or a file gets damaged" matches principle 3 and success criteria 10 and 14 |
| Every AC uses Given / When / Then and is observable | pass | AC-1 to AC-7 all have the three parts; results are file contents, return values, notices |
| No vague words in ACs | pass | AC-2 gives the waits (50, 100, 200, 400, 800 ms); AC-3 gives the file name pattern |
| Error, empty and loading states covered where they apply | pass | AC-2 (save failure), AC-3 (damaged), AC-5 (newer), AC-6 (missing file); loading n/a (no UI) |
| Relevant edge cases listed | pass with gaps | Edge cases list covers missing folder, disk full, concurrent saves, `.tmp`, clock. Gaps are in finding 1 |
| Both reading directions considered | n/a | no layout or navigation |
| Anything saved goes through F-000 and follows §8.1 | pass | this is F-000; AC-3 (corrupt), AC-4 (older, .bak), AC-5 (newer, read-only) match §8.1. Book identity is explicitly out (F-007) |
| Keys, mouse, wheel checked against the input map | n/a | no input |
| Page numbers stored as PDF page indexes | n/a | stores no page data |
| Out of scope is listed | pass | Scope "Out" lists three items |
| Test plan maps every AC to a test type and a fixture | pass | all 7 ACs mapped; the fixtures are created by the tests, plus `Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf`, which exists. See finding 3 for AC-7 |
| Dependencies are `ready` or `done` | pass | `depends_on: []` |
| Open questions is empty | pass | "(none)" |

### Findings
1. **Version field and migration failure cases are undefined** (blocker)
   - Where: AC-3, AC-4, AC-5; Data and interfaces ("Every stored file: `{ "schemaVersion": <int>, ...data }`")
   - Problem: Several inputs that a real disk will produce have no defined behavior, so the builder would have to decide:
     - Valid JSON that is not an object (`[]`, `null`, `42`).
     - An object with no `schemaVersion`, or a non-integer, zero or negative one.
     - A migration that throws, or a missing step in the chain (file is v1, map has only 2→3).
     - A `<name>.v<old>.bak.json` that already exists.
     - Whether a failed migration leaves the original file untouched.
     Losing user data silently is exactly what principle 3 forbids.
   - Suggested change: Add to AC-3: "...or is valid JSON but not an object, or has no integer `schemaVersion` of 1 or more" so those cases follow the damaged-file path. Add to AC-4: "if a migration throws or a step is missing, the original file is left unchanged, the data is returned as read-only defaults-free (the loaded data is not used), and a `recovered`-style notice names the file". Say the `.bak` name gets `-2`, `-3` if it exists (same rule as `.corrupt`). Add test rows for these under AC-3 and AC-4.

2. **AC-2 retry count and cleanup after the final failure are ambiguous** (should)
   - Where: AC-2 "retried up to 5 times with increasing waits (50, 100, 200, 400, 800 ms)"
   - Problem: Five waits means 1 first attempt + 5 retries = 6 attempts, but "up to 5 times" can be read as 5 attempts. The test mock ("rename mocked to fail N times") needs the exact number. Also unspecified: whether the `.tmp` file is removed after the final failure (edge case "disk full" is "treated like AC-2's final failure", so this matters there too).
   - Suggested change: "...the rename is attempted once and retried up to 5 more times (6 attempts in all), waiting 50, 100, 200, 400 and 800 ms before the retries. If all fail, the save rejects, the original file is unchanged, the temporary file is removed, and the user gets a `save-failed` notice." Test: rename fails 5 times then succeeds -> saved; fails 6 times -> rejects.

3. **AC-7 bundles three behaviors and its test hook is undefined** (should)
   - Where: AC-7 "the second launch exits, the running window comes to the front, and it receives the path"; Test plan AC-7
   - Problem: Three behaviors in one AC. "Receives the path" is not observable in F-000: F-000 is built before F-001, which owns `onOpenPath`. Also missing: a second launch with no path (should still focus the window), a minimized window (must be restored, not only focused), a path argument that is not a `.pdf`, and a second launch that arrives before the first window has loaded. Playwright needs both launches to share one `userData` folder to hit the lock; the test plan doesn't say so.
   - Suggested change: Keep AC-7 as "Given the app is running, when it is launched again with a PDF path, then the second process exits, the running window is restored and focused, and the main process sends `book:open-path` with that path to it." Test: unit on the `second-instance` handler (argv parsing, restore if minimized, send IPC) with a stub window, plus e2e with a shared `--user-data-dir` that checks the second process exits and the first window is focused. Add edge cases: launched with no path -> focus only; non-PDF argument -> ignored (F-001 reports it); path arrives before the renderer is ready -> held and sent once it is.

4. **Notices: no delivery before the renderer exists, no wording, and "logged" has no logger** (should)
   - Where: Data and interfaces ("`storage:notice` ... The app shell (F-001) shows them; until then they are logged."); AC-2, AC-3, AC-5
   - Problem: Storage loads happen at startup, probably before the window can receive IPC, so notices (for example a corrupt `settings.json`, success criterion 14) can be lost. Logging (electron-log) is F-023 in v0.1b, so "they are logged" has nothing to write to in v0.1a. The notices must name the file and the reason (CLAUDE.md conventions), but the `detail` text is not defined and AC-3/AC-5 only say "a notice tells the user".
   - Suggested change: Say the main process queues notices until the renderer has called `onStorageNotice`, then flushes them in order. Replace "until then they are logged" with "until F-001 shows them they are written to the console". Give the wording: `recovered`: "Couldn't read <file>. It was kept as <file>.corrupt-<time>.json and defaults are used."; `read-only`: "<file> was made by a newer version of Book Reader. Update the app; changes to it won't be saved."; `save-failed`: "Couldn't save <file>: <reason>." Add the wording check to the AC-2, AC-3, AC-5 tests.

5. **Module interface is loose** (should)
   - Where: Data and interfaces, `storage` module
   - Problem: `load` returns a plain object while `save` returns a Promise; file access is asynchronous, so the signature is probably `Promise<...>`, but the builder has to guess. `name` is not validated (the main process must validate every input, and a name like `..\x` escapes the folder). "an ordered map `fromVersion → (old) => new`" doesn't say whether each step goes to `fromVersion + 1`. `save` on a read-only file: the error type is not named.
   - Suggested change: `load<T>(name, opts) → Promise<{ data: T, readOnly: boolean }>`; `name` must match `^[a-z0-9-]+$` (the `.json` extension is added by storage); each migration step takes the file from version N to N+1; `save` on a read-only file rejects with `StorageReadOnlyError`. Add a unit test row for the name check under AC-3.

6. **Behaviors in Edge cases have no test** (should)
   - Where: Edge cases (per-file save queue, `-2`/`-3` suffix, `.tmp` never valid data, missing folder created, disk full); Test plan
   - Problem: Five behaviors are specified but no test row covers them, so they are likely to be built untested. The AC-coverage check only looks at AC ids.
   - Suggested change: In the test plan, list them as extra unit tests under the nearest AC (queue and missing folder under AC-2, suffix and `.tmp` under AC-3, disk full under AC-2), each named with that AC id.

7. **Small precision points** (nice)
   - Where: AC-3 "`<YYYYMMDD-HHmmss>`", AC-1 "atomic"
   - Problem: Local time or UTC is not stated for the timestamp. The write doesn't say the temporary file is flushed to disk before the rename; without it a power cut can leave an empty renamed file.
   - Suggested change: Say "local time" and "the temporary file is flushed (`fsync`) before the rename".

### Fixed since the previous round
- First round; nothing to compare.
