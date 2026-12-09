# Process bottlenecks (analysis 2026-11-27)

Read-only analysis. Sources: 40 workflow journals, the agent transcripts of the two sessions of
26 and 27 November (start and end times, token use, commands), `git log`, the reviews, the gap
report v0.4, the test-fix analysis and both workflow scripts. Times are wall-clock minutes of each
agent. "Cache read" is the context an agent re-reads on every tool call: it is most of the token use.

Limits: journals hold results, not times, so times come from transcripts (26 and 27 November only).
Resumed workflows repeat some journal lines, so counts over all journals are slightly high.

## 1. Summary

1. **Merging is the least predictable stage: 3 to 32 minutes.** F-027 merged in 3.4 min and was
   the faulty one (22 older tests broken). F-029's merge took 28 min: about 4 min of its own checks,
   11 min waiting for a fixer to repair F-027's drift, 10 min for the full e2e run. F-019 took
   32 min and three git-keeper runs; F-028 needed a second agent for an import conflict (8.7 min).
   A merge is the worst place to find a failure: the git-keeper may not fix anything, so each one
   costs a stop, a hand-started agent and a rerun.
2. **Wrong tests cost more than wrong code.** In 13 of 19 features the builder stopped at least
   once because a test was wrong (18 stops, 14 tester fix rounds). Each round is 7 to 8 min. F-027
   lost 15 min to two rounds; the second was one unused import (7.7 min), because the tester's fix
   step does not run typecheck or lint. In review, 8 of 24 blockers were about a test, not the
   code ("a test that can't fail": F-018, F-029, batch-7; one direction only: batch-8).
3. **The fast lane is no longer fast.** Batches 1 to 4 took 6 to 9 min with no fix round. Batches
   5 to 8 took 42 to 85 agent-minutes and all four needed a fix round. Verify was red in 5 of 6
   runs for batches 5 to 7 and the Opus review ran anyway. Batch-7's fix round ran no fixer at
   all: a bug in the script (the review said group "G10", the script wants the full group name).
   That wasted 11 min and needed a hand-started tester.
4. **The tester is now the longest and most expensive stage.** F-027: 22 min, 104 tool calls,
   15.4 M cache-read tokens (the builder: 13.6 min, 7.5 M). F-029: 20 min. Before the "shared
   surfaces" rule the tester took 8 to 16 min (F-017, F-028, F-019). The rule still missed the
   22 card-text tests, because it depends on the planner finding them with Grep. Two features is
   a small sample, but the direction is clear.
5. **Rules kept by prompt alone get broken.** `git stash` ran in five agents on 26 November and
   once more on 27 November (batch-7, group G4), 19 hours after it became hard rule 7. The check-ac
   gap was known for 18 hours as a backlog line before it stopped F-029.

Waiting on the learner was not a bottleneck on these two days: decisions came within minutes
while the session was live. Token use on 27 November: about 0.7 M output and 100 M cache-read
tokens over about 65 agents; the tester and builder first passes are about three quarters of a feature.

## 2. Bottlenecks

