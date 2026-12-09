# Code review: chore e2e-refine (faster, steadier e2e suite)

## Round 1 — 2026-11-27
Verdict: CHANGES REQUESTED (2 blocking, 4 non-blocking)

Branch `chore/e2e-refine`, 4 commits on main (5ba45fe, 6b25ca3, 8fbf54d, a86ed0c). Goal from the
learner: faster and steadier, never weaker; low-value tests may go
(`docs/reports/e2e-pruning-2026-11-27.md`).

### Checks
| Check | Result |
|---|---|
| typecheck | pass |
| lint | fail (1): `.claude/hooks/no-git-stash.mjs:9` no-useless-assignment. This was there before the branch and main has fixed it (9a7d6dd), so merging main clears it |
| unit (`npm test -- --reporter=dot`) | pass, 1082 tests in 135 files |
| e2e, own specs only (full suite paused) | `F010_AC4_loadingShimmerAfter300ms` + `F013_AC3_shimmerAfter300msAndNoBook` with `--repeat-each=3`: 6/6 pass. `open-drop.spec.ts` + `open-ui.spec.ts` (drop probe, 2 workers): 12/12 pass |
| `playwright test --list` | 332 tests; 21 in `[serial]`, none listed twice |
| check-pins | pass |
| check-ac, every spec in docs/features | pass for F-000 to F-029, except F-020, which fails on AC-5 as expected (not built yet) |

### What was checked (brief points 1 to 5)
1. **Kept tests, no assertion loosened.** The shimmer tests are at least as strict as before.
   F010_AC4 measured from a 4 ms page-side poll before and passed at ≥ 270 ms. It now reads the
   app's own store-transition clock and must pass ≥ 295 ms, with 3 rows on the first frame.
   F013_AC3 used a test-process clock and passed at ≥ 290 ms, with one "0 rows" sample. It now
   watches continuously from the app's request time (MutationObserver plus a 4 ms interval) and must
   pass ≥ 295 ms and < 1500 ms, with 6 rows on the first frame. Both measurements are tied to the
   start of the run: `since > installedAt` fails if the load clock was set before the recorder (for
   example, an outline requested when the book opens instead of when the panel opens). The AC text
   ("while it loads for longer than 300 ms, N shimmer rows are shown") is still proven. The drop
   probe, the wait before reload and `holdOcr` in zoom-input remove nothing that is asserted. No
   threshold, count or "nothing happens" wait was changed in the other kept tests.
2. **Removed tests.** I checked every coverage claim in the report against the files. 9 of the 10
   removals hold, and so does the F-005 merge (the `expectBlocked` of the merged test is gone, but
   the no-network checks have their own tests). The exception is finding 1. The F-008 RTL removals
   are covered: `F008_AC1_rtlBook` compares the drawn box with the text boxes in RTL, and
   `F008_AC3_acrossPagesTwoHighlights_rtl` stays.
3. **Test-mode code.** `loadingSince` exists only on `window.__bookReaderTest`. That hook is
   installed only when the preload exposed `bookReaderE2E` (BOOK_READER_E2E=1, see
   `main.tsx:74`). The new imports in `main.tsx` (`contentsStore`, `highlightsLoadingSince`) are
   used only inside that block. Both clocks were already there for the app's own shimmer. The
   `src/shared/e2e.ts` change is a type only. The shipped app behaves the same.
4. **workers:2.** Each launch has its own user-data folder, so the single-instance lock and the
   saved files are separate. Only `open-with.spec.ts` uses the registry, and it is @serial. I found
   no test that writes to a fixed shared path. `BOOK_READER_E2E_WORKERS=1` gives one worker overall.
   Six timing or memory tests are missing from @serial (finding 2).
5. **Save-wait polls.** Each poll waits for the exact value the old 1 s wait was meant to cover:
   `lastBook` path and page, `expectSavedPage` for the exact page, the changed-file case including
   `fileSize`. Waits that prove nothing happens are unchanged. One test lost the second save it
   used to wait for (finding 3).

