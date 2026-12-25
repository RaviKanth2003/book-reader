# Process review: shipping features faster without weaker checks (2026-12-25)

Asked by the learner: "have opus take a look at our agent architecture and what can it recommend
where we can push this features faster but also with verification?"

Read-only review. Nothing was run, and no process file was changed.

**Sources:** agent start and end times from the transcripts of nine features (F-033, F-035 to F-038, F-040,
F-043, F-045, F-050), git history, the code reviews, the specs and ROADMAP, the two saved full e2e logs
of 23 December, and the reports of 27 November. Minutes are wall-clock.
"Measured" means read from a log. "Estimate" means I worked it out, and the sum is shown.

## Short answer

1. **Wrong or weak tests cost more time than wrong code.** In the last two features, all 9 review
   blockers were tests that could not catch a broken version. None was a fault in the app.
2. **Much of the loop is re-running tests that could not have changed.** A one-number test fix in F-038
   cost 18 minutes.
3. **The remaining nine features fit in 6 steps instead of 8**, by running pairs that share no app files.
4. **Most of the calendar time is waiting between sessions**, not agent work.
5. **Checking is strong inside one feature and thinner around it:** the packaged app and the
   reader-style check have no recent run on record.

## 1. Where the time goes

### Per feature (minutes, measured)

| Feature | Plan + spike | Tests | Build | Test-fix loop during build | Full e2e on branch | Review rounds and fixes | Pipeline total |
|---|---|---|---|---|---|---|---|
| F-033 | 4 | 11 | 12 | 11 | 15 | 2 | 54 (two sessions) |
| F-035 | 2 | 13 | 13 | 18 | 13 | 12 | 70 |
| F-036 | 5 | 19 | 29 | 0 | 21 | outside the run | 73 |
| F-040 | 2 | 15 | 14 | 12 | 37 | 1 | 81 |
| F-043 | 2 | 17 | 11 | 0 | none | 7 | 37 |
| F-037 | 2 | 16 | 12 | 10 | 5 (own specs only) | 1 | 46 |
| F-050 | 4 | 21 | 14 | 0 | none | 12 | 52 |
| F-045 | 3 | 10 | 10 | 0 | none | **20** | 43 |
| F-038 | 4 | 15 | 11 | **18** | none | **47** | 94, plus an 8 min stop |

- The middle value is 54 minutes. Planning is never the problem. Tests and build take about 25 to 30
  minutes together and are fairly steady. **The two loops are what vary:** 1 to 65 minutes.
- Moving the full e2e out of the pipeline (learner, 2026-12-21) worked: it had cost 13 to 37 minutes per feature.
- E2e commands took about 45% of F-045's pipeline and about two thirds of F-038's build and review run.
  This is an upper figure, because some of those commands also build the app.

### Around the pipeline (measured)