| # | Stage | Evidence | Cost | Root cause |
|---|---|---|---|---|
| B1 | Merge | F-027's merge ran 54 tests in 2 min; 22 broken tests found at F-029's merge | 11 min fixer + 10 min rerun, git-keeper (Opus) idle 12 min | Whole-suite drift is checked at the merge, where nothing can be fixed, not in the pipeline, where a tester is at hand |
| B2 | Merge | Full e2e: about 10 min, 1 worker, on the serial path | +10 min per `src/` merge from today | The full run sits on the one step two teams can't do at once |
| B3 | Merge | F-028: `e2e/helpers/links.ts` conflict; abort (5.9 min), then a builder (2.8 min) | 1 extra Opus agent, about 6 min | git-keeper may not touch code, even when both sides only added lines |
| B4 | Build | F-027 round 2: unused import in a test file | builder 0.2 + commit 0.1 + tester 3.6 + verify 3.8 = 7.7 min | Tester-fix prompt runs unit and e2e only; a verify failure in a test file goes to the builder, who may not fix it |
| B5 | Build | 18 builder stops for wrong tests in 19 features; 4 of the last 5 | 7 to 8 min a round | Tests are written before the code; impossible cases (uppercase of a UUID with no letters, a 380 px pill in a 360 px page) are never run against anything |
| B6 | Review | 8 of 24 blockers are test quality; 21 of 44 reviews asked for changes | 5 min (F-029) to 16 min (batch-7) a round | Nobody shows a test can fail until the Opus reviewer tries |
| B7 | Fast lane | Batch-7 fix round: no fixer ran, verify 2 (9.7 min) and review 2 (1.5 min) repeated round 1 | 11 min + manual tester 4.7 min | `backlog-lane.js` line 174 matches `b.group === g.name` exactly |
| B8 | Fast lane | Verify red in 5 of 6 runs (batches 5 to 7); batch-6 and 7 verifies took 9.7 to 12.7 min each | about 46 min of red verifies in two batches | The branch is not brought up to `main` before verify (batch-7 started 19 min before the drift fix); a red verify doesn't stop the review |
| B9 | Test | Tester 20 to 22 min after the shared-surfaces rule, 8 to 16 before | +6 to 10 min, +5 to 8 M cache read per feature | Drift is hunted by reading and Grep instead of by one mechanical full run |
| B10 | Rules | `git stash`: 6 uses on 26 Nov, 1 on 27 Nov after the rule | Risk of losing another team's work | Agents stash to show "it failed before my change"; the rule is only text |
| B11 | Tooling | check-ac gap: found 00:56 (F-028 review), stopped F-029 at 19:11 | Stop and restart; fixed in 80 s this time | Findings about the pipeline's own tools queue with product polish |
| B12 | Load | 3 "flaky under load" backlog lines; batch-8 spent 2 of 6 groups on flaky tests; memory tests failed with three teams | About 10 min of fixer time per batch, reruns at merges | Teams and merges run e2e at the same time on one laptop |
| B13 | Advisor | Budget is "about 20 screenshots" in the prompt; 157 files in `.advisor/shots`; runs of 5 to 9 min, 24 to 31 k output tokens | Tokens, and now all gate checks depend on it | The budget is a request; the kit doesn't count |

Already fixed today, so only to be measured: spec "Out" lines and changes to earlier specs are
now git-keeper done-steps (0319643); packages install in main (384fbc6); check-ac reads
`- AC-n (note):` (90091f3).

## 3. Recommendations (most value first)

### R1. Fix the fast lane's fix round (bug)
- File: `.claude/workflows/backlog-lane.js`, Review step (lines 172 to 183) and the REVIEW schema.
- Change: (a) match loosely: `const items = review.blocking.filter((b) => g.name === b.group ||
  g.name.startsWith(b.group + ' ') || b.group.startsWith(g.name))`; (b) in the schema describe
  `group` as "exactly one of these names, copied in full" and list the names in the review prompt;
  (c) collect blockers that match no group and give them to one extra Sonnet fixer; (d) if no
  fixer ran, return `needs-main-session` at once instead of running verify 2 and review 2.
- Saving: 11 to 16 min each time a review names a group in short form. Risk: none.

