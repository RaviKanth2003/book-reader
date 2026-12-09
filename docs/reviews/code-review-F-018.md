# Code review: F-018 Packaging

## Round 3 — 2026-11-22
Verdict: APPROVED (0 blocking, 1 non-blocking)

Diff reviewed: `git diff main...HEAD` (merge base b2e4ea7, as before). The only change since round 2
is the tester's dfc3f93 (`e2e/quiet-window.spec.ts` only); no source file changed, so round 1's
source review and its 10 broken-code spot-checks still stand.

### Checks
| Check | Result |
|---|---|
| build | pass (only the old lucide-react `"use client"` notices) |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass: 822 tests in 105 files |
| e2e (launch-args, open-with, settings, logs, test-mode-off, reopen, open-second-launch, single-instance, quiet-window) | pass: 33/33 (1.2 min), in the team-b worktree |
| check-ac F-018 | pass: all 5 ACs have a test |
| check-pins | pass |
| Builder changed no test file | yes: no builder commit since round 1; dfc3f93 is the tester's and touches only `e2e/quiet-window.spec.ts` |
| Spot-check of the quiet-window fix (temp copy outside the repo, exe launched as the main folder's `node_modules\electron\dist\electron.exe`, the target of the desktop `Book Reader.lnk`) | see below: the test now works with the shortcut-owned exe and fails for the right reason on broken code |

Spot-check runs, all with the main folder's exe:
- Control: the round-2 version of the spec (`dfc3f93^`) on intact code fails
  `C005_showVariable_windowSeenAndInTaskbar` (Expected 1, Received 0): the setup reproduces round
  2's problem.
- New spec, intact code: 2/2 pass (the positive control now sees its own button).
- New spec, `setSkipTaskbar(true)` and `setFocusable(false)` removed from `makeWindowQuiet` (round
  2's broken variant): `C005_quietWindow_notFocusedUnseenNotInTaskbar` fails at
  `quiet-window.spec.ts:114` `expect(os.taskbar).toBe(0)` (Received 1): the right reason.
- New spec, only `setSkipTaskbar(true)` removed: passes. A UI Automation dump of the taskbar during
  that run shows no button for the window at all (not under the test's id, the shortcut's id or the
  exe path): a non-focusable window (WS_EX_NOACTIVATE) is kept off the taskbar by Windows anyway, so
  the window really is "not in the taskbar" and the pass is correct, not a test gap.

### AC coverage
Unchanged from round 1: all 5 ACs implemented and tested; `@package` tests run at the release gate.
The Scope-In item "the quiet-window e2e identifies its window by process id" is now met: the test
gives its own window an AppUserModelID containing the app's process id (`setAppDetails`), counts
only taskbar buttons with `Appid: <that id>`, and asserts the foreground window's process id is not
the app's.

### Findings
1. **`docs/backlog.md` still lists the quiet-window item as `→ F-018`** (non-blocking; round 2
   finding 2)
   - Where: `docs/backlog.md:39`
   - Suggested fix: the main session removes the line when it merges F-018 (the item is done).

### Fixed since the previous round
- Round 2 finding 1 (quiet-window identity breaks with a shortcut-owned exe): fixed in dfc3f93;
  proven with the main folder's exe above.
- Round 2 finding 2 (backlog line): still open (finding 1 above).
- Round 2 finding 3 (spec wording vs identity): resolved; the id contains the process id and the
  foreground check asserts it, so the spec sentence matches.
- Round 1 finding 2 (asar integrity not started): unchanged by design; proven by `@package` at the
  release gate.

## Round 2 — 2026-11-22
Verdict: CHANGES REQUESTED (1 blocking, 2 non-blocking)

Diff reviewed: `git diff main...HEAD` (merge base b2e4ea7, as in round 1). The only change since
round 1 is the tester's 1b1ce60 (`e2e/quiet-window.spec.ts`); no source file changed, so round 1's
source review and its 10 broken-code spot-checks still stand.

### Checks
| Check | Result |
|---|---|
| build | pass (only the old lucide-react `"use client"` notices) |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass: 822 tests in 105 files |
| e2e (launch-args, open-with, settings, logs, test-mode-off, reopen, open-second-launch, single-instance, quiet-window) | pass: 33/33 (1.2 min), run in the team-b worktree |
| check-ac F-018 | pass: all 5 ACs have a test |
| check-pins | pass |
| Builder changed no test file | yes: no builder commit since round 1; 1b1ce60 is the tester's (test file only) |
| Broken-code spot-check of the new quiet-window test (temp copy outside the repo) | see finding 1: caught for the right reason only when the exe has no shortcut; never caught (and the positive control fails on intact code) when run with the main folder's `electron.exe` |

### AC coverage
Unchanged from round 1 (all 5 ACs implemented and tested; `@package` tests run at the release
gate). The round-2 change concerns the Scope-In backlog item "the quiet-window e2e identifies its
window by process id", not an AC.

### Findings
1. **The quiet-window taskbar check only works for an `electron.exe` the shell knows by path; from
   the main folder it can't fail, and its positive control fails** (blocking)
   - Where: `e2e/quiet-window.spec.ts:31` (match on `'Appid: ' + C005_EXE`), `:43` (exe from
     `require('electron')`), `:15-19` (comment: "the button's AutomationId is `Appid: <exe path>`")
   - Problem: the shell names a taskbar group by the exe path only when no shortcut points at the
     exe. `npm run shortcut` (C-003) put `Book Reader.lnk` on this PC's desktop, pointing at the
     main folder's `node_modules\electron\dist\electron.exe`, so windows of that exe are grouped as
     `Appid: Microsoft.AutoGenerated.{D29A4B13-373B-E951-D40D-C00095CC1378}` named "Book Reader -
     1 running window" (seen with a UI Automation dump during the run). The match then never hits:
     - intact code, main-folder exe: `C005_showVariable_windowSeenAndInTaskbar` fails at line 121
       (Expected 1, Received 0). After the merge the release-gate full e2e runs from the main
       folder, so it fails there;
     - broken code (in a temp copy: `setSkipTaskbar(true)` and `setFocusable(false)` removed from
       `makeWindowQuiet`, so the quiet window gets a taskbar button), main-folder exe: the dump shows
       the "Book Reader - 1 running window" button, yet `C005_quietWindow_notFocusedUnseenNotInTaskbar`
       passes (0 = 0): the C-005 regression goes unseen;
     - same broken code with the exe launched from a hard-linked copy that has no shortcut: the quiet
       test fails at line 112 (Expected 0, Received 1), the right reason. So the logic is sound; the
       window identity is not.
     It passes in the team-b worktree only because that path has no shortcut. It also doesn't do what
     the spec names (by process id): `foregroundPid` is collected but never asserted.
   - Suggested fix (tester; test file only): give the test's own window an identity the shell shows
     and nothing else shares, then match on it. For example, in the test set a per-window app id
     that contains the app's process id (`BrowserWindow.setAppDetails({ appId: ... })` through
     `app.evaluate`, before the checks) and match `AutomationId -eq 'Appid: <that id>'`. That also
     makes "by process id" literally true. Check that setting it doesn't add a button to the quiet
     window (repeat the broken-code check above), and run the spec once with the main folder's
     `electron.exe` (e.g. a temp copy whose `node_modules` junction resolves to the main folder, as
     here) as well as in the worktree. If no stable identity works, the fallback (name match plus a
     documented limit) changes F-018's scope and is the main session's call.
   - Failing test first: no (the fix is the test itself); the "fails for the right reason" proof is
     the broken-code run from the main-folder exe described above.

2. **`docs/backlog.md` still lists the quiet-window item as `→ F-018`** (non-blocking; round 1
   finding 3, still open)
   - Where: `docs/backlog.md:39`
   - Suggested fix: remove it when finding 1 is fixed (or retarget it if the main session defers it).

3. **Spec wording vs the chosen identity** (non-blocking)
   - Where: `docs/features/F-018-packaging.md:36-37` ("identifies its window by process id")
   - Problem: if the fix identifies the window by something other than the process id, the spec
     text no longer matches the test.
   - Suggested fix: the main session aligns the sentence with the final approach (no decision
     needed: the intent, not misfiring on other Book Reader windows, is unchanged).

### Fixed since the previous round
- Round 1 finding 1 (quiet-window identity): still open in a new form (finding 1 above). Other
  checkouts' windows are no longer counted by name, but the exe-path match breaks wherever a
  shortcut points at the exe, which includes the main folder on this PC.
- Round 1 finding 2 (asar integrity not started): unchanged by design; proven by `@package` at the
  release gate.
- Round 1 finding 3 (backlog line): still open (finding 2 above).

## Round 1 — 2026-11-22
Verdict: CHANGES REQUESTED (1 blocking, 2 non-blocking)

Diff reviewed: `git diff main...HEAD` (merge base b2e4ea7; `main` has since merged F-010, so the
two-dot diff also shows F-010's files as removed. They aren't part of this branch's work).

### Checks
| Check | Result |
|---|---|
| build | pass (only the old lucide-react `"use client"` notices) |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass: 822 tests in 105 files |
| e2e (launch-args, open-with, settings, logs, test-mode-off, reopen, open-second-launch, single-instance, quiet-window) | pass: 33/33 (1.2 min) |
| check-ac F-018 | pass: all 5 ACs have a test |
| check-pins | pass |
| Builder changed no test file | yes: 2228c3b and d1e55ad touch no `*.test.*`, `*.spec.ts` or `e2e/helpers` file (`playwright.config.ts` is plan step 10) |
| Broken-code spot-check (temp copy outside the repo) | 10 of 10 caught, each for the right reason: `isTestMode` ignoring `isPackaged` → AC4 unit; `REG_EXPAND_SZ` → registerCommands; unregister deleting the whole `OpenWithProgids` key → unregisterCommands; no rollback → failedRegisterRollsBack; bare `reg.exe` → runnerUsesAbsoluteRegExe; log gate taking any `info` → logGateAcceptsOnlyFirstPageInfo; no `other-location` → statusFromExport; `blockedCount` capped → blockedCountNotCapped; first-draw sent every render → firstPageDrawnOncePerDocument; launch path not pushed → e2e launchPdfOpensInsteadOfLastBook, relativeLaunchPath, missingPdfShowsMessage fail (two-pages.pdf reopened) |
| `npm run package` (in the temp copy, so no `release\` in the worktree to switch `@package` on) | pass, no download (`%LOCALAPPDATA%\electron-builder` never created). Static checks of the output: VersionInfo ProductName/FileDescription "Book Reader", ProductVersion/FileVersion "0.4.0"; fuses RunAsNode, NodeOptions, NodeCliInspect off, OnlyLoadAppFromAsar on, AsarIntegrity on; ELECTRONASAR resource still there after rcedit; asar holds only `out/`, `package.json`, `node_modules/electron-log`; no `src/ e2e/ docs/ scripts/ test-fixtures/`, `.test.`, `.map` or `@napi-rs` anywhere. The exe was not started (visible window); `@package` runs at the release gate |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F018_AC1_iconHasSixPngSizes`, `_icoFromPngsRoundTrips`, `_logGateAcceptsOnlyFirstPageInfo`, `_blockedCountNotCapped`, `_firstPageDrawnOncePerDocument`; `F018_AC1_packagedOpensAndDrawsBook @package` | Start line keeps F-023's text and appends `, packaged, test mode off` (plan problem 1). Packaged parts verified statically above; the run itself at the release gate |
| AC-2 | yes | `F018_AC2_firstLaunchArgvShapes`, `_launchPathWinsOverReopen`, `_launchPathMissingShowsMessageAndNoReopen` (unit); e2e `launchPdfOpensInsteadOfLastBook`, `relativeLaunchPath`, `nonPdfArgumentReopensLastBook`, `missingPdfShowsMessage`, `secondLaunchOpensPdf`; `packagedLaunchAndSecondLaunch @package` | Launch path goes through the existing allowing outbox before the page subscribes; no renderer change (plan problem 4) |
| AC-3 | yes | `F018_AC3_storageDirAndProductName` (unit), e2e `appNameAndStartLine`, `packagedStartUnder3s @package` | `[window] ready-to-show` logged once |
| AC-4 | yes | `F018_AC4_isTestModeOnlyUnpacked`, `_fuseWireParser`, `_asarListingParser`; `packagedContentsAndHardening @package` | Asar integrity is on (spec: "if supported"); electron-builder 26.18.0 writes the resource with resedit in `beforeCopyExtraFiles`, before `afterPack`, and it survives rcedit (checked) |
| AC-5 | yes | `F018_AC5_registerCommands`, `_unregisterCommands`, `_failedRegisterRollsBack`, `_statusFromExport`, `_runnerUsesAbsoluteRegExe`, `_viewPerState`; e2e `addThenRemove`, `otherLocationOffersUpdate`, `failedChangeRollsBack`, `testHookRegRoot` | Status by `reg export` (UTF-16LE) instead of `reg query` so non-ANSI paths read right (plan problem 2). The "available in the packaged app" text is covered by the unit view test only (no e2e can run a non-packaged app outside test mode and touch the section meaningfully); acceptable |

Also checked: electron-log's `__ELECTRON_LOG__` listener and handler are removed once the log
exists (F-023 follow-up 1; electron-log registers both on import). `open-with:*` handlers check
the sender, refuse any argument and run one at a time. No log line holds a path or registry value.
The "Windows" section follows the dialog's heading style, uses tokens only, a secondary Button, a
spinner after 300 ms with `motion-reduce`, and F-001's error toast. Production `dependencies` is
`electron-log` only; main requires nothing else at run time.

### Findings
1. **The quiet-window e2e still identifies windows by taskbar name, not by process id** (blocking)
   - Where: `e2e/quiet-window.spec.ts:13-31`; spec Scope In ("the quiet-window e2e identifies its
     window by process id"); plan step 11; `docs/backlog.md` still lists the item as `→ F-018`
   - Problem: the spec puts this backlog item in F-018's scope. Commit 2ce9956 instead widened the
     name match to `'Book Reader*' -or 'Electron*'`, which counts *more* foreign windows: any
     non-test-mode Electron or Book Reader window that opens during the run (for example the other
     team's `test-mode-off.spec.ts`, or the packaged app) changes the count, which is the exact
     misfire the backlog item was about. The plan's title-rename idea also can't work as written:
     combined taskbar groups show "Electron - N running windows", not window titles.
   - Suggested fix (tester; test file only): check the test's own window rather than counting
     taskbar buttons by name, e.g. read the extended style / owner of the handle from
     `getNativeWindowHandle()` (what keeps a window off the taskbar) for the quiet case, and keep the
     `BOOK_READER_E2E_SHOW=1` test as the positive control. Then drop the backlog line. If the main
     session would rather defer it, that changes F-018's scope and is the learner's call; the
     backlog line then needs a new target instead of `→ F-018`.
   - Failing test first: no (the fix is the test itself).

2. **Asar integrity is on but the packaged exe hasn't been started in this review** (non-blocking)
   - Where: `electron-builder.yml:33-35`
   - Problem: if the integrity check ever disagreed with the asar, the exe would refuse to start.
     The resource is present and the hash comes from the same build, so it should start; the proof is
     `@package` at the release gate.
   - Suggested fix: run `e2e/packaged.spec.ts` right after `npm run package` at the release gate (as
     planned); if it fails to start, set the fuse to false and move it to the backlog (spec's Out).

3. **`docs/backlog.md` keeps the `quiet-window.spec.ts` item tagged `→ F-018`** (non-blocking; goes
   with finding 1)
   - Where: `docs/backlog.md` (Technical, the `e2e/quiet-window.spec.ts` line)
   - Suggested fix: remove it once finding 1 is fixed, or retarget it if deferred.

### Fixed since the previous round
- (first round)
