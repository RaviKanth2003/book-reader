# Spec review: F-025 Links in PDFs

## Round 2 — 2026-11-21
Verdict: READY FOR APPROVAL (0 blockers, 0 should, 0 nice)

All Gate 1 items still pass.

### Fixed since the previous round
- 1 `depends_on` omits F-023: fixed.
- 2 AC-2 link scrolled into view: fixed.

## Round 1 — 2026-11-21
Verdict: READY FOR APPROVAL (0 blockers, 2 should, 0 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | D15, principle 4, criterion 15 |
| ACs Given/When/Then, observable | pass | AC-1..6: dialog text and buttons, `openExternal` call count, toast text |
| No vague words | pass | |
| Error/empty/loading states | pass | AC-4 bad URLs, AC-5 non-web and unresolvable |
| Edge cases | pass | Rotation, same spread, wide page, overlap, Dark |
| Both directions | pass | AC-2 both directions |
| Saved data | n/a | "Nothing is saved" |
| Keys/mouse vs input map | pass | Clicks only; "dialog open" rule from F-006 |
| Page numbers | pass | 1-based `{ kind: 'page', page }` |
| Out of scope listed | pass | |
| Test plan maps every AC | pass | `links.pdf` links to pages 3 and 5 and back, plus an `https://` link; `rotated.pdf` exists |
| Dependencies ready/done | n/a | F-004 done; F-006 draft built first |
| Open questions empty | pass | "(none)" |

### Findings
1. **`depends_on` omits F-023** (should)
   - Where: front matter; AC-4 and AC-5 ("one log line records ...") use F-023's `log` module
   - Suggested change: `depends_on: [F-004, F-006, F-023]`.
2. **AC-2 at 200%: the link may be outside the visible area** (should)
   - Where: AC-2, "at 200% zoom (the click lands on the center of the link's rectangle as drawn)"
   - Problem: at 200% the link can be scrolled out of view; the test must bring it into view first.
   - Suggested change: add "after scrolling it into view".

### Cross-spec checks
- Backlog `-> F-025` (hardening) is covered by AC-1 and the Data section.
- The native message box blocks the window, so F-006's "dialog open" rule holds without a renderer flag.

### Fixed since the previous round
- First round.
