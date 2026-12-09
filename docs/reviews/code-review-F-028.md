# Code review: F-028 In-app link question

## Round 1 — 2026-11-27
Verdict: APPROVED (0 blocking, 3 non-blocking)

### Checks
Results from the run after the builder's last change (not re-run in full). I re-ran only the
mutation spot-checks below, in a temp copy outside the repo.

| Check | Result |
|---|---|
| build | pass: `out/renderer/link-dialog.html`, `out/preload/{index,link-dialog}.js`; each preload only requires `"electron"` |
| typecheck / lint | pass / pass |
| unit (`npm test`) | pass, 957/957 (122 files) |
| e2e (12 specs) | 58/60. The 2 failures are `settings` F022_AC4 and F022_AC5. They fail on the pre-change code too (they still expect the reopen-at-start that D20 removed) and are already in the backlog (v0.3 gate line). Not caused by F-028 |
| e2e repeat | `link-dialog.spec` + `link-dialog-security.spec` `--repeat-each=3`: 15/15, none flaky |
| check-pins | pass |
| check-ac F-028 | pass, but it counts 5 ACs: the script skips the line `- AC-6 (unit, fake events):`. AC-6 has 4 tests with its id (checked by hand). See non-blocking 1 |
| check-ac F-025 | pass, 6/6 |
| `showMessageBox` in `src/main/ipc` | none |
| Builder changed no test file | yes: commit 4c2621e touches only source, config, the spec status, `backlog.md` and `tokens.md`; every test change is in the tester's commit f477581 |

**Broken-code spot-check (hard tier)**, temp copy outside the repo:

| Mutation | Expected to fail | Result |
|---|---|---|
| No 300 ms "Open" guard (`link-question.ts:196`) | F028_AC2_earlyOpenIgnoredCancelAlwaysAccepted | fails ("expected true to be false") |
| No `mainFrame` identity check (`:92`) | F028_AC6_dialogChannelsAcceptOnlyTheLiveView | fails ("another frame of the view") |
| A bad choice cancels | F028_AC6_dialogChannelsAcceptOnlyTheLiveView | fails ("maybe: expected true to be false") |
| A second request replaces the first (`:148`) | F028_AC4_refusedUrlsAndSecondRequest, AC2 | both fail ("expected 'shown' to be 'rejected'") |
| View without `guardWebContents` (`dialog-view.ts:271`) | F028_AC6_viewDeniesNavigationAndWindowsAndCleansUp | fails |
| `destroy()` without `webContents.close()` (`dialog-view.ts:313`) | same | fails |
| Dialog page focuses "Open" first (e2e, rebuilt) | F028_AC1_themedDialogFocusOrderAndLongAddress | fails (Expected "cancel", Received "open") |
| Main's `before-input-event` block removed (e2e, rebuilt) | F028_AC5_pageInputBlockedDialogCentredClosesOnBookChange | **still passes**: the page's own layers (modalOpen + capture key drop) hide it. See non-blocking 2 |
| `event.sender` check removed (`:90`) | AC-6 | still passes, because the frame identity check also catches every case. Defence in depth, no finding |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `link-dialog.tsx`, `--scrim` token, Cancel focused first, Tab cycles, `overflow-wrap:anywhere`, 6-line scroll box | F028_AC1_themedDialogFocusOrderAndLongAddress (e2e, 3 themes, computed styles vs tokens), F028_AC1_themeFallsBackToLightWhenSettingsFail (unit) | Uses `--page-shadow` (spec's `--shadow` doesn't exist) and a new `--scrim` token: plan's Spec problems 6 |
| AC-2 | yes: `decide` in `link-question.ts`; focus return in `link-question-state.ts` | F028_AC2_eachAnswerClosesAndOnlyOpenOpens (e2e, 6 rounds), F028_AC2_earlyOpenIgnoredCancelAlwaysAccepted, F028_AC2_openExternalFailureLogsOnlyTheErrorName (unit) | Guard starts at `did-finish-load` (plan reading 8) |
| AC-3 | yes: main holds the address; the main preload has no answer function; the dialog preload exposes only `getLinkQuestion` / `answerLinkQuestion` | F028_AC3_pageScriptCannotAnswerOrChangeTheQuestion (e2e) | Also checks the view's webPreferences and the CSP without `wasm-unsafe-eval` |
| AC-4 | yes: `ask` uses F-025's `checkExternalUrl`; one question at a time, also while fading | F028_AC4_refusedUrlsAndSecondRequest (unit), F028_AC4_badUrlsThroughPreloadShowNoDialog (e2e), F028_AC4_otherSenderRejected (unit) | Logs scheme and reason only |
| AC-5 | yes: main `before-input-event`, view covers the window, `modalOpen` + capture key drop in the page; refit on 5 window events; cancel on a successful `book:read`, page reload or crash | F028_AC5_pageInputBlockedDialogCentredClosesOnBookChange (e2e) | Main's layer isn't isolated by a test (non-blocking 2) |
| AC-6 | yes: `isDialogSender` (sender, main frame, page URL, live view); bad choice ignored | F028_AC6_dialogChannelsAcceptOnlyTheLiveView, F028_AC6_viewFailureCancelsAndShowsToast, F028_AC6_viewDeniesNavigationAndWindowsAndCleansUp, F028_AC6_cleanupRemovesAllThreeHandlers (unit) | Not counted by check-ac (non-blocking 1) |

