# Code review: F-016 Highlight colors and notes

## Round 2 — 2026-11-22
Verdict: APPROVED (0 blocking, 1 non-blocking)

Reviewed the round-1 fix commits: the tester's `535169e` (adds one e2e test, changes nothing
else) and the builder's `eb4ec45`. The builder's commit changes no test file (only
`highlights.ts`, `highlights-ipc.ts`, `preload/index.ts`, `note-draft.ts`, `note-editor.tsx`,
`shared/ipc.ts`). Broken-code spot-check skipped (ordinary tier).

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (run by the workflow after the last change; not re-run here) |
| unit | 871/871 pass |
| e2e (11 specs) | 89/89 pass; `highlight-notes.spec.ts --repeat-each=3` 18/18, incl. `F016_AC3_noteTypedJustBeforeNormalCloseIsSaved` |
| check-ac F-016 / check-pins | all 7 ACs covered / ok |

### AC coverage
Unchanged from round 1, plus `F016_AC3_noteTypedJustBeforeNormalCloseIsSaved` for the spec's
"closing the app with the note editor open: the draft is saved by the close" edge case.

### Findings
1. **No unit test for `updateSync` / `flushSync`** (non-blocking)
   - Where: `src/main/highlights/highlights.ts:323-333`, `note-draft.ts:101-113`
   - Problem: the new path is covered only by the e2e test. Its checks are the same
     `applyUpdate` that `update`'s unit tests cover, so the risk is low, but the "never throws,
     a refusal is a value" contract and the re-queue are untested.
   - Suggested fix: backlog: one unit test for a refused `updateSync` (read-only or unknown id
     returns `{ ok: false }`, file unchanged), and one for `flushSync` skipping an unchanged text.

### Fixed since the previous round
- **1. Note draft typed < 1 s before closing the app is lost** (blocking): **fixed.** The
  editor adds a `beforeunload` listener (removed on unmount) that calls `draft.flushSync()`:
  it clears the timer and, if the text changed, sends it through the new sync channel
  `highlights:update-sync` (preload `updateHighlightSync`, `ipcRenderer.sendSync`, not
  `ipcRenderer` itself). Main checks `fromPage`, sets `returnValue` on every path, and runs the
  same checks as `update` (shared `applyUpdate`: size cap, `checkChanges`, read-only,
  changed book, unknown id). The memory change and the save start before the sync call
  returns, and the save joins `saves`, so `will-quit`'s `flushAll` waits for it. The update is
  then queued once more behind the book's chain, so an older async update still waiting can't
  overwrite the newest note; IPC order keeps the older invoke ahead of the sync call. Neither
  `beforeunload` handler in the app cancels the unload. The tester's test types a note, checks
  nothing is saved yet, closes normally (Playwright `app.close()`), relaunches and finds it.
- 2. Noted rows cut the snippet to 1 line (non-blocking, learner decision at the click-through): still open, as expected.
- 3. Comments and IPC contract text out of date (non-blocking): still open, backlog.
- 4. Create-mode swatches don't announce the current color (non-blocking): still open, backlog.

## Round 1 — 2026-11-22
Verdict: CHANGES REQUESTED (1 blocking, 3 non-blocking)

Reviewed `git diff main...HEAD` (the branch's own changes; `main..HEAD` also shows F-014 work that
landed on `main` after the branch started). The builder's commits (`5b850b8`, `68e8e63`) change no
test file. The tester's edits to existing tests (`highlights-panel.spec.ts`, `saved-files.spec.ts`,
`saved-ipc.test.ts`, `apply-theme.test.ts`, `delete-highlight.test.ts`) only add the new
`highlightColor` / `color` / `note` / `updateHighlight` fields: nothing is weakened.

