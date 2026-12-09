# Spec review: F-005 Themes: Light, Sepia and Dark

## Round 2 — 2026-11-21
Verdict: READY FOR APPROVAL (0 blockers, 0 should, 0 nice)

All Gate 1 items pass, including "Open questions empty".

### Fixed since the previous round
- 1 Scanned pages in Dark: fixed (option a recorded; scanned filter `brightness(0.7) contrast(0.95)` to start).
- 2 Filter values in AC-4/AC-5: fixed (tests read the tokens).
- 3 Store filled before F-026's reopen: fixed.

## Round 1 — 2026-11-21
Verdict: NEEDS CHANGES (1 blocker, 2 should, 0 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | Product spec section 1, criteria 6 and 7 |
| ACs Given/When/Then, observable | pass | AC-1..5: `data-theme`, `aria-pressed`, computed `filter`, luminance |
| No vague words | pass | 0.25 luminance, 4.5:1, hex values |
| Error/empty/loading states | pass | AC-4 placeholders; AC-2 invalid `"purple"` |
| Edge cases | pass | Read-only, theme change mid-render, wide pages, error placeholder |
| Both directions | n/a | Theme doesn't touch layout |
| Saved data via F-000, section 8.1 | pass | `theme` registered with F-023's `settings`; per-field fallback |
| Keys/mouse vs input map | pass | AC-1 uses `Tab`/`Enter`/`Space` on buttons only (F-004 rule) |
| Page numbers | n/a | |
| Out of scope listed | pass | |
| Test plan maps every AC | pass | fixtures exist |
| Dependencies ready/done | n/a | F-023, F-024 are drafts built first |
| Open questions empty | fail | Open question 1 (finding 1) |

### Findings
1. **Open question: scanned pages in Dark** (blocker, needs the learner)
   - Where: Open questions 1; AC-5 and Data (`--page-filter-scanned`) depend on the answer
   - Problem: Gate 1 requires none; AC-5's expected filter is undefined until chosen.
   - Suggested change: the learner picks (a), (b) or (c). With the recommended (a), delete the question and write in Data: "Dark's scanned-page filter starts at `brightness(0.7) contrast(0.95)`; the final value goes into `tokens.md`."
2. **AC-4/AC-5 compare to "Dark's text-page filter" without a value** (should)
   - Where: AC-4, AC-5, Data ("starts at `invert(0.88) hue-rotate(180deg)` and is tuned")
   - Problem: the tester can't write the expected string while the value may be tuned.
   - Suggested change: "...is the value of the `--page-filter` token" and have the test read the token instead of a literal.
3. **F-026's reopen must wait for the store** (should)
   - Where: Data, "filled once ... before the app's first render"
   - Suggested change: add "and before F-026's reopen starts" (see F-026 finding 1).

### Cross-spec checks
- `theme` ownership and validator match the release doc. F-022 writes it through this feature's setter.
- Toolbar order is consistent: F-006 Zoom before Theme, F-005 Theme before Direction, F-022 Settings last.

### Fixed since the previous round
- First round.