Security baseline for the new view: sandbox, context isolation, no node, webSecurity, default
session (deny-all permissions and the request block apply), `guardWebContents` both directly and
through `web-contents-created`, zoom locked, transparent background, removed and closed on every
end path (answer after fade, cancel, failure, window close). The main page's handlers are
unchanged ("main window only"); only `link-dialog:get` and `link-dialog:decide` accept the view.
No URL in any log line (D10). Reduced motion turns the fade off (global rule in `styles.css`).

### Findings
1. **check-ac doesn't see AC-6** (non-blocking)
   - Where: `scripts/check-ac.mjs:28` (regex `^- AC-(\d+):`) vs `docs/features/F-028-in-app-link-question.md` line "- AC-6 (unit, fake events):"
   - Problem: the script reads only `- AC-n:` lines, so an AC with a note in brackets is silently not
     checked ("all 5 ACs have a test" for a 6-AC spec). Here the tests exist; for a future spec the
     gap could hide a missing test.
   - Suggested fix: let the parser accept `- AC-n (...)` lines (backlog fast lane, with a unit test of the parser).
2. **Main's own key block (`before-input-event`) has no test that fails without it** (non-blocking)
   - Where: `src/main/ipc/link-ipc.ts:32-37`; `src/main/ipc/link-ipc.test.ts` has only the sender and cleanup rows
   - Problem: the spec makes main the enforcer of the modal state; with that block removed, the AC-5
     e2e still passes (the page's `modalOpen` and capture listener stop the keys). If the page layer
     ever breaks, nothing proves main still blocks keys.
   - Suggested fix: a unit row in `link-ipc.test.ts`: with a question pending, the registered
     `before-input-event` listener calls `preventDefault`; with none, it doesn't (test-only fast lane item).
3. **Gate 2 confirmations for the main session / learner** (non-blocking)
   - Where: plan "Spec problems" 1, 2, 6; `.claude/skills/ui-design/tokens.md:28`
   - Problem: three readings differ from the spec text and should be confirmed when the "Changes"
     are applied at merge: `decide` returns `boolean` (spec: `void`); a bad choice is ignored, not a
     cancel (spec "Data" says "anything else cancels"; AC-6 wins); the dialog uses `--page-shadow`
     and a new `--scrim` token, added by the builder to the ui-design skill's `tokens.md` (a skill
     file the learner owns; F-014 set the same precedent for search tokens).
   - Suggested fix: confirm them in the Gate 2 report; align the spec's "Data" lines at merge.

### Fixed since the previous round
- First round.
