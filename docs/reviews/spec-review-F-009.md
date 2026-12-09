# Spec review: F-009 Area highlighter for scanned pages

## Round 2 — 2026-11-21
Verdict: READY FOR APPROVAL (0 blockers, 0 should, 0 nice)

### Fixed since the previous round
- 1 4 to 8 px drag gap: fixed (AC-4, `classifyDrag`).
- 2 F-005 in `depends_on`: fixed.
- 3 AC-4 bundle: fixed (split into AC-4, AC-5, AC-6; 6 ACs).
- Geometry dependency: `boxToPdfRect(box, geometry, shown)` now has its provider.

## Round 1 — 2026-11-21
Verdict: READY FOR APPROVAL (0 blockers, 2 should, 1 nice), once F-008's finding 1 (page geometry)
is fixed, because this spec reuses F-008's `boxToPdfRect`.

Checked against: F-024 (`getPageKind`), F-005 (`--page-filter-scanned`), F-025 (link layer),
F-007, F-008, FIXTURES.md (`scanned.pdf` 6 pages, `mixed-scanned.pdf` pages 3, 4, 6 scanned,
`two-up-scan.pdf`).

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | product spec §1, principle 6, D7, criterion 9 |
| ACs Given / When / Then, observable | pass | AC-1..5; AC-2 reads computed `cursor`, `getSelection()`, `areaSelection()` |
| No vague words | pass | 8 × 8 px, 1 px, 0.05 |
| Error, empty, loading states | pass | Edge cases: failed page, `loading`, `changed`; AC-5 read-only |
| Edge cases | pass | mixed spread, rotated scan, `two-up-scan.pdf`, OCR text layer |
| Both reading directions | pass | AC-1 both directions; Edge cases |
| Saved data | n/a | via F-007 |
| Keys / mouse vs input map | pass | drag row and `Escape` are in the release doc; no clash with F-004, F-006 |
| Page numbers | pass | `page: 2` |
| Out of scope listed | pass | |
| Test plan maps every AC | pass | all fixtures exist |
| Dependencies ready or done | pending | F-007, F-008 are `draft`; F-024 is `ready` |
| Open questions empty | pass | "(none)" |

### Findings
1. **A drag of 4 to 8 px is neither a click nor an area** (should)
   - Where: Data "Area tool" (`smaller → nothing (it was a click: F-008's hit test runs)`);
     F-008 Data "Hit test" (a click is "pointer moved under 4 px"); AC-4.
   - Problem: two thresholds. A drag of 5 px on a scanned page is smaller than 8 × 8 so it makes no
     area, but it is over 4 px so F-008 doesn't treat it as a click either. Harmless, but a tester
     can't tell what is expected.
   - Suggested change: in AC-4 add "a drag between 4 and 8 px does nothing (no area, no highlight
     selected)"; or set both thresholds the same.

2. **F-005's scanned filter in AC-5 is not in `depends_on`** (should)
   - Where: front matter `depends_on: [F-007, F-008, F-024]`; AC-5 ("`--page-filter-scanned`").
   - Problem: AC-5's Dark luminance case needs F-005. It is reached through F-008, so nothing
     breaks, but the dependency is hidden.
   - Suggested change: add F-005 to `depends_on`.

3. **AC-4 bundles five behaviours** (nice)
   - Where: AC-4 (small drag, `Escape`, edge clamp, other page, background). The spec is at 5 ACs, so
     it may split into two (clamping and background; small drag and `Escape`).

### Open questions of the drafter
- Exit criteria: criterion 9 maps to F-009 AC-2 (fits: `mixed-scanned.pdf` spread [2, 3], no tool
  control); E1 uses F-009 AC-1. No AC depends on bookmarks or on the undo decision, except that
  AC-5's delete would gain an Undo toast if option (b) is chosen for F-008.

### Fixed since the previous round
- First round.
