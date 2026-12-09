# Code review: F-023 Window state, logs and the saved-file module

## Round 1 — 2026-11-21
Verdict: APPROVED (0 blocking, 2 non-blocking)

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass / pass / pass, no warnings |
| unit (`npm test`) | pass, 394/394 (45 files) |
| e2e (window-state, saved-files, logs, renderer-crash, app, notices, single-instance, open-second-launch, open-errors, render-safety, test-mode-off) | pass, 25/25 |
| check-ac F-023 | pass, all 6 ACs have a test |
| check-pins | pass (`electron-log` 5.4.4 exact, in `dependencies`, no sub-dependencies in the lock file) |
| f554597 (builder) changed no test file | confirmed: `git show --stat` lists source, `package*.json` and the spec status only |
| b93b146 (tester) didn't weaken the fixed tests | confirmed: `renderer-crash` swaps a page-side 1.5 s wait (impossible on a dead page) for a Node-side 1.5 s wait, same `loadCount === 1` assertion; `single-instance` only adds a "visible and stays visible" wait before minimizing, no assertion removed |
| Real `%APPDATA%\BookReader` untouched | confirmed: the folder doesn't exist after the full e2e run, including the normal-mode (`--user-data-dir`, no test mode) runs |
| Tests fail for the right reason (mutations in a temp copy outside the repo) | patch overwriting the whole file → 4 `saved-file` tests fail (`{ alpha: '', beta: '2' }` vs `{ alpha: '1', beta: '2' }`); `saved:patch` using `'all'` instead of the renderer fields → only "window from the renderer" fails (resolved instead of rejecting); `MIN_VISIBLE` 100 → 1 → both 99 px `placeWindow` cases fail; log gate without the control-character replacement → `rendererLogGateLengthAndRate` fails on `'one\ntwo'` |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `window-state.ts` `trackWindowState` (500 ms debounce, immediate on maximize/unmaximize/close, `getNormalBounds()`); `window.ts` maximizes on `ready-to-show`; `will-quit` waits for `flush()` | unit `F023_AC1_normalBoundsKeptWhileMaximized`, `F023_AC1_saveDebouncedAndImmediateOnMaximizeClose`; e2e `F023_AC1_boundsRestoredAfterRestart`, `F023_AC1_maximizedRestoredUnmaximizeReturnsNormalBounds` | e2e also proves `session.json` exists after close (risk R4) |
| AC-2 | yes: `placeWindow` keeps a window overlapping some work area by ≥ 100 × 100, else centers on the primary work area, shrunk, never below 640 × 480; `null` goes through the same rule (learner decision) | unit `F023_AC2_placeWindow` (each, incl. 99 px both axes, too large, tiny work area, null); e2e `F023_AC2_offScreenWindowCenteredOnPrimary` | Expected sizes computed from the real work area (risk R5) |
| AC-3 | yes: `saved-fields.ts` (pure merge/check), `saved-file.ts` (sync merge, whole data + unknown fields saved through F-000's queue, read-only memory only, failed save keeps memory), `saved-ipc.ts` (file name, plain object, renderer fields, validator, `checkValue`) | unit `F023_AC3_*` in `saved-fields`, `saved-file`, `saved-ipc`, `window-state` (`windowFieldValidOnlyAsWhole`); e2e `F023_AC3_twoQuickPatchesSurviveRestart`, `F023_AC3_testFieldsAbsentInNormalRun` | Log lines name the file and field, never the value (asserted with sentinel values) |
| AC-4 | yes: F-000 keeps each damaged file aside; notices queue until the page subscribes | e2e `F023_AC4_damagedFilesKeptAsideDefaultsTwoToasts` (`reload: false`) | Checks both corrupt names, unchanged content, two exact toasts, default placement |
| AC-5 | yes: `log.ts` (electron-log/main, file + console only, ipc/remote off, `initialize()` never called), start line, storage sink, `[open]` lines (main: file name for chosen paths, none for refused ones; renderer: PDF.js failures), `[network] blocked:` ≤ 200, `log:write` gate (1–500 chars, control chars → space, 50/s sliding) | unit `F023_AC5_logRotatesToOldLogAtMaxSize`, `F023_AC5_rendererLogGateLengthAndRate`; e2e `F023_AC5_startLineAndOneLinePerEvent`, `F023_AC5_noBookTextOrFullPathInLog` | Every renderer `warn` call site sends names, counts and page numbers only |
| AC-6 | yes: `crash-policy.ts` (pure, `clean-exit` ignored, second within 60 s → ask), `renderer-watch.ts` (log reason + exit code, reload + `app:notice` toast; second → `dialog.showMessageBox` Reload/Quit, Esc = Reload); outboxes detach on `render-process-gone` | unit `F023_AC6_crashPolicyReloadThenAskWithin60s`, `F023_AC6_appNoticeShownAsToast`; e2e `F023_AC6_firstCrashReloadsWithToast`, `F023_AC6_secondCrashAsksReload`, `F023_AC6_secondCrashQuitButtonQuits` | |

Also checked:
- **Security:** `saved:get`, `saved:patch` and `log:write` all check `event.sender === win.webContents`;
  every argument is narrowed from `unknown`; `window` is never in a renderer view or patch; the
  preload adds four named functions only. Test fields exist only under `BOOK_READER_E2E=1`
  (e2e proves `{}` in a normal run). Refused field names reach the log only as a plain
  identifier ≤ 64 chars.
- **Logs:** no saved values, book text or full paths anywhere: storage notices use file names,
  `[saved]`/`[window]` lines use field and error names, the `links.pdf` e2e finds neither
  "Contents" nor the path (both slash styles).
- **`--user-data-dir` rule:** `app-paths.ts` uses `app.commandLine.hasSwitch('user-data-dir')`;
  storage and log share it; unit `F023_storageDirFollowsUserDataSwitch` covers both branches.
- **Saved-data contract fit:** F-026 can read `session.get().data.lastBook` at startup and plug
  its book-access check into `checkValue(file, field, value)`; F-005 can read `theme` from
  `settings.get()` before `createMainWindow({ backgroundColor })`; F-005/F-006/F-022 add their
  fields to `createAppSavedFiles` (merged with `testA`/`testB` in test mode) and list them in
  `rendererFields`. `rendererFields` serving as both the view and the writable set matches the
  release doc for every v0.1b field.
- Builder's deviations (`app-paths.ts`, `readonly string[]`, identifier-only field names,
  `renderer gone` at error level, no `show()` for a window minimized before first paint) are
  all within the spec and harmless.

