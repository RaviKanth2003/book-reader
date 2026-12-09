# Spec review: F-033 Japanese look, step 1 (look setting, palettes, Library art)

## Round 1 — 2026-11-29
Verdict: NEEDS CHANGES (4 blockers, 6 should, 3 nice)

Sources checked: Fable's proposal (`docs/reviews/ui-art-proposal-2026-11-29.md`), F-005, F-022, F-023,
F-028, F-011 specs, `library-screen.tsx` (current code, to check the mount point), FIXTURES.md,
process.md section 4. No earlier round exists. The palette table matches the proposal value for value.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | "the book is the hero" is a principle in `ui-design` SKILL.md; "cozy, colorful reading nook" is quoted from it. A reader wanting a calmer look is a taste need, not a stated product-spec criterion; acceptable, the learner asked for it |
| Every AC Given/When/Then and observable | fail | AC-2 "the window's background colour ... from creation (no Classic frame)": no stated way to observe it (finding 6). AC-6 "worst pixel behind the heading": no method (finding 7) |
| No vague words | pass | AC-6 "busiest spot" is defined as the worst pixel; numbers given elsewhere |
| Error, empty, loading states | pass | UI "States": loading, empty and error Library screens show the art; damaged and read-only files in Edge cases. But see finding 2 (empty state is not inside `LibraryView`) |
| Edge cases listed | pass | 10 listed, incl. forced colours, RTL, narrow window |
| Both reading directions (D12) | pass | Edge cases: "the art is decorative and is not mirrored"; no layout or navigation change |
| Saved data via F-000, §8.1 | pass | `look` through `createSavedFile` and `patchSaved`, no `schemaVersion` bump, invalid value falls back to Classic, F-000 unknown-field rule |
| Keys, mouse, wheel vs input map | pass (n/a) | Only arrow keys and `Space` inside a radio group, the native behaviour; no new global key |
| Page numbers (D16) | n/a | No page numbers touched |
| Out of scope listed | pass | "Out" list, all pointing to F-034 |
| Test plan maps every AC to type and fixture | pass | table covers AC-1 to AC-7; `two-pages.pdf` and `highlight-text.pdf` are both in FIXTURES.md (present). Note `highlight-text.pdf` has no highlights; the test creates the five |
| Dependencies ready or done | pass | F-005, F-011, F-022, F-023, F-028 are all `done` |
| Open questions empty | fail | 4 open questions (finding 1) |

### Findings
1. **Open questions are not empty** (blocker)
   - Where: Open questions 1 to 4
   - Problem: Gate 1 needs the section empty. Q1 (Background art switch in step 1) is a scope decision and
     the known deviation from Fable's step 1; Q2, Q3, Q4 each have a recommended answer.
   - Suggested change: the learner answers each; the spec then moves the answer into Scope or deletes the
     question. Q1 is listed as a question for the learner, not as a defect, see "Questions for the learner".

2. **The Library can be shown over an open book; the spec says "a book is open, so no art"** (blocker)
   - Where: AC-6 last sentence ("or a book is open, then no art layer is in the document"), AC-5(d),
     Data and interfaces "Art ... Mounted in `features/library/library-screen.tsx`", Edge cases "Memory ...
     removed when a book opens"
   - Problem: `library-screen.tsx` has `LibraryOver` / `LibraryOverlay` (Ctrl+L, the Library button): the same
     `LibraryView` over the open book, with the book mounted underneath (inert). Whether the art shows there
     is undecided: if the art is mounted inside `LibraryView` it is in the document while a book is open and
     AC-6 fails; if only in `LibraryScreen` it shows on the first screen but not in the overlay, and the
     empty state (`EmptyState`, rendered by `LibraryScreen` without `LibraryView`) needs its own mount.
     The memory claim ("removed when a book opens") is also false for the overlay, with F-032's limits close.
   - Suggested change: decide and write it. Smallest: mount the art in `LibraryScreen` only (both its branches,
     so the empty state is covered), not in the overlay. Reword AC-6: "...when the Library is shown over an
     open book, then no art layer is in the document", and AC-5(d) "no art element in the reading view or in
     the Library overlay". Name the mount point in Data and interfaces.

3. **Read-only: "the group is disabled" contradicts "the change lasts for this session"** (blocker)
   - Where: UI, Settings dialog; Edge cases "`settings.json` read-only"
   - Problem: F-022 AC-6 (done, tested) says controls stay usable and the change applies until close. A
     disabled group cannot change anything. The builder must guess which one; no AC covers it.
   - Suggested change: follow F-022: "Given `settings.json` has a newer `schemaVersion`, when I choose
     Japanese, then `data-look="japanese"` at once, the F-022 note is shown, and `settings.json` is unchanged
     on disk." Delete "is disabled". Add it to AC-2 or the test plan (e2e, same setup as F-022 AC-6).

4. **AC-4's "token outside the palette table" rule contradicts `--art-opacity`** (blocker)
   - Where: AC-4 last sentence vs Data and interfaces "Tokens: ... plus `--art-opacity`"
   - Problem: each Japanese block defines `--art-opacity`, which is not in the palette table; the test as
     worded fails by construction. Also AC-3 says every token in the table is checked but not `--art-opacity`.
   - Suggested change: AC-4: "...defines a token outside the palette table and `--art-opacity`". AC-3: add
     "`--art-opacity` is `0.15` in each block".

