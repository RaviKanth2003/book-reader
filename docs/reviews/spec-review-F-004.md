# Spec review: F-004 Navigation

## Round 2 — 2026-11-20
Verdict: READY FOR APPROVAL (0 blockers, 3 should, 3 nice)
Decision (2026-11-20, learner): all round 1 and round 2 findings accepted and applied; status set to `ready`.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need from the product spec | pass | "turn pages with the keyboard, mouse or buttons, jump to any page by its printed label or number, and always see where I am": F-004 in §5, criterion 5 |
| Every AC uses Given / When / Then and is observable | pass | AC-1 to AC-7: spreads shown, button states and sides, messages, exact indicator text, focus |
| No vague words in ACs | pass | exact messages, exact indicator strings "xi–xii (12–13 of 413)" and "1–2 (22–23 of 413)", `deltaY` 100, 150 ms and 200 ms |
| Error, empty and loading states covered where they apply | pass | AC-5 message; AC-3 and the Input map cover no book open and loading |
| Relevant edge cases listed | pass | one and two pages, single-page spreads, labels equal to numbers, labels without "1" |
| Both reading directions considered | pass | Input map columns; AC-2 buttons; test plan "AC-3 to AC-7 run in both directions" |
| Anything saved goes through F-000 | n/a | "Nothing is saved by this feature" |
| Keys, mouse, wheel checked against the input map | pass | this spec owns the map; it now has `Ctrl+O`, `Escape`, `↑`/`↓`, `Ctrl+Wheel`, `Tab`/`Enter`/`Space` and button sides. See finding 1 about one rule in it |
| Page numbers stored as PDF page indexes | pass | `currentPage` is 1-based (D16); labels only in the indicator and go-to (D19 rule) |
| Out of scope is listed | pass | zoomed panning (F-006), saved position, TOC, search, bookmarks |
| Test plan maps every AC to a test type and a fixture | pass | all 7 rows; `rtl.pdf`, `two-pages.pdf` are in "Still missing" and count as existing; the other fixtures are real books with labels recorded in FIXTURES.md |
| Dependencies are `ready` or `done` | pending | F-003 is `draft`; clears when the learner sets it `ready`. Not counted |
| Open questions is empty | pass | "(none)" |

### Findings
1. **The "ignore events on a button" rule is too wide** (should)
   - Where: Input map "Key events whose target is a button or a text input are left to that element; the global handler ignores them"
   - Problem: After a mouse click on "Next spread", the Open button or the direction toggle, focus stays on that button, so `→`, `PageDown`, `Home` and `Ctrl+G` do nothing until the reader clicks elsewhere. The same rule would also swallow `Ctrl+O` and `Ctrl+G` while go-to's input has focus, although F-001 says `Ctrl+O` works "at any time". If the toggle is a radio group, arrows would change its selection. The builder has to guess which keys the rule covers.
   - Suggested change: "A focused button keeps only `Space` and `Enter` for itself; every other key still goes to the global handler. A text input keeps typing keys, `Escape` and `Enter`; `Ctrl+O` and `Ctrl+G` still work there. The direction toggle is two buttons, not a radio group." Add a test row under AC-7: click "Next spread", then press `→`: one more spread.
2. **`rtl.pdf` is called "right-to-left", but F-003 says direction only comes from the toolbar** (should)
   - Where: AC-2 "Given right-to-left `rtl.pdf`"; FIXTURES.md (`/ViewerPreferences /Direction /R2L`); F-003 Out of scope
   - Problem: A builder or tester may read this as "the app detects the R2L preference of the file". F-003 says the direction is a session setting starting as left-to-right, and F-021 (v0.3) adds per-book direction.
   - Suggested change: "Given `rtl.pdf` with Reading direction set to Right to left in the toolbar (the file's own `/ViewerPreferences` is ignored in v0.1a)".
3. **`currentPage` is defined in two specs** (should)
   - Where: Data and interfaces "Navigation state (Zustand store): `currentPage`"; F-001 "open-book state `{ path, fileName, pageCount, currentPage: 1 }`"
   - Problem: F-001 builds the first store, F-004 declares another. Two stores for one value would give two truths, and F-001's AC-6 ("new book is on page 1") and F-004's rules would diverge.
   - Suggested change: "`currentPage` is the field of the open-book store created in F-001; opening a book resets it to 1 (F-001 AC-6)."
4. **Go-to input: what counts as a whole number** (nice)
   - Where: Go-to rule step 3 "a whole number from 1 to the page count"
   - Problem: `012`, `+12`, `1e2` and non-ASCII digits are not decided; the `resolveGoTo` table needs an answer.
   - Suggested change: "A whole number is digits `0`-`9` only; leading zeros are allowed (`012` is page 12)."
