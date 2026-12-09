# Code review: batch-14 (backlog fast lane, Team B)

## Round 2 — 2026-11-28
Verdict: APPROVED (0 blocking, 0 non-blocking new)

### Checks
Run by the lane after the last change (not re-run here; the only change since round 1 is one line in `docs/backlog.md`).

| Check | Result |
|---|---|
| build | pass (only the "use client" directive warning) |
| typecheck / lint | pass / pass |
| unit | pass (147 files, 1176 tests) |
| e2e relocate, backup-restore, window-state | pass (19) |
| check-pins | pass |

### Item coverage
| Group | Done | Failing test first | Notes |
|---|---|---|---|
| relocate-reasons | yes | 1d24dd7, 09b5a54 | Unchanged since round 1; backlog entries marked done |
| cancel-clears-backup | yes | cc00af9 | Unchanged since round 1; backlog entry marked done |
| minimized-close-bounds | yes | c40e659 | Backlog entry now "(done in batch-14)" (4a88c5a) |
| after-pack-default-app | yes | n/a (small) | Unchanged since round 1; backlog entry marked done |

### Findings
None new. Round 1 finding 2 (no test that Cancel/Escape call `dataRestoreCancel`) stays non-blocking, for the backlog.

### Fixed since the previous round
- 1. minimized-close-bounds item not marked done in the backlog: fixed (`docs/backlog.md:179`, 4a88c5a).
- 2. Cancel/Escape wiring has no test: still open, non-blocking.

## Round 1 — 2026-11-28
Verdict: CHANGES REQUESTED (1 blocking, 1 non-blocking)

### Checks
Run by the lane after the last change (not re-run here; nothing in the review raised a doubt that needed a run).

| Check | Result |
|---|---|
| build | pass (only the "use client" directive warning) |
| typecheck / lint | pass / pass |
| unit | pass (147 files, 1176 tests) |
| e2e relocate, backup-restore, window-state | pass (19) |
| check-pins | pass |

### Item coverage
| Group / item | Done | Failing test first | Notes |
|---|---|---|---|
| relocate-reasons: refresh after `not-missing` / `not-recent` | yes (`relocate-book.ts:107-109`) | 1d24dd7, `relocate-book.test.ts` | Only those two reasons refresh; a write failure doesn't (tested) |
| relocate-reasons: null size refused `not-found` | yes (`relocate.ts:224-225`, `relocate-messages.ts:38-40,51-52`) | 09b5a54, `relocate.test.ts:374`, `relocate-messages.test.ts:14` | Refused before the size compare, so a gone file never reads as "not the same book" |
| cancel-clears-backup | yes (`data-ipc.ts:203-206`, preload, `shared/ipc.ts`, `data-section.tsx:117-120,182,203`) | cc00af9, `F031_AC6_cancelForgetsTheCheckedBackup` | New channel validates sender and no args, handler removed on dispose; preload exposes a named function only |
| minimized-close-bounds | yes in code (`window-state.ts:107-129`) | c40e659, `ADV22_minimizedNotMaximized_savesLastOuterBoundsNotNormalBounds` | Backlog entry not marked done (finding 1) |
| after-pack-default-app | yes (`scripts/after-pack.mjs:30-32`) | n/a (small) | `rm` with `force: true`, so a folder without the file still packs |

### Findings
1. **minimized-close-bounds item not marked done in the backlog** (blocking)
   - Where: `docs/backlog.md:179`
   - Problem: the fix landed in c5acc2f, but that commit touched only `window-state.ts`. The lane's fix step requires each fixed item to be prefixed "(done in batch-14)"; the other three groups did it, this one didn't. The item still reads as open, so triage could pick it up again in a later batch.
   - Suggested fix: add "(done in batch-14)" to the entry at line 179, as on the other batch-14 entries.

2. **Cancel/Escape wiring to `dataRestoreCancel` has no test** (non-blocking)
   - Where: `src/renderer/src/features/settings/data-section.tsx:117-120,182,203`
   - Problem: the failing test proves main forgets the backup when the channel is called, but nothing checks that Cancel and Escape actually call it. A later edit to `dismiss` or `onClose` could bring the bug back unnoticed.
   - Suggested fix: later, an e2e or component check that Cancel (and Escape) sends `data:restore-cancel`, e.g. a confirm after Cancel is refused.

### Fixed since the previous round
- First round.