### R2. Fast lane: catch up with main before verify, and never review on red
- File: `.claude/workflows/backlog-lane.js`, between Fix and Verify (line 153).
- Change: add a Sonnet low-effort step: "run `git merge --no-edit main`; on a conflict run
  `git merge --abort` and report". Then, if `checks.allPass` is false, send `checks.failures` to
  one Sonnet fixer ("a failing check after this batch; fix the cause, never weaken a test; a
  failure the batch can't have caused: say so and stop") and verify again, before review 1. If it
  is still red, return `needs-main-session` without spending the Opus review.
- Saving: about 10 to 12 min per batch (one red verify) and reviews of a known-red branch.
  Risk: a merge conflict stops the batch earlier than now, which is the cheaper moment.

### R3. Run the full e2e suite once on the branch, inside the pipeline (needs learner)
Changes today's rule "a merge that changes `src/` runs the full suite".
- File: `.claude/workflows/feature-pipeline.js`, after `commit build` (line 328), before Review.
  Add one verify with the whole suite (`npm run test:e2e -- --reporter=dot`, no spec list; not
  `BOOK_READER_FULL=1`). Failures outside the feature's specs go to the tester ("the feature
  changed what these tests assert; update them to the new behaviour, never weaker; one you can't
  explain goes in problems"), then the usual verify.
- File: `.claude/agents/git-keeper.md`, step 4. New text: "Full e2e only if step 2's merge brought
  app code from main (`git diff --name-only ORIG_HEAD HEAD -- src/` lists anything), or the brief
  says the branch had no full run. Otherwise the changed specs."
- Saving: drift like F-027's is found where the tester can fix it (about 21 min saved at F-029's
  merge) and the serial merge drops to 3 to 5 min when main has not moved. Cost: 10 min inside
  each pipeline, in parallel across teams, on Sonnet at low effort.
- Risk: two full runs at once on the laptop (see R7). The merge still does a full run when main
  moved, so safety is not lower than today's rule.