### AC coverage (ACs touched by the pruning)
| AC | Implemented | Test(s) after the branch | Notes |
|---|---|---|---|
| F-008 AC-1 (both directions per test table) | yes | `_ltr`, `F008_AC1_rtlBook` (box check in RTL) | ok |
| F-008 AC-3 (both directions) | yes | `twoLinesTwoRects_ltr`, `acrossPagesTwoHighlights_ltr/_rtl` | ok |
| F-009 AC-1 ("in both reading directions" in the AC text) | yes | `_ltr`, `highlightButtonAddsAndSurvivesRestart`, `doublePressOfHAddsOnce` (all LTR) | RTL no longer proven (finding 1) |
| F-025 AC-2 (both directions, fit spread and 200%) | yes | `ltr_fitSpread`, `rtl_200pct` | each direction and each zoom runs once; the report says so and the learner allowed pruning |
| F-010 AC-4 / F-013 AC-3 shimmer | yes | rewritten, stricter | see point 1 |

### Findings
1. **F-009 AC-1's "in both reading directions" has no proof left** (blocking)
   - Where: `e2e/area-highlighter.spec.ts:66-68` (the loop is now `['ltr']`)
   - Problem: AC-1's own text ends with "in both reading directions". `F009_AC1_dragThenHKeyAddsAreaHighlight_rtl`
     was the only test that compared the drawn area box with the dragged box (within 1 px) in RTL.
     Every F-009 test left runs in LTR. `F016_AC1` adds an area in RTL but checks only its colour
     and `kind`, not the box. The report's rule says "the only e2e proof of an AC" is kept, and
     `check-ac` can't see this gap because the AC id is still in a test name.
   - Suggested fix: put `rtl` back in the F009_AC1 loop. That costs one launch. A cheaper option:
     in `F016_AC1_swatchHAndDigitPickColorAndSurviveRestart`, which already drags the AC-1 box in
     both directions, check the drawn box against `ac1Box` within 1 px, and update the report's
     table.

2. **Six timing or memory tests run in the parallel project** (blocking)
   - Where:
     - `e2e/packaged.spec.ts:29`: the describe isn't @serial. `F018_AC3_packagedStartUnder3s` is a
       3 s budget, and the commit message for 8fbf54d says packaged is tagged.
     - `e2e/highlight-notes.spec.ts:323` `F016_AC7_noteAndColorSurviveKill`: the kill comes 1300 ms
       after the last key, and the draft saves 1 s after it (`:350`). That leaves 300 ms for the
       IPC and the file write.
     - `e2e/highlight-kill.spec.ts:31` `F008_AC6_survivesKill1sAfter`: kills 1 s after the click.
       This is the same kind of test as `F007_AC2_addUnder500msSurvivesKill`, which is @serial.
     - `e2e/ocr.spec.ts:368` `F019_AC4_scannedTurnsPrerenderedAndWorkerEnds_bothDirections`:
       `pressToPrerendered` asserts "rendered before the press", and the test then checks that the
       worker is still alive at 25 s and gone by about 32 s. This is the same pattern as F024_AC7,
       which is @serial.
     - `e2e/zoom-input.spec.ts:295` `F006_AC7_goToKeysAndFocusedArrows`: holds Enter for 1 s and
       allows at most 6 spreads (`:340-352`). This is the same kind of check as F004_AC4, which is
       @serial.
     - `e2e/library-covers.spec.ts:236` `F011_AC2_workingSetBelow1GBWhileAllCoversAreMade @slow`:
       a working-set memory test, while every other memory test is @serial.
   - Problem: with two workers these tests share the machine with another app, which is the load
     the chore set out to keep away from them. The comment in `playwright.config.ts:15-18` and the
     brief say every test that measures time or memory is @serial.
   - Suggested fix: add `SERIAL` to each of these (the describe in `packaged.spec.ts`), and fix the
     8fbf54d message, or the report, if packaged stays out on purpose.

3. **F012_AC4 can read session.json between its two saves** (non-blocking, flake risk)
   - Where: `e2e/book-state.spec.ts:325-331` and `:347`
   - Problem: `turnAndSettle(..., { userDataDir, bookPath })` now waits only for the book's own file
     to show page 12. F-026 writes `session.json` → `lastBook` with its own 300 ms timer. So
     `sessionBefore` can be read before that write, and then `expect(readSession).toEqual(sessionBefore)`
     fails when nothing is wrong. The old fixed 1 s wait covered both saves. The reopen kill tests
     already poll both.
   - Suggested fix: in this test, also poll `readLastBook` for `{ path: buddha, page: 12 }` before
     the snapshots.

