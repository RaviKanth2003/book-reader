# Code review: backlog batch-3

## Round 1 — 2026-11-22
Verdict: APPROVED (0 blocking, 2 non-blocking)

Scope: `git diff main..HEAD` on `chore/backlog-batch-3` (f116a1b, d3da14b). No spec or plan: the
two backlog items are the requirements; F-013's spec and `code-review-F-013.md` findings 2-4 are
the source for the leftovers.

### Checks
Taken from the verify stage after the last change (not re-run; no doubt needed confirming).

| Check | Result |
|---|---|
| build | pass (only the known "use client" warnings) |
| typecheck | pass |
| lint | pass |
| unit | pass, 112 files, 854 tests |
| e2e `highlight-memory`, `page-canvas`, `contents-panel` | pass, 16 of 16 |
| check-pins | pass |

### Item coverage
| Item | Done | Test(s) | Notes |
|---|---|---|---|
| canvas-pool | no, and not claimed: the pool was tried, measured and left out (no code in the diff) | none (no code change) | The backlog entry records the measurements (pool 1170-1190 MB vs 1116-1130 MB without; the GPU process plateaus either way) and the next options. Needs a learner decision; not a blocker for this batch |
| f013 hook log line | yes: `failNextOutline` now sets a flag in `pdf/` (`pdf/index.ts:25`), and `createPdfApi`'s `beforeOutlineRead` throws inside the real read (`pdf-api.ts:358`), so the existing catch writes the log line | `F013_AC4_unreadableOutlineShowsErrorAndLogsName` (e2e) now checks the real log path | Test-hook fix, not app behaviour, so no failing-first test applies. The hook only throws when the test hook set the flag |
| f013 limit log count | yes: `countAll` (`outline.ts:62`) counts cut entries with all their descendants, bounded by a 100,000-entry budget for cyclic trees; one total in the message | `F013_AC4_outlineLimitLogCountsEverythingCut` | Fails on the old code (old count: 2,668 for this tree; the real cut is 9,000 - 5,000 = 4,000). Existing limit tests unchanged |
| f013 chevron | yes: `IconButton` size `sm` with `label`, so `aria-label` and tooltip match (`contents-rows.tsx:41`); `aria-expanded` and test id kept | covered by the `contents-panel` e2e (passing) | See non-blocking 1 |

### Findings
1. **The chevron's `text-muted` class has no effect** (non-blocking)
   - Where: `src/renderer/src/features/contents-panel/contents-rows.tsx:46`
   - Problem: `IconButton` already adds `text-text`; Tailwind orders same-property utilities
     alphabetically, so `.text-text` comes after `.text-muted` in the built CSS and wins. The
     chevron now shows in `--text` instead of the muted colour it had (the spec names no colour,
     so not a spec break). `bg-transparent` does win over `bg-surface-raised`, by the same order.
   - Suggested fix: decide the colour; if muted, give `IconButton` a way to replace its text
     colour (or use `!text-muted`), otherwise drop the dead class.
2. **The new limit test's comments describe the wrong split** (non-blocking)
   - Where: `src/renderer/src/pdf/outline.test.ts:141`, `:151`
   - Problem: the walk is depth-first, so the 5,000 kept entries are the 4,000 flat ones plus 334
     parents and 666 of their children, not "the 1,000 parents"; the cut 4,000 is likewise not
     "2,000 children and 2,000 flat". The assertion (4,000) is right; only the comments mislead.
   - Suggested fix: reword the comments as "9,000 entries in all, 5,000 kept, 4,000 cut".