### R4. Test fixes run typecheck and lint; test-file failures go to the tester
- File: `.claude/workflows/feature-pipeline.js`.
- Change: in both tester-fix prompts (lines 305 to 309 and 370 to 374) add "run `npm run
  typecheck` and `npm run lint` before committing". At line 320: when every entry of `v.failures`
  names a test file (`e2e/`, `*.test.ts`, `test-utils/`), run the tester-fix agent with those
  failures instead of the builder.
- Saving: 7 to 8 min each time (F-027 round 2), and a builder run that can only answer
  "stopped". Risk: none.

### R5. Every new test shows it can fail (needs learner)
A narrow form of fixes 2 and 3 of the test-fix analysis, which the learner did not apply.
- File: `.claude/agents/tester.md`, Rules. Add: "In your report, next to each AC test, name the
  one wrong implementation it catches. Check every table row can go both ways: an input that is
  meant to be invalid really is (uppercase of a string with no letters is the same string). A
  layout test first compares the sizes the spec gives (a 380 px pill can't sit inside a 360 px
  page)."
- File: `.claude/workflows/backlog-lane.js`, `fixPrompt`, behaviour branch (line 135). Add:
  "Commit the failing test alone first (`<batch>: failing test for <item>`, the failing assertion
  line in the body), then the fix. A test for a look fix runs in every theme and direction the
  item names and uses an input only the new code handles (a bar under 1% for a minimum width)."
- Saving: about a third of review rounds (8 of 24 blockers), 5 to 16 min each, and some of the
  builder stops in B5. Risk: 1 to 2 min more tester time per feature.

### R6. Block `git stash` with a hook (needs learner)
Changes the 2026-11-21 decision "no hooks"; `docs/process.md` section 10 says a rule that keeps
being broken becomes a hook.
- File: new `.claude/settings.json` with a `PreToolUse` hook on Bash that denies a command
  containing `git stash`, with the message: "Hard rule 7: the stash is shared by every team. To
  set work aside, make a WIP commit. A failure your change can't have caused: report the test
  name as 'outside my change'; don't prove it." Try it once in a subagent before trusting it.
- Files: `WHERE` in both workflow scripts: add the same sentence (the hard rule is only in
  CLAUDE.md today).
- Saving: removes a way to lose another team's work, and the minutes fixers spend proving a
  failure is old (batch-7 G4 stashed to re-run a settings test it had not touched). Risk: low; the hook blocks nothing else.

### R7. One full e2e run at a time on the laptop
- Files: `CLAUDE.md` "Teams" paragraph and `.claude/agents/git-keeper.md` step 4.
- Change, as an orchestration rule: "The main session starts a full e2e run (merge or daily) only
  when no other full run is going; the second waits. A team's own-spec runs may overlap." If
  flaky lines keep coming, a later chore adds a lock file around `test:e2e`.
- Saving: fewer "flaky under load" items (3 open; 2 of batch-8's 6 groups) and fewer reruns.
  Risk: a merge may wait up to 10 min; with R3 most merges need no full run.

### R8. Findings about the pipeline's own tools are fixed before the next run
- File: `CLAUDE.md`, the "Pace" bullet. After "Non-blocking review findings go to
  `docs/backlog.md` by default" add: "except findings about the pipeline's own tools
  (`scripts/check-*`, `.claude/workflows/`, `.advisor/kit/`, Playwright config): the main session
  fixes those itself before it starts the next pipeline run."
- File: `.claude/agents/git-keeper.md`, step 7: such findings are reported first in the merge
  report, not appended to the backlog.
- Saving: stops like F-029's. Small in minutes (80 s this time), large when nobody is watching.
  Risk: none.

### R9. git-keeper may keep both sides when both only added lines (needs learner)
Changes git-keeper's hard rule "never resolve a conflict in code or tests".
- File: `.claude/agents/git-keeper.md`, hard rules and step 3. Add: "Exception: in an import block
  or a list of exports, when both sides only added lines and neither changed or removed one, keep
  both sides' lines, then run typecheck, lint, unit tests and the specs that import the file. Any
  failure, or any changed line: abort and report as now."
- Saving: about 6 min and one Opus agent per such conflict (1 of the last 6 merges). Risk: a
  wrong union that still compiles; the checks and the review of the next feature are the net.

### R10. The advisor's budget is counted by its kit
- File: `.advisor/kit/advisor-kit.ts` (a builder chore; the advisor can't edit its kit). `shot()`
  counts and throws "screenshot budget used" after a limit set by `ADVISOR_SHOTS` (20 for a free
  pass, 12 for a click-through module). `.claude/agents/advisor.md`: say that the limit is
  enforced and that a run starts by clearing shots older than the last report.
- File: `CLAUDE.md` "Checking the app": packaged-exe checks run as one advisor run per release,
  after `npm run package`, not per module (visible windows: one warning to the learner).
- Saving: keeps each run near 5 min and 25 k output tokens now that every gate check is the
  advisor's. Risk: a check cut short is marked "could not check", which is honest.

Not recommended: more teams, a faster model for the tester, or dropping the Opus review. The
16 of the 24 review blockers were about the code or the spec, and a review is under 6 min a round.

## 4. What to measure next time

Record one line per feature or batch in the agent log, taken from the transcripts as here:

| Measure | Now (26 and 27 Nov) | Target |
|---|---|---|
| Merge time, approved to merged, session live | 3, 9, 28, 32 min | under 6 min; no merge over 15 |
| Failures first seen at a merge or a gate | 22 tests (F-027), 8 failures (D20) | 0 |
| Builder stops for a wrong test, per feature | 1.0 (5 stops in the last 5 features) | under 0.5 |
| Minutes in test-fix rounds, per feature | 7 to 15 | under 5 |
| Review blockers about test quality | 8 of 24 | under 2 in 10 |
| Fast-lane batches needing a fix round | 4 of 4 (batches 5 to 8) | 1 in 3 |
| Red verifies followed by a review | 5 | 0 |
| Fix rounds that changed nothing | 1 (batch-7) | 0 |
| Tester time and cache-read tokens | 20 to 22 min, 9 to 15 M | under 15 min, under 8 M |
| `git stash` in any agent command (grep the transcripts) | 7 | 0 |
| New "flaky under load" backlog lines per day | 3 | 0 to 1 |
| Daily full e2e on main: failing tests | not yet run as a routine | 0, every day |
| Advisor run: minutes, screenshots, output tokens | 5 to 9 min, over budget, 24 to 31 k | 5 min, at most 20, 25 k |

If R3 is applied, also record how often a merge still needed a full run because main had moved.
If that is most merges, the saving is only the earlier catch, not the shorter merge.