5. **AC-4's "six combinations" is unclear, and the Classic pairs may not pass** (should)
   - Where: AC-4 "for all six combinations of look and theme with Japanese (and the three Classic ones...)"
   - Problem: six = 3 Japanese + 3 Classic, but the wording reads as six Japanese ones. The Classic values are
     not in this spec, and Fable's contrast table covers Japanese only. If a Classic pair misses a threshold
     (for example `--coral` or `--warning` on `--reading-bg`), the test cannot pass and the rule "change the
     value in this spec" does not reach Classic, whose values F-005 owns.
   - Suggested change: "for each of the six pairs of look and theme (Japanese x 3, Classic x 3)". Add: "A
     Classic pair that fails is reported to the learner; Classic values are not changed by this feature."
     (or limit the Classic check to a recorded baseline).

6. **AC-2 bundles five behaviours and hides how the window colour is observed** (should)
   - Where: AC-2
   - Problem: radio state, keyboard, persistence, restart background, Classic switch-back and the link
     question view are in one sentence; one failing assert hides the rest. "the window's background colour
     ... from creation" has no observation method (`BrowserWindow.getBackgroundColor()` from main, or a test
     hook?); the test plan says only "unit (window colour choice)".
   - Suggested change: move the link-question sentence into AC-3 or the room freed (spec stays at 7 ACs only
     if something merges: AC-3 and AC-4 both concern tokens, fold the link-question view into AC-3). State:
     "the window's `backgroundColor` (read by `BrowserWindow.getBackgroundColor()` in a unit test of the
     function that chooses it, and by the test hook for the real window)". Name the hook if one is needed.

7. **AC-6 has no measurement method, no hooks for the motifs, and covers headings only** (should)
   - Where: AC-6; UI "Headings and the folder pills sit directly on the scene"
   - Problem: (a) "its per-theme motif is present (fibres, three hill layers, one ring ...)" cannot be
     tested without stable hooks (ids or `data-art` names per group); (b) "worst pixel behind the heading"
     has no procedure (hide the text, screenshot, take the lightest/darkest pixel, compute ratio with
     `--text`); (c) only "page headings" are measured, but the empty state's text and any `--text-muted`
     caption sit on the art too; (d) the three theme groups are all in the DOM and chosen by CSS, so
     "present" must mean "displayed".
   - Suggested change: add to Interfaces: each motif is a `<g data-art="fibres|hills|ring|waves|moon|asanoha|
     dusk|branch|mist|petals">`; the other themes' groups are `display: none`. AC-6: "the contrast of every
     piece of text not on an opaque `--surface` box (headings, the empty state's text, captions) against the
     art behind it, measured by hiding the text and sampling the worst pixel under its box, is at least 4.5:1
     (3:1 for text of `--text-lg` or larger)".

8. **AC-5 pixel-identical page boxes: selected highlight and search marks change with the look** (should)
   - Where: AC-5(c) vs the paragraph under the palette table ("`--highlight-selected` and search marks ...
     change with the look; that is intended")
   - Problem: if the test selects a highlight or has an active search, the page box differs by design and
     (c) fails.
   - Suggested change: add to AC-5: "with no highlight selected, no search active and no popover open".
     Optionally one more check: a selected highlight's outline equals `--accent` of the look.

9. **F-022 and F-005 text will be wrong after this feature** (should)
   - Where: Scope "a 'Look' choice in the Settings dialog"; F-022 Scope "Three settings", UI "three groups";
     F-005 AC-2 (window colour from `theme` alone)
   - Problem: done specs and their tests describe three groups and a theme-only background. Not a conflict
     (Classic stays true) but F-022 tests that count the groups would fail.
   - Suggested change: add to Data and interfaces: "At Gate 2 F-022's Scope and UI (a fourth group) and F-005's
     background rule (look and theme) are updated; existing tests that count Settings groups change in the
     plan, never weakened (hard rule 5)".

10. **Empty-state and Library pills wording** (nice)
    - Where: UI "Headings and the folder pills sit directly on the scene; cards, pills and the indicator keep a
      solid `--surface` background"
    - Problem: the pills are said to be both on the scene and solid.
    - Suggested change: "Headings and section captions sit directly on the scene; cards, folder pills and the
      indicator keep a solid `--surface` background".

11. **Computed-value comparison** (nice)
    - Where: AC-3 "read as computed values from `<html>`"
    - Problem: `getComputedStyle().getPropertyValue('--bg')` returns the declared text (case, spacing), not a
      normalised colour; `--page-shadow` is a multi-part string.
    - Suggested change: "compared after trimming and lower-casing".

12. **AC-7 bundles several checks and the blocked-request counter is not named** (nice)
    - Where: AC-7
    - Problem: markup scan, animation, pixel stability and forced colours are four behaviours; "0 blocked
      requests" needs the existing counter (F-024 or the session block hook) named. Spec is at 7 ACs, so a
      split is not possible; keep, but name the counter and the forced-colours method
      (`page.emulateMedia({ forcedColors: 'active' })`).
    - Suggested change: name them in the Test plan row.

13. **Art mount names: two library files** (nice)
    - Where: Data and interfaces "Mounted in `features/library/library-screen.tsx`"
    - Problem: the proposal says `library-view.tsx`; both exist. Folded into finding 2; the fix there settles it.
    - Suggested change: see finding 2.

### Questions for the learner (not defects)
- **Background art switch moved to F-034 (known deviation).** Fable put the switch in step 1; the drafter moved
  it to F-034. Consequence to weigh: with step 1 alone, a reader who likes the Japanese colours but finds the
  Library art too busy (Fable's "Calm" risk, Sakura Dusk especially) has no way to keep the palette and drop the
  art; the only choice is Classic, which drops both. Fable's guard for that risk was the switch. If no, the
  window between F-033 and F-034 is the exposure; if yes, add a `libraryArt` field and one AC for off.
  The drafter's recommendation (no) is defensible.

### Fixed since the previous round
- First round; nothing to compare.
