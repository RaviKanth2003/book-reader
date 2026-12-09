# Spec review: F-022 Settings screen

## Round 2 — 2026-11-21
Verdict: READY FOR APPROVAL (0 blockers, 0 should, 0 nice)

All Gate 1 items still pass. The spec also now owns the 640 x 480 toolbar check (new UI test row), matching the release doc.

### Fixed since the previous round
- 1 `Ctrl+,` row and panel flag: fixed (row added at its own Gate 2; sets `modalOpen`).
- 2 Direction reset on every open: fixed (F-003 spec and tests updated deliberately, never weakened).

## Round 1 — 2026-11-21
Verdict: READY FOR APPROVAL (0 blockers, 2 should, 0 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | D13, gap finding 9 |
| ACs Given/When/Then, observable | pass | AC-1..6: panel title, focus, direction on open, exact note text |
| No vague words | pass | |
| Error/empty/loading states | pass | AC-6 read-only; save failure and damaged file in Edge cases; no loading state (stated) |
| Edge cases | pass | |
| Both directions | pass | AC-3 and AC-4 test direction on open; `/L2R` hint in Edge cases |
| Saved data via F-000, section 8.1 | pass | `defaultDirection` through the shared module; validator given |
| Keys/mouse vs input map | pass | `Ctrl+,` new row; `Ctrl+O` blocked over the panel; see finding 1 |
| Page numbers | n/a | |
| Out of scope listed | pass | |
| Test plan maps every AC | pass | `rtl.pdf` has a `/R2L` hint per FIXTURES.md |
| Dependencies ready/done | n/a | F-005, F-006 drafts built first |
| Open questions empty | pass | "(none)" |

### Findings
1. **`Ctrl+,` row and the "panel open" flag** (should)
   - Where: Data, Input map bullet ("added to F-004's table with F-006's update")
   - Problem: F-006 is done before F-022; its table has no `Ctrl+,` row. The panel must also set the flag F-006's handlers read (F-006 finding 3).
   - Suggested change: "This feature adds the `Ctrl+,` row to the Input map at its Gate 2 and sets F-006's `modalOpen` flag while the panel is open."
2. **Direction now resets on every open** (should)
   - Where: Data, "F-003's session setting now resets on every open"
   - Problem: this changes behavior that F-003 and F-001 e2e tests may rely on (toggle, then open another book). The builder must update those tests deliberately, not weaken them (CLAUDE.md hard rule 5).
   - Suggested change: add "F-003's spec (Scope: 'session setting') is updated at Gate 2; tests that expect the toggle to persist across opens change with it."

### Cross-spec checks
- Field ownership: only `defaultDirection` is defined here; theme and defaultZoom are shown through F-005's store setters. Matches the release doc.
- Backlog `-> F-022` (PDF direction hint) is covered by AC-4 and `getDirectionHint`.

### Fixed since the previous round
- First round.