### Checks
| Check | Result |
|---|---|
| typecheck / lint / unit / e2e (feature specs + touched specs) / check-pins / check-ac | pass (run by the workflow after the last change; not re-run here). `test-results/.last-run.json`: passed, 0 failed |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F016_AC1_checkNewHighlightColor`, `_digitAndNKeyDecisions`, `_actionPassesColorAndRemembers`, `_setHighlightColorSaves`, `_highlightColorFieldDefaultAndInvalid`, `_swatchHAndDigitPickColorAndSurviveRestart` | Swatches in the pill, `1`-`5`, `H` uses `highlightColor`, remembered only after a picked color's adds resolve |
| AC-2 | yes | `F016_AC2_updateKeepsOtherKeysAndNullDropsNote`, `_updateChangesStoreOnlyAfterResolve`, `_updateForClosedBookDoesNotChangeTheNewBook`, `_panelRowCarriesColorAndNote`, `_recolorKeepsEverythingElse` | Recolor goes through `update`, not `rememberColor`, so `highlightColor` stays |
| AC-3 | yes | `F016_AC3_draftDebounceCloseEmptyUnchangedNewestWins`, `_noteTypeSaveCloseBadgePanel`, `_deleteUndoKeysAndLimit` | Editor's `onKeyDown` stops propagation (Ctrl/Alt/Meta excepted) |
| AC-4 | yes | `F016_AC4_checkHighlightKeepsAnyColorAndNote`, `_displayColorAndNote`, `_oldAndOddValuesDrawnAndKept` | |
| AC-5 | yes | `F016_AC5_checkChangesTable`, `_withinSizeCapTable`, `_restoreOverSizeCapRefused`, `_updateAndAddRefusals`, `_updateAndRestoreRefusedOnChangedAndReadOnly`, `_saveFailureRollsBackUpdate`, `_draftKeepsTextWhenSaveRejects`, `_failedNoteSaveKeepsDraft` | `add` on a changed book keeps F-007's behaviour (plan spec problem 3) |
| AC-6 | yes | `F016_AC6_everyColorVisibleInEveryTheme` | The tokens.md hex values pass in all three themes unchanged |
| AC-7 | yes | `F016_AC7_noteAndColorSurviveKill`, `_thousandNotedUpdateTimeAndLogClean` | |

### Findings
1. **A note draft typed less than 1 s before closing the app is lost** (blocking)
   - Where: `src/renderer/src/features/highlights/note-editor.tsx:58-71` (the only flush is the
     unmount cleanup) and `note-draft.ts:89-96` (the save waits for the 1 s timer); compare
     `src/renderer/src/features/reopen/index.ts:25` and `src/main/index.ts:317-342`.
   - Problem: the spec's edge case says "Closing the app with the note editor open: the draft is
     saved by the close" (only a *kill* may lose a draft). Closing the window does not unmount
     React, and nothing listens to `beforeunload` for the editor, so a draft whose debounce timer
     is still pending is never sent; main's `will-quit` `flushAll()` only waits for saves that
     already reached it. Typing a word and pressing the window's close button (or Alt+F4) within
     1 s loses it, against product principle 3 ("a note, once written, is as safe as a
     highlight"). The plan missed this case too (it lists only unmount, page and book change).
   - Suggested fix: on `beforeunload`, flush the open draft so the change reaches main before
     the window goes. An async `invoke` from `beforeunload` may not arrive in time (F-026 risk
     R1, which is why `patchSavedSync` exists), so it needs a synchronous path for this one
     final save, the same way F-026 does it (e.g. a sync variant of `highlights:update` that
     queues the change in main, which `flushAll` then waits for), with the same checks as
     `update`.
   - Failing test first: **yes** (a data-loss branch): an e2e test that opens the editor, types
     a note, closes the app well under 1 s later (normal close, not a kill), relaunches and
     expects the note in the file.

2. **Noted panel rows cut the snippet to 1 line; the plan's 112 px rows were not built**
   (non-blocking, a decision for the learner)
   - Where: `src/renderer/src/features/highlights-panel/panel-rows.tsx:61`
     (`line-clamp-1` when `row.note !== null`); `lib/panel-window.ts` `ROW_HEIGHT_PX` unchanged at 76.
   - Problem: the plan (spec problem 2) raised every row to 112 px so a row keeps F-010's
     2-line snippet (F-010 AC-1: "text longer than 2 lines ends in …") plus the note's 2 lines.
     The builder kept 76 px and shortens the snippet of noted rows instead. It is noted in
     `docs/click-through.md`, not reported as a plan deviation.
   - Suggested fix: the learner picks one at the click-through: keep 76 px with a 1-line snippet
     on noted rows, or 112 px rows as planned.

3. **Comments and IPC contract text out of date** (non-blocking)
   - Where: `src/main/highlights/highlight-rules.ts:22-24` and `:168-171` (the `\r\n` / `\n` in
     the comments became real line breaks: "after `<newline>` becomes `<newline>`");
     `src/main/ipc/highlights-ipc.ts:8-13` (the "Registers the five handlers" JSDoc now sits
     above `reply()`, not `registerHighlightsIpc`); `src/shared/ipc.ts` channel comments for
     `highlights:add` / `remove` / `restore` / `update` still say they answer `Highlight`, while
     they now answer a `HighlightReply` (a change beyond the plan, harmless: the preload turns it
     back into the same rejection).
   - Suggested fix: write `\r\n` literally in the two comments, move the JSDoc back onto
     `registerHighlightsIpc`, and say "→ HighlightReply<…>" in the four channel comments.

4. **Create-mode swatches don't expose the current color to a screen reader** (non-blocking)
   - Where: `src/renderer/src/features/highlights/color-swatches.tsx:33`
   - Problem: the Check icon is `aria-hidden` and `aria-pressed` is set only in recolor mode, so
     in the "Highlight" pill the current color is visible but not announced.
   - Suggested fix: add "(current)" to the current swatch's label or tooltip; backlog.
