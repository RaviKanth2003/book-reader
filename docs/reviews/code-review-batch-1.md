# Code review: backlog batch-1 (Team B fast lane)

## Round 1 — 2026-11-22
Verdict: APPROVED (0 blocking, 1 non-blocking)

Scope: `git diff main..HEAD` (f156215, 5d7a338). No spec or plan: the two backlog items are the
requirements.

### Checks
Run by the verify step after the last change; not re-run here (no doubt to confirm).

| Check | Result |
|---|---|
| build | pass (only lucide-react "use client" warnings) |
| typecheck / lint | pass / pass |
| unit | pass, 110 files, 844 tests |
| e2e `window-state.spec.ts` | pass, 3 of 3 |
| check-pins | pass |

### Item coverage
| Item | Done | Test(s) | Notes |
|---|---|---|---|
| window-state-minimized-close | yes, `window-state.ts:105-117` | `window-state.test.ts` `F023_AC1_maximizedThenMinimizedThenClosedStaysMaximized`, `..._createdMaximizedThenMinimizedThenClosedStaysMaximized`, `..._normalThenMinimizedThenClosedStaysNormal` | `trackWindowState` keeps the last `isMaximized()` seen while not minimized and saves that. The first two tests fail on main's code (old `saveNow` saved `win.isMaximized()`, which the tests set to false before close), so the fix has a test that fails first. The third guards against always keeping "maximized" after an unmaximize. Real `BrowserWindow` has `isMinimized()`, so the wider `TrackedWindow` type costs nothing (typecheck passes). Start order is fine: tracking begins at creation and `maximize()` at ready-to-show fires `maximize`, which updates the remembered value. |
| styles-comment | yes, `styles.css:167-168` | none needed (comment only) | The `animate-fade-in` comment now sits right above `--animate-fade-in`; the F-010 comment stays above the panel tokens. No rule changed. |

### Findings
1. **Backlog "done" marks are placed differently** (non-blocking)
   - Where: `docs/backlog.md:31`, `:56`
   - Problem: one item has `(done in batch-1)` before the date, the other after `(unassigned)`;
     older items put `(done in F-0XX)` right after the date. Both still read as done, so triage
     skips them, but the list is less even.
   - Suggested fix: put the mark right after the date, as older items do, next time the file is
     touched.

No hard rule touched (main-process logic only, no IPC, network, preload or PDF.js change). No
test weakened or deleted.
