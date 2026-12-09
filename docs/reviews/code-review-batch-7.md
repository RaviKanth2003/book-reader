# Code review: batch-7 (backlog fast lane, Team B)

## Round 2 — 2026-11-27
Verdict: CHANGES REQUESTED (1 blocking, 3 non-blocking)

No commit since round 1: HEAD is still the round-1 review commit 770d535, the working tree is
clean, and `git diff 770d535` is empty. So no round-1 finding was addressed.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (run by the batch; not re-run) |
| unit | pass (134 files, 1074 tests) |
| check-pins | pass |
| e2e (13 specs) | 89 passed, 3 failed. `settings.spec.ts` F022_AC4 and F022_AC5: the same pre-existing F-027 drift as round 1 (fixed on main in 6021042). `zoom-input.spec.ts` F006_AC5_wheelAccumulation: timing-only, see finding 4; re-run alone it passed (1 passed, 10.3 s). |

### Item coverage
Unchanged from round 1: G1 to G9 and G11 done; G10 (ADV-20) still only partly tested.

### Findings
1. **ADV-20: two of the three fixes have tests that cannot fail** (blocking, still open from round 1)
   - Where: `e2e/recent.spec.ts` ADV20_recentProgressTrackIsVisibleAndBarsShareTheCardBottom (`track` and `fill` checks); `src/renderer/src/features/library/library-card.tsx:209-212`
   - Problem: the track check (`not 'rgba(0, 0, 0, 0)'`) passes with the old `bg-accent-soft` too and runs only in the default theme; the fill check uses books at 100% and 50%, so `min-w-1` is never exercised. Removing either fix leaves the test green, so these are behaviour fixes without a test that failed first.
   - Suggested fix: as in round 1: check the track against the card background in Light and Sepia with a minimum contrast, and use a Recent book at a very low percentage (page 1 of a long book) so only the minimum gives the ~4 px fill. Show both fail on the old classes.

2. **ADV-12 start test doesn't check the saved page** (non-blocking, still open)
   - Where: `e2e/recent.spec.ts` ADV12_startFocusesFirstRecentCardAndEnterOpensIt
   - Problem and fix: as in round 1 (use a multi-page book with a saved page, assert that page after Enter).

3. **OCR engine gate wiring is untested** (non-blocking, still open)
   - Where: `src/renderer/src/features/ocr/index.ts:124-133, 164`
   - Problem and fix: as in round 1 (backlog a test through the feature entry; give the `engine.test.ts` names an id).

4. **Tesseract's "Detected N diacritics" fails page-error checks when OCR runs during a slow test** (non-blocking, note)
   - Where: `e2e/zoom-input.spec.ts:214` via `e2e/helpers/book-spread.ts:153`
   - Problem: on a slow run, background OCR reached a page of the Atomic Habits fixture and the engine wrote "Detected 22 diacritics" as a renderer console error, which `expectNoPageErrors` counts. Nothing in this batch changes when OCR starts (the engine gate only delays a start), and the test passed when re-run alone, so it is timing-only, not a batch bug.
   - Suggested fix: backlog it: either keep OCR off in specs that are not about OCR, or treat this engine log line as non-error. Don't weaken the check.

### Fixed since the previous round
- 1 ADV-20 tests that cannot fail: still open (no change)
- 2 ADV-12 saved page: still open (non-blocking)
- 3 OCR gate wiring: still open (non-blocking)
- 4 settings e2e failures: still pre-existing; resolved by the merge from main

## Round 1 — 2026-11-27
Verdict: CHANGES REQUESTED (1 blocking, 3 non-blocking)

Reviewed `git diff main...HEAD` (11 commits, a71fee6..5fbd0be). The backlog items are the
requirements; there is no spec or plan.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (run by the batch after the last change; not re-run) |
| unit | pass (134 files, 1074 tests) |
| e2e (batch specs) | 90 passed, 2 failed: `settings.spec.ts` F022_AC4 and F022_AC5. Not caused by this batch: both expect a Recent card's text to contain the file stem, but F-027 shows the PDF title ("Java Precisely", Hebrew title). main already fixed both lines in 6021042 ("F-027 drift"); the branch base (55f5ded) predates it. They pass once main is merged in. |
| check-pins | pass |

