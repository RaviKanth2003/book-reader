# Code review: F-026 Reopen the last book at the last page

## Round 2 — 2026-11-21
Verdict: APPROVED (0 blocking, 1 non-blocking carried to the backlog)

### Checks
| Check | Result |
|---|---|
| typecheck / lint | pass / pass |
| unit (`npm test`) | pass: 51 files, 450 tests |
| e2e (reopen, open-second-launch, open-ui) | pass: 15 tests |
| Builder commit fb5c3a1 touches test files | no: only `book-opener.ts` |
| New tests fail for the right reason | yes: with 252bc59's `book-opener.ts` in a temp copy, `F026_secondLaunchDuringStartupWinsOverLastBook_stillLoading` and `_alreadyOpen` fail; the control `F026_noOpenRequestedDuringStartupStillReopens` passes |

### Findings
None new.

### Fixed since the previous round
- 1 (a second-launch book replaced by the last book): fixed. `reopen` (`book-opener.ts:171-179`)
  does nothing when any open was requested since the page loaded (`latest > 0`): `'unchanged'`
  if that book is open, else `'superseded'`, and it doesn't take a new request id. `starting`
  can't stay true: only `run` raises `latest`, and every way `run` ends either clears `starting`
  (opened, failed, `'unchanged'`) or returns `'superseded'` because a newer request exists that
  will clear it. An earlier open that fails clears it through `fail` → `finish`.
- 2 (quit-timeout warning may not reach the log): still open, non-blocking, backlog.

## Round 1 — 2026-11-21
Verdict: CHANGES REQUESTED (1 blocking, 1 non-blocking)

### Checks
| Check | Result |
|---|---|
| build | pass (only the old lucide-react "use client" warnings) |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass: 51 files, 447 tests |
| e2e (reopen, open-ui, open-book, open-errors, open-second-launch, saved-files, renderer-crash, logs) | pass: 43 tests (1.7 min) |
| check-ac -- F-026 | pass: all 5 ACs have a test |
| check-pins | pass |
| Builder commits (5e7ba56, 24f07bb) touch test files | none: only `src/` and the spec's status line |
| Tests fail for the right reason (temp copy outside the repo, 4 changes made by hand) | all 4 caught: sync channel without `checkValue` → `F026_savedPatchSync_refusalChangesNothing: a path that was not chosen` fails; `reopenTarget` ignoring `fileSize` → `F026_AC4_reopenTargetTable` fails; quit with no timeout → `quitAfterFlush_neverSettlingFlush…` fails; `flush()` ignoring the sync patch → `F026_flushUsesSyncPatchAndCancelsTimer` and `F026_flushSyncRefusalOrThrowIsLoggedOnce` fail |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | e2e `F026_AC1_reopenAfterKill_goTo`, `_closeRightAfterPageTurn`, `_reopenAfterNormalClose_arrow`, `_reopenAfterEndHome`; unit U6, U11, U12, U15 | The page, the spread and the native title are checked after the relaunch. E1b (close right after `→`) proves the sync flush |
| AC-2 | yes | e2e `F026_AC2_slowReopenNeverShowsEmptyState`; unit U9 | A MutationObserver from the start of the page proves the heading never appears |
| AC-3 | yes | e2e `F026_AC3_missingFileShowsMessageKeepsLastBook`; unit U8 (damaged, not-PDF, password) | `lastBook` deep-equal before and after, also after the close |
| AC-4 | yes | e2e `F026_AC4_replacedFileOpensFirstPageWithToast`; unit U5, U5b, U7, U10 | New identity and page 1 saved |
| AC-5 | yes | e2e `F026_AC5_switchBooksReopensNewest`, `_noOrEmptyOrInvalidLastBookShowsEmptyState`; unit U1, U2, U14 | |
| F-001 polish (1)–(4) | yes | e2e `F001_ui_loadingDoesNotCoverHeading` (heading checked first), `F026_polish2_…`, `F026_polish3_…`; unit U10b; doc comment in `book-files.ts:36-42` | |

