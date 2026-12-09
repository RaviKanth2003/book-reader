# Code review: batch-16 (backlog fast lane, Team B)

## Round 2 — 2026-11-29
Verdict: APPROVED (0 blocking, 1 non-blocking)

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (run by the lane after the last change; not re-run) |
| unit | pass (149 files, 1187 tests) |
| e2e settings, backup-restore, cross-page-highlights | pass (23 tests) |
| check-pins | pass |
| failing test first (dialog backdrop) | yes (`ae98d1f`, unchanged since round 1) |

### Item coverage
| Item | Done | Test(s) | Notes |
|---|---|---|---|
| Shared dialog shell with scrim backdrop | yes | `batch16_settingsBackdropIsTheScrimInEveryTheme`, `batch16_restoreConfirmBackdropIsTheScrimInEveryTheme` | Shell owns only `<dialog>`, showModal/close, shared classes, first focus; no close handler, no feature import. `modalOpen` back in `settings-dialog.tsx`; the confirm sets none. Click-through line added |
| restore log line uses isLinkedPair on items | yes | `highlights.test.ts` | unchanged since round 1 |
| Move ADV-25 pair test above AC-4 heading | yes | n/a | unchanged since round 1 |

### Findings
1. **Snapshot helper change still has no reason recorded** (non-blocking, carried from round 1)
   - Where: `e2e/helpers/backup.ts:45-52`
   - Problem: the change is sound, but no commit names the failing test or the race.
   - Suggested fix: name it in the lane report.

### Fixed since the previous round
- The shell owns `modalOpen`: fixed (`90e1639`; `trackModal` and the `modalStore` import gone from
  `dialog.tsx`; `settings-dialog.tsx:101-105` sets it when `open` becomes true and clears it on
  unmount; the child shell's effect still runs `showModal()` before the flag is set, as before).
- Click-through line for the dim: fixed (`docs/click-through.md:123`).
- Snapshot helper reason: still open (non-blocking).

## Round 1 — 2026-11-29
Verdict: CHANGES REQUESTED (2 blocking, 1 non-blocking)

Requirements: the three backlog lines in `docs/backlog.md` and, for the dialog shell,
`docs/reviews/fable-decisions-dialog-shell.md` (Fable's decision, "Limits for the build").

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (run by the lane after the last change; not re-run) |
| unit | pass (149 files, 1187 tests) |
| e2e settings, backup-restore, cross-page-highlights | pass (23 tests) |
| check-pins | pass |
| failing test first (dialog backdrop) | yes: `ae98d1f` commits both e2e tests alone; its message records the failure (`rgba(0, 0, 0, 0.1)` instead of the scrim) |

### Item coverage
| Item | Done | Test(s) | Notes |
|---|---|---|---|
| Shared dialog shell with scrim backdrop | partly | `batch16_settingsBackdropIsTheScrimInEveryTheme`, `batch16_restoreConfirmBackdropIsTheScrimInEveryTheme` | Backdrop fixed and tested in all three themes; the shell takes over `modalOpen` against the decision (finding 1); click-through line missing (finding 2) |
| restore log line uses isLinkedPair on items | yes | `highlights.test.ts` new lines (non-UUID `groupId` logs "2 items") | `isLinkedPair(items)`, no cast |
| Move ADV-25 pair test above AC-4 heading | yes | n/a | Heading now sits after the ADV-25 test, before `F029_AC4_exportOneQuote` |

### Findings
1. **The shell owns `modalOpen`, which the decision keeps in the caller** (blocking)
   - Where: `src/renderer/src/components/ui/dialog.tsx:7`, `:13`, `:32`, `:39-45`; `settings-dialog.tsx:114` (`trackModal`)
   - Problem: Fable's limits say "`modalOpen` and focus return. They stay in `settings-dialog.tsx`",
     and the backlog line says "callers keep ... modalOpen". The shell now sets `modalOpen` on open
     and clears it on unmount behind a `trackModal` prop, so the flag is split across two files
     (set in the shell, cleared on close in `settings-dialog.tsx`'s `onClose`). It also makes the
     shared `components/ui/` layer import a feature (`../../features/zoom`), the only ui component
     that depends on a feature.
   - Suggested fix: drop `trackModal` and the `modalStore` import from the shell. In
     `settings-dialog.tsx` keep its own effect that sets `modalOpen` when `open` becomes true and
     its unmount cleanup, as before. The existing Settings e2e (modalOpen cleared, focus return)
     must stay green unchanged.

2. **Click-through line for the dim not added** (blocking)
   - Where: `docs/click-through.md` (unchanged on this branch)
   - Problem: the decision's "Click-through" section asks for one line: open Settings in each
     theme, the window behind is dimmed; press Restore…, pick a backup, Settings is dimmed behind
     the confirm. This is a visible look change; without the line the learner's click-through
     never checks it.
   - Suggested fix: add that line to `docs/click-through.md`.

3. **Snapshot helper change has no reason in its commit** (non-blocking)
   - Where: `e2e/helpers/backup.ts:45-52` (commit `cb69fd7` "fix failing checks")
   - Problem: skipping names that vanish between listing and `stat`/`readFile` is sound (it can
     only drop a key, which makes the `toEqual(before)` comparisons fail, not pass), but the commit
     doesn't say which check failed or why.
   - Suggested fix: none needed in code; name the failing test and the race in the next commit or
     the lane report.
