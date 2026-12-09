# Spec review: F-003 Book spread

## Round 2 — 2026-11-20
Verdict: READY FOR APPROVAL (0 blockers, 3 should, 2 nice)
Decision (2026-11-20, learner): all round 1 and round 2 findings accepted and applied; status set to `ready`.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need from the product spec | pass | "my PDF shown as an open book, two pages side by side with the cover on its own": principle 1, F-003 in §5 |
| Every AC uses Given / When / Then and is observable | pass | AC-1 to AC-7: spread lists, slot sides, pixel tolerances, screenshots |
| No vague words in ACs | pass | expected lists named, "at most 1 px", "within 1%", 900 CSS px threshold |
| Error, empty and loading states covered where they apply | n/a | no book open and failing pages are F-001 and F-002; this feature lays out whatever sizes it is given |
| Relevant edge cases listed | pass | one and two pages, wide at 2 / last / after a pair / twice in a row, two-up scan, rotated |
| Both reading directions considered | pass | AC-1, AC-2, AC-4, AC-7 say "in both directions"; sides defined for RTL; toolbar toggle in AC-4 |
| Anything saved goes through F-000 | pass | "Nothing is saved by this feature"; direction is a session setting |
| Keys, mouse, wheel checked against the input map | pass | direction toggle has no shortcut; stated here and in F-004's map |
| Page numbers stored as PDF page indexes | pass | all spreads and slots use 1-based page numbers; current page rule in "Rules" |
| Out of scope is listed | pass | zoom, render window, saved direction, flip animation |
| Test plan maps every AC to a test type and a fixture | pass | all 7 rows; `mixed-sizes.pdf` is in "Still missing" and counts as existing; synthetic lists are allowed for unit tests |
| Dependencies are `ready` or `done` | pending | F-002 is `draft`; clears when the learner sets it `ready`. Not counted. See finding 2 about a missing dependency |
| Open questions is empty | pass | "(none)" |

### Findings
1. **A lone page's position and size in `layoutSpread` are not defined** (should)
   - Where: Data and interfaces `layoutSpread`; "Rules" (sides); AC-4 "the cover is on the right half"
   - Problem: `layoutSpread` is described as "scaled to fit inside `area` minus `margin` ... and centered", which fits pairs and centered pages. A one-slot spread with side `right` (cover) or `left` (last page) has no stated geometry: is it sized like a page in a pair so it doesn't jump in size between the cover and [2, 3], and does it touch the spine? The e2e check "right half" can pass or fail depending on the guess.
   - Suggested change: "A lone page with side `left` or `right` is laid out as if its missing partner had the same size: same scale as in a full pair, touching the center line (gutter / 2), the other half empty. Centered pages use the whole area." Add one `layoutSpread` unit case for a lone `right` page.
2. **`depends_on` leaves out F-001, which supplies the toolbar and the open flow** (should)
   - Where: front matter `depends_on: [F-002]`; UI "Toolbar toggle"; Test plan (every e2e loads a book); `docs/releases/v0.1a.md` table
   - Problem: The reading-direction toggle lives in the toolbar that F-001 creates (D18), and the e2e tests need a book opened. The spec can't pass Gate 2 without F-001, but Gate 1's dependency check would not notice.
   - Suggested change: `depends_on: [F-001, F-002]`, and the same in the "Depends on" column of the release table.
3. **e2e tests have no way to show a given page** (should)
   - Where: AC-4 "while [2, 3] is shown", AC-6 "when page 168 is shown", AC-7 "the current page"; Test plan
   - Problem: Navigation (F-004) is built after this feature, yet the e2e cases must show page 168 or [2, 3]. Nothing says how, so each tester invents a hook.
   - Suggested change: "e2e tests set the current page through the test hook defined in F-001 (`setCurrentPage(n)`)" and add the sentence to the test plan.
4. **AC-4 says the cover and page 106 "move" while [2, 3] is shown** (nice)
   - Where: AC-4
   - Problem: Neither page is on screen then, so only the unit test on `slots` can show it, and the AC mixes two e2e checks with a unit check.
   - Suggested change: "...then page 2 is on the right and page 3 on the left; `computeSpreads` for the same book in right-to-left puts the cover on the left and page 106 on the right."
5. **`rotated.pdf` has an edge case but no test row** (nice)
   - Where: Edge cases "wideness uses the size after rotation"; Test plan
   - Problem: Nothing checks it. The synthetic size lists already cover it if one case says so.
   - Suggested change: Add to the AC-2 unit row: "pages given as 800 x 600 after rotation count as wide".

