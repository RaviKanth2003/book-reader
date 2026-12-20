# Spec review: F-046 Turn a page by hand, step 2: the button and reading scans again

## Round 1 — 2026-12-20
Verdict: NEEDS CHANGES (1 blocker, 5 should, 1 nice). The button advice is mostly testable as written; the blocker is a gap in the OCR re-read.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | Principle 6; idea 9 |
| Every AC Given/When/Then, observable | pass with notes | AC-2 opacity timing, AC-4 hedge, AC-6 "exactly one" (findings 3, 4, 5) |
| No vague words | pass | |
| Error/empty/loading states | pass | AC-4 Library and broken page; AC-6 waiting state |
| Edge cases | pass with notes | focus after re-pairing has no AC (finding 6) |
| Both reading directions | pass with notes | AC-2 "mirror" (finding 3) |
| Saved data | n/a | none of its own |
| Keys vs input map | pass | no key; pointer row at Gate 2 |
| Page numbers D16 | pass | `turnPage(page, ...)` 1-based; label only for the name |
| Out of scope listed | pass | |
| Test plan maps every AC | fail | OCR delay hook does not exist (finding 5) |
| Dependencies ready/done | fail (sequencing) | F-041 is `draft`, F-044 is `draft`; F-045, F-019, F-025, F-040 are ready or done |
| Open questions empty | pass | |

### Split check
No AC from the old single spec is orphaned except the broken-page turn (see F-044 review, finding 1). F-046 AC-1's 12 presses repeats F-044 AC-5 at the button layer on purpose. F-046 AC-6's last sentence (F-045 peek canvas of a turned page) is not about OCR; it sits there only to use up F-044's edge case.

### Advisor's button advice: is it testable?
- Faint over its page (0.4), full in the corner or on focus (1), 0 elsewhere: testable (AC-2 gives the three values, the 72 × 72 px area, the focus case). Gaps: the 150 ms fade (finding 3) and "hover of the button" outside the 72 px area is in UI but not in AC-2.
- Not under F-041's toolbar: testable as a static check (AC-4: boxes do not intersect, at least 8 px under). The dynamic behaviour is not specified (finding 2).

### Findings
1. **A turned page is never read again after a restart or an Off period** (blocker, product decision)
   - Where: The rules, OCR; Data and interfaces "a result carries the turn it was read at"; F-019 "the queue restarts from the cache" and `ocr:get` "a result → done".
   - Problem: the turn a result was read at lives only in memory. If the app closes while the re-read waits, or the setting is Off when the page is turned and later Automatically, the stale `page-<n>.json` (read upside down) counts as done and is never replaced. The reader sees a turned page with the old text. The spec says "With the setting Off ... the old text stays" but not what happens later.
   - Suggested change (decide): either (a) accept it and say so in Scope and Edge cases, with a backlog item "OCR file records its turn", or (b) record the turn in the OCR file (`OcrPage` and `src/main/ocr` change, which the spec says it avoids) and treat a page as done only when file turn equals shown turn. Add one AC for whichever is chosen.
2. **Fullscreen: the button can move out from under the pointer** (should, product decision)
   - Where: UI "In F-041's fullscreen ... the button moves down"; F-041 shows the toolbar within 48 px of the top edge and hides it after 1,500 ms.
   - Problem: the button's resting place (8 px under the page top) is inside the 48 px zone. Pointer on it shows the toolbar, the button moves below; leave the zone and the toolbar hides, the button moves back up under (or away from) the pointer. A press can land on the page. AC-4 checks only the static boxes.
   - Suggested change: a rule for the moving case, e.g. "while the pointer or focus is on the button, the toolbar state does not change the button's place", and an e2e step (pointer on the button, wait 2 s, the button box is unchanged and a click turns the page).
3. **AC-2 timing and rtl wording** (should)
   - Where: AC-2 "the sides mirror with the pages"; "Fade 150 ms".
   - Problem: opacity read during the fade gives in-between values; "mirror" does not say which corner page 1 of `rtl.pdf` gets (right-hand page is the lower number in rtl, so the right corner is the outer corner of the right page in both directions).
   - Suggested change: "read after 300 ms (or with reduced motion)"; and state for `rtl.pdf` [2, 3]: page 2 (right) button top right, page 3 (left) button top left.
4. **AC-4's conditional link test** (should)
   - Where: AC-4 "the test reads both boxes and picks the turn; if none overlaps, the unit test of the layer order stands alone".
   - Problem: a test that may silently skip is not a test; the builder decides what passes.
   - Suggested change: name the turn and the link of `links.pdf` page 1 whose area lies under the corner (checked once against the generator's link boxes), or drop the e2e and keep the unit test.
5. **OCR test hooks and counts not defined** (should)
   - Where: AC-6 "`setOcrDelay`, or the existing one F-019's tests use"; "exactly one new result is saved".
   - Problem: no OCR delay hook exists in `test-hook.ts`, `shared/e2e.ts` or `e2e/helpers/ocr.ts`; F-019 names none. "Exactly one saved" has no observable (count of `ocr:save` calls? `createdAt` changes?).
   - Suggested change: name `setOcrDelay(ms)` (delays the next recognition, like `setOutlineDelay`) in Data and interfaces and the test hook; define "one result" as the `createdAt` of `page-2.json` changing once and the count of saves in a hook counter.
6. **Focus after a re-pair has no AC** (should)
   - Where: Edge cases "focus stays on the turned page's button"; AC-3 "keeps the focus on it".
   - Problem: AC-3 turns a page in `outline.pdf`; if the turn makes the page wide the spread re-pairs and the page component may remount, losing focus. The only focus assertion is on a plain turn.
   - Suggested change: add to AC-3 "turn page 3 of [2, 3] by 90°: page 3 is alone and its button has focus". Also name the spread for the label example (page 3 is labelled "ii" in `outline.pdf`, so `Turn this page (page 3)` is only right for a book without labels; use page 4 → "1").
7. **Peek assertion hides in an OCR AC** (nice)
   - Where: AC-6 last sentence.
   - Suggested change: move it to AC-4 (peek) or its own AC-7.

Dependency note (not a finding): F-046 cannot be set `ready` before F-041 and F-044 are `ready` (build order handles the build).

### Fixed since the previous round
- First round.
