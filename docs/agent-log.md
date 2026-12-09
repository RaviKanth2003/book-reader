# Agent log

Every time an agent gets something wrong (or surprisingly right), add an entry. Newest first.
Format and metrics: `docs/process.md` section 10.

## 2026-11-21 — planner, tester, builder, code-reviewer — F-024 smooth paging (done)

The tester measured a baseline before any code and found a pre-existing miss (Spring cover
5–7 s). The builder diagnosed it with numbers (a JPEG 2000 image on the JS decoder; 4–6×
faster with wasm in a throwaway script) instead of guessing, and stopped at every limit it
could not meet. The learner made three evidence-based calls: wasm on, AC-3 as a leak check,
render window ±1 (peak 1.14 → 1.01 GB). The builder caught a test that could never pass (an
eval probe run through DevTools bypasses the CSP). The reviewer found a return-jump ordering
bug by instrumenting a copy. Lesson: performance ACs need a measured baseline before the plan.

Metrics: review rounds 2; unit tests 450 → 461; e2e +9 (2 slow). Builder ~38 + 11 + 8 + 4 min.

## 2026-11-21 — planner, tester, builder, code-reviewer — F-026 reopen the last book (done)

The planner flagged the riskiest step (the final save on close) and the builder measured it
instead of guessing: 2 of 15 runs lost the save and hung on quit. It stopped as instructed;
the main session chose a synchronous final save plus `app.exit` after flush (30/30 clean).
The reviewer then found a start-up race (a second-launch book replaced by the reopen) that no
test covered; the tester reproduced it with unit tests, the builder fixed it in one line of
logic. Lesson: lifecycle edges (close, start-up) need a measured test before code review.

Metrics: review rounds 2; unit tests 394 → 450; e2e +11. Run cost: planner ~6 min, tester
~11 + 4 + 1 min, builder ~32 + 9 + 2 min, reviewer ~4 + 2 min.

## 2026-11-21 — planner, tester, builder, code-reviewer — F-023 window state, logging, saved files (done)

The planner caught that a normal-mode e2e run would overwrite the learner's real saved data
and log; the learner chose the `--user-data-dir` rule. The builder found a test that no
implementation could pass (waiting on a crashed page) and a pre-existing flake, reported both
without touching tests; the tester fixed them. Approved in round 1.

Metrics: review rounds 1; unit tests 333 → 394; e2e +11. Run cost: planner ~8 min, tester
~9 + 1 min, builder ~26 min, reviewer ~5 min.

## 2026-11-21 — gap-analyst, builder, code-reviewer, drafter, spec-reviewer — v0.1a end, C-003, v0.1b specs

- gap-analyst (v0.1a release): 10 findings ranked by what blocks daily use; the top one (no
  contract for shared saved data) would have let F-005 and F-022 overwrite each other's settings.
  All accepted. ~5 min.
- C-003 launcher: builder ~6 min + 2 min fix; reviewer found a real injection with typographic
  quotes in PowerShell strings that the builder's tests missed (approved in round 2).
- v0.1b drafter (general-purpose, in a git worktree): release doc + 7 specs in ~10 min, then the
  review fixes in ~3 min. Working in a worktree let it run beside the builder without branch
  clashes; the worktree folder broke lint until `.claude/worktrees/` was ignored.
- spec-reviewer: 4 blockers in round 1 (3 were the learner's open questions), cross-spec issues
  only visible across the batch (a "panel open" flag nobody owned, depends_on gaps); all 7 ready
  in round 2. ~4 + 0.5 min.

## 2026-11-21 — planner, tester, builder, code-reviewer — F-004 navigation (done)

The builder flagged its own likely rule break (a hand-styled pill instead of the shared
Button); the reviewer made it the one blocker and the builder fixed it in one short round.
The tester caught a test of its own that passed without the feature (only negative checks)
and gave it a positive check. The reviewer found a real test gap by mutation (key guards
removed, all tests still green); backlog.

Metrics: review rounds 2; unit tests 311 → 322; e2e +11; learner interventions: Gate 2 only.
Run cost: planner ~8 min, tester ~9 min, builder ~8 + 2 min, reviewer ~6 + 2 min.

## 2026-11-21 — planner, tester, builder, code-reviewer — F-003 book spread (done)

First feature under the faster pace: 7 steps, 17 new tests, approved in round 1, no polish
round. The builder deviated once with evidence (a `selected` Button variant, because the
planned colors failed contrast) and found a pre-existing flake rather than hiding it. The
reviewer's mutation check found one test gap (a lone page scaled against the full width
passes); backlog.

