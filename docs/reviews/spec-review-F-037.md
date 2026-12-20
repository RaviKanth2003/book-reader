# Spec review: F-037 Back after a jump

## Round 1 — 2026-12-20
Verdict: NEEDS CHANGES (1 blocker, 6 should, 3 nice)

The one blocker is the expected one: the six Questions all carry a recommendation, so the learner only has
to confirm them. Apart from that the spec is close to ready. All five dependencies are `done`.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | User story: cross-reference, Contents, search, highlight; backlog 2026-11-21 and gap report v0.1b finding 4 |
| ACs Given/When/Then and observable | pass | AC-1..AC-7 all Given/When/Then; "then" is a visible button, a page, or the test hook's stack. See findings 3 and 4 for weak spots |
| No vague words | fail (minor) | AC-7 "the text fits in all three themes" (finding 4) |
| Error, empty, loading states | pass with a gap | Empty: AC-4/AC-5; bad page: AC-6; broken page: Edge cases. Loading (a jump while the book is still loading) is not named (finding 10) |
| Edge cases listed | pass | Edge cases section; same-spread, RTL, single-page mode, web link, search stepping |
| Both reading directions (D12) | pass | AC-4: `Alt+Left` "works in `ltr` and in `rtl` (`rtl.pdf`; ... not mirrored)"; AC-7 button side |
| Saved data through F-000 | n/a (nothing saved) | Data and interfaces: "No IPC, no preload, no saved data" |
| Keys checked against the input map | pass | Clash check against F-004 plan N2 and `F004_AC1_keysLtr`; exception wording named for Gate 2 |
| Page numbers 1-based, labels display only (D16) | pass | Scope: "a stack of origin pages (1-based, D16)"; label only in the button text |
| Out of scope listed | pass | Out: Forward, saved history, popup, mouse side button, scroll/zoom restore |
| Test plan maps every AC to a type and fixture | pass | Test plan table, AC-1..AC-7 (but see finding 2: AC-1 names `outline.pdf` for the highlight case, the plan names `highlight-text.pdf`) |
| Dependencies ready or done | pass | F-004, F-010, F-013, F-014, F-025 are all `done` |
| Open questions empty | fail | Questions 1-6 are open (finding 1) |

### Findings
1. **Questions section is not empty** (blocker, expected)
   - Where: Questions 1-6
   - Problem: Gate 1 needs it empty. Each question has a recommendation, so this is a confirmation, not a design gap.
   - Suggested change: the learner decides. If all recommendations are accepted, move them into the spec as decisions:
     Home/End not jumps (Q1), one entry per page change for search (Q2, and mention F3 stepping is accepted), no Forward (Q3), no mouse side button (Q4), cap 50 (Q5), history not saved (Q6). The first four are already behaviour in Scope, Out and AC-3, so only the Questions block needs deleting.

2. **Highlight case uses the wrong fixture in AC-1** (should)
   - Where: AC-1 "`links.pdf` covers the link case; `outline.pdf` the rest" vs Test plan "`outline.pdf`, `links.pdf`, `highlight-text.pdf`"
   - Problem: the highlight row needs a saved highlight on a page other than the origin. `outline.pdf` has none and the AC does not say one is created in the test. A tester has to guess.
   - Suggested change: add to AC-1: "the highlights-panel case uses `highlight-text.pdf` (a highlight made on page 3, opened on page 1)". Name the exact target pages for each source in the `outline.pdf` case. "Preface" goes to page 2, which is the origin, so the Contents row must be another one, such as "Chapter 2 Orchid" (page 6).

3. **Single spread vs origin: stale entries and duplicates** (should)
   - Where: Scope "Back goes to the most recent origin and removes it"; "A jump to the page already shown ... records nothing"
   - Problem: the same-spread rule is checked only when a jump is made. Example: jump A to B (stack [A]), turn to A by arrow keys, and the button still says `Back to page A` while A is already on screen, so Back appears to do nothing. Repeated A to B, B to A, A to B also stacks duplicates of the same page. The builder would have to decide.
   - Suggested change: add an AC-2 sentence. "Given the origin on top of the stack is in the spread now shown, then the button is not shown and Back pops that entry first (or `Alt+Left` skips it) and goes to the next one." Also state whether an equal origin on top of the stack is pushed twice (suggest: no, collapse an equal consecutive origin).

