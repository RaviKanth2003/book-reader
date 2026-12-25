# Code review: F-041 Fullscreen reading

## Round 2 — 2026-12-25
Verdict: APPROVED (0 blocking, 2 non-blocking)

### Checks
All reported to me after the last change; I re-ran none.

| Check | Result |
|---|---|
| build / typecheck / lint / check-pins | pass |
| unit | pass, 1435/1435 |
| e2e, 9 specs | pass, 114/114; `F041_AC3_clickThenKeyHoldsNothing` 3/3 with `--repeat-each=3` |
| regression suite | pass, 73/73 in 6.3 min (over its 5-minute goal) |
| check-ac F-041 | pass, 8 ACs |
| Builder's commits change no test file | yes (858daa1 changes only `use-controls.ts`) |

### AC coverage
As in round 1, with AC-3 now implemented as written (`clickThenKeyHoldsNothing_bothDirections`) and the AC-5 test corrected.

### Findings
1. **The click-through does not cover a maximized window** (non-blocking, still open from round 1)
   - Where: `docs/click-through.md:142`. Add "also from a maximized window: it is maximized again".
2. **The regression suite takes 6.3 minutes, over its 5-minute goal** (non-blocking)
   - It may have shared the PC with another run; the cause was not checked.

### Fixed since the previous round
- Finding 1 (a clicked control held by the next key): fixed. While reading, a mouse click on a control gives the focus to the page;
  the click that starts reading does the same. Checked by reading: a click made by a key (`detail` 0) keeps its focus, a text box keeps it,
  go-to and the search box are outside the overlaid controls so their `Escape` still works, and a normal window is unchanged.
  The new test presses the keys with no `blur`, in both directions, after the fullscreen button and after a page arrow.
- Finding 2 (`F041_AC5` always failed): fixed. The wrong `Ctrl+L` press is gone and the toolbar assertions remain.
- Finding 3 (`F041_AC4_escapeOrder` lost its selection once): test not changed; it passed in the reported run.

No other broken versions were tried: the fix touches no saved data or security code, and its normal use is tested.

## Round 1 — 2026-12-25
Verdict: CHANGES REQUESTED (2 blocking, 2 non-blocking)

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint / check-pins | pass (reported) |
| unit | pass, 1435/1435 (reported) |
| regression suite | pass, 73/73 (reported, after the build) |
| check-ac F-041 | pass, 8 ACs (reported) |
| e2e `fullscreen.spec.ts` | **fail**: reported 11 passed, 1 failed. Rerun by me: `F041_AC5` failed in 4 of 4 runs (finding 2); `F041_AC4_escapeOrder` failed once, then passed 3 of 3 (non-blocking 3) |
| Builder's commits change no test file | yes (2f039f8, 502a471) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `handlerCallsWindowOnlyOutsideQuiet`, `keyButtonEscapeToggle` | real Windows only by click-through |
| AC-2 | yes, except finding 1 | `controlsShownTable`, `controlsStepBackPagesStay` | |
| AC-3 | not after a mouse click (finding 1) | `keyboardAndOpenThings_bothDirections`, `jumpShowsTheRowAlone`, `meaningAndNoteEditorHoldTheControls` | the test blurs before each key, which hides finding 1 |
| AC-4 | yes | `escapeOrder`, `escapeFromThePageLeavesGoToOpen` | every Escape handler in the renderer was checked: each prevents the default |
| AC-5 | yes | `otherScreensKeepToolbar` | the test is broken (finding 2); it passes in a copy without its two wrong lines |
| AC-6 | yes | `refusesBadFlagAndSender`, `windowStaysTheAppsOwn` | |
| AC-7 | yes | `nothingSavedWhileFullscreen`, `leaveEventReachesPage`, `quitInFullscreenKeepsNormalBounds`, `stateSavedOnEnteringAndQuietWindowNeverAsked` | |
| AC-8 | yes | `fitAndLook` | |

### Findings
1. **After a click on a control, the next key keeps that control over the page for good** (blocking, failing test first)
   - Where: `src/renderer/src/features/fullscreen/use-controls.ts`, `readFocus` and its `keyup` listener.
   - Problem: a clicked button keeps the focus. The next key press makes Chromium match `:focus-visible` on it,
     and the `keyup` listener then counts it as keyboard focus. Seen in a probe on `outline.pdf`, pointer in the middle:
     click `Fullscreen (F11)`, controls hide; `ArrowRight`, and 3 s later `toolbar` is `true`, and still after `PageDown`.
     The same with a click on "Next spread" and then `ArrowRight`: `arrowEnd` stays `true`. Only a click on the page ends it.
     So entering with the button and turning pages with the keys leaves the toolbar over the top of the page.
     The spec says a control clicked with the mouse is not held by its focus, and that page keys leave every control hidden (AC-3).
   - Suggested fix: while reading, a mouse click on an overlaid control should not leave the focus there (give it to the page, as after
     a close, also when the click is what starts reading), keeping `Tab` focus as it is. Then no invisible control has a focus ring either,
     and `Space` turns the page instead of pressing the hidden button. Keep the normal window unchanged.
   - Test: enter by clicking the button, pointer to the middle, wait until hidden, press `ArrowRight` and `PageDown` with no `blur`;
     the page turns and all controls are hidden after the wait. The same after a click on a page arrow.
2. **`F041_AC5_otherScreensKeepToolbar` always fails** (blocking, fix in the test file)
   - Where: `e2e/fullscreen.spec.ts:618-620`, added in 16cb7d1.
   - Problem: it presses `Ctrl+L` with no book open and waits for the library to close. With no book the library is the screen
     and `Ctrl+L` does nothing (`app-events.ts`, F-011), so `shown` stays `true`. The app is right.
   - Suggested fix: remove the `Ctrl+L` press and the wait for `false`, and correct the comment. In a copy without those two lines the test passes.
3. **`F041_AC4_escapeOrder` can lose its text selection** (non-blocking, test file)
   - Where: `e2e/fullscreen.spec.ts:547`. Failed once in 4 runs (selection `null` after the drag), while a build ran beside it. Likely timing.
4. **The click-through does not cover a maximized window** (non-blocking)
   - Where: `docs/click-through.md`, F-041 line. The return to maximized is proven only with a fake window whose state changes before its
     event fires; the real order on Windows was not checked. Add "also from a maximized window: it is maximized again".

No other broken versions were tried: saved bounds, the sender check and the flag check are covered by tests that fail on them.
