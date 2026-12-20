# Spec review: F-049 Search result list with snippets

## Round 1 — 2026-12-20
Verdict: NEEDS CHANGES (1 blocker, 4 should, 3 nice)

Key clash check: F-049 adds no key. It relies on existing ones: `F3`/`Shift+F3`, `Enter` (F-014), `Escape` (F-014 closes the box; F-049 adds "in the list: close the list, focus to the input"), `Home`/`End`/`ArrowUp`/`ArrowDown` inside the list. `Home`/`End` and the arrows are already row-focus keys in `features/highlights-panel/use-row-focus.ts`, so the global first/last-spread meaning (F-004) is already overridden there; F-049 must do the same (finding 5). `J`/`K` keep working beside the panel (F-047). The `Escape` input-map row (v0.2: "with focus in the panel, closes the panel") already fits; the draft's Gate 2 text updates it.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | "stepping through 140 matches one by one is the slowest part"; §1 |
| ACs Given/When/Then, observable | pass (with should items) | AC-1..AC-7; weak spots in findings 2, 3 |
| No vague words | pass | 30/60/80/180 characters, 76 px, 40 rows, 20 MB |
| Error, empty, loading states | pass | AC-3 (running, cap, no match, no query), AC-4 (skipped, failed pages) |
| Edge cases listed | pass | many matches on a page, long label, RTL, cancelled search |
| Both reading directions | pass | AC-5 Hebrew snippet, "list is in page order in both directions" |
| Saved data through F-000 | n/a | "No IPC, no preload, no saved data"; snippets in memory only |
| Keys checked against input map | pass (with should item) | see above; finding 5 |
| Page numbers 1-based (D16) | pass | rows show label and number from `usePageLabels` |
| Out of scope listed | pass | seven lines |
| Test plan maps every AC | pass | seven rows; fixtures `outline.pdf`, `javabook.pdf`, `mixed-scanned.pdf`, `ocr-text.pdf`, `broken-page.pdf`, `rtl.pdf`, `two-pages.pdf` exist |
| Dependencies ready or done | pass (chain) | F-010, F-014, F-020, F-037, F-039, F-040 ready/done; F-048 `draft`, same round |
| Open questions empty | pass (with note) | five "Questions" with recommended answers; none for the learner |

### Findings
1. **Does the list stay open or close with the box?** (blocker)
   - Where: Questions 3 "after that it remembers how I left it for the rest of the session (memory only)"; Data `listOpen: boolean ... reset with the box`; AC-3 "When I close the search box ... then the panel closes too".
   - Problem: three statements disagree. If the box close resets `listOpen`, nothing is remembered; if the list is remembered, the second search should reopen it. The builder has to guess, and no AC tests either reading.
   - Suggested change: choose. Option A (no memory): delete the second half of Q3 and say "the list never opens by itself". Option B (memory): `listOpen` is kept in the store outside the box's reset, and add an AC line: "Given I left the list open and closed the box, when I open the box and search again, then the panel opens when the first match arrives."
2. **AC-1 does not say how many rows to expect** (should)
   - Where: AC-1 "as many rows as the box's count says (`searchState().count`)".
   - Problem: equal-to-itself check; a bug that drops matches from both would pass.
   - Suggested change: "`Page 6` has exactly 1 match (`outline.pdf` has one heading per page), so the panel shows 1 row, `Search results (1)`, and the count reads `1 of 1`." The `Page` query in AC-2 can keep the equality form.
3. **AC-3 sampling can pass without the search ever running** (should)
   - Where: AC-3 "five samples taken 200 ms apart" on `javabook.pdf`, `the`.
   - Problem: if the pass ends in under 1 s, samples 3-5 compare equal finished lists and the "while running" claim is untested.
   - Suggested change: "...at five samples taken 200 ms apart while the box still shows its spinner (the test asserts the spinner is present at the fifth sample; if the search is faster, the fixture or the test hook's per-page delay is slowed)". Name the hook if one exists.
4. **How the original text reaches the runner is left to the planner** (should)
   - Where: "Build order": "`doc.getPageText` returns only the normalized text today: the planner decides ... (Advice needed)". No "Advice needed" section exists in the spec.
   - Problem: this touches `pdf/` and the F-014 pass, and fixes the ABI between renderer and `pdf/`; it also decides whether "no second extraction per page" is achievable. It should be settled at Gate 1, not left open.
   - Suggested change: the product owner records the planner's answer in the spec: for example "`getPageText` returns `{ normalized, original, map }`, the runner keeps `original` only for the page it is searching", and the "Data and interfaces" lists the changed signature.
5. **Keyboard toggles of other panels while the list is open** (should)
   - Where: AC-6 covers "opening Contents, Highlights or Bookmarks from the toolbar".
   - Problem: `Ctrl+Shift+C`, `Ctrl+Shift+H`, `Ctrl+Shift+B` also set `sidePanel`; their toggle behaviour when `'search'` is current (open the other, or close) is not said, and `Home`/`End` in the list vs F-004's first/last spread is not said.
   - Suggested change: add to AC-6: "`Ctrl+Shift+H` with the list open closes the list and opens Highlights; pressing it again closes Highlights" and "`Home`/`End` with focus in the list move the focus to the first/last row and do not turn the page" (as F-010's rows do).
6. **`snippetOf` return shape vs the `…`** (nice)
   - Where: "Data and interfaces" `{ before, match, after }`; "The snippet" "gets `…`".
   - Problem: whether `…` lives inside `before`/`after` strings is not stated; AC-5's "at most 180 characters" depends on it.
   - Suggested change: "`before` starts with `…` and `after` ends with `…` when cut; the 180 limit counts them".
7. **"The reading area refits once" has no observable** (nice)
   - Where: AC-6.
   - Suggested change: "the reading area's width changes once (the test hook's layout counter, or `renderedPages()` unchanged)"; or drop the sentence.
8. **Memory sample on `javabook.pdf` must not overlap other runs** (nice)
   - Where: AC-7 "within 20 MB ... `app.getAppMetrics()`".
   - Suggested change: add "(`@slow`, runs alone, per the one-full-e2e rule)" to the AC-7 test-plan row.

### Fixed since the previous round
- First round.
