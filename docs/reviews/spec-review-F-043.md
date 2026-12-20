# Spec review: F-043 Evening theme by the clock

## Round 1 — 2026-12-20
Verdict: READY FOR APPROVAL (0 blockers, 3 should, 1 nice), after the product-owner answers the five questions.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | product spec 3 "long sessions, often in the evening"; 2 Vision "theme that suits the time of day" |
| Every AC Given/When/Then, observable | pass | AC-1 table, `data-theme`, `settings.json` fields |
| No vague words | pass | 60 s, 150 ms, exact strings |
| Error/empty/loading states | pass | AC-5 equal times; AC-6 bad values, read-only |
| Edge cases | pass | sleep, clock change, DST, equal theme |
| Both directions | n/a | colour only; no layout or navigation |
| Saved data via F-023, 8.1 | pass | three flat fields, per-field default, no bump, read-only |
| Keys vs input map | pass (n/a) | "no input-map key" |
| Page numbers D16 | n/a | no pages |
| Out of scope listed | pass | |
| Test plan maps every AC | pass | page clock already used in `highlights-export.spec.ts` |
| Dependencies ready/done | pass | F-005, F-022, F-023, F-033 done |
| Open questions empty | pending | 5 questions |

### Findings
1. **AC-5 bundles seven behaviours** (should)
   - Where: AC-5 (row, time fields, apply at once, save, equal times, "Theme (daytime)" text, keyboard).
   - Suggested change: split into "the evening row and fields, saved across restart" and "equal times message and the daytime Theme row text"; merge AC-7 (local only) into AC-2's "no request" check to stay at 7.
2. **Native time input and the Windows locale** (should)
   - Where: AC-5 "fields show 20:00 and 07:00".
   - Problem: `type="time"` shows "08:00 PM" under a 12-hour locale; a text assertion passes or fails by machine.
   - Suggested change: "the inputs' `value` is `20:00` and `07:00`".
3. **Override clearing is only half tested** (should)
   - Where: The rule "cleared ... when the three evening settings change"; AC-3 tests only boundaries.
   - Suggested change: add to AC-3: "when I then change `Evening theme` to Sepia, the override is gone and Sepia is shown".
4. **Both directions** (nice): write "n/a, colour only" under Edge cases so the reviewer need not infer it.

### Fixed since the previous round
- First round.