### Findings
1. **electron-log's own IPC channel stays registered** (non-blocking)
   - Where: `src/main/log.ts:7` (importing `electron-log/main` runs
     `node_modules/electron-log/src/main/index.js`, which calls `ipcMain.on` and
     `ipcMain.handle` for `__ELECTRON_LOG__`)
   - Problem: that listener writes any level, any length, any newlines straight to `main.log`,
     bypassing the `log:write` gate. It can't be reached today (sandbox, context isolation, and
     the preload never exposes `ipcRenderer`; plan risk R3), so this is defence in depth only.
   - Suggested fix: after configuring the logger, remove the `__ELECTRON_LOG__` listener and
     handler, and assert in a unit or e2e check that none remain.
2. **A maximized window that is minimized and then closed comes back un-maximized** (non-blocking)
   - Where: `src/main/window-state.ts:110` (`maximized: win.isMaximized()`)
   - Problem: on Windows `isMaximized()` is false while the window is minimized, so closing it
     from the taskbar saves `maximized: false`. The normal bounds stay correct; AC-1 doesn't
     cover this case.
   - Suggested fix: while `isMinimized()`, keep the last saved `maximized` value instead of
     reading it.

Note for F-026's planner (not a finding): the `saved:*` handlers are removed on the window's
`closed` event and `will-quit` only waits for saves already started, so F-026's "flush the
pending save when the window closes" must send its patch before the window closes (e.g. from
`beforeunload`).

### Learner's decision (Gate 2, 2026-11-21)
F-023 is `done`; findings 1 and 2 go to `docs/backlog.md`.
