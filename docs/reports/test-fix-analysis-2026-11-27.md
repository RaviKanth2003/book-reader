# Why the pipeline keeps needing test fixes (analysis 2026-11-27)

Read-only analysis. Sources: 21 tester commits (13 "test fixes from the builder's report" or
equivalent incl. F-008 d39179a, 7 "test changes for review round N", plus F-001's round-1 change),
the builder `testProblems` fields in the workflow journals (36 results), `docs/reviews/code-review-F-*.md`,
`docs/agent-log.md`, `docs/reports/`. One primary cause per commit; a second cause is noted where
there was one.

## Summary

- Fix diffs are tiny (under 15 changed lines in 10 of the builder-report fixes). The cost is the extra
  tester + verifier + builder re-run per fix, not the size of the change.
- The biggest group is not UI guessing but review-found coverage gaps (6 of 21): the tester did not
  write a test for something the spec says (a log count, a close-time save, a drawn box).
- Next is cross-feature drift (3, plus 1 decision change): a later feature changed a shared hook,
  fake or start-up behavior and older tests were not updated in the same step.
- Timing (3), environment (3) and helper-logic bugs (3) follow; the helpers were never run against a
  case where they should wait or match.
- Guessing selectors or labels is rare (1 commit). The test hook and `FIXTURES.md` seem to work.

## Causes table

| Category | Count | Example | Preventable at |
|---|---|---|---|
| (a) guessed UI | 1 | 3167757 F-010: expected zoom/theme buttons 40x40, they are 40x32 (`h-8`) | Planner: cite sizes from the ui-design skill in the plan's Tests section |
| (b) timing / waits | 3 | a44fd78 F-010: rAF recorder is sparse in the quiet window (241.9 vs 270 ms limit); df87afd F-011: `waitForAllCovers` passes on an empty list; 86ff545 F-012: baseline taken while a `.tmp` file exists | Tester: `--repeat-each=3`, wait-helper rules |
| (c) spec/plan ambiguous | 1 | d39179a F-008: AC-2 highlight box geometry, tests and builder read it differently (line-height boxes) | Spec review / planner: state geometry with a number |
| (d) missing hook or fixture | 0 | none in commits; journal only: F-008 kill test lacks `first.close({keepUserData})`, F-006 `shownCanvasSizes` reads `.width` of a wrapper div | n/a |
| (e) over-specified | 0 (1 secondary) | 8489b4c F-016: `toEqual` on whole rows broke when F-016 added `color`, `note` | Tester: assert the fields the AC names |
| (f) environment | 3 | 2ce9956 F-018: `reg query` shows REG_NONE as `0000`, taskbar group is "Electron - 1 running window"; 1b1ce60, dfc3f93: taskbar identity by exe path, then by AppUserModelID | Planner: spike the OS behavior first (C-004 lesson) |
| (g) real bug in test logic | 3 | ea2e955 F-012: `recentWrapper` filter can never match, expected list unsorted, folder never added; 85bf622: `\s` in a template literal; b004f6f F-017: expected `line \# three` mid-line, spec escapes only at line start | Tester: positive control of each helper, lint |
| (h) decision changed | 1 | 40f7e89 F-008 AC7 vs F-009 AC2: a drag on a scanned page is now an area selection | Healthy, see below |
| (i) cross-feature drift (new) | 3 | 92b45ac F-019: F-026 already reopens the book at start, the test opened it again; e0cdb64 F-022: fake `PdfDocument` lacks `getDirectionHint` and `applyDirection` | Planner: "shared surfaces" list; tester runs the whole suite |
| (j) coverage gap found by review (new) | 6 | 9bc2ab6 F-017 AC-4 log count; 535169e F-016 note typed just before close (the blocking bug); 71f7b41 F-001 timed open | Planner/tester: AC-to-test matrix per spec sentence |

Total 21. Journal-only problems that did not get a counted commit of their own: F-006 (zoom helper,
scrollbar gutter in the narrow step), F-014 (`search.spec` race, 1 run in 11), F-025 (`links.spec`
`launch()` reads `shownPages` too early), F-026 (`start-reopen.test.ts` fakes). They fit (b), (g)
and (i), so the pattern holds with four more data points.

## Evidence notes

- F-019 (92b45ac): builder stopped, "fails 3 times out of 3... F-026 has already reopened
  scanned.pdf by itself, so openPath returns 'unchanged'". The test was written from the AC without
  checking start-up behavior.
- F-011 (df87afd): "No implementation can win this race, because the click returns before main's
  folder scan". The first fix then broke F011_UI (a library with 0 books on purpose): two fix rounds.
- F-018 (2ce9956, 1b1ce60, dfc3f93): three tester rounds on one OS probe (`quiet-window.spec.ts`);
  the builder had shown it failed on HEAD before F-018 (it was the backlog item plan step 11 meant to fix).
- F-010 (3167757, a44fd78): two rounds on one spec file; round 1 a wrong size guess, round 2 rAF timing.
- F-009, F-016, F-017 and F-018 review rounds each found a blocking bug through a test the tester
  had not written (pending box not drawn, draft lost on close, log count missing, test that could not fail).

## Top 3 fixes to the process

1. **Add "Shared surfaces" to the plan template and make the tester own the old tests.**
   Change: in `.claude/agents/planner.md` the plan template gets a section listing every shared
   hook, `panelRows()`-style helper, fake (`fake-engine`, the `start-reopen` world) and start-up
   behavior (F-026 auto-reopen) the feature touches, with the existing tests that assert them. In
   `.claude/agents/tester.md` add: "Update those tests in the failing-tests commit; run the whole
   unit suite and the e2e specs of each listed surface before handing over; a failure outside your
   feature is yours now." Expected effect: removes (i) and most of (h), about 4 of 21 commits, and
   stops contradicting tests such as F008_AC7 vs F009_AC2.
2. **Give the tester a helper self-check and wait rules.** Change `tester.md` Rules: every poll or
   wait helper needs a positive control (it must fail on an empty or old state: `length > 0`,
   "differs from the first value"); no `requestAnimationFrame` in the quiet window (interval plus
   `MutationObserver`); new e2e specs run `--repeat-each=3` before handover; run lint on helpers (it
   caught the `\s` bug only at the builder stage); copy expected values from the spec's text
   (escaping rule, sorted lists). Only if flaky runs still appear, add a "tester dry-run on a
   known-good state" step to `feature-pipeline.js`. Expected effect: removes (b), (g) and most of
   (a), about 7 of 21 commits, and the "3 of 3 runs fail" builder stops.
3. **AC-to-test matrix, one row per spec sentence, checked before the builder starts.** Change the
   plan "Tests" section to a table (spec sentence, test name, kind); the tester returns it filled;
   extend `check-ac` (or add a verifier step after the tester in `feature-pipeline.js`) to flag spec
   sentences that contain numbers, messages, "also", "on close" or "log" and have no test. For
   OS-level tests (C-005 style) the planner schedules a spike and a shared helper as its own chore
   before the first feature that needs it (F-018 cost 3 rounds). Expected effect: moves (j) and (f),
   9 of 21 commits, from review rounds to the tester stage, where a fix needs no builder re-run.

## What is fine as it is

- **Builder stops and reports** instead of editing tests (F-019, F-017, F-011, F-008, F-010). It was
  right each time: it hand-reproduced the failure (F-018 `reg add` check) or stashed changes to prove
  HEAD failed too. Keep the rule.
- **(h) decision changes** such as 40f7e89 are the pipeline working: the builder named the
  contradiction between F008_AC7 and F009_AC2 and the tester resolved it in the newer spec's direction.
- **Review-round test additions (j)** surfaced four blocking product bugs (F-009, F-016, F-017,
  F-018). That is the reviewer doing its job; fix 3 aims to find them earlier, not to have fewer reviews.
- **Small diffs**: no assertion was weakened in the diffs read; two were strengthened (b004f6f polls
  for a changed path, 5f1f969 checks the box within 1 px).
- **Positive-control habit** (F-004, F-018 round 1) already exists in `tester.md`; fix 2 only extends
  it to helpers.

## Caveats

- One primary cause per commit; (g) vs (a) and (b) vs (g) are judgment calls (ea2e955, df87afd).
- F-001 (71f7b41) and F-008 (d39179a) were read from commit messages and diff stats, not the journal.

**Decision (learner, 2026-11-27):** fix 1 applied (d1fd5ac): planner "Shared surfaces" section; tester updates those tests and runs the unit suite plus their e2e specs. Fixes 2 and 3 not applied for now.