4. **AC-7 has parts a test cannot check** (should)
   - Where: AC-7 "the text fits in all three themes and the label is cut with an ellipsis ... at 24 characters"
   - Problem: "fits in all three themes" is a vague word; it does not say what is measured. It is also unclear whether the 24 characters include `Back to page `, which is 13 characters. No fixture has a label long enough to show the cut (`outline.pdf` labels are at most "Cover").
   - Suggested change: "Given a label of 30 characters, then the button text is at most 24 characters including the `...`, the `title` holds the full text, and the button's bounding box lies inside the bottom bar at 800 x 600 in light, dark and sepia." State what is counted. Either unit-test the truncation function with a 30-character string (no fixture), or name a fixture. Consider splitting AC-7 in two (label text; look) if the spec stays at 7 or fewer ACs: merge AC-3 into AC-2 to make room.

5. **`jumpToPage(page, source)` cannot express F-038's scrubber** (should)
   - Where: Build order, "The shared function" and the F-038 bullet: "recorded once on release, from the page where the drag began"
   - Problem: the function reads the origin from `openBookStore` at call time. If the scrubber moves the page live during the drag, the current page on release is already the target and the origin is lost. F-038 would have to write a second history path, which the spec forbids. This is a cost for F-038 if F-037 does not settle it now.
   - Suggested change: add an optional argument to the contract, `jumpToPage(page, source, from?: number)` (`from` defaults to the current page), and state it in the F-038 bullet. Also say the function's return value (e.g. `boolean`, whether it recorded) so F-038 and F-039 can test it.

6. **Contents row calls `followLink`: double recording not excluded** (should)
   - Where: Build order table, row "Contents row (F-013)": "`jumpTo` (also calls `followLink`)"
   - Problem: if both `followLink` and the Contents handler call `jumpToPage`, one click records two entries, or one entry with source `link`. No AC would catch it, because AC-1 only checks that the button appears.
   - Suggested change: in AC-2 or AC-1 add "Given one Contents click, then `getJumpHistory()` has exactly one new entry." Say in the table that `followLink` takes the source as a parameter (`'contents'` from the panel, `'link'` from the link layer).

7. **`Alt+Left` also triggers Chromium's own history navigation** (should)
   - Where: AC-4, Input map row
   - Problem: in Electron on Windows `Alt+Left` is the browser "back" shortcut. The spec lists `will-navigate` as denied by the baseline, but does not say the key event is `preventDefault`ed in the renderer. The "nothing without a history" and "does nothing while `modalOpen`" cases must also stop the default, or a stray navigation attempt may occur. The tester has no AC for this.
   - Suggested change: add to AC-4: "and in every case `event.defaultPrevented` is true for `Alt+Left` (no page navigation or reload)", and add one e2e check that the page URL is unchanged after `Alt+Left` with no history.

8. **Fixture label "Cover"** (nice)
   - Where: AC-7 / label rule; `outline.pdf` page 1 is labelled "Cover"
   - Problem: `Back to page Cover` reads oddly. Not wrong, and the spec says "as the reader sees it".
   - Suggested change: either accept and note it, or leave as is. No action needed unless the learner prefers `Back to Cover`.

9. **Alt-key rows to update at Gate 2** (nice)
   - Where: Data and interfaces, Input map row
   - Problem: three places must change together (F-004 table, `docs/releases/v0.2.md`, F-004's AC wording "modifiers do nothing"). The spec names them; it would help to add an item to the Gate 2 list so none is missed, and note that v0.10's fullscreen or other features must not take `Alt+Left`.
   - Suggested change: one line: "Gate 2: input-map row in F-004 and v0.2.md; F004_AC1_keysLtr gets the `Alt+Left` exception."

10. **Jump while the book is loading** (nice)
    - Where: Edge cases, AC-5
    - Problem: loading is not mentioned. A Contents click before the page count is known may call `jumpToPage` with an unknown `pageCount` (clamp, AC-6).
    - Suggested change: one Edge-cases line: "Book still loading: panels and go-to are blocked today (F-004), so no jump is recorded."

### Fixed since the previous round
- First round; nothing to compare.
