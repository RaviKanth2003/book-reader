# Code review: F-038 Page scrubber

## Round 3 — 2026-12-23
Verdict: CHANGES REQUESTED (1 blocking, 0 new non-blocking). Code at 262fdfc. The round 2 blocker
is fixed. One more test gap, which rounds 1 and 2 missed; no defect in the product code.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint / unit / check-ac / check-pins | pass (reported: 182 files, 1,352 unit tests; 7 of 7 ACs); not re-run |
| e2e scrubber, contents-panel, page-offset, navigation, back-after-jump, ocr | pass 62/62 (reported); not re-run |
| Builder commits (ad614d2, d96f043) | no test file changed; no builder commit since round 1 |
| Tester commit 262fdfc | adds checks; the AC-3 current page moves from 4 to 5, not weaker |
| Broken code (temp copy outside the repo, since removed) | lowest page for knob, fill and `aria-valuenow`: AC3 and AC5 tab fail; knob and fill only: AC3 fails ("position of page 5"); hide delay 6,000 ms: AC3 **passes** (finding 1) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | unit, `F038_AC1_indicatorPerSpread` | ok |
| AC-2 | yes | `F038_AC2_smallWindowNeverCutsPagePart` | ok |
| AC-3 | yes | unit, `marksShownMirroredAndRemoved`, `noBarWithoutUse` | the 1,500 ms hide delay has no real upper bound (finding 1) |
| AC-4 | yes | unit, drag, escape, click | ok |
| AC-5 | yes | unit, tab, rtl, otherKeys | ok |
| AC-6 | yes | three e2e | ok |
| AC-7 | yes | palette unit, `drawnBarUsesTokens`, `reducedMotionAndManyPages` | ok |

### Findings
1. **"Hidden 1,500 ms later" passes with a much longer delay** (blocking; tests only; AC-3)
   - Where: `e2e/scrubber.spec.ts`, `F038_AC3_marksShownMirroredAndRemoved`, the last block
     ("Leaving the row"): a 700 ms pause, then a poll with an 8,000 ms timeout.
   - Proof: with `HIDE_AFTER_MS = 6000` in `scrubber.tsx` the test passes.
   - Problem: only the lower bound (1,450 ms) is checked; any delay up to about 8.7 s would merge.
   - Suggested fix (tester): time the hide inside the page (from the row's pointer leave to
     `scrubber().visible` false, as the 200 ms show check does) and add an upper bound that leaves
     room for one throttled timer in a quiet window (about 3,000 ms). It passes on the current
     code, so no builder change and no failing test first.

### Fixed since the previous round
- 1 (position mark and `aria-valuenow` may use the wrong page): fixed
  (`expectHigherPageOfSpread`: page 5 in [4, 5], in both directions and on the focused bar).
- Round 1 non-blocking items: unchanged, for the backlog.

## Round 2 — 2026-12-23
Verdict: CHANGES REQUESTED (1 blocking, 0 new non-blocking). Code at 6488996. The three round 1
blockers are fixed. One further test gap, which round 1 missed; no defect in the product code.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint / unit / check-ac / check-pins | pass (reported at 6488996: 182 files, 1,352 unit tests; 7 of 7 ACs); not re-run |
| e2e scrubber, contents-panel, page-offset, navigation, back-after-jump, ocr | pass 62/62 (reported); not re-run |
| Builder commits (ad614d2, d96f043) | no test file changed (d96f043 is the spec status only) |
| Tester commit 6488996 | adds checks only; none weakened |
| Broken code (temp copy outside the repo, since removed) | escape not consumed: `F038_AC4_escapeCancelsDrag` fails ("reaches no other handler"); `spread.pages[0]`: the chapters unit test fails; fill not mirrored: AC3 fails ("fill starts at the right end"); 1,000 ms fade: AC3 fails ("fully opaque within 200 ms") |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | unit, `F038_AC1_indicatorPerSpread` | lowest-page rule now pinned |
| AC-2 | yes | `F038_AC2_smallWindowNeverCutsPagePart` | ok |
| AC-3 | yes | unit, `marksShownMirroredAndRemoved`, `noBarWithoutUse` | drawing now checked; position is checked only where currentPage is the lowest page (finding 1) |
| AC-4 | yes | unit, drag, escape, click | Escape check can now fail |
| AC-5 | yes | unit, tab, rtl, otherKeys | `aria-valuenow`: same gap (finding 1) |
| AC-6 | yes | three e2e | ok |
| AC-7 | yes | palette unit, `drawnBarUsesTokens`, `reducedMotionAndManyPages` | ok |

