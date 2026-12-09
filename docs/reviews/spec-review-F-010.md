# Spec review: F-010 Highlights panel

## Round 2 — 2026-11-21
Verdict: READY FOR APPROVAL (0 blockers, 0 should, 0 nice)

### Fixed since the previous round
- 1 640 × 480 rule untested: fixed (AC-1 and its test row; the 320 px includes the arrow strips).
- 2 `Escape` order: fixed (AC-2 two presses; AC-6 "nothing selected").
- 3 `depends_on` and `modalOpen`: fixed.
- 4 identity for test files: fixed (`writeHighlightsFile`).
- 5 `Tab` over 5,000 rows: fixed. 6 label equal to number: fixed.
- Shared blocker (rotations source for `sortHighlights`): fixed through `PageGeometry`.
- Undo on a row delete: covered in AC-3.

## Round 1 — 2026-11-21
Verdict: NEEDS CHANGES (0 blockers of its own, 4 should, 2 nice). It also needs F-008's finding 1
(page geometry and rotation), because `sortHighlights(highlights, pageSizes, rotations)` has no
source for `rotations` today; with that open, the planner can't build the order.

Checked against: F-004 (go-to rule, labels, focus rules), F-003 (reading area, single-page mode),
F-006 (toolbar zoom group, `modalOpen`), F-007, F-008, F-022 (toolbar button), the release doc,
`ui-design` tokens.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | product spec §1 "find them again" |
| ACs Given / When / Then, observable | pass | AC-1..6: titles, row texts, focus targets, timing |
| No vague words | pass | 320 px, 300 ms, 1 s, 5,000 |
| Error, empty, loading states | pass | AC-4 empty, changed, loading, no book; Edge cases read-only, failed delete |
| Edge cases | pass | same position, split text, read-only, RTL snippet, other book opened |
| Both reading directions | pass | AC-2 both directions; "panel stays on the right ... app chrome" |
| Saved data | n/a | "nothing new is saved" |
| Keys / mouse vs input map | pass | `Ctrl+Shift+H` and `Escape` are in the release doc; see finding 2 for `Escape` |
| Page numbers | pass | `rowLabel(page, labels)`: label only shown (D16) |
| Out of scope listed | pass | |
| Test plan maps every AC | pass with a gap | the 640 × 480 toolbar rule has no test row (finding 1) |
| Dependencies ready or done | pending | F-007, F-008 are `draft`; F-004 `done`; F-003 and F-006 missing (finding 3) |
| Open questions empty | pass | "(none)" |

### Findings
1. **The 640 × 480 toolbar and panel rule has no AC or test** (should)
   - Where: UI ("At the 640 × 480 minimum the toolbar stays on one row with no clipped control;
     the panel leaves at least 320 px of reading area"); release doc "Toolbar at 640 px"; Test plan.
   - Problem: stated as a rule but no AC covers it, so the tester has nothing to write. Numbers also
     need care: at a 640 px window the panel takes 320 px, leaving exactly 320 px, and F-003's
     80 px arrow strips (if inside the reading area) leave a 160 px page.
   - Suggested change: add to AC-1: "at 640 × 480 with the panel open, no toolbar control is clipped
     or wraps, and the reading area is at least 320 px wide"; say whether the 320 px includes the
     arrow strips.

2. **`Escape` with a selected highlight and focus in the panel** (should)
   - Where: release doc `Escape` order ("...deselects the highlight; with focus in the panel,
     closes the panel"); F-010 AC-2 (a row click selects the highlight), AC-6 ("`Escape` with focus
     in the panel closes it").
   - Problem: after clicking a row, focus is in the panel and a highlight is selected. By the
     listed order the first `Escape` deselects it and the second closes the panel; AC-6 says one
     `Escape` closes it. Both can be true, but only if AC-6 runs with nothing selected.
   - Suggested change: add to AC-6: "(nothing selected)", and to AC-2 or AC-6 a step: "with a
     highlight selected from a row, the first `Escape` deselects it, the second closes the panel".

3. **`depends_on` misses F-003 and F-006** (should)
   - Where: front matter `[F-007, F-008, F-004]`; Data "Jump" (overflow scrolling, F-006), UI
     ("placed before the zoom group", F-006), AC-1 (spread refits, F-003).
   - Problem: the build-order table repeats the same list. F-006's toolbar group and scroll
     container, and `modalOpen` (F-010 must **not** set it: AC-5), are used.
   - Suggested change: add F-003 and F-006 to `depends_on`; add "the panel doesn't set `modalOpen`"
     to Data (F-006's text says "a dialog or panel" does).

4. **Writing the test highlight files needs the book's identity** (should)
   - Where: Test plan intro ("written by the test before launch with F-007's exported `bookKey`");
     AC-1, AC-2, AC-6.
   - Problem: a file with the wrong `fingerprint`, `pageCount` or `fileSize` loads as `changed`
     (AC-4's state), so every row test would fail. This is F-007's finding 6.
   - Suggested change: name F-007's `writeHighlightsFile` test helper in this Test plan.

5. **Window of 5,000 rows and `Tab`** (nice)
   - Where: AC-6 ("`Tab` moves from the close button through the rows' buttons") with windowed
     rows. Say it checks the first rows only.

6. **Row label when labels equal page numbers** (nice)
   - Where: Data `rowLabel`. In `java precisely.pdf` this gives "13 · page 13". Optional: show
     only "Page 13" when the label equals the number.

### Open questions of the drafter
- Undo after delete (F-008 open question 1): if option (b), AC-3 gains an Undo toast case and a
  restored row returns in order.
- Exit criteria: criterion 13's panel half is AC-4 (fits); E1's "listed" half is AC-1, whose files
  are written by the test (the restart half is F-008's AC-1). E3 depends on no AC.
- Bookmarks in the panel: nothing depends on it.

### Fixed since the previous round
- First round.
