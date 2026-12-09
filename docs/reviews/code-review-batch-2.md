# Code review: backlog batch-2

## Round 1 — 2026-11-22
Verdict: APPROVED (0 blocking, 1 non-blocking)

Scope: `git diff main..HEAD` on `chore/backlog-batch-2` (4f0c8ce, 970a585, d2b70c0). No spec or
plan: the three backlog items are the requirements; F-016's `withinSizeCap` text is the source
for the size cap.

### Checks
Taken from the verify stage after the last change (not re-run; no doubt needed confirming).

| Check | Result |
|---|---|
| build | pass (only the known "use client" warnings) |
| typecheck | pass |
| lint | pass |
| unit | pass, 110 files, 846 tests |
| e2e `reopen.spec.ts`, `recent` specs | pass, 17 of 17 |
| check-pins | pass |

Contrast recomputed here (WCAG formula): Light `#946009` on `#ffffff` 5.33:1; Sepia `#855508` on
`--surface-raised` `#fffaef` 6.11:1; Dark `#f2b84b` on `#2b2639` 8.15:1.

### Item coverage
| Item | Done | Test(s) | Notes |
|---|---|---|---|
| restore-size-cap | yes: `withinSizeCap` (`highlight-rules.ts:150`), checked first in `restore` (`highlights.ts:249`), refusal `"input" (too-large)` | `F016_AC5_withinSizeCapTable` (boundary 32,768 / 32,769, cycle, BigInt, `undefined`, function), `F016_AC5_restoreOverSizeCapRefused` (rejects, one log line without the extra text, file bytes unchanged, at-cap item restored with its unknown key) | Matches F-016 "Data and interfaces" exactly. Both tests fail on the old code (no export; restore accepted the item) |
| missing-badge-contrast | yes: new `--warning-text` token in all three themes, mapped to Tailwind, used by the badge (`library-card.tsx:172`); `--warning` unchanged for icons | none needed (visual token change) | Both Light and Sepia now above 4.5:1; `tokens.md` documents the token and ratios |
| recent-row-all-missing | yes: empty state only when no folders and no recent book at all (`library-screen.tsx:27`) | `F026_AC3_missingFileShowsMessageKeepsLastBook` now expects the Recent row with a "Missing" badge and no empty state; toast and kept `lastBook` assertions unchanged | Learner decision recorded in the backlog item; the changed assertion fails on the old code. Not a weakening: the test asserts more than before |

### Findings
1. **F-026 AC-3 text still says the empty state is shown** (non-blocking)
   - Where: `docs/features/F-026-reopen-last-book.md:42`
   - Problem: the learner changed the behaviour (Recent row instead of the empty state when only a
     Missing book is recent) and the test now asserts it, but AC-3 still reads "then the empty
     state is shown". The spec is the source of truth, so the next gap analysis will flag the
     mismatch. F-011's "Empty, no folders" UI state (`F-011-library.md:158`) has the same gap from
     batch-1.
   - Suggested fix: the main session applies the learner's decision to AC-3's wording (and the
     F-011 state line) when it merges the batch; specs are learner-owned, so not a fixer task.