### Findings
1. **Position mark and `aria-valuenow` may use the wrong page** (blocking; tests only; AC-3, AC-5,
   Chapters rule "the position mark and `aria-valuenow` do use `currentPage`")
   - Where: `e2e/scrubber.spec.ts`, `F038_AC3_marksShownMirroredAndRemoved` (`setCurrentPage(4)` in
     [4, 5]) and `F038_AC5_tabSliderAndPreview` (page 2 in [2, 3]).
   - Proof: with `scrubber.tsx` using `Math.min(...shownPages)` instead of `currentPage` for the knob,
     the fill and `aria-valuenow`, `F038_AC3_marks...`, `F038_AC5_tabSliderAndPreview`,
     `F038_AC5_rtlArrowKeys` and `F038_AC7_drawnBarUsesTokens` all passed.
   - Problem: every check has `currentPage` equal to the spread's lowest page, so the knob could sit
     on the other page of the spread (after go-to or a highlight jump to it) and still merge.
   - Suggested fix (tester): make `currentPage` the higher page of a shown spread (page 5 in
     [4, 5]) and assert the hook position, the drawn knob and fill, and `aria-valuenow=5`. The test
     passes on the current code, so no builder change and no failing test first.

### Fixed since the previous round
- 1 (no test looks at the drawn bar): fixed (`drawnBar` helper, `expectDrawnBar` in ltr and rtl,
  fade length, `F038_AC7_drawnBarUsesTokens` in 3 themes and the Japanese look).
- 2 (AC-4 Escape check could not fail): fixed (focus kept in the panel, keydowns counted).
- 3 (lowest page of the spread not tested): fixed (spreads 3–4 in both orders, 7–8).
- Round 1 non-blocking items: unchanged, for the backlog.

## Round 1 — 2026-12-23
Verdict: CHANGES REQUESTED (3 blocking, 3 non-blocking). Code at f149a9c. All three blockers are
tests that pass with the behaviour wrong; I found no defect in the product code.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint / unit / check-ac / check-pins | pass (reported at f149a9c: 1,352 unit tests; 7 of 7 ACs); not re-run |
| e2e scrubber, contents-panel, page-offset, navigation, back-after-jump, ocr | pass 61/61 (reported); not re-run |
| Builder commits (ad614d2, d96f043) | no test file changed |
| Tester fix f149a9c | row count 4 to 3 in AC-3 (the pair is one row); not weaker |
| Key tests against broken code (temp copy, since removed) | jump on every pointer move: AC4 drag fails; arrows not mirrored: AC5 unit and `rtlArrowKeys` fail |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | unit, `F038_AC1_indicatorPerSpread` | the lowest-page rule is not pinned (finding 3) |
| AC-2 | yes | `F038_AC2_smallWindowNeverCutsPagePart` | ok |
| AC-3 | yes | unit, `marksShownMirroredAndRemoved`, `noBarWithoutUse` | the drawing is never checked (finding 1) |
| AC-4 | yes | unit, drag, escape, click | "Escape is consumed" is vacuous (finding 2) |
| AC-5 | yes | unit, tab, rtl, otherKeys | ok |
| AC-6 | yes | three e2e | ok |
| AC-7 | yes | palette unit, `reducedMotionAndManyPages` | token use by the bar is never checked (finding 1) |

