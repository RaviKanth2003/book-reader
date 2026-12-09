# Fable decisions: F-032 tiled rendering, build (review round 1)

2026-11-29. Decided in the learner's place (learner, 2026-11-28: "if I need to review something, let
Fable handle it"; `docs/orchestration.md`). Branch `feature/F-032-tiled-rendering` at 71cc2ac.
Sources: the spec, `docs/plans/F-032-plan.md` ("Spike re-run", both "Build measurement" sections),
`docs/reviews/code-review-F-032.md` round 1, `e2e/detail-drawing.spec.ts`, `e2e/memory-budget.spec.ts`,
product spec §4 and §7. Docs only: no test was run and no code changed for these decisions.

**One decision changes a number the learner set today: AC-1's limit goes from 1100 MB to 1500 MB.**
The main session must tell the learner; the learner can overrule it at Gate 2.

No ROADMAP decision (D1-D20) changes, no new scope, no visible window.

## Summary

| # | Question | Decision |
|---|---|---|
| 1 | AC-1 fails at 1282 / 1299 MB (limit 1100) | **Limit changed to 1500 MB**; the growth per page turn becomes a known limit. First one 40-turn measurement must show the memory levels off |
| 2a | AC-4 threshold T: 1.0 in the spec, 12 in the test | **Spec amended to T = 12**, once the builder has recorded the measured differences in the plan and they fit the rule below |
| 2b | AC-5 tolerance: 1 CSS px in the spec; 1.5 px and `1 + 0.5 × k` in the test | **Spec amended to the test's numbers**; the measured differences go in the plan |
| 3 | Soft view for about 200 ms after a zoom settles; `backdrop.covers` always the whole box | **Backlog, both** |
| 4 | S3 canvas pool was not measured (extra; the review says its backlog line can't close) | **Closed as "won't do"** without a measurement |

## 1. AC-1: limit 1500 MB, the per-turn growth is a known limit

**What was measured** (built code, quiet laptop):

| Run | Highest sample | Wheel phase | GPU process at the highest sample |
|---|---|---|---|
| First build, run 1 / run 2 | 1422 / 1380 MB | 931-999 MB | 929 / 881 MB |
| After the AC-8 fix, run 1 / run 2 | 1282 / 1299 MB | 772-872 MB | 767 / 783 MB |
| Before F-032 | about 2500 MB | | |

Each page turn at 400% adds 40-50 MB to Chromium's GPU process for about 7 turns, then the GPU
process is flat. The growth is the same with the detail canvas never drawn and with the stale copy
off, and the page holds only the shown pages' canvases after each turn.

**Why not keep 1100 MB and send the builder after the growth (option a):**
- It is the growth the learner already accepted as a known limit. The spec's "Why" table shows the
  same shape at fit (`F024_AC3`: GPU about 330 MB, rising to a 630-715 MB level while paging).
  Spike S2 tried three levers against it today and none worked, and the learner then moved AC-3 out.
  A fourth try at 400% is likely to end the same way.
- The 1100 MB came from the prototype (1057-1072 MB). The prototype did not show this growth in its
  10 turns; the built app does, in all four runs.
- The learner's own words for this feature today were "Build it, adjust targets". Stable product
  first and lean both point the same way: 400% now uses about half the memory it did, text is sharp
  at 300-400%, and everything else passes.

**Why 1500 MB:** the four quiet runs of the built code reach 1282 to 1422 MB. The two pairs differ
by about 130 MB already in the wheel phase, before any turn, so that difference is the GPU process
starting at a different size per launch (281-571 MB, plan), not the AC-8 fix. A limit of 1400 MB
would fail a launch like the first pair by noise. 1500 MB is about 80 MB over the highest run. The
20 MB allowance of the measurement rule stays (one sample below 1520 MB in one run).

**What the limit still protects:** a canvas that stays alive after its page left (the old way cost
about 2.5 GB), and the pixel caps (backdrop at most 2 MP, one detail at most 16 MP), which the test
checks directly.

**Condition before the limit is applied (builder, one measurement, blocking):** a higher limit must
not hide real growth. The plan shows the GPU process flat after turn 7, but the Tab process still
adding 10-15 MB per turn over turns 7-10 (316 → 357 MB). Ten turns can't tell a level from a leak.
- Run the AC-1 scenario once more with **40 `PageDown` turns** instead of 10, twice, alone on a
  quiet laptop, `BOOK_READER_FULL=1`. Use a local, uncommitted change of the turn count; commit no
  test change for it.
- Record per run, in the plan under "Build measurement, 40 turns": the highest sample, and the
  median total, Tab and GPU for turns 11-20 and for turns 31-40.
- **Pass:** in both runs the median total for turns 31-40 is at most 50 MB above the median for
  turns 11-20, and the highest sample is below 1500 MB. (Medians of 10 samples, not the rule's 21:
  this is a one-off check, not an AC.)
- **Fail:** the memory keeps growing, so it is a leak in the app (most likely the Tab process), not
  the known limit. Then this decision does not apply: the limit stays 1100 MB, the builder finds
  and fixes the growth (a failing test first), and the result comes back here.

**Known limit (recorded, not hidden):** at 400% and dpr 1.5 the app uses about 1.3-1.4 GB after
several page turns, above criterion 2's 1 GB. Criterion 2 itself (fit spread, page 1200) and its
tests are not changed. AC-2 (200% with text layers) passes at 797-830 MB against 960 MB; its GPU
process still grows about 17 MB per turn with no level by turn 20, which belongs to the same known
limit and is reported at the v0.6 gate.

### Edits for decision 1 (after the 40-turn measurement passes)

Spec `docs/features/F-032-tiled-rendering.md` (**main session**):
- "Memory measurement rule", intro: `AC-1 1100 MB` → `AC-1 1500 MB`.
- "Limit" bullet: `**1100 MB** for AC-1 (the GPU process, 281-571 MB per launch, dominates at 400%)`
  → `**1500 MB** for AC-1 (the built app measured 1282-1422 MB in four quiet runs; the GPU process
  grows 40-50 MB per page turn for about 7 turns, then is flat: a known limit, Fable for the
  learner, 2026-11-29)`.
- "Allowance" bullet: `AC-1: 1120 MB` → `AC-1: 1520 MB`.
- AC-1: `(below 1100 MB; ...)` → `(below 1500 MB; ...)`.
- "Out", new bullet: `**400% above 1 GB (Fable for the learner, 2026-11-29): a known limit.** After
  about 7 page turns at 400% the working set is about 1.3-1.4 GB (before F-032: about 2.5 GB).
  Chromium's GPU process grows per turn and then stays level, also with the detail canvas off; it is
  the same growth as fast paging at fit. No lever is built.`
- "Decisions", after "Targets": `**AC-1 limit 1500 MB (Fable for the learner, 2026-11-29;
  docs/reviews/fable-decisions-F-032-build.md).** Changes the learner's 1100 MB of the same day.`
- Spike S1's text keeps its 1100 MB: it is the record of a finished spike.

Tests (**tester**), `e2e/memory-budget.spec.ts`:
- Rename `F032_AC1_zoom400ScrollAndTurnUnder1100 @slow` → `F032_AC1_zoom400ScrollAndTurnUnder1500 @slow`.
- Both `memoryRuleVerdict(..., 1100)` calls → `1500`; the message `the memory rule at 1100 MB` →
  `1500 MB`; the comment `working set over 1100 MB after the turns` → `1500 MB`.
- Nothing else in the test changes (20 samples, the per-process split, the pixel caps).
- This is a spec change, not a weakened test (hard rule 5): the spec's number changes first, by this
  decision, and the test follows it.

Then (**builder**): `memory-budget.spec.ts` and `highlight-memory.spec.ts`, `BOOK_READER_FULL=1
--repeat-each=2`, alone on a quiet laptop, no other test run at the same time; results in the plan.

Other docs (**main session**): the F-032 line in `ROADMAP.md` and the Build Board if they state
1100 MB; the v0.6 gate's "Known limits" gets the paragraph above; `docs/backlog.md` gets one line:
"400% memory after page turns (about 1.3-1.4 GB, GPU process grows per turn, then level): known
limit from F-032. Idea, not planned: find why the prototype stayed at 1057-1072 MB over the same 10
turns."

## 2a. AC-4 threshold: T = 12, after the numbers are in the plan

**Reason.** S1 measured T on a nearly blank page (same part 0.00-0.29, shifted part 5.6-9.6), so
1.0 was right for that page only. The test's fixtures are text-dense. The same text drawn at two
resolutions and scaled to one size differs along every letter edge, so a larger difference for the
same part is expected and is not a drawing error. The test's comment gives 5-7 for the same part
and 23-30 for a part shifted by 10% on `mixed-sizes.pdf`. T = 12 sits between them and the test
still proves that the shifted part fails. This follows plan risk R6 (T from the measured difference,
below the shift difference). What was wrong is that the number changed in a test comment only.

**The builder measures first** (the numbers are in a test comment, not in the docs, and
`rotated.pdf` has none): for `rotated.pdf` pages 2 and 4 and `mixed-sizes.pdf` pages 2 and 3, at
300%, the same-part difference and the shifted-by-10% difference, as the test computes them. They go
in the plan under "AC-4 threshold, measured on the test fixtures".

**Rule:** T = 12 is approved if every same-part value is at most 8 and every shifted value is at
least 18 (a margin of 1.5 × on each side). If not, T is not changed by anyone: the numbers come back
here (plan R6 already names the next step: compare at a smaller scale).

Edits once the rule holds:
- Spec (**main session**): AC-4's last clause `the plan sets the threshold from S1 and the test also
  proves ...` → `mean absolute difference at most T = 12 (0-255 RGB), measured on the test's
  fixtures (plan, "AC-4 threshold"); the test also proves ...`. "Decisions", "Targets": `T = 1.0` →
  `T = 12 on the text-dense test fixtures (S1's 1.0 was measured on a nearly blank page; Fable for
  the learner, 2026-11-29)`.
- Plan (**builder**, with the numbers): R5 and the 2026-11-29 decision note say `T = 1.0`; add
  "replaced by T = 12, see AC-4 threshold" to each. S1's result line stays as measured.
- Test (**tester**): no number changes. The comment above `const T = 12` points to the plan section
  instead of carrying the numbers.

## 2b. AC-5 tolerance: the spec takes the test's numbers

AC-5 asks one thing in two ways; they get different answers.

- **Overlay against its fit-spread position scaled: `1 + 0.5 × k` CSS px** (k = page width shown /
  page width at fit; about 3 px at 400%). The spec's 1 px could not hold. A position read at fit is
  only exact to about half a pixel, and multiplying it by k multiplies that error. The formula keeps
  the same strictness at fit (k = 1: 1.5 px) and lets only the measuring error grow.
- **Overlay against the text layer's span at the same zoom: 1.5 CSS px.** This is the check that
  proves criterion 8, because nothing is scaled. F-032 does not change overlay geometry, and the
  shipped tests for the same overlays already allow more: 2 px for search marks
  (`search.spec.ts:223`), 2-3 px for text ranges (`highlight-geometry.spec.ts`). So 1 px in F-032
  was stricter than what the features promise, and 1.5 px is still stricter than their own tests.
- **OCR highlight:** compared to its layer span plus the offset it has at fit, scaled, within
  `1 + 0.5 × k`. The OCR highlight's box differs from the span already at fit (F-020 selection
  geometry), so a direct 1 px compare never could pass. The test still fails if the offset grows
  with the zoom.
- **OCR layer span and area highlight against their fit positions scaled:** `1 + 0.5 × k`, same
  reason as the first point.

**The tester records first** (not in the docs today): the largest measured difference for each of
the five checks at 200% and 400%, in the plan under "AC-5 tolerances, measured". If any direct
difference (overlay against the span at the same zoom) is above 1.5 px, or grows from 200% to 400%
by more than 0.5 px, it comes back here; that would be drift, not rounding.

Edits:
- Spec (**main session**), AC-5: `stay within 1 CSS px of each other and of their fit-spread
  position scaled (criterion 8)` → `stay within 1.5 CSS px of each other at the same zoom, and
  within 1 + 0.5 × k CSS px of their fit-spread position scaled (k = shown page width / fit page
  width; a position read at fit carries up to half a pixel, which scales with k). The OCR
  highlight is compared to its layer span plus its fit-spread offset scaled (criterion 8)`.
  One line in "Decisions" naming this file.
- Test (**tester**): no number changes; only the plan section above.
- Backlog (**main session**): none. The 2-3 px in F-008/F-014's own tests is their recorded
  behaviour, not a new finding.

## 3. The two non-blocking findings: backlog

- **Soft view for about 200 ms after a zoom settles (finding 4): backlog.** The page is never blank
  and the text is readable; the fix is a second detail canvas per page during the redraw, which adds
  memory exactly where F-032 is over its first target. Backlog line (**main session**): "F-032:
  after a zoom settles the old sharp detail is hidden while the new one draws (about 200 ms of the
  softer backdrop). Fix: keep the old detail until the new one is drawn; measure the memory at 400%
  with it before keeping it."
- **`pageDrawing(n).backdrop.covers` always the whole box (finding 5): backlog, only if a later test
  needs it.** Test-mode hook only; the spec says "the whole box once drawn", and no test today reads
  a partly drawn backdrop.

## 4. S3 canvas pool: "won't do" (extra)

The spec keeps the pool only if it wins by 50 MB, and the pool is not in the code: it would have to
be rebuilt to be measured. Batch-3 measured it with no gain, and the builder showed that the growth
does not depend on which canvases exist. Rebuilding it to confirm that is not lean. **Main
session:** close the backlog line "(→ F-032, spike S3)" as "won't do (F-032: growth is in the GPU
process and independent of canvas elements; not re-measured)", and add to the spec's S3 bullet:
"not run; closed as won't do (Fable for the learner, 2026-11-29)".

## Order of work

1. Builder: the 40-turn measurement (decision 1) and the AC-4 numbers (2a). Tester: the AC-5
   numbers (2b). One e2e run at a time; memory runs alone on a quiet laptop.
2. If all three fit their rules: main session edits the spec; tester renames the AC-1 test and
   changes its limit; builder runs the two memory specs twice and records them.
3. Reviewer round 2 on findings 1-3. Finding 3 (AC-8 cancel) is already fixed and stays as it is.
4. If a rule fails, only that item comes back here; the others go on.

## For the learner (main session, a few lines)

- **Your 400% limit of 1100 MB was changed to 1500 MB.** The built app uses 1282-1422 MB there
  (before: about 2.5 GB). The rest is Chromium's graphics process growing for about 7 page turns and
  then staying level, the same thing you accepted as a known limit for fast paging. It is listed as
  a known limit; you can overrule this at Gate 2.
- 200% with text passes (797-830 MB against 960 MB).
- Two test numbers (T and the alignment tolerance) are now in the spec with their reasons, after
  the measured values are written down.

---

# Round 2 (2026-11-29, later): the two items that came back

Sources: the plan's sections "Build measurement, 40 turns" and "AC-5 tolerances, measured" (commits
e911be7, 20faf1f). Docs only again. Nothing here changes a number the learner set.

| # | Item | Decision |
|---|---|---|
| 5 | AC-5: text highlight against its span grows 0.46 → 1.08 px (my rule allowed +0.5) | **Not a fix. The spec takes the test's numbers as in 2b**, with one sentence more. My +0.5 px rule was the wrong test for drift |
| 6 | Tab process grows 3-4 MB per turn at 400% with no level by turn 40 | **Not yet a known limit and not yet a leak: one 150-turn measurement before merge decides it** |

## 5. AC-5: the difference is F-008's own geometry, scaled

**Reason.** The tester's numbers separate two things:
- The highlight against its own fit position scaled: 0.01 and 0.00 px. So the highlight does not move
  when the detail canvas is drawn or redrawn. That is what "drift" would look like, and there is none.
- The highlight box is 14 px tall at fit and the text layer's span about 14.3 px. Both scale with the
  page, so the 0.2 px between them becomes 0.46 px at 200% and 1.08 px at 400%. A difference that is a
  fixed share of the line height must grow with the zoom. My rule ("grows by at most 0.5 px") did not
  allow for that, so it failed on correct behaviour.

F-032 changes no overlay geometry, the difference is under 2% of the line height at every zoom, and
F-008's own tests allow 2-3 px for the same boxes. The 1.5 px direct tolerance holds at the highest
zoom (worst 1.08) and stays.

Edits:
- Spec (**main session**), AC-5: the wording from 2b, unchanged, plus this sentence at its end:
  `A highlight box and its span differ in height by about 0.2 px at fit (F-008 geometry); that
  difference scales with the zoom (1.08 px at 400%, measured) and is inside the 1.5 px.` One line in
  "Decisions" naming this file (2b and 5).
- Plan (**main session or tester**), end of "AC-5 tolerances, measured": `Fable, round 2: accepted;
  a fit-time difference scaled by k, not drift. AC-5 amended.`
- Test (**tester**): no change. No backlog line.

## 6. Tab process growth at 400%: measure 150 turns before merge

**Why this is not settled by the 40-turn pass.** The rule was on the total, and the total levelled
only because the GPU process fell by 50-65 MB while the Tab process rose by about 90 MB. The rule's
purpose was to make sure the higher limit hides no growth in the app's own process, and for the Tab
process that is still open:
- At fit the Tab process is steady over 300 spreads (467-502 MB, spike S2). At 400% it rises 3-4 MB
  per turn from turn 10 to turn 40 in both runs, with no level.
- If it goes on like that, 300 page turns at 400% add about 1 GB. That is the long session ending in a
  slow or crashed app that the user story is about, and unlike the GPU process it is the app's own
  memory. A known limit is for growth that stops. Stable product first.
- It may also be harmless: V8 frees memory late, and PDF.js keeps some data per visited page up to a
  point. 30 turns can't tell. So neither "known limit" nor a fix round yet; one cheap measurement.

**The measurement (builder, blocks the merge; about one run):**
- The AC-1 scenario with **150 `PageDown` turns**, once, alone on a quiet laptop,
  `BOOK_READER_FULL=1`, as a local uncommitted change of the turn count (as for the 40 turns).
- Record in the plan under "Build measurement, 150 turns": Tab, GPU and total at turns 10, 20, 40,
  60, 80, 100, 120, 150; the median Tab for turns 81-100 and for turns 131-150; the highest total
  sample; and at the same turns the page's JS heap in use (`performance.memory.usedJSHeapSize`, read
  through `window.evaluate`), which tells script objects from other memory.

**Rule:**
- **Levels off** (median Tab for turns 131-150 at most 30 MB above turns 81-100, and the highest
  total sample below 1500 MB): it is warm-up, not a leak. F-032 merges after review round 2. The
  known-limit text in the spec's "Out" bullet gets one sentence: `The Tab process also rises for
  about N turns at 400% and then stays level at about X MB (plan, "150 turns").` (**main session**)
- **Keeps growing** (more than 30 MB, about 0.6 MB per turn or more): a leak in F-032's code path,
  and the builder fixes it **before merge**, with a failing test first: a `@slow` test in
  `e2e/memory-budget.spec.ts` (**tester**), `F032_AC1_tabProcessLevelsOffOverTurns`, that turns 100
  times at 400% and expects the median Tab for turns 81-100 to be at most 30 MB above turns 41-60.
  The spec's AC-1 gets the matching clause (**main session**): `and the Tab process's working set
  levels off (median of turns 81-100 at most 30 MB above turns 41-60)`. That is inside F-032's scope
  (its memory budget), not new scope.
- **Where the builder looks first if it is a leak** (the JS heap tells which half):
  - JS heap grows: something keeps each visited page. Check the detail drawer and `PageCanvas` for
    render tasks, regions or closures kept per page number after `release`; the settled-view and
    stale-copy state; text-layer and overlay data kept for pages that left.
  - JS heap flat, Tab grows: memory outside script. Check that a leaving page's PDF.js data is let
    go as at fit (the `pdf/` wrapper's page cleanup on `releasePage`, also for the region render
    path), and that both canvases are 0 × 0 **before** they leave the DOM, on the turn path as well
    as on close.
  - Compare with one 150-turn run at 200% (dpr 1) only if the cause isn't found: it shows whether
    the growth depends on the detail's size.
- The result of a fix round (or a cause that turns out to be outside the app) comes back here.

**Not changed:** AC-1's 1500 MB, the AC-2 result, and decisions 2a, 3 and 4.

## Order of work, round 2

1. Main session: AC-5 spec edit (decision 5). Reviewer round 2 can start on findings 1-3 now.
2. Builder: the 150-turn run, when no other test runs. Then the rule above decides merge or fix.

## For the learner (main session)

- The highlight alignment numbers are settled: no drift, the small difference is the highlight
  box's own height from F-008.
- One more memory run (150 page turns at 400%) happens before merge. The app's own process was still
  growing slowly at turn 40; the run shows whether it stops (then merge) or is a leak (then it is
  fixed first).

---

# Round 3 (2026-11-29, later): the 150-turn result

Source: the plan's "Build measurement, 150 turns" (05faef2). Docs only.

**Plainly, for the main session:** this round moves **no limit**. AC-1 stays at 1500 MB on its own
scenario (10 wheel steps and 10 turns), which passes (1280 and 1363 MB). Nothing goes to the learner
as a decision yet; one outcome below (C) would, and it says so.

## 7. What the 150 turns showed, and what they could not

- The Tab process rose from 282 MB to about 490 MB over the first 58 turns and then stayed there
  (+2 MB over the last 50 turns). But `java precisely.pdf` has 119 pages: turn 58 is also the turn at
  which every page had been seen once. So the run fits two stories equally: "warms up for about 50
  turns, then level" or "about 1.8 MB for every page seen for the first time, until the book ends".
  My decision 6 chose a book too short to tell them apart. That was my mistake in the measurement.
- The second story matters more than any limit: on `javabook.pdf` (1313 pages) it would add over
  2 GB. F-032's user story is about exactly that book ("page quickly through a 1,300-page book ...
  a long session never ends in a slow or crashed app"), so growth per page seen at 200-400% is
  inside F-032, wherever its cause sits. This is not new scope.
- The 1572 MB total is not by itself a reason to change AC-1. The 150 turns were a one-off check for
  a leak, not the AC's scenario, and this launch's GPU process began about 90 MB higher than the
  others. What it does change is the wording of the known limit (outcome A).
- At fit there is evidence already: spike S2 found the Tab process steady (467-502 MB) over 300
  presses of `F024_AC3`. If that scenario pages forward through new pages, the growth is not there
  at fit, and it belongs to the above-fit path, which F-032 rewrote.

## 8. Next: one run on the long book (builder; the merge waits for it)

1. **Check the fit case from data that exists (no run).** Read the newest `F024_AC3` result file
   (it has the per-process split since AC-6). If it covers at least 100 different spreads of
   `javabook.pdf` going forward, write in the plan the median Tab for its spreads 90-110 and
   280-300. Only if the file can't answer (other book, pages seen again, no split), do run 3 below.
2. **400% on the long book (the deciding run).** The AC-1 scenario on `javabook.pdf` from page 2,
   dpr 1.5, 1600 × 900, **150 `PageDown` turns forward** (300 pages, none seen twice), once, alone on
   a quiet laptop, `BOOK_READER_FULL=1`, as a local uncommitted change. Start the app with
   `--enable-precise-memory-info` too, so the JS heap value is exact. Record Tab, GPU, total and JS
   heap at turns 10, 20, 40, 60, 80, 100, 120, 150; the median Tab for turns 81-100 and 131-150; the
   highest total.
3. **Only if step 1 can't answer:** the same 150 turns at fit spread on this branch. At or below fit
   F-032 changes nothing (AC-7), so this stands for `main`.

**No run on `main` at 400%.** `main` has no test for it, it uses about 2.5 GB there, and the answer
would not change what happens next: the outcomes below depend on the branch at 400% and on fit.

## 9. What each outcome means

- **A. Tab levels off on the long book** (median for turns 131-150 at most 30 MB above turns 81-100):
  it is warm-up, not growth per page. **F-032 merges** (review round 2 is APPROVED, 872b4c5). No
  limit changes. The known limit is corrected to what was measured, in three places (**main
  session**): the spec's "Out" bullet from decision 1, the backlog line, and the v0.6 gate text:
  `In a long session at 400% (dpr 1.5) the working set settles at about 1.5-1.6 GB (measured up to
  1572 MB over 150 turns; before F-032 about 2.5 GB). AC-1's 1500 MB applies to its own scenario of
  20 steps.` The learner is told this as a fact about the shipped app, not asked to decide; they can
  overrule at Gate 2.
- **B. Tab keeps growing at 400% and is flat at fit:** a leak per page seen in the above-fit path.
  **The builder fixes it before merge**, failing test first (**tester**):
  `F032_AC1_tabProcessLevelsOffOverTurns @slow` in `e2e/memory-budget.spec.ts`, on `javabook.pdf`,
  100 turns forward at 400%, median Tab for turns 81-100 at most 30 MB above turns 41-60. AC-1 gets
  the clause from decision 6 with `javabook.pdf` named (**main session**). Where to look, in this
  order, now that it is per page and not per turn:
  - what is kept per page number and never dropped: maps or refs in the detail drawer, `PageCanvas`,
    the settled-view and stale-copy state, the page-kind and size caches;
  - PDF.js data of pages that left: the `pdf/` wrapper's page cleanup on `releasePage`, for the
    region render as well as the backdrop render (a page rendered twice may be cleaned once);
  - text layers and overlay data of pages that left at zoom.
  The exact JS heap from step 2 picks the half: heap grows with Tab means kept objects; heap flat
  means memory outside script (PDF.js worker transfers, canvas stores).
  After the fix the 150-turn run on `javabook.pdf` is repeated once and must meet A.
- **C. Tab grows at 400% and at fit:** an older cache, not F-032's code. **This is the one case for
  the learner**: fixing it is work outside F-032's diff and touches F-002/F-024. Until they decide,
  F-032 waits. My recommendation to put to them: merge F-032 as it is (it halves memory at 400% and
  adds no growth of its own) and take the cache as the next item of v0.6 "Memory", with the same
  failing test.

In every outcome AC-1's limit stays 1500 MB. If a later quiet run of the AC-1 test itself fails at
1500 MB, that goes to the learner; I won't set a third number.

## For the learner (main session, now)

- Nothing to decide. One more run (150 page turns at 400% through the 1,313-page book) shows whether
  the app's own memory grows with every new page. If it doesn't, F-032 merges; if it does, it is
  fixed first.
