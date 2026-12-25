# Code review: backlog batch-19 (Team C fast lane)

## Round 1 — 2026-12-25
Verdict: APPROVED (0 blocking, 3 non-blocking)

Diff reviewed: `git diff main..HEAD`. The requirements are the backlog items; there is no spec or plan.

### Checks
Taken from the pipeline's run after the last change (not re-run by the reviewer).

| Check | Result |
|---|---|
| build / typecheck / lint | pass |
| unit | pass (185 files, 1368 tests) |
| e2e (12 listed specs) | pass (99 of 99, 5.0 min) |
| check-pins | pass |

### Items
The failing-test commits were read (each records its failure message), not replayed.

| Group | Done | Evidence |
|---|---|---|
| evening-pick-after-sleep | yes | Failing test first (2ebdc9b). A pick is cleared when the time since the last check reaches the evening's end; staying inside one evening keeps it. Five cases, through `startThemeSync` |
| link-question-evening-theme | yes | Failing tests first (d710921). Both callers (page link, Contents entry) send the shown theme; main accepts only a valid theme name, otherwise uses the saved one |
| scrubber-preview-and-loading | yes | Failing e2e first (161bfd2). Separate pointer and keyboard previews; blur, `Escape`, `Enter`, a dialog and the end of a drag clear both. The loading test has a control (the bar returns) |
| meaning-index-offsets | yes | Failing test first (d770c7f). Offsets must rise and stay inside the texts block; the shipped index still opens |
| search-rate-window | yes | Failing test first (4376131). The window counts from the call; a failed open still starts none |
| link-peek-test-and-cleanup | yes | The test expects `watch` to be called by `arm`, so it fails without that call. `maxPixels` is gone; its assertions moved to `peekPixels` |
| backup-test-title-race | yes | The old wait counted the file's top-level keys, not titles. It now waits for all three titles; the backup comparison is unchanged |
| meaning-popup-to-spec | yes | Icons and small caps added; the label rule and the four drift points recorded in F-036 and checked against the code. The `<svg>` ban in the test became an exact list of the two app icons, so it is not weaker |

### Findings
1. **Two older specs now say the opposite of the code** (non-blocking; for the product-owner, who updates older specs after a merge)
   - Where: `docs/features/F-028-*.md` line 84-85 ("main reads the theme from F-023's settings once ... The renderer never sends it") and its `link:open-external(url)` line; `docs/features/F-043-*.md` lines 72-73 ("keeps the pick (known gap, backlog)"), its `checkClock(minutesOfDay)` signature and Decisions 7.
   - Problem: the renderer now sends the shown theme, and the sleep gap is closed. The code is reasonable: the evening pick lives only in the page's memory, so main can't work it out alone, and the value is checked against the theme names.
   - Suggested fix: update both specs at the merge.
2. **A pick can be dropped early on the night the clocks go back** (non-blocking)
   - Where: `src/renderer/src/stores/settings-store.ts`, `sleptPastEnd` in `checkClock`.
   - Problem: elapsed real time is compared with a wall-clock distance. Evening 20:00-07:00, last check 21:00, the PC sleeps, the clocks go back one hour, wake at 06:30: 10.5 h passed, the distance is 10 h, so the pick is cleared though the evening has not ended. It needs a sleep on that one night, and only the evening theme returns.
   - Suggested fix: compare with the date and time of the next evening end, built from local date parts.
3. **`endDrag` repeats `clearPreview`** (non-blocking, cleanup)
   - Where: `src/renderer/src/features/navigation/scrubber.tsx`, `endDrag` and `clearPreview`.
   - Problem: the same two setter calls appear twice. The comment's reason (first-render copy) doesn't prevent sharing, because `clearPreview` also uses only setters.
   - Suggested fix: define `clearPreview` first and call it from `endDrag`.
