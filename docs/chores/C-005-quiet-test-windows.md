# Chore C-005: Quiet test windows

Status: done 2026-11-21 (built and checked; full e2e 116/116; main-session review)

## Why
The learner reported (2026-11-21): while e2e tests run, every test launches the app window, it
takes focus and covers what they are working on, so the laptop is unusable during runs (two teams
make it worse). Playwright's Electron launch has no headless mode, so the app itself must keep its
window out of the way in test mode.

## Do
1. In e2e test mode only (`BOOK_READER_E2E=1`), the main window:
   - never takes focus: shown with `showInactive()` instead of `show()` (also wherever the app
     restores or focuses its window, e.g. the single-instance second launch);
   - can't be seen: opacity 0 (`setOpacity(0)`) and not in the taskbar (`setSkipTaskbar(true)`);
   - lets clicks through to the windows under it (`setIgnoreMouseEvents(true)`). Playwright's
     input goes through the DevTools protocol, not the OS, so tests still drive the page.
   - keeps rendering normally while unseen: `backgroundThrottling: false` and, if Chromium's
     Windows occlusion tracking would treat the transparent window as hidden, turn that off in
     test mode only (`app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')`).
     Verify with the screenshot and timing specs (book-spread, page-canvas, smooth-paging,
     render-ui), not by assumption.
2. `BOOK_READER_E2E_SHOW=1` (with test mode) turns all of this off, for watching a run. Document it
   in `CLAUDE.md` "Commands"/Tests.
3. Normal runs (`npm start`, `npm run launch`, the shortcut, `npm run dev`) are unchanged: same
   window, same focus, same taskbar entry.

## Rules
- Test-mode code stays behind the existing test-mode check in main; the CSP and security baseline
  don't change. No new dependencies.
- Never weaken a test. If a test depends on real OS focus or a visible window (e.g. it reads
  `isVisible()`, `isFocused()`, or a screenshot of the OS window rather than the page), report it
  instead of changing it; `isVisible()` stays true with opacity 0.
- If a window-state test (F-023: bounds, maximized, minimized) breaks because of the change, find
  a way that keeps the window's real bounds and state; don't move the window off-screen.

## Check
- A small e2e test (`e2e/quiet-window.spec.ts`): in test mode the window is not focused after
  launch, has opacity 0, skips the taskbar; with `BOOK_READER_E2E_SHOW=1` it has opacity 1.
- The FULL e2e suite passes (`npm run test:e2e`), plus build, typecheck, lint, `npm test`,
  check-pins. Report the run time compared with before if you notice a change.