5. **Labelled-book error message has no AC-named test** (nice)
   - Where: Go-to rule step 4 second message; AC-5, AC-6
   - Problem: "Enter a printed page number or a page from 1 to <count>." appears only in the rule.
   - Suggested change: Add to AC-6: "when I enter `zzz`, then the message is 'Enter a printed page number or a page from 1 to 413.'".
6. **Arrows over the page margin** (nice)
   - Where: UI "large round IconButtons at the reading area's edges"; F-003 24 px outer margin
   - Problem: A large button is wider than the 24 px margin and may cover page edges on a narrow window.
   - Suggested change: Give the button size (for example 40 px) and say it sits over the margin; or "never covers the page; the margin grows to fit".

### Fixed since the previous round
- 1 (indicator not exact): fixed ("Indicator format" section; AC-6 exact strings; en dash). Values checked against FIXTURES.md: page 12 "xi", page 13 "xii", page 22 "1"
- 2 (input map incomplete): fixed (`Ctrl+O`, `Escape`, `↑`/`↓`, `Ctrl+Wheel`, `Tab`/`Enter`/`Space`; Step 4 wording gone)
- 3 (signatures): fixed (`keyToAction` with modifiers and `repeat`, `resolveGoTo` result type, `formatIndicator` parameters, `nextPage` unchanged at the ends)
- 4 (go-to hides printed numbers): fixed (D19; "Go-to rule"; AC-6 types "1" for Effective Java; edge case for `Java SE 17 BOOK.pdf`)
- 5 (keys, buttons, focus): fixed (button rule, focus moves in AC-7). The rule's width is finding 1
- 6 (throttling): fixed (shared 200 ms limit for wheel and `repeat` keys, `deltaY` 100, AC-4)
- 7 (both directions): fixed (test plan sentence; AC-2 button sides; map rows)
- 8 (no book open, loading): fixed (Input map bullet; AC-3)
- 9 (fixtures): fixed (labels for every book recorded in FIXTURES.md; Effective Java has labels and AC-6 uses it correctly; DeepWork has none)
- 10 (wording): fixed (scope note about F-006; go-to closes after a jump)
- 11 (single-page mode): fixed ("In single-page mode a spread is one page")