4. **A @serial test still has one parallel test running next to it** (non-blocking, needs a decision)
   - Where: `playwright.config.ts:18, 26-28`
   - Problem: the two projects share the worker pool. A timing test never meets another timing
     test, but it always runs next to one `parallel` app. That is more load than the old single
     worker. The budgets in F010_AC6 (< 1.5 s), F007_AC2 (< 500 ms), F002_AC5, F024_AC4 and F016_AC7
     have not been measured like this.
   - Suggested fix: watch the serial tests in the first full run after the merge. If any is shaky,
     run the two projects one after the other: two `playwright test --project=...` calls in
     `test:e2e`. Don't use `dependencies` for this: a failure in `parallel` would skip every serial
     test. A small extra: `Number(process.env.BOOK_READER_E2E_WORKERS ?? 2)` turns an empty or
     wrong value into 0 or NaN. Fall back to 2 when the result isn't a positive integer.

5. **Merging main will hit a test conflict, and the branch has no full run** (non-blocking,
   merge note)
   - Where: `e2e/recent.spec.ts` imports (both sides edit the `SAVED_FOR_SURE_MS` line); main's new
     `ADV20_recentProgressTrackIsVisibleAndBarsShareTheCardBottom` calls `turnAndSettle(window, 2)`
   - Problem: git-keeper stops on test conflicts. After the conflict is resolved, the 2-argument
     call won't typecheck against the branch's 4-argument helper. Also, `launch.ts` (wait before
     reload) and `drop.ts` (probe) change how every spec starts, and I found no full run of this
     branch.
   - Suggested fix: merge main into the branch first, take `userDataDir` from that test's
     `scope.launch()` and change the call to `turnAndSettle(window, 2, userDataDir, book(JAVA))`, and run
     the full suite once at 2 workers. The merge rule asks for that run anyway, because main brought
     app code (batch-9).

6. **Small cleanups in the shimmer helper** (non-blocking)
   - Where: `e2e/helpers/shimmer.ts:22-40`, `e2e/highlights-panel.spec.ts:629`
   - Problem: the MutationObserver is never disconnected (harmless, since it runs once per test),
     and `expect(seen.shownAt).not.toBeNull()` repeats the poll just above it.
   - Suggested fix: disconnect the observer once it has recorded, and drop the repeated check.
     Backlog.

### Fixed since the previous round
- First round.

## Round 2

Verdict: APPROVED

Round-1 blockers, checked against `git diff 310f741 f62240e`:
1. F009_AC1 loops over `ltr` and `rtl` again (area-highlighter.spec.ts:66). Fixed.
2. The six timing tests carry `SERIAL` (packaged F018_AC3, F016_AC7 x2, F008_AC6, F019_AC4 x2, F006_AC7, F011_AC2). Fixed.
3. F012_AC4 polls `readLastBook` for page 12 before the snapshot (book-state.spec.ts:329). Fixed.
4. recent.spec.ts keeps `writeBookState`, drops `SAVED_FOR_SURE_MS`, and ADV20 calls `turnAndSettle(window, 2, userDataDir, book(JAVA))`. Both sides' intent is kept.
5. The shimmer helper disconnects its observer and timer once recorded; the duplicate expect is gone. Fixed.

Coverage: `check-ac` passes for F-001, F-005, F-009, F-012 and F-022. The removed tests (testHook_present, bookView_showsPage1, pageCanvas_renders, F022 toolbar at 640, F005_AC1 split) are covered by other tests; no AC is left without a test.

Test-only code: `loadingSince` is wired in main.tsx inside the `window.bookReaderE2E !== undefined` guard (BOOK_READER_E2E=1 only). playwright.config.ts and `src/shared/e2e.ts` do not affect normal runs. `highlightsLoadingSince` and `contentsStore.since` already existed.

Blocking: none.
Non-blocking: none worth listing.