| Step | Time |
|---|---|
| F-045: approved to merged | 6 min, of which 3.7 min was 45 related e2e tests |
| F-045: merged to accepted by the product owner | 3.5 min |
| F-038: stop for a spec question, until the build started | 8 min (the decision took 1.5; F-045's merge used most of the rest) |
| F-038: round 3 verdict to approved, main-session fix included | 4 min |
| Full e2e per merge wave | 23.8 min with one worker |

The main session is not a bottleneck while a session is live.

### Calendar time (measured)

- F-045 became `ready` on 20 December at 19:54 and merged on 23 December at 21:52: about 74 hours for
  43 minutes of pipeline.
- F-038 was approved on 23 December at 23:12. The full run was stopped 20 minutes later for the night, and
  the feature merged on 25 December.
- Building happened in evening sessions. Between them, nothing runs.

## 2. What the review rounds catch

Blocking findings since 7 December (nine features):

| Kind | Count | Where |
|---|---|---|
| Fault in the app, or spec not met | 4 | F-035 (two quick searches open two tabs), F-036 (popup not announced), F-043 (wrong input component), F-050 (a network share path could be contacted) |
| Test wrong or flaky | 3 | F-036, F-050 (two) |
| Test too weak: it passes with the feature broken | 9 | F-045 (4), F-038 (5) |

F-033, F-037 and F-040 had no blockers.

- **All 9 weak-test findings came after the learner added the broken-code check on 21 December.** The
  check works. They are real gaps, for example a bar with no marks drawn at all passed its tests. But
  none was a fault a reader would see today. Their value is protection against later changes.
- **They arrive one round at a time.** F-045's round 2 and F-038's rounds 2 and 3 each say the earlier
  round missed the gap. Nothing new was broken: the reviewer sampled different rules each time.
- **Same pattern:** almost all are a number, a limit, a side or a place in the spec that no test pins
  down (200 ms leave delay, pixel cap, 1,500 ms hide delay, which page of a pair).
- **What catches them earlier:** one pass right after the build that breaks each such rule once. It can't
  happen before the build, because there is no code to break.
- **Wrong tests found by the builder** (F-033, F-035, F-037, F-038, F-040) were mostly tiny. F-038's was
  "4" to "3", and the builder had already proved the fix in a copy. The tester then re-ran all six
  specs (12.2 min) and the verifier did it again (5.9 min).

## 3. What limits parallel work

- **Shared files.** `src/shared/ipc.ts`, the preload, `book-state.ts`, `toolbar.tsx` and
  `navigation.tsx` tie F-039, F-041, F-042 and F-044 into one line. That is real and should stay.
- **The test hook.** Every feature adds lines to `features/open-book/test-hook.ts`, `main.tsx` and usually
  `src/shared/e2e.ts`. When F-037 and F-050 ran side by side, both had added lines at the same places in the first
  two files, and the merge (`6f4aab6`) had to combine them. The specs' file lists mostly leave this out.
- **The laptop.** One full e2e at a time, for memory reasons. Two pipelines running their own specs side
  by side worked on 20, 21 and 23 December, with an occasional timing failure.
- **Rules.** The ROADMAP starts F-047, F-048 and F-049 only after v0.10. Their files don't require that. F-047 needs
  only F-037, which is merged; F-048 needs F-038, which is merged; F-049 needs F-039.

### Proposed build schedule

| Step | Team A | Team B | Why they fit |
|---|---|---|---|
| 1 | F-039 Bookmarks | F-047 Highlight keys | F-039: saved book data, toolbar, indicator row, scrubber. F-047: `highlight-order`, `highlight-keys`, highlights code. No shared app file named |
| 2 | F-041 Fullscreen | F-048 Panel by chapter and colour | F-041: window, toolbar, `app.tsx`, navigation. F-048: `highlights-panel/`, `highlight-order`, `panel-window`; it only calls the scrubber's chapter rule |
| 3 | F-042 Facing pages | F-049 Search result list | F-042: book data, toolbar, `spreads.ts`, `book-view.tsx`. F-049: search, `panel-store`, `app.tsx` (the dock), and `getPageText` in `pdf/` |
| 4 | F-051 Notebook filter | backlog batch | After F-041 (`input-map.ts`) and after F-049, which changes `search-text.ts` that F-051 uses |
| 5 | F-044 Turn a page, step 1 | nothing | Changes how every page is drawn; its spec says alone. F-049 must be merged first (`pdf-api.ts`) |
| 6 | F-046 Turn a page, step 2 | nothing | Needs F-044; its spec says alone |

Today's order takes 8 steps: 039, 041, 042 (with 051), 044, 046, 047, 048, 049.

Limits: this rests on the files the specs name, and only the plans will confirm it. Each pair will still
meet in the test hook files and in F-004's input map text. If a plan names a shared app file, that pair
runs one after the other.

## 4. Which checks earn their cost

| Check | Verdict |
|---|---|
| Tests written before the code, by a different agent than the builder | Keep. Steady cost, and the base of everything else |
| Builder may not touch tests | Keep. No breach in the reviews I read |
| Independent code review | Keep. It found 4 real faults in nine features, one a privacy rule |
| Broken-code check | Keep, but do it once and completely (R3) |
| Full e2e once per merge wave | Keep. F-027 silently broke 22 tests before full runs were required |
| Re-running every related spec after a test-only edit | Not worth it as done now (R2) |
| Verifier repeating what the tester just ran | Not worth it at full size (R2) |

**Missing or weak:**

- **The packaged app.** The 5 `@package` tests were left out of the 23 December full runs. I found no packaged run on
  record since the v0.4 gate on 28 November, and features since then have changed main-process code.
- **The reader's view.** The rules ask for a short `advisor` pass after each backlog batch and at gates.
  The newest advice file is from 28 November. `docs/click-through.md` has 23 open lines.
- **Release gates.** v0.5 to v0.8 are built, but I found no gate report for them. The learner chose to delay
  v0.5's, so this is a known debt, not a slip.
- **Instructions that disagree.** `git-keeper.md` still says pipelines run the full suite on the branch,
  and `code-reviewer.md` still says to run all checks yourself. The workflow and
  `docs/orchestration.md` say otherwise. An agent following its own file could spend 24 minutes for nothing.

## 5. Recommendations, best first

**[OWNER]** marks a change to a rule or order the learner set. It needs their approval.

### R1. Build in the six steps above [OWNER]
- **Change:** the "Build order" parts of v0.9 to v0.11 in `ROADMAP.md`; the product owner updates the
  specs' order lines. It moves v0.11 features ahead of v0.10's end, and the learner ordered those releases.
- **Evidence:** the file lists in section 3; pairs already ran on 20, 21 and 23 December.
- **Saving (estimate):** about 2 to 2.5 hours over the nine features: two fewer steps at a middle 54
  minutes each, plus two fewer full e2e runs at 24 minutes. Side-by-side runs slow each other, so expect the low end.
- **Effect on checks:** none removed. A red full run has two suspects instead of one.
- **Did it work?** Steps used, merge conflicts per pair, and timing-only failures while paired.

### R2. After a test-only edit, re-run only what the edit can affect [OWNER]
- **Change:** `feature-pipeline.js`, the "tester fixes" and "verify review" steps. If no app file
  changed, run typecheck, lint, unit tests and the changed specs, plus any spec that imports a changed
  helper. The `verify` function already accepts a spec list. This narrows the learner's rule of
  2026-11-22 on how test fixes are confirmed.
- **Evidence:** F-038 spent 18.1 minutes on a one-number fix and 14.3 on two re-checks after test-only edits. In F-045's
  round 2 only one unit test file changed, and 31 e2e tests ran again (2.2 min).
- **Saving (estimate):** 0 to 24 minutes a feature, middle about 6. I counted a narrow fix-and-check as 4
  minutes and a narrow re-check as 1.5 to 2. F-038 about 24, F-035 10, F-040 8, F-037 and F-033 6, F-045 4, the rest 0.
- **Effect on checks:** the app code is the same, so unaffected specs should give the same answer. The merge still runs the
  related specs, and the wave runs everything.
- **Did it work?** Minutes from test fix to next stage. Watch for any merge failure a narrow re-check
  missed: two of those and the rule goes back.

### R3. One complete broken-code pass before the first review [OWNER]
- **Change:** a new step in `feature-pipeline.js` after the build, and a rule in `tester.md`. The tester
  lists every number, limit, side and "nothing happens" rule in the acceptance criteria, breaks each once
  in a copy outside the repo, and fixes the tests that still pass. The table goes to the reviewer, who
  tries a few **other** breaks. A blocker that is only about a test closes when the named broken
  version makes the test fail, checked by the verifier, with no new review round. This changes who does the check of 2026-12-21.
- **Evidence:** 9 of 9 blockers in F-045 and F-038; all three found after round 1 are described as missed by an earlier
  round. The main session closed F-038's last blocker this same way.
- **Saving (estimate, on top of R2):** about 5 minutes for F-045 and 9 for F-038, counting 3 to 4 minutes
  for the pass itself. It also avoids stops when the two fix rounds run out. Features with no
  such gaps get 3 to 4 minutes slower.
- **Effect on checks:** stronger, because every rule is broken instead of a sample. The risk is a tester
  judging its own tests, which is why the reviewer keeps its own sample.
- **Did it work?** Weak-test blockers in review should fall from 4 or 5 to 0 or 1, and rounds from 3 to 1 or 2.

### R4. Let approved work run while the learner is away [OWNER]
- **Change:** a rule in `docs/orchestration.md`: when the learner says yes for that night, the main session may finish
  the current step (pipeline, full e2e, local merge) and then stop. No GitHub push, no visible windows, no new scope.
- **Evidence:** F-045 took 74 hours for 43 minutes of pipeline; F-038 waited over a day for a test run.
- **Saving (estimate):** no agent minutes, but the most calendar time. One night could hold two or three
  steps at roughly 1.5 to 2 hours each. The laptop must stay awake and plugged in.
- **Effect on checks:** none removed. An idle laptop also gives steadier timing tests. The risk is a
  mistake running on for hours, so any stop in the pipeline ends the night's work.
- **Did it work?** Days from `ready` to merged, and nights that ended in a stop.

### R5. Test two workers for the full e2e before relying on them [OWNER]
- **Change:** nothing yet. On an idle laptop, run the suite once with one worker and twice with two. Adopt
  two (ordinary tests first, then the timing tests alone) only if both runs are green and under 17 minutes. The
  wave rule of 2026-12-21 says one worker.
- **Evidence, which conflicts:** on 10 and 11 December two workers ran 411 and 423 tests in 12.1 and 15.0
  minutes. On 23 December two workers took 20.3 minutes for the ordinary tests alone. For the 442 tests in both of that
  day's logs, each took 1.76 times as long with two workers, so the gain was only about 12%. I can't
  tell why; the learner was using the laptop during that run.
- **Saving (estimate):** 7 to 10 minutes per wave if the December 10 speed returns, about 1 to 3 if not.
- **Effect on checks:** same tests. More false alarms are likely: 2 on 23 December. Tests that measure time
  belong in the `@serial` group, as was done today for `F014_AC4`.
- **Did it work?** Minutes per run and false alarms per run.

### R6. Let each feature register its own test hook
- **Change:** one small chore: `test-hook.ts` and `main.tsx` stop listing every feature's hook; each feature's
  own `test-hook.ts` registers itself, still only in test mode. Do it before step 1 or between steps.
- **Evidence:** the F-037 and F-050 overlap in section 3; F-028's merge on 27 November stopped on a shared test helper and
  cost about 6 minutes and an extra agent.
- **Saving (estimate):** about 5 minutes per conflict avoided, in up to three paired steps. It mostly makes R1 safer.
- **Effect on checks:** none, if the existing check that the hook is absent outside test mode stays.
- **Did it work?** No merge touches those two files by hand.

### R7. Don't stop the build for a question that doesn't affect it
- **Change:** in `feature-pipeline.js` and `tester.md`, each tester problem says whether it blocks the
  build. If it doesn't, the product owner answers while the builder works, and the answer goes to the reviewer.
- **Evidence:** F-038 stopped on a wording conflict the tester itself said did not change the result.
- **Saving (estimate):** up to 8 minutes when it happens; I saw it once in nine features.
- **Effect on checks:** none, if the review waits for the answer.
- **Did it work?** Stops of this kind, and builds redone because an answer changed the rule (should be 0).

### R8. A short checkpoint when v0.9 closes, and matching instructions
- **Change:** after F-039 merges, run the existing checks: one `advisor` pass over v0.9, and one packaged
  build with the 5 `@package` tests (visible windows, so warn the learner). Correct the two agent files named in section 4.
- **Evidence:** "Missing or weak" in section 4.
- **Saving:** none; it costs time. An advisor run took 5 to 9 minutes in November; I have no figure for the packaged run. It
  may save a 24-minute full run started by mistake.
- **Effect on checks:** stronger. It covers the app the reader actually opens.
- **Did it work?** Faults found per checkpoint. If two in a row find nothing, do it less often.

## 6. What should stay as it is

- Separate planner, tester, builder and reviewer, with a commit after each stage.
- Two build teams at most. Memory and the shared files don't support a third.
- One full e2e at a time, never beside other test runs.
- The full e2e at the end of every merge wave.
- F-044 and F-046 built alone.
- The product owner deciding for the learner. Its answers took 1.5 to 3.5 minutes.
- Sonnet for most work. Neither of the last two features had an app fault found in review.

## 7. Where the evidence is thin

- Only F-045 and F-038 show the full effect of the 21 December broken-code check. R3 rests on two features.
- The two-worker timings disagree, and I can't explain it.
- The savings for R2 and R3 are worked out from past timings, not tried. They overlap, so R3 is counted after R2.
- The pairs in R1 come from the specs. No plan exists yet for any of the nine features.
- I did not check whether the 5 `@package` tests pass today, only that I found no recent run.
- Token use: F-045 took 990k and F-038 about 1.34M in total. I did not estimate token savings.
