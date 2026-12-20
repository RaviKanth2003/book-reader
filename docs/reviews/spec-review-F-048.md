# Spec review: F-048 Highlights panel by chapter and colour

## Round 1 — 2026-12-20
Verdict: NEEDS CHANGES (1 blocker, 4 should, 2 nice)

Key clash check: F-048 adds no key ("no key"); its one key-related text is the hint line naming `J`/`K` (F-047). Colour buttons are buttons: `Space`/`Enter` toggle them, every other key (`1`-`5`, `J`, `K`, `N`) still reaches the global handler under F-004's focused-button rule, which is what AC-4 needs. No clash.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | "turns a long flat list into study notes"; §1 "find them again" |
| ACs Given/When/Then, observable | fail | AC-7 "a line under the list's end, or the header tooltip" (two outcomes, finding 1); AC-4 recolour result (finding 2); AC-1 last sentence (finding 3) |
| No vague words | pass | sizes in px, counts, timings given |
| Error, empty, loading states | pass | AC-2 (late/failed outline), AC-3 no match, AC-7 states |
| Edge cases listed | pass | broken outline entries, two chapters on a page, `changed`, long titles |
| Both reading directions | pass | UI: "order is page order in both directions"; `dir="auto"` |
| Saved data through F-000 | n/a | "No IPC, no preload, no saved data"; AC-5 checks bytes unchanged |
| Keys checked against input map | pass | no new key (see above) |
| Page numbers 1-based (D16) | pass | group by `chapterAt(chapters, page)`; labels from F-040 |
| Out of scope listed | pass | seven lines |
| Test plan maps every AC | pass | all seven rows; fixtures exist (`outline.pdf` chapters Preface 2-3, Part One 4-7, Part Two 8, checked against the FIXTURES.md outline: Broken entry and Website have no page, so F-038's rule gives exactly these three) |
| Dependencies ready or done | pass (chain) | F-010, F-013, F-016, F-029, F-038, F-040 ready/done; F-047 is `draft` and reviewed in the same round |
| Open questions empty | pass (with note) | six "Questions" with recommended answers; none for the learner |

### Findings
1. **The keys hint is "a line, or the tooltip"** (blocker)
   - Where: Scope last line "One line in the panel naming F-047's keys"; AC-7 "A line under the list's end, or the header tooltip, names the keys: `J / K: next / previous highlight`"; F-047 UI "the highlights panel's header tooltip line is F-048's to add ('`J` / `K`: next / previous highlight')".
   - Problem: three places, two placements, two spellings. A test cannot assert "A or B", and a header tooltip is invisible to most readers (F-047 Q3 relies on it to make the keys findable).
   - Suggested change: choose one: "A quiet line (`--text-xs`, `--text-muted`) below the colour row reads `J / K: next / previous highlight`; shown whenever the list is shown." Use the same string in F-047's UI section and add the line to the AC-7 Then.
2. **AC-4 recolour: the focus result is not observable** (should)
   - Where: AC-4 "E leaves the list, the body shows AC-3's empty sentence for Pink and the focus rule is F-010's rule after a delete (`focusAfterDelete`)".
   - Problem: recolouring is not a delete, and the focus was on the page, not in the list. The tester cannot tell what "the rule" yields.
   - Suggested change: "...then E leaves the list, the body reads `No Pink highlights in this book.` with `Show all`, and `document.activeElement` is unchanged (the page layer, not a panel row)." If focus was in the list when `1` was pressed, say where it goes.
3. **AC-1 offset sentence asserts nothing** (should)
   - Where: AC-1 "Given `highlight-text.pdf` with `pageOffset: 2` (F-040), then nothing about grouping changes the labels the rows show."
   - Problem: no expected text, and `highlight-text.pdf` has no outline, so no header shows either.
   - Suggested change: "Given `outline.pdf` with `pageOffset: 2` in its book file, then row A reads as F-040 shows it for an offset book and the headers are unchanged." Give the exact row text from F-040.
4. **Tab order contradicts the panel as built and the UI line** (should)
   - Where: AC-6 "`Tab` order is: close button, export button, the five colour buttons, the list" vs UI "the header (`Highlights (n)`, export, close)"; `highlights-panel.tsx` renders export before close.
   - Problem: the AC would fail on the first run, or force the builder to reorder buttons F-010 shipped.
   - Suggested change: "export button, close button, the five colour buttons, the list".
5. **Header text for the "no match" state is missing** (nice)
   - Where: AC-3 Lavender case.
   - Problem: the empty body is given, the panel header is not (`Highlights (0 of 5)`?).
   - Suggested change: add "and the panel header reads `Highlights (0 of 5)`".
6. **Heading semantics** (nice)
   - Where: AC-7 "Chapter headers are headings (not buttons)".
   - Problem: heading level and its role inside a windowed list the arrow keys skip are not stated.
   - Suggested change: name `role="heading"` `aria-level="3"` (or the planner's choice) and say headers are not in the arrow-key stops, as AC-6 already says.

### Fixed since the previous round
- First round.
