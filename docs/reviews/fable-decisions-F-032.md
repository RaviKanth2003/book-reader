# Fable decisions: F-032 tiled rendering, spec review

2026-11-28. Decided in the learner's place (learner, 2026-11-28: "if I need to review something, let
Fable handle it"; `docs/orchestration.md`). Sources: `docs/features/F-032-tiled-rendering.md`
(draft, 35d6624), its six "Questions for the learner", and `docs/reviews/spec-review-F-032.md`
(d2797ce). Guide: product spec §4 principles and §7 criterion 2 (1 GB), the learner's choices (a
stable product; today's request to work on the accepted memory limits), `docs/releases/v0.4.md`
"Known limits".

No decision D1-D20 is changed and nothing is marked "learner": every item is inside what the learner
asked for today. The spec stays `draft`; only the learner sets `ready`, and can change any decision
below at Gate 1.

## Decisions

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | One detail canvas per page, or a grid of tiles? | **One detail canvas** over a low-res backdrop (as recommended) | Fewest canvases and render calls. What is on screen is what grows the GPU process, and a grid multiplies it |
| 2 | Targets | **960 MB for all three cases**, 400% included (the draft had 1024 MB for 400%) | 64 MB under criterion 2's 1024 MB. Runs vary by about 40 MB, so a limit with no margin passes or fails by noise, which is how the known limits began. 924 MB is not required |
| 3 | Sharp text at 300-400%? | **Yes** (as recommended) | It comes free with detail drawing and serves "reading comes first"; F-006 AC-8's softening was only a memory workaround |
| 4 | A Chromium GPU-memory switch? | **Yes, but only as the last choice**: taken only if neither S2 (c) nor (d) passes; order (d), (c), (b) | A change in the app's own code is easier to reason about than a browser switch that touches every run. If used: budget switch only, in `docs/stack.md`, pinned by a unit and an e2e test, never a sandbox or security switch, and it must keep AC-4 (never blank) |
| 5 | Worker rendering Out, no F-033? | **Yes** (as recommended) | Not a memory fix (the pixels still exist), and it breaks readable canvases that F-002 and F-006 rely on. It returns only if S1 measures long tasks over 100 ms |
| 6 | Release | **v0.6 "Memory"** (as recommended; the ROADMAP already lists it since 35d6624) | The build can't start before F-020 merges, and a hard feature with a stop-for-decision spike would hold v0.5's gate. Adds a release; changes no D-decision |
| A | Amend F-006 AC-8 and name the changed tests? | **Yes** (as recommended) | "Every earlier test passes unchanged" was false. Naming each test and its new check keeps hard rule 5 honest: a test changes because the spec changed, and stays at least as strict |
| B | Gate statistic for memory ACs | **Accepted, as part of one rule** (below) | A strict "every sample" check with 40 MB of noise would flap on this laptop; the allowance is small, counted, and never reaches criterion 2's 1024 MB |

## The one memory measurement rule

The review's finding 1 (medians for AC-3's growth) and decision B (the highest sample) answer two
different questions, so the rule keeps both and says where each applies. It is stated once in the
spec ("Memory measurement rule") and used by AC-1, AC-2, AC-3 and spikes S1-S3.

- **Runs:** two, back to back, alone on a quiet laptop, `BOOK_READER_FULL=1`; both reported.
- **Samples:** one per step (wheel step, page turn or key press), combined working set from
  `app.getAppMetrics()` with per-process parts. AC-1 and AC-2: 20 per run; AC-3: 300 per run.
- **Limit:** the highest sample of each run is below **960 MB**.
- **Allowance:** one sample in one run may be between 960 and 980 MB; it is reported, not failed. A
  second one in the same run, one in each run, or any sample at 980 MB or more fails.
- **Levels and differences:** a level is the median of 21 consecutive samples (spreads 90-110,
  280-300). Growth (AC-3, at most 50 MB) and "lower by 50 MB" (S3) compare levels in the same run,
  in both runs. Two single samples are never compared.
- The older tests (`F024_AC3`, `highlight-memory`) keep their own 1024 MB checks with no allowance.

What this costs: AC-3 now reads memory at every press (300 samples) instead of every 50 spreads (7),
so its highest sample is a harder test than `F024_AC3`'s. Spike S2 measures by the same rule before
any test is written; if no option meets it, the feature stops for a decision.

## Applied

Commit "F-032: apply spec review and Fable decisions":

- **F-032:** the measurement rule; AC-1 at 960 MB (finding 11); AC-3 with levels (1); the turn rule
  above fit and held zoom in AC-4 (2, 3); one 100 ms debounce for scroll, zoom, pan and resize, and
  a backdrop whose size doesn't depend on zoom (3); `detailRegion` snaps to device pixels (4); AC-5
  with the OCR layer, a search mark, `pointer-events: none` and layer order (5); the full
  `pageDrawing` hook (6); new AC-8 (cancellation, dpr) and AC-9 (failed page), with rotated and
  mixed-size pages in AC-4 (7); AC-7 and a "Changes to earlier specs" section naming each amended
  test (8, A); spikes run on `main` after F-020 merges (9); the switch list pinned by tests (10);
  "Questions" replaced by "Decisions"; Open questions "None"
- **F-006:** AC-8 and AC-2 each gain an "amended by F-032" passage that takes effect when F-032
  ships; the shipped text stays above it, because the app still behaves that way today
- **F-005:** one line after AC-5: above fit "its canvas" means both canvases
- **ROADMAP:** the F-032 line now says 960 MB for all three cases and that the review is applied
- No code, test, release doc or backlog edit

## One thing written that the review left open

AC-4's check that the detail canvas shows the same part of the page as the backdrop (rotated and
mixed-size pages) has no number yet: the plan sets the threshold from S1's measurement, and the
test must also prove that a region shifted by 10% fails. A number invented now would be a guess.

## Left for the learner

- Nothing needs an answer. Gate 1: set `ready` (or the main session for the learner), after F-020
  merges.
- Worth knowing: v0.6 "Memory" is a new release line; and if S2 ends at the Chromium switch, the
  hard-tier review reports it before it ships.
