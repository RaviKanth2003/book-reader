# Spec review: F-041 Fullscreen reading

## Round 1 — 2026-12-20
Verdict: NEEDS CHANGES (1 blocker, 3 should, 1 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | Principle 2 "The interface steps back while I read"; backlog 2026-11-20 |
| Every AC Given/When/Then, observable | pass | AC-1..AC-8; hooks `fullscreen()`, `controls()`, `data-fullscreen` |
| No vague words | pass | 48 px, 80 px, 1,500 ms, 150 ms, 2 px, 4.5:1 |
| Error/empty/loading states | pass | AC-5 (Library, empty, loading); non-boolean/foreign sender AC-6 |
| Edge cases | pass | single-page mode, panels, F-037/F-038/F-039 rows, crash reload |
| Both reading directions | pass | AC-3 "`rtl.pdf`: the same, with the arrows mirrored" |
| Saved data via F-000, 8.1 | pass (n/a, no saved data) | "No saved data"; AC-7 proves `session.json` untouched |
| Keys vs input map | pass | `F11` clash check by grep; `Escape` becomes last step (matches app-events: library Escape is the last today) |
| Page numbers D16 | pass (n/a) | no page stored; edge case "current page is kept (D16)" |
| Out of scope listed | pass | "Out" section |
| Test plan maps every AC | pass | table, fixtures all exist |
| Dependencies ready/done | pass | F-037..F-039 `ready`, rest done |
| Open questions empty | pending | 6 questions, product-owner to answer; not counted below |

### Findings
1. **AC-1 contradicts the quiet-test route** (blocker)
   - Where: AC-1 "main's window reports `isFullScreen() === true`" vs Data and interfaces "Quiet test windows (C-005)": main "does not ask Windows for a real fullscreen window".
   - Problem: if Question 1 is answered "yes" (recommended), `isFullScreen()` is false in every e2e run, so AC-1 cannot pass; the builder would have to guess which one gives way.
   - Suggested change: AC-1 "then `window.__bookReaderTest.fullscreen()` is `true`, `<html>` has `data-fullscreen` and the window's bounds equal the display's bounds (in a normal run main's `isFullScreen()` is `true`; the unit test with the fake window proves `setFullScreen(true)` was called)". Same for the "leave" half.
2. **Eight ACs** (should)
   - Where: Acceptance criteria; `docs/process.md` section 3 "3-7 ACs. More than 7: split the feature". F-040 passed at 8, so this is a known soft spot.
   - Problem: AC-1 (enter, three ways out, bounds, maximized, repeat) and AC-8 (fit, three themes, reduced motion) each bundle several behaviours.
   - Suggested change: merge AC-8's fit line into AC-2 (it is about the reading area) and move the theme/contrast/reduced-motion line to the "look" of AC-2; or ask the product-owner to accept 8 as with F-040.
3. **First-time toast has no AC** (should)
   - Where: UI "First time in a session: a toast ... once per app session".
   - Problem: a rule with a count ("once") and exact text, but no test line; the builder may skip it.
   - Suggested change: add to AC-1: "the first entry in a session shows the toast `Press Esc or F11 to leave fullscreen`; a second entry in the same session shows none".
4. **Edge strips overlap other hover areas** (should)
   - Where: The rules ("80 px side strip", "48 px" top/bottom) vs F-044 corner area (72 x 72 px) and F-045 link areas near page edges.
   - Problem: in fullscreen the page corner is also inside a side strip; which wins is not said (arrow shows plus Turn button shows is fine, but a link area under the strip may not get its click).
   - Suggested change: one line: "the strips only fade arrows and rows in; they take no clicks of their own except the arrows' own (pointer events stay on the page and the links)".
5. **Wording** (nice)
   - Where: AC-4 "(the order in `docs/releases/v0.2.md` ... after 'closes the library')". The release doc's Escape row does not list "closes the library" (it is in `app-events.ts`).
   - Suggested change: cite `app-events.ts` for that step too.

### Fixed since the previous round
- First round.