### Fixed since the previous round
- 1 (lone page sides, no layout function): fixed (`slots` with sides, `layoutSpread`, "Sides" rules for both directions). Lone-page geometry is still loose, see finding 1
- 2 (direction switch undefined): fixed (toolbar toggle per D18, session setting, AC-4 covers the toggle)
- 3 (success criterion 4 had no AC): fixed (AC-6, `buffalo-nationalism-1.pdf` page 168, 1% tolerance)
- 4 (tolerances, gutter, area): fixed (1 px, 8 px gutter, 24 px margin, 48 + 48 px bars; `mixed-sizes.pdf`)
- 5 (expected lists, wide positions): fixed (AC-2 names pages 168 and 185; checked against the rules: [166, 167], [168], [169, 170] ... [183, 184], [185], [186, 187] ... [238, 239]; AC-1 lists also correct); synthetic cases listed
- 6 (current page, direction memory): fixed ("Current page" rule; "session setting that starts as left-to-right")
- 7 (page-size source for unit tests): fixed (synthetic lists in the test plan)
- 8 (viewport wording, both directions on AC-7): fixed (AC-7 "reading area", "in both directions"). Note: AC-7 says "reading area", which equals the content width in v0.1a

## Round 1 — 2026-11-20
Verdict: NEEDS CHANGES (3 blockers, 4 should, 1 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need from the product spec | pass | "my PDF shown as an open book, two pages side by side with the cover on its own" matches principle 1 and F-003 in §5 |
| Every AC uses Given / When / Then and is observable | pass | all 7 have the three parts; observable as spreads lists and screenshots |
| No vague words in ACs | pass with gaps | AC-6 "centered" and "same displayed height" have no tolerance (finding 4); AC-3 gives no expected lists (finding 3) |
| Error, empty and loading states covered where they apply | n/a | no book open and failing pages are F-001 and F-002; this feature lays out whatever sizes it is given |
| Relevant edge cases listed | pass | one and two pages, two wide pages in a row, two-up scan, rotated, resize across 900 px |
| Both reading directions considered | pass with gaps | AC-5 and Edge cases; but how the direction is switched is undefined (finding 2) and where a lone page sits in RTL is undefined (finding 1) |
| Anything saved goes through F-000 | pass | "Nothing is saved by this feature"; direction is a global setting not remembered in v0.1a, see finding 6 |
| Keys, mouse, wheel checked against the input map | n/a | no input of its own; a direction switch would add a command (finding 2) |
| Page numbers stored as PDF page indexes | pass | "Current position is a page index (D16); the current spread is derived from it, never stored"; spreads in ACs are 1-based |
| Out of scope is listed | pass | zoom, render window, per-book direction, flip animation |
| Test plan maps every AC to a test type and a fixture | pass | all mapped; `rtl.pdf` is in "Still missing" and counts as existing. See finding 7 on where page sizes come from |
| Dependencies are `ready` or `done` | pending | F-002 is `draft`; clears when the learner sets it `ready`. Not counted |
| Open questions is empty | pass | "(none)" |

### Findings
1. **The spread data can't express which half a lone page sits on, and there is no layout function** (blocker)
   - Where: Data and interfaces `Spread = { pages, displayOrder }`; UI "A page that is shown alone sits on its natural side: right half for the cover in left-to-right, centered for wide pages"; Scope "Fitting the spread into the window"
   - Problem: `displayOrder: number[]` lists pages, so a one-page spread can't say "right half, left half empty" (the cover in LTR) or "left half" (the cover in RTL, AC-5). For a lone last page ([106] in `Build+Your+API+with+Spring.pdf`) or the unpaired page before a wide page, the UI says nothing: the builder has to guess. The fitting math (AC-6) is real logic, but the interface lists no pure function for it, against `CLAUDE.md` "logic is separate from drawing".
   - Suggested change: Extend the type to `Spread = { pages: number[], slots: Array<{ page: number | null, side: 'left' | 'right' | 'center' }> }` (or equivalent), and state the rule: in LTR a lone non-wide page sits on its natural side (cover: right half; last or unpaired page: left half), wide pages and all pages in single mode are centered; RTL mirrors it. Add `layoutSpread(slots, pageSizes, viewport: { width, height }, gutter) → Array<{ page, x, y, width, height }>` as a pure function with unit tests, and an AC or test row for the lone-page sides in both directions.

2. **Reading direction can be switched from "the app's menu", which isn't defined** (blocker)
   - Where: Scope Out "in v0.1a the direction is a global setting with default left-to-right, switchable from the app's menu"; AC-5; Edge cases
   - Problem: No spec defines the app menu (see the F-001 review, finding 4). So the builder invents the menu item, its label, whether it has a shortcut, and what happens to the current page when it flips. No AC tests the switching itself; AC-5 begins "Given right-to-left direction" without saying how it was set. A shortcut would also need a row in the input map.
   - Suggested change: Add to UI: "View > Reading direction > Left to right / Right to left (radio items, no shortcut); changing it keeps the current page and re-lays out the spread". Add the sentence "Not remembered after restart in v0.1a" (see finding 6). Extend AC-5 or add a test row: "Given a left-to-right book showing [2, 3], when I choose Right to left in the menu, then page 2 is on the right and the same page is still shown".

3. **Success criterion 4 (landscape page fully visible) has no AC** (blocker)
   - Where: Acceptance criteria; `docs/releases/v0.1a.md` exit criteria "Product spec success criteria 3, 4, 5 and 11 pass"; product spec criterion 4 "Given `buffalo-nationalism-1.pdf`, when I reach a landscape page, then it is fully visible and not cropped or stretched"
   - Problem: AC-3 for `buffalo-nationalism-1.pdf` is a unit test on grouping only. Nothing checks a wide page on screen, so criterion 4 isn't covered by any F-003 AC (or by F-002/F-004). AC-6 only covers a pair of different-size portrait pages.
   - Suggested change: Merge AC-1 and AC-2 into one AC with both books (they test the same rule), and use the slot for: "AC-N: Given `buffalo-nationalism-1.pdf` in a 1600 × 900 window, when a landscape page is shown, then it is alone, centered, fully inside the window, and its displayed width / height equals the page's width / height within 1%." Test: e2e screenshot plus the `layoutSpread` unit test, with the landscape page numbers named (see finding 3b in finding 5).

4. **AC-6 has no tolerances; gutter and available area are undefined** (should)
   - Where: AC-6 "both pages have the same displayed height, the whole spread is visible without scrolling, and it is centered"; UI "thin gutter"
   - Problem: Three behaviors in one AC with no numbers. The gutter width, the margin around the spread, and the space taken by F-004's arrows and indicator aren't given, but the fit result depends on all of them. "TheReignoftheStoics" has 2 page sizes but it isn't known that any spread has two different sizes.
   - Suggested change: "...then the two displayed heights differ by at most 1 px, the spread's bounding box lies inside the reading area, and its left and right margins differ by at most 1 px." Define in UI: gutter 8 px, outer margin 24 px, reading area = window minus the top bar and the indicator row (give the heights). Name the pages of `TheReignoftheStoics_10033347.pdf` (or `javabook.pdf`) that form a mixed-size spread, or use a generated fixture.

5. **AC-3 doesn't give expected results, and wide-page positions are unnamed** (should)
   - Where: AC-3 "each landscape page is a spread of its own, a portrait page left without a partner just before it is shown alone, and pairing starts again with the page after it"; FIXTURES.md (buffalo: "237 portrait + 2 landscape", no page numbers)
   - Problem: The tester must measure the book to find the two landscape pages before writing an expected list, and would be tempted to compute the expectation with the same logic as the code. The rule also has cases the AC doesn't pin: a wide page right after the cover, a wide page as the last page, and a wide page where the previous page already completed a pair (no lone page).
   - Suggested change: Record the two landscape page numbers in FIXTURES.md, then write the expected spreads for that window of pages in AC-3 (for example "if pages 120 and 121 are landscape: ..., [118, 119], [120], [121], [122, 123], ..."). Add four synthetic unit cases (wide at page 2, wide at last page, wide after an even pair, two wide in a row) as extra rows under AC-3.

6. **What is the "current page" in a two-page spread, and is the direction remembered?** (should)
   - Where: Data and interfaces "Current position is a page index ... the current spread is derived from it"; AC-7 "the spread containing the page I was on"; F-004 `nextPage(spreads, current)`
   - Problem: When spread [2, 3] is shown, `currentPage` could be 2 or 3. AC-7's narrowing and widening, and F-004's next/previous, give different results depending on it, and a repeated resize could make the position drift. The direction is "not saved" only by implication ("Nothing is saved by this feature").
   - Suggested change: Add the rule: "`currentPage` changes only by navigation or go-to. After navigation to a spread it is the first page of that spread in reading order. Resizing and changing direction never change it; the shown spread is the one that contains it." Test it in AC-7 (narrow, widen, narrow again: same page). State once: "The direction is a session setting; it is back to left-to-right at each start in v0.1a."

7. **Page sizes for the unit tests have no source** (should)
   - Where: Test plan "page sizes of Build+Your+API+with+Spring.pdf", "page sizes of the alla-prima PDF" etc.
   - Problem: A unit test (Vitest, no DOM) needs a `Size[]`. It isn't said whether the test loads the book through PDF.js (slow, needs the F-002 wrapper in Node) or reads a stored list. The books aren't committed, and FIXTURES.md says Build+Your+API and java precisely have one page size, so synthetic input is equivalent.
   - Suggested change: "Unit tests use a size list of N pages built in the test (portrait 600 × 800, landscape 800 × 600) with the page count and orientations from FIXTURES.md; one e2e per book-specific AC loads the real file." For `buffalo-nationalism-1.pdf` use a list with the real landscape page numbers (finding 5).

8. **Small precision points** (nice)
   - Where: AC-7; Edge cases "Both reading directions are tested for AC-1 to AC-4 and AC-7"; Test plan
   - Problem: "narrower than 900 CSS pixels" doesn't say which width (the viewport width, not the window frame). The test plan rows for AC-1 to AC-4 say "both directions", but AC-7's row (`DeepWork.pdf`, e2e) does not. "Thin gutter" in the UI has no value (see finding 4).
   - Suggested change: "...when the viewport (content area) is narrower than 900 CSS pixels..." and add "both directions" to the AC-7 row.

### Fixed since the previous round
- First round; nothing to compare.