### Findings
1. **No test looks at the drawn bar** (blocking; tests only; AC-3, AC-7)
   - Where: `e2e/scrubber.spec.ts` AC-3 (from line 298) and AC-7 (line 751). `expectMarkPlaces` and
     `markPages` read `scrubber()`, which returns computed numbers, not what is on screen. The
     palette test reads `styles.css` only.
   - Proof: with the track, fill, every mark and the knob removed from `scrubber.tsx` and the fade
     set to 1,000 ms, every AC-3 and AC-7 test passed (13 of 14; the one failure, AC6 highlights,
     also loads fine unmutated: see non-blocking).
   - Problem: invisible ticks (wrong token), a fill that does not mirror in a right-to-left book,
     dots at the wrong place or a bar that takes a second to appear would all merge.
   - Suggested fix (tester): on `outline.pdf` with highlights, check the drawn elements in ltr and
     rtl: boxes of ticks, dots and knob at (p - 0.5) / pageCount (within 1 px); the fill starting at
     the reading-start end and ending at the knob; computed colours equal to the tokens AC-7 names
     (track, fill, knob and ring, tick, dot and ring, label text and background), in at least one
     theme and look; and the bar's opacity reaching 1 within 200 ms of the pointer entering the row.
     Give the builder a test contract (test ids) if the elements can't be found otherwise.
2. **AC-4 "that Escape is consumed" cannot fail** (blocking; tests only)
   - Where: `F038_AC4_escapeCancelsDrag`, `e2e/scrubber.spec.ts` line 434.
   - Proof: with `preventDefault` and `stopImmediatePropagation` removed from the drag's Escape
     listener (`scrubber.tsx` line 85), the test passes.
   - Problem: the Contents panel closes on Escape only with the focus inside it, and the test calls
     `blur` first, so the panel stays whether or not the key is consumed.
   - Suggested fix: keep the focus in the Contents panel (a press on the bar takes no focus), or
     count the Escape keydowns that reach `window`, as AC-5 does.
3. **"The lowest page of the spread decides the chapter" is not tested** (blocking; tests only;
   Chapters rule, Decision 11)
   - Where: `lib/scrubber.test.ts`, the `spread(5, 4)` case in `F038_AC1_chaptersAndProgressText`.
   - Proof: replacing `Math.min(...spread.pages)` with `spread.pages[0]` leaves the unit test green;
     pages 4 and 5 are both in Part One, and no spread in the tests crosses a chapter start.
   - Suggested fix: add spreads that cross a start, listed in both orders: (3, 4) must read
     `Preface · ends here`, (4, 3) the same; (7, 8) must give Part One.

### Non-blocking
- `scrubber.tsx` line 217 (`onPointerLeave`): hover and keyboard share one preview, so a pointer
  brushing over and off the focused bar drops the keyboard preview, though focus has not moved.
- "Never shown while a book loads" (AC-3) rests on `Navigation` returning null; no test.
- `F038_AC6_highlightsLoadFails` failed once in 6 repeats at the second `hoverBar` in my modified
  copy and passed 12 of 12 on the unchanged component: possibly flaky; watch it.

### Note for the merge
`main` is one commit ahead (df125d8, F-045 acceptance), so `git diff main..HEAD` shows F-045 doc
lines as removed. The branch did not touch them (`git diff main...HEAD` is clean of them).

## After round 3 (main session, 2026-12-23)

Round 3 blocker fixed: `F038_AC3_marksShownMirroredAndRemoved` times the hide inside the page (`watchHideDelay`) and
asserts 1,450 to 3,000 ms. With `HIDE_AFTER_MS = 6000` it fails (6,021 ms); on the real code it passes 3 of 3. No product
code changed. The two fix rounds are used up, so the main session decides (docs/orchestration.md): **APPROVED**.