Focus points checked, no finding:
- **Sync channel security** (`src/main/ipc/saved-ipc.ts:93-131`): same sender check as `saved:patch` (`fromPage`); the same `checkRendererPatch` (unknown file, non-object, `window`, unknown field, invalid value, `checkValue`); every path sets `event.returnValue` (refusals are caught, `patch()` is async so it can't throw synchronously); no disk I/O before it returns (`storage.save` copies the data and queues the write, `storage.ts:272-284`); the listener is removed on `closed`. Error names only, never values.
- **No queued save dropped by `app.exit`:** the sync patch runs during `beforeunload`, before `closed` and long before `will-quit`. `patch()` updates `saves` synchronously (`saved-file.ts:117-118`), so the `flush()` taken in `will-quit` already includes it. `app.exit(0)` runs only after every flush settled or after 3000 ms; writes are tmp + rename, so a timeout can lose a save but never damage the file. No other `will-quit`/`quit` listener is skipped.
- **"A path the reader chose":** main allows the saved `lastBook.path` once, right after `load()` and before the window exists (`src/main/index.ts:89-92`); `saved:patch` and `saved:patch-sync` both refuse an unchosen path (`last-book.ts:62-70`).
- **Logs:** new lines carry the field name, the reason and the error name only (`[saved] refused … session.json:lastBook (not-chosen)`, `[reopen] couldn't remember the last book: <name>`, `[quit] still saving …: session.json`). Unit tests assert no path in each.
- **Start order:** `startReopen` calls `reopen` only after `getSaved('session')` resolves.
- **Builder deviations:** all acceptable. `isPlainObject` export is a one-word change; `'invalid-value'` is an unreachable safety branch (the field validator runs first); the during-render focus state is React's "previous value" pattern; `'unchanged'` clearing `starting` is needed (else the empty state could never show); the optional `patchSessionSync` is always given by the wiring.

### Findings
1. **A book opened by a second launch during start-up is replaced by the last book** (blocking)
   - Where: `src/renderer/src/main.tsx:14-29` (`startAppEvents` subscribes to open paths before `startLastBook` asks for the session), `src/renderer/src/features/reopen/start-reopen.ts:24-37`
   - Problem: a path from a second launch that arrives while the first window is still loading is
     held in main's outbox and sent the moment the page subscribes. The subscribe message goes out
     before the `saved:get` invoke, so main sends the path before it answers `getSaved`: the page
     starts `open(B)` first, then `startReopen` calls `reopen(lastBook)`, which takes a newer id and
     supersedes B. The reader double-clicked B and gets yesterday's book instead, with no message.
     This breaks the spec's edge case ("A second launch with a PDF path arriving during the
     reopen: latest wins (F-001 AC-6)"): the reader's choice is newer than the automatic reopen.
     The same happens after a crash reload (F-023 AC-6), where paths queue until the new page
     subscribes. No test covers an open that starts before `getSaved` returns.
   - Suggested fix: before calling `opener.reopen`, `startReopen` checks whether any open was
     requested since the page loaded (for example the opener reports whether a request has
     started, or `startReopen` is given that check) and, if so, skips the reopen and leaves
     `starting` to that open. Add a unit test: `open(B)` starts while `getSession` is pending →
     `reopen` is not called and B ends up open.

2. **The quit-timeout warning may not reach the log file** (non-blocking)
   - Where: `src/main/quit-after-flush.ts:39-42`
   - Problem: `warn` is called right before `app.exit(0)`; if electron-log writes the file
     asynchronously, the one line that explains a lost save on quit can be lost with the process.
   - Suggested fix: backlog; confirm electron-log's file transport writes synchronously, or exit
     after the log line is written.

### Fixed since the previous round
- (first round)

### Learner's decision (Gate 2, 2026-11-21)
F-026 is `done`; the non-blocking finding goes to `docs/backlog.md`.