## Round 1 — 2026-11-20
Verdict: NEEDS CHANGES (3 blockers, 6 should, 2 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need from the product spec | pass | "turn pages with the keyboard, mouse or buttons, jump to any page, and always see where I am" matches F-004 in §5 and criterion 5 |
| Every AC uses Given / When / Then and is observable | pass | all 7 have the three parts; results are visible spreads, button states, messages and indicator text |
| No vague words in ACs | fail | AC-6 "the indicator reads like 'xii–xiii (12–13 of N)'" and "reads like '12–13 of 413'": "like" and an unknown N (finding 1) |
| Error, empty and loading states covered where they apply | pass with gaps | error: AC-5 message; no-book-open and book-still-loading states are not covered (finding 8) |
| Relevant edge cases listed | pass | one and two pages, single-page spreads, repeated labels, focus in the input, key repeat |
| Both reading directions considered | pass with gaps | input map and AC-2 cover keys; button sides and the other ACs' direction runs are not stated (finding 7) |
| Anything saved goes through F-000 | n/a | "Nothing is saved by this feature" |
| Keys, mouse, wheel checked against the input map | fail | this spec owns the map, but `Ctrl+O` (F-001) and the reading direction command (F-003) are missing from it (finding 2) |
| Page numbers stored as PDF page indexes | pass | "`currentPage: number` (PDF index, D16)"; labels only in the indicator and go-to. See finding 4 on label versus number |
| Out of scope is listed | pass | panning, saved position, TOC, search, bookmarks |
| Test plan maps every AC to a test type and a fixture | pass | all mapped; `rtl.pdf`, `two-pages.pdf`, `page-labels.pdf` are in "Still missing" and count as existing. See finding 6 for fixture details |
| Dependencies are `ready` or `done` | pending | F-003 is `draft`; clears when the learner sets it `ready`. Not counted |
| Open questions is empty | pass | "(none)" |

### Findings
1. **Indicator format is not exact** (blocker)
   - Where: AC-6 "the indicator reads like 'xii–xiii (12–13 of N)'; for a book without labels it reads like '12–13 of 413'"; Data and interfaces `formatIndicator(...)`; product spec F-004 example "xii (12 of 340)"
   - Problem: A test can't assert "like". Undefined cases: one-page spread (the product spec shows "xii (12 of 340)"), a page whose label is empty, a label that equals its number (label "12" on page 12 would read "12–13 (12–13 of 413)"), and the dash character (en dash in the AC). The builder would choose.
   - Suggested change: Define: with labels: `<first label>–<last label> (<first number>–<last number> of <pageCount>)`, for one page `<label> (<number> of <pageCount>)`; without labels, or when every label on screen equals its number: `<first>–<last> of <pageCount>` and `<number> of <pageCount>`; separator is an en dash (U+2013). AC-6: "Given `page-labels.pdf` (30 pages, 14 roman-numeral pages first), when I show spread 12–13 ..., then the indicator text is exactly 'xii–xiii (12–13 of 30)'". Add a unit test table for `formatIndicator` covering all four forms.

2. **Input map is incomplete, and one row is missing for each other v0.1a feature** (blocker)
   - Where: "Input map (v0.1a)"; Scope "The input map for v0.1a (below), which `CLAUDE.md` will reference (Step 4)"; F-001 `Ctrl+O`; F-003 direction switch
   - Problem: `CLAUDE.md` calls this table the single source for keys and wheel. `Ctrl+O` is used by F-001 and isn't listed. If the learner decides the direction switch gets a shortcut, it isn't listed either. Also not stated: `Escape` closes go-to (in UI only), `Tab`/`Enter` (AC-7), `↑`/`↓` (unused: ignored or same as `PageUp`?), `Ctrl+wheel` before F-006 (Chromium would zoom the page; F-006 later disables it). The Step 4 wording is stale: `CLAUDE.md` exists already and points here.
   - Suggested change: Add rows `Ctrl+O | Open a book | Open a book`, `Escape (in go-to) | Close go-to | Close go-to`, `↑ / ↓ | Not used | Not used`, and a note "`Ctrl+wheel` does nothing in v0.1a (F-006 adds zoom)". Replace "which `CLAUDE.md` will reference (Step 4)" with "which `CLAUDE.md` points to".

3. **Function signatures contain a placeholder and can't carry modifiers** (blocker)
   - Where: Data and interfaces "`formatIndicator(...)`, `keyToAction(key, direction)`, `resolveGoTo(input, pageCount, labels?) → pageIndex | error`"
   - Problem: `formatIndicator(...)` has no parameters. `keyToAction(key, direction)` can't tell `Space` from `Shift+Space` or see `Ctrl+G` without modifier flags. `resolveGoTo` doesn't say what "error" is (an object, a throw), so the planner and tester would each invent a shape. `nextPage` and `previousPage` don't say what they return at the first or last spread (AC-3 needs "no change").
   - Suggested change:
     - `keyToAction({ key, shiftKey, ctrlKey, altKey }, direction) → 'next' | 'previous' | 'first' | 'last' | 'goto' | 'open' | null`
     - `nextPage(spreads, currentPage) → number` (returns `currentPage` unchanged at the end), same for `previousPage`
     - `resolveGoTo(input, pageCount, labels: string[] | null) → { ok: true, page: number } | { ok: false, message: string }`
     - `formatIndicator(spread, pageCount, labels: string[] | null) → string`

4. **Go-to rule for numbers versus labels hides printed page numbers** (should)
   - Where: AC-5; AC-6; Edge cases "a number always means the PDF page number"
   - Problem: In `page-labels.pdf` (roman front matter, then 1, 2, 3 ...) the arabic label "1" is on PDF page 15. The indicator shows "1 (15 of 30)", but typing "1" goes to PDF page 1. A reader who types the printed number they see lands on the wrong page, and no arabic label can ever be reached. The rule is deterministic, so a builder can follow it, but it contradicts the product spec's "go to a page by its printed label or its number" for books with numeric labels. Also undefined: case (`XII`), surrounding spaces, `+12`, `12.5`.
   - Suggested change: "Trim spaces. If the text equals a page label (ignoring case), go to the first page with that label; otherwise, if it is a whole number from 1 to the page count, go to that PDF page; otherwise show the message." Add to AC-6: "when I enter '1' in `page-labels.pdf`, then the page labelled 1 (PDF page 15) is shown". The learner may prefer the current rule; if so, say plainly that numeric labels can't be typed and show "PDF page" in the go-to input hint.

5. **Keys, buttons and focus interact in ways the ACs don't cover** (should)
   - Where: Input map `Space`; AC-7 "buttons can be reached and pressed with `Tab` and `Enter`"; AC-3 "disabled"; Edge cases
   - Problem: With a button focused, `Space` activates the button as well as the global "next" handler, so one press could move two spreads (or the second is swallowed by the 200 ms limit by luck). A disabled button can't hold focus, so a keyboard user pressing `Enter` on "next" at the last spread loses focus. No test covers either.
   - Suggested change: Edge cases: "When a button has focus, `Space` and `Enter` activate that button only (the global key handler ignores key events whose target is a button); when a focused button becomes disabled, focus moves to the other arrow". Add a test row under AC-7 for both, with the exact button names ("Previous spread", "Next spread").

6. **Throttling: scope and wheel numbers are loose, keys have no AC** (should)
   - Where: AC-4 "one notch ... flick ... at most one spread every 200 ms"; Edge cases "Holding a key down ... at most one spread every 200 ms, like the wheel"
   - Problem: "One notch" isn't a number for a synthetic wheel event (use `deltaY`); touchpads send streams of small deltas. It isn't said whether the 200 ms limit is shared between wheel, keys and buttons, or whether it applies only to `event.repeat` key events (then two quick separate presses of `→` are never limited, but AC-1's e2e presses two keys quickly, so a blanket limit would break it). The key-repeat behavior has no AC or test row. Wheel with `deltaX` only, or in a go-to input, isn't mentioned.
   - Suggested change: AC-4: "...when a wheel event with `deltaY = 100` is received, then the next spread is shown; when 10 such events arrive within 150 ms, then exactly one spread change happens, and another event 200 ms after the first moves one more". State: the limit applies to wheel events and to key events with `repeat = true`, with one timer shared between them; button clicks and non-repeat presses are not limited; `deltaX` is ignored. Add the repeat case as a test row under AC-4 (named with that AC id).

7. **Both directions: tests and button sides** (should)
   - Where: Test plan; Input map "On-screen arrows | Point in the direction they move"; AC-3
   - Problem: Test rows list one fixture each, so AC-3 to AC-7 will be tested in left-to-right only; `CLAUDE.md` and D12 say navigation tests run in both. In RTL the "next" arrow must be on the left edge and point left, but no AC says so. The input map row "Point in the direction they move" is correct but untestable as written. AC-5 and AC-6 are direction independent in logic; the RTL run still has to prove that.
   - Suggested change: Add "AC-3 to AC-7 run in both directions (direction is a setting, so the same fixture is used; `rtl.pdf` is used for AC-2 only)" to the test plan. Add to AC-2: "...and the 'Next spread' button is on the left edge and the 'Previous spread' button on the right". Add `Next spread` button placement to the input map row.

8. **No book open, and book still loading** (should)
   - Where: UI; Edge cases
   - Problem: Nothing says what keys, wheel and `Ctrl+G` do when there is no book (empty state) or while a book is loading. Without a rule, `Ctrl+G` might open an input for no book, or `nextPage` throw on empty spreads.
   - Suggested change: Edge cases: "No book open or still loading: navigation keys and the wheel do nothing, `Ctrl+G` doesn't open, the arrows and indicator are hidden." Add one unit test (`keyToAction` returns the action but the store ignores it with no book) and one e2e assertion under AC-3.

9. **Fixtures: pin what AC-5 and AC-6 rely on** (should)
   - Where: AC-5 `Effective Java ...` "413 pages"; AC-6 "page labelled xii", "for a book without labels"; FIXTURES.md `page-labels.pdf`
   - Problem: `page-labels.pdf` is described as "i, ii, iii … then 1, 2, 3 …", with no length: label "xii" exists only if there are 12 or more roman pages, and 12–13 must both be roman for "xii–xiii". FIXTURES.md doesn't say whether `Effective Java (2017, Addison-Wesley).pdf` has labels, but AC-5 and AC-6 treat it as a book without labels (a "12–13 of 413" indicator).
   - Suggested change: In FIXTURES.md: `page-labels.pdf` = 30 pages, pages 1–14 labelled i–xiv, pages 15–30 labelled 1–16. Record "page labels: none/yes" for every book in the table, and use `Effective Java` for AC-6's no-label case only if it has none; otherwise use `java precisely.pdf` or `DeepWork.pdf`.

10. **Wording and polish** (nice)
    - Where: Scope; AC-3; UI
    - Problem: Product spec F-004 also lists "When zoomed in, the wheel and arrow keys move around the page", which the scope correctly defers to F-006; say so to avoid a later "gap". AC-3 bundles four behaviors (first, last, two disabled states); acceptable as one table-driven test. Go-to: whether the input closes after a successful jump isn't stated.
    - Suggested change: Scope Out: "(product spec F-004's zoomed-in panning arrives with F-006)". UI: "After a successful jump the go-to input closes; after an error it stays open with the message".

11. **Single-page mode wording** (nice)
    - Where: AC-1, Input map ("Next spread")
    - Problem: In single-page mode (F-003, narrow window) "spread" is one page; the map and ACs only say spread.
    - Suggested change: Add "In single-page mode a spread is one page" under the input map.

### Fixed since the previous round
- First round; nothing to compare.