Metrics: review rounds 1; unit tests 303 → 311; e2e +7; learner interventions: Gate 2 only.

## 2026-11-21 — planner, tester, builder, code-reviewer — F-001 open a book (done)

What went well:
- The planner raised a real spec gap (nothing shown after opening) as a decision instead of
  guessing; the learner chose a temporary page-1 view.
- The tester proved CDP drag-and-drop works with real file paths before any UI existed, and
  checked its unit tests against throwaway reference code outside the repo.
- The builder reported the one test it couldn't pass (a 61 MB file opening faster than the
  300 ms indicator threshold on a warm cache) instead of stubbing it; the learner reworded the
  spec and the tester made the test time the open.
- The reviewer broke the code 16 ways in a temp copy to prove the tests fail for the right
  reason, and caught a contrast failure in the design tokens themselves (Sepia muted text).

What went wrong:
- A spec edge case assumed hardware speed ("the 61 MB PDF shows the loading indicator").
- The main session wrote a backspace control character into a review file (a `` in a Python
  string); the reviewer noticed it.

Change to consider: specs state timing rules, never "this file is slow"; the main session
writes doc edits with script files, not inline Python strings.

Metrics: review rounds 2; unit tests 233 → 303; e2e 24 → 57; learner interventions: plan
decisions (3), review round 1 decisions (3), Gate 2 (backlog).

## 2026-11-21 — planner, tester, builder, code-reviewer — F-002 render pipeline (done)

What went well:
- The tester checked every error branch (asked for in its brief, after the F-000 lesson) and found
  10 untested branches before the build.
- The builder stopped and reported when a test helper broke under the CSP, instead of loosening
  the CSP; the tester fixed the helper.
- The reviewer caught a crash that every test missed (a 0 × 0 page size unmounting the app) and,
  in round 2, a bug the polish fix itself introduced (a page reporting "rendered" while blank).
- The tester corrected the reviewer: the suggested check couldn't catch that bug, so it asserted
  the real symptom (canvas writes while "rendered"). Every new test was shown to fail on the old
  code.

What went wrong:
- The round-1 polish fixes added two regressions (the blank flash; a network lookup before the
  path check). A fix needs the same review as new code.
- Two sessions edited F-002 at the same time once; the reviewer verified the result.

Change to consider: make "test every error branch" and "show each new test fails on the old
code" permanent in `tester.md`. (Not applied yet.)

Metrics: review rounds 3; unit tests 185 → 233; e2e 0 → 24 (+ the slow all-books run);
learner interventions: 1 Gate 2 decision (polish round).

## 2026-11-21 — planner, tester, builder, code-reviewer — F-000 (first feature, done)

What went well:
- The full chain worked without manual steps. The planner flagged a real spec gap (R1: two
  failures without a notice) instead of guessing; the learner decided it at Gate 2.
- Tests first held up: the builder changed no test in either round (diff checked each time).
- The reviewer found 12 non-blocking issues in round 1, several about data safety (backup not
  flushed, backups piling up, `save` reading data late). The polish round fixed all of them.
- The builder added a sound safety step of its own (deleting a backup that failed to flush) and
  reported a behavior change (`DataCloneError`) rather than hiding it.

What went wrong:
- Round 1 tests passed while some safety branches had no test at all, and 3 tests couldn't fail
  even when the behavior was wrong. The tester writes tests from the plan's list; branches the
  plan didn't list went untested.

Change to consider: ask the tester to list every error branch in the plan's interfaces and add
a test per branch, not only per AC row. (Not applied yet.)

