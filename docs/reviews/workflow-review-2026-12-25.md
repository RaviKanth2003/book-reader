# Workflow review, 25 December 2026

## Numbers

Each message counted once. All measured, except gains marked E (estimate).

| | F-039 (old) | F-047 (new) | F-052 (new) |
|---|---|---|---|
| Pipeline minutes | 58 | 83 | 104 |
| Waiting on commands | 74% | 81% | 86% |
| Broken-code check + verify, minutes | none | 32 | 40 |
| Weak tests / app faults it found | none | 4 / 0 | 8 / 0 |
| Review rounds / blockers / app faults | 1 / 0 / 0 | 2 / 2 / 0 | 1 / 0 / 0 |
| Output tokens | 157k | 150k | 145k |

- **Context:** agents start at 33-36k; planners, testers and builders peak at 100-240k.
- **Batch-19:** 41 min, no blockers. **QA lane:** 138 min, unfinished. **Five verify runs:** no failures.
- **Overlap (matched by command text):** two runs tested at once for 58 of 187 test minutes. The 72-case suite took 3.1 min alone, up to 5.0 beside another team.
- **Main session:** 31% of input tokens; median context 205k, peak 365k; open since 23 December.

## What works

Separate roles; narrow re-checks (1.7-3.1 min, against 7.2). The last review's R2, R3, R7 and agent-file fixes are in; R6 (test hook) is open.

## Settled: where it goes (after the QA branch merges)

1. **Regression**
   - `feature-pipeline.js`, `buildPrompt`: add "then `npm run test:regression`". After approval, a tester step: "Run `npm run regression:add -- F-XXX <test> "<what it protects>"` for one to three proven cases, then `npm run check-suites`; commit."
   - `git-keeper.md` step 4: "Run `test:regression` plus the feature's own and related specs. Run `npm run test:full` only when the brief says the learner asked."
   - Remove the merge-wave, two-worker-trial and daily-full-run text from `docs/orchestration.md` and the pipeline's "Full e2e" part: it contradicts `CLAUDE.md`.
2. **Several failures**
   - `docs/orchestration.md`: "Run once and list the failures. One subagent per separate cause; they fix in parallel only when files differ. Repeat only the failed tests, then run the suite once."
   - The scripts must do this with `parallel()`: workflow agents cannot start subagents (blocked in all 152 transcripts that record it).

## Recommendations

**1. Give agents the project rules.** *Small fix.*
- Evidence: briefs say `CLAUDE.md` is "already in your context". In this session 74 of 79 workflow agents never had its text, including F-039's reviewer, who checks its security rules. The session starts one folder too high.
- Change: in `agentFile` (pipeline), `WHERE` (backlog, QA) and five agent files: "Read `<worktree>\CLAUDE.md` once, first, unless its text is already in your context." Skip commit and verify agents.
- Gain: stronger checks. Cost: about 3.5k tokens of context each (E).

**2. Make the broken-code check faster and wider.** *Learner.*
- Evidence: 30 and 37 min, against 3-4 predicted, for 63 and 78 breaks. Both F-047 blockers were spec rules outside the ACs.
- Change its prompt: "Cover the whole spec, including Edge cases and Decisions. Put breaks that different tests should notice into one build. Each must fail with its own rule's message; retry a survivor alone."
- Change `BROKEN_COPY`: hard-link the books, not a junction (the app refuses it; QA lost a round), and use `npm run build && <test>`.
- Gain: 10-15 min a feature (E). Risk: breaks hiding each other.

**3. Let test-only blockers close on proof.** *Small fix; already approved.*
- Evidence: F-047's blockers were marked `needsFailingTest`, so the shortcut was skipped and round 2 took 14.9 min.
- Change: remove `!b.needsFailingTest` from `testOnly`.
- Gain: about 11 min when it happens (E). Risk: low.

**4. Before the build, run only new and changed specs.** *Learner.*
- Evidence: `tester.md` says this, but the pipeline orders the whole related list: 3.6 and 9.4 min. The builder repeats it.
- Change: in the Test prompt, use `affectedSpecs` (move its definition up) instead of `${E2E}`.
- Gain: 3-9 min (E). Risk: an old-test problem shows one stage later.

**5. One guard for every e2e run.** *Small fix.*
- Evidence: the overlap above; today's error windows came from a temporary copy whose build had failed.
- Change: a Playwright `globalSetup` that stops if `out/` is missing or stale, and waits for a lock shared by all copies. Delete "own-spec runs may overlap" from `orchestration.md`.
- Gain: fewer false alarms. Risk: teams queue.

**6. Give round-2 QA findings an owner.** *Learner.*
- Evidence: `judge()` in `qa-lane.js` stops after round 2, which has already found an unreliable case (`F017_AC1`).
- Change: "After round 2, the qa-engineer fixes the named blockers once; the qa-analyst rechecks only those. Still open: the main session assigns it."
- Gain: no stalled lane.

**7. Restart the main session at breaks.** *Learner (opens it).*
- Evidence: the one-day rule was missed; the board took 52 calls and still went stale.
- Change `orchestration.md`: "After each merge, update the resume list and board in one write, then tell the learner it is a good time for a new session."
- Gain: fewer tokens. Risk: lost detail.

**8. Three corrections.** *Small fixes.*
- Pipeline: a failed spike goes to the product-owner first; stop only for scope or ROADMAP decisions. F-052's took 1.2 min to settle.
- Remove `HELPERS` from workflow prompts; it cannot work.
- `tester.md`: "Wait for a state, never a fixed time; if impossible, say why." `e2e/` has 112 fixed waits; some are valid.

## Do not change

Tests before code, builders never editing tests, independent review, two teams, two workers, no retries or longer limits, product-owner acceptance.

## Not established

Whether the missing rules caused any fault; real savings for 2-4; the QA lane's result.