### Item coverage
| Group | Done | Test(s) | Notes |
|---|---|---|---|
| G1 ADV-04 Undo after Remove folder | yes | `library.spec.ts` ADV04_* (3), `library-security.spec.ts` ADV04_restoreFolderTakesOnlyAFolderMainRemoved, `library.test.ts` ADV04_* (4), `folder-messages.test.ts` | New channel `library:restore-folder` only puts back a folder main removed this session, once, by folder key; refusals log no path; preload adds one named function. The "hung 30 s" click is covered by a regression e2e. |
| G2 ADV-12 Enter opens first Recent card (start and Ctrl+L) | yes | `recent.spec.ts` ADV12_startFocuses..., `library-open.spec.ts` ADV12_ctrlLFocuses... | See non-blocking 2. The F011 keys test now focuses the heading first (Space would open the focused card); same condition as before, not a weakened assertion. |
| G3 ADV-21 search count gap and width | yes | none (small) | 4 px `gap-1` + `ml-1` = 8 px; `min-w-[4.5rem]`, right-aligned, tabular figures. |
| G4 ADV-19 themed scrollbars everywhere | yes | `zoom.spec.ts` ADV19_everyScrollingAreaHasTheThemedScrollbar | Rule moved from `[data-testid='book-view']` to `*`; no other scrollbar rule overrides it. |
| G5 "section 9.5" link | not a bug | none needed | Backlog records 0 link annotations on all 119 pages. |
| G6 OCR engine test and double worker | yes | `engine.test.ts` (2), `ocr-queue.test.ts` engine gate | See non-blocking 3. |
| G7 key-block unit test | yes | `link-ipc.test.ts` F028_keysBlockedOnlyWhileQuestionPending | Fails without the `before-input-event` block. |
| G8 advisor kit link question | yes | none (tooling) | Uses the F-028 view helpers; `advisor.md` updated. |
| G9 titles.json one log line, comment tab | yes | none (small) | `save-failed` now logged only by saved-file.ts:84; tab fixed. |
| G10 ADV-20 Recent progress track and card bottom | partly tested | `recent.spec.ts` ADV20_recentProgressTrack... | Blocking 1. |
| G11 docs | yes | n/a | F-018 AC-2 and F-010 AC-4 match D20; spike report matches the F-019 plan sections. |

### Findings
1. **ADV-20: two of the three fixes have tests that cannot fail** (blocking)
   - Where: `e2e/recent.spec.ts` ADV20_recentProgressTrackIsVisibleAndBarsShareTheCardBottom (the `track` and `fill` checks); `src/renderer/src/features/library/library-card.tsx:209-212`
   - Problem: the item is "visible track in Light and Sepia" plus "minimum fill ~4 px" plus "bar pinned to the card bottom". Only the bottom part fails on the old code. The track check is `not 'rgba(0, 0, 0, 0)'`, which the old `bg-accent-soft` (#ece6ff on #f7f5ff in Light) already passes, and it runs only in the default theme. The fill check uses books at 100% and 50%, so `min-w-1` is never exercised. Removing either fix leaves the test green.
   - Suggested fix: in the same test (or a sibling), switch to Light and Sepia and assert the track colour differs clearly from the card's background (for example a minimum luminance difference or contrast ratio), and use a Recent book at page 1 of many (e.g. a 119-page book, under 1%) so the fill width is at least about 4 px only because of the minimum. Show these fail on the old classes.

2. **ADV-12 start test doesn't check the saved page** (non-blocking)
   - Where: `e2e/recent.spec.ts` ADV12_startFocusesFirstRecentCardAndEnterOpensIt
   - Problem: the item says "the book opens at its saved page"; the test uses `one-page.pdf` with no saved page and checks only the file name.
   - Suggested fix: use a multi-page book with a saved page in its state and assert that page is shown after Enter.

3. **OCR engine gate wiring is untested** (non-blocking)
   - Where: `src/renderer/src/features/ocr/index.ts:124-133, 164`
   - Problem: the unit test proves `createEngineGate` works, but nothing fails if `engineGate.track(stopped)` or `engineGate.start(...)` is removed from `index.ts`, which is where the race lived. The two new `engine.test.ts` names also carry no id.
   - Suggested fix: backlog a small test that drives Off then Automatically through the feature entry (or moves the wiring into a testable function); name the engine tests `F019_...`.

4. **Settings e2e failures are pre-existing** (non-blocking, note)
   - Where: `e2e/settings.spec.ts:274, 316`
   - Problem: see Checks; fixed on main in 6021042.
   - Suggested fix: none in this batch; re-run `settings.spec.ts` after the merge from main.