Metrics: review rounds 2; first-build pass rate 43/43 (the tester's tests); tests 43 → 185;
learner interventions: 1 Gate 2 decision.

Run cost: planner 7 min; tester 3 + 5 min (Sonnet); builder 5 + 3 min; reviewer 5.5 + 4 min.

## 2026-11-20 — session-analyst — first wrap-up report

What went well: counted roadmap items and spec statuses instead of guessing; flagged its own
gaps (missing agent-log entries, a run with no logged duration) instead of hiding them.

Result: `docs/reports/session-2026-11-20.md`. Run cost: under 1 minute, 6 tool calls, Sonnet.

## 2026-11-20 — builder + code-reviewer — chore C-002 test fixtures

What went well:
- Builder made all 17 fixtures from synthetic content plus a verifier (117, later 131 checks),
  and broke fixtures on purpose to prove the verifier notices. Reported every deviation (a
  pdf-lib fork for encryption, Hebrew instead of Arabic) with a reason.
- Code-reviewer spot-checked the risky fixtures independently of the verifier, and caught what
  no test would: an 8-day-old native package (supply-chain risk) and an incomplete Apache-2.0
  attribution.

What went wrong: `cjk.pdf` passed F-002's 1% ink threshold with almost no margin; fixed in the
polish pass (now 5–6%).

Change made: none to the prompts. The main session ran the final checks itself after the
non-blocking polish instead of a second review round.

Result: approved in round 1. Run cost: builder 17 min + polish 6 min (Opus), reviewer 8.5 min
(Opus).

## 2026-11-20 — planner — F-000 (stopped)

Started and then stopped by the learner before it wrote anything. No plan exists yet.

## 2026-11-20 — builder + code-reviewer — chore C-001 scaffold

What went well:
- Builder: stayed inside the brief, used the allowed fallback (TypeScript 6.0.3) and reported
  every deviation with a reason, instead of improvising. Tested its own check scripts by
  breaking them on purpose.
- Code-reviewer: found 2 real bugs the builder's green checks missed: the request blocker could
  throw on a crafted `file:` URL (a hole in the security layer), and `check-ac` counted tests
  that never run. It reproduced both fixes itself in round 2 instead of trusting the tests.

What went wrong:
- Builder round 1 reported "all checks pass" while 2 blocking bugs existed. Its checks only
  covered what it thought of testing.

Why: an agent reviewing its own work shares its own blind spots.

Change made: none to the prompts; this is the independent review working as designed.

Result: approved in round 2. Review rounds: 2. Unit tests 6 → 21.

Run cost: builder 12 min + 3 min (Opus); reviewer 6 min + round 2 (Opus).

## 2026-11-20 — spec-reviewer — round 2 on F-000 to F-004

What went well:
- Checked every round 1 finding as fixed or open, and didn't re-raise fixed ones.
- All five specs reached READY FOR APPROVAL (0 blockers). The remaining findings are real but
  small. Strongest catch: F-004's "ignore keys on a focused button" rule would make every
  navigation key stop working after the reader clicks a button.
- Spotted gaps that only show up across specs: no test hook to show a page before navigation
  exists, `currentPage` defined in two stores, and F-003 not depending on F-001's toolbar.

What went wrong: nothing.

Result: blockers 14 → 0 in one round of fixes. Review rounds so far: 2.

Run cost: about 4.8 minutes, 19 tool calls, Sonnet.

## 2026-11-20 — spec-reviewer — round 1 on F-000 to F-004

What went well:
- Found 14 blockers in first-draft specs written by Claude, including a real design flaw: a
  circular dependency (F-001 needs PDF.js parsing from F-002, while F-002 depended on F-001).
- Reported cross-spec problems as well as per-spec ones: `Ctrl+O` and the direction switch
  missing from F-004's input map, an "app menu" mentioned in two specs but defined in none.
- Every weak AC came with a concrete rewrite, as its instructions require.
- Handled "dependency is still draft" as pending instead of inventing a finding.

What went wrong:
- Nothing significant. Some findings are heavy for a 5-hours-a-week project (canvas size caps,
  fsync); severity "should" was a fair call for them.

Why: (n/a)

Change made: none to the agent. Lesson for drafting: specs written in one pass by Claude still
need Gate 1. 14 blockers across 5 specs shows why the gate exists.

Result on the next run: (round 2, after the learner decides the findings)

Run cost: about 5.6 minutes, 18 tool calls, Sonnet. Ran as a general-purpose agent following
`.claude/agents/spec-reviewer.md`.

## 2026-11-20 — gap-analyst — first run (pre-code, whole project)

What went well:
- Found the planted test case (D4: moving or renaming a book loses its highlights) on its own and
  ranked it as a blocker. It also found two cases nobody had planted: the same file reached by
  two different path strings, and a different file put at the same path.
- Every finding had evidence (file and line) and an effort estimate; it kept to the 10-finding cap.

What went wrong:
- Its instructions expect an "agent team" section in ROADMAP.md that did not exist. The agent
  flagged this itself (finding 10).

Why:
- The agent prompt was written against a planned ROADMAP structure, not the actual file.

Change made:
- Project, not prompt: added an "Agent team" table to ROADMAP.md.

Result on the next run:
- (to fill in after the next gap-analyst run)

Run cost: about 5.5 minutes, 8 tool calls. It ran as a general-purpose agent following
`.claude/agents/gap-analyst.md`, because this session was started outside `book-reader/`.

## 2026-11-21 Two teams: C-004 workflow, F-007 (Team B), C-005, F-005 (Team A)

- C-004: the saved workflow `feature-pipeline.js` ran F-005 end to end (plan → stop for one learner
  decision → tests → build → review approved in round 1). A commit agent after each stage kept the
  "builder changed no test" check automatic.
- Setup mistake caught by the builder: `test-fixtures/books` as a junction failed the app's own
  path check (it resolves links). Fixed with hard-linked files; the check was not loosened.
- Notably wrong: the F-007 builder blamed all open-book failures on the junction; the reviewer
  found the real cause (an 11th `closed` listener → MaxListenersExceededWarning on stderr).
- C-005 came from the learner: test windows took focus and covered their screen. The builder
  checked the OS foreground window, found `maximize()` and `restore()` still activated a
  non-focusable window, and covered all three paths.
- Run cost: F-005 workflow ~20 min (7 agents, ~0.5 M subagent tokens) after a ~6 min plan run;
  F-007 builder ~10 min + fix 2.5 min, reviewer ~5 + 3 min; C-005 builder ~15 min.

## 2026-11-21 v0.1b release (built; click-through pending)

- Two teams + build-first tiers: F-006 (ordinary), F-022 (simple, Sonnet builder: approved round 1),
  F-025 (hard: one test-file blocker, fixed by the tester; 180/180 repeat run).
- Release gate: full e2e 152/152, slow run 3/3, Dark memory 943 MB peak vs Light 923 MB (javabook
  at dpr 1.5). 400% zoom ~2.5 GB accepted for now (tiled rendering unassigned in the backlog).
- Notably wrong: the main session ran Prettier with defaults and the tester did too, rewriting three
  files in a foreign style; the round-2 reviewer caught it. Rule added to CLAUDE.md.
- Workflow fixes from real runs: tester "problems" mean blockers only; skipTests/notes args;
  review blockers in test files go to the tester.

## 2026-11-22 v0.2 release (automated gate; one known limit)

- Built F-007–F-010; F-009/F-010 ordinary, approved in 1–2 rounds. Pipeline lessons applied mid-release
  (verifier instead of builder re-runs, workflow installs deps, lean tests): F-013 then took 13 min /
  0.42M tokens vs 25–74 min / 0.5–1.5M before. Backlog fast lane: batches of 6–9 min.
- Gate: full e2e 267/268 (1 timing-only), gap report blocker (restore size cap) fixed in batch-2,
  slow run 4/5. The 200% memory test had never run (wrong key: → scrolls at zoom); fixed to PageDown,
  it then showed ~1050 MB under rapid paging: Chromium graphics memory, not an app leak (Opus
  investigation, time-boxed). Learner: close with a known limit; canvas pool queued.
- Notably wrong: after a session restart the old session's F-013 workflow kept running beside the
  resumed one in the same worktree (both approved, no harm); the main session also broke both
  workflow scripts with a sed edit and committed before checking (fixed next commit).

## 2026-11-27 v0.3 release (automated gate; known limit carried from v0.2)

- Built F-011–F-014 and F-021 (2026-11-22); the gate then waited on two gap-report blockers (fixed
  in batch-5) and on D20 (no reopen at start, learner decision), which left five older e2e tests
  expecting the old start. Batch-6 updated them; memory tests that failed with three teams testing
  passed alone on a quiet machine.
- Notably wrong: a decision change (D20) landed in a fast-lane batch without updating every test that
  assumed the old start, so the next full run showed 301/309. The test-fix analysis (2026-11-27) counts
  this as cross-feature drift; plans now list shared surfaces and the tester updates their old tests.
- Process changes from this release: git-keeper agent for merges, max two teams, advisor pass after
  batches and at gates, Fable click-throughs per module.

## 2026-11-28 v0.4 release (gate passed; Fable did the gate checks for the learner)

- Shipped F-016 (colors, notes), F-017 (Markdown export), F-018 (packaged exe, Open with), F-027
  (book titles), F-028 (in-app link question), F-029 (cross-page highlights). Full e2e 345/345,
  package v0.4.0 (238 MB), advisor packaged checks 7/7 and click-through 13/13.
- Went well: the gate ran packaged checks without the learner; the memory misses were measured
  against the previous day's code and shown to be noise, not a regression.
- Notably wrong: a fixer called a failure "outside my change" and verify caught that it was not;
  a lane batch wrote a backlog line as done that wasn't.
