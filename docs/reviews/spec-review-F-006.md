# Spec review: F-006 Zoom and fit

## Round 2 — 2026-11-21
Verdict: READY FOR APPROVAL (0 blockers, 0 should, 0 nice)

All Gate 1 items pass (AC-3 is now observable through `getZoomFactor()` and `visualViewport.scale`). The `modalOpen` store is concrete enough for F-022 to set.

### Fixed since the previous round
- 1 AC-3 visual zoom limits: fixed.
- 2 Wheel with horizontal-only overflow: fixed (Input map and Edge cases).
- 3 Input map gaps and the panel flag: fixed (`modalOpen` store; F-022 adds the `Ctrl+,` row itself).
- 4 AC-2 canvas width versus the cap: fixed (`min(..., cap)`).
- 5 `depends_on` omits F-005: fixed.

## Round 1 — 2026-11-21
Verdict: NEEDS CHANGES (1 blocker, 4 should, 0 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | Small print; gap finding 8 |
| ACs Given/When/Then, observable | fail | AC-3 "the visual zoom limits are 1-1" can't be read by a test (finding 1) |
| No vague words | pass | Numbers, step list |
| Error/empty/loading states | pass | AC-3 no book and loading; invalid `defaultZoom` in AC-6 |
| Edge cases | pass | Wide pages, canvas cap, narrow window, RTL |
| Both directions | pass | AC-1 and AC-4 both directions; RTL scrolling rule |
| Saved data via F-000, section 8.1 | pass | `defaultZoom` through the shared module; per-field fallback |
| Keys/mouse vs input map | pass | The spec defines the new Input map; checked against F-004's (finding 3) |
| Page numbers | n/a | |
| Out of scope listed | pass | |
| Test plan maps every AC | pass | fixtures exist (`rtl.pdf`, `DeepWork.pdf` ...) |
| Dependencies ready/done | n/a | F-023, F-024 drafts built first; F-004 done |
| Open questions empty | pass | "(none)" |

### Findings
1. **AC-3: visual zoom limits aren't observable** (blocker)
   - Where: AC-3, "the visual zoom limits are 1-1"
   - Problem: Electron has no getter for visual zoom limits, so no test can check it.
   - Suggested change: "...then `webContents.getZoomFactor()` stays 1, `window.visualViewport.scale` stays 1, and the page box and canvas sizes are unchanged."
2. **Wheel when the spread overflows only horizontally** (should)
   - Where: Input map, "Overflows" column for wheel `deltaY`: "Scroll vertically ... never turns the spread"
   - Problem: with only horizontal overflow there is nothing to scroll vertically, so the wheel does nothing. `←`/`→` have a rule for "overflows only vertically"; the wheel has none for the other case.
   - Suggested change: "If the spread doesn't overflow vertically, wheel `deltaY` acts as in Fits."
3. **Input map gaps and the "panel open" flag** (should)
   - Where: Input map, "While a dialog or panel is open"; F-022 Data ("new row `Ctrl+,` ... added to F-004's table with F-006's update")
   - Problem: F-006 is done before F-022, so its table lacks `Ctrl+,`. And no spec names the flag the key and wheel handlers read while the panel is open; F-006 is built first and can't test it.
   - Suggested change: F-006 Data: "A renderer flag `modalOpen` (store) is read by the key and wheel handlers; F-022's panel sets it. Tested here with a stub that sets it." F-022 adds its `Ctrl+,` row itself at its Gate 2.
4. **AC-2: canvas pixel width versus the cap** (should)
   - Where: AC-2, "at every zoom each canvas has `round(cssWidth x devicePixelRatio)` pixels across (F-002 cap applies)"
   - Problem: at 400% the cap makes the equality false; the tester must guess.
   - Suggested change: "...`min(round(cssWidth x devicePixelRatio), cap)` pixels across".
5. **`depends_on` omits F-005** (should)
   - Where: front matter; Data (`defaultZoom` is read through the settings store F-005 creates)
   - Suggested change: `depends_on: [F-023, F-004, F-024, F-005]`; the build order already puts F-005 first.

### Cross-spec checks
- Against F-004's Input map: every row is kept or intentionally changed (`Ctrl+Wheel`, wheel accumulation). F-004 AC-4 (10 events of `deltaY` 100 within 150 ms gives one change) still holds with the threshold of 100 plus the 200 ms limit.
- AC-1 cites "F-003's (AC-5)" for the fit-spread layout; F-003 AC-5 is the mixed-height pair case. Acceptable.
- Backlog `-> F-006` items (3 from code-review-F-004) are all in Scope and AC-7.

### Fixed since the previous round
- First round.
