# Fable decisions: v0.4 gate, memory budgets in the slow run

2026-11-28. Decided in the learner's place (learner, 2026-11-28: "if I need to review something, let
Fable handle it"; `docs/orchestration.md`). Guide: product spec §7, the ROADMAP decisions, the release
docs, the goal "ship a stable v0.4".

No test, spec or release doc is edited here; the main session applies these decisions. No test is
skipped, deleted or loosened.

## What was measured

Slow run (`BOOK_READER_FULL=1`), two runs per commit, back to back on this laptop. MB, combined
working set of all the app's processes (`app.getAppMetrics()`).

| Test | Budget | d2aec5a (yesterday) | c3d4c20 (today) |
|---|---|---|---|
| `e2e/highlight-memory.spec.ts:24` (200% zoom, text layers, spread 5) | 1024 | 1039 / 1061 | 1038 / 1029 |
| `e2e/ocr.spec.ts:321` `F019_AC4` | 1229 | pass / 1237 | pass / 1232 |
| `e2e/smooth-paging.spec.ts:231` `F024_AC3` (spread 100) | 1024 | 1110 / 1100 | 1054 / 1049 |

Yesterday's code fails the same checks by the same or larger amounts, so today's merges did not add
memory. `F024_AC4` (page 1200 within 1 s, under 1 GB), `F011_AC2` and `F014_AC4` are not among the
failures.

## Where each budget comes from

| Test | Budget | Source | Who set it |
|---|---|---|---|
| highlight-memory | 1024 MB | `docs/plans/F-008-plan.md` (test table, from backlog 2026-11-21 / gap report v0.1b finding 5). No AC of F-008 states it; the plan borrowed product spec criterion 2's "1 GB" for a 200% zoom case that criterion 2 does not describe | Planner. The overage is already a learner decision: known limit, 2026-11-22 (`docs/releases/v0.2.md` "Release gate"; again `v0.3.md`; carried by v0.4 exit criterion E6) |
| F019_AC4 | 1229 MB (1.2 GB) | `docs/features/F-019-ocr.md` AC-4; `docs/plans/F-019-plan.md`; `docs/releases/v0.5.md` criterion 2 and E2 | Learner decision 2026-11-27, after a quiet run peaked at 1,167 MB. Not a product-spec criterion and not D1-D20 |
| F024_AC3 | 1024 MB (1 GB) at every sample | `docs/features/F-024-smooth-paging.md` AC-3, which takes the number from **product spec §7 criterion 2** ("the combined memory ... stays below 1 GB"; F-024 Scope: "criterion 2's 1 GB") | Product spec success criterion, so the learner's |

## Decisions

| # | Test | Decision | Reason |
|---|---|---|---|
| 1 | highlight-memory (200%) | **B: keep 1024 MB; known limit for v0.4, unchanged from v0.2 and v0.3** | Nothing new to decide: the learner accepted it on 2026-11-22 and v0.4's E6 already says the slow run may report it and it is not a v0.4 failure. Today's 1029-1038 MB sits inside the recorded 1044-1061 MB range. The cause is Chromium's graphics process under rapid paging (canvas pool measured, no gain); the fix is tiled rendering, which is parked. Raising the number would hide the limit instead of naming it |
| 2 | F019_AC4 (OCR running) | **B: keep 1229 MB; not counted at the v0.4 gate; recorded as a watched item for the v0.5 gate** | F-019 belongs to v0.5; v0.4's E6 covers v0.1b, v0.2 and v0.3 only, and F-019's plan says the limit is "re-measured at the v0.5 release gate". OCR is Off by default in v0.4, so a reader does not meet this path unless they switch it on. The overage is 3-8 MB (under 1%) and one run in two passes: that is run-to-run spread around a limit set one day ago with about 60 MB of room, not a reason to move the limit a second time. If it is still over on a quiet machine at the v0.5 gate, it goes to the learner then |
| 3 | F024_AC3 (spread 100) | **learner.** Recommendation: **B after one quiet re-run (C then B)**: keep 1024 MB; do not raise it | The 1 GB comes from product spec criterion 2, so only the learner changes it or accepts an overage. See below |

### Decision 3 in detail (for the learner)

Facts:
- Criterion 2 as written (go to page 1200 within 1 s, under 1 GB) is tested by `F024_AC4`, which
  passes. `F024_AC3` is F-024's leak check, which reuses the same 1 GB at every sample.
- The leak part of AC-3 holds: the working set levels off and falls after spread 100
  (`test-results/f024/memory.json` of the last run: 1052 MB at spread 100, 1010, 1025, 988, 985 MB at
  spreads 150-300). Nothing grows without end.
- The peak at spread 100 is the one-time Chromium graphics-process warm-up that AC-3 itself names
  (learner decision 2026-11-21, "about 180 MB by spread 100"). The margin was always thin: 1009 MB at
  F-024's Gate 2 (15 MB under).
- Not a v0.4 regression: d2aec5a is higher (1100-1110 MB) than c3d4c20 (1049-1054 MB).
- At the v0.3 gate (2026-11-27) this test failed under load and passed when re-run alone on a quiet
  machine. The runs above were back to back on a laptop that is also in use.

Recommendation:
1. The main session re-runs `F024_AC3` alone, once, on a quiet laptop (nothing else running, no other
   team's tests), the same way the v0.3 gate did. If it passes, E6 is met as at v0.3 and nothing more
   is needed; record the figure in `docs/releases/v0.4.md`.
2. If it is still over 1024 MB, the learner accepts it as a v0.4 known limit ("paging fast through a
   very large book peaks about 30-90 MB over 1 GB around spread 100, then settles under 1 GB; Chromium
   graphics process; no leak; revisit with tiled rendering"), and the budget stays 1024 MB.
3. Not recommended: raising AC-3's limit (for example to 1.1 GB). It would need criterion 2 or AC-3
   reworded, the measured peaks (1049-1110 MB) would sit right at the new line again, and the next
   release would lose the signal that memory is at the edge.

## How the v0.4 gate treats the slow run

- highlight-memory: stays as written, stays red in the slow run. Counted as the known limit E6 names;
  not a v0.4 failure.
- F019_AC4: stays as written; may be red or green. Reported in the gate notes as a v0.5 item; not a
  v0.4 failure.
- F024_AC3: stays as written. E6 stays open on this one line until either the quiet re-run passes or
  the learner accepts the known limit. Everything else at the gate can go ahead meanwhile.
- A fourth memory failure, or any of these three more than about 100 MB over its budget, is new and is
  not covered by this file.

## Notes for the main session (wording to record; no test logic changes)

- `docs/releases/v0.4.md`, release-gate section: "Known limit, unchanged from v0.2 and v0.3:
  `highlight-memory.spec.ts` (200%, rapid paging) goes over 1024 MB (1029-1061 MB measured 2026-11-28,
  Chromium graphics process); expected to fail at release gates until tiled rendering."
- `docs/releases/v0.4.md`, same section: "`F019_AC4` (OCR running, v0.5, OCR is Off by default)
  measured pass / 1232-1237 MB against 1229 MB on a busy laptop; not a v0.4 criterion; re-measured on a
  quiet machine at the v0.5 gate." Add the same line under "Watched" in `docs/releases/v0.5.md`.
- `F024_AC3`: record the quiet re-run's samples in `docs/releases/v0.4.md`. If the learner accepts a
  known limit, add it there, widen E6's wording to name it, and add one ROADMAP line next to v0.4's
  "known limit" note, as v0.2 and v0.3 did.
- Compare d2aec5a and c3d4c20 in the notes (table above) so the next gate does not re-investigate a
  regression that isn't one.
