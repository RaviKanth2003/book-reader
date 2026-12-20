# Spec review: F-044 Turn a page by hand, step 1

## Round 2 — 2026-12-20
Verdict: READY FOR APPROVAL (0 blockers, 3 should, 1 nice). Reviewed as the split text; round 1 is below. F-044 stays `draft` until the learner sets it `ready`; its dependencies (F-002, F-003, F-008, F-009, F-012, F-019, F-020, F-025, F-030, F-031, F-032) are `ready` or `done`, and F-041, F-042 and F-045 are no longer listed.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | Principle 6; idea 9; says F-046 gives the button |
| Every AC Given/When/Then, observable | pass | AC-1 to AC-7 name fixtures, boxes, tolerances, file hashes |
| No vague words | pass | "at once" in AC-2 is the one soft spot (finding 3) |
| Error/empty/loading states | pass with notes | never-blank rule in UI; broken page only in Edge cases (finding 1) |
| Edge cases | pass | |
| Both reading directions | pass | AC-3 `rtl.pdf` |
| Saved data via F-000, 8.1 | pass | `pageTurns` default `[]`, no bump; AC-7 per-item validation, `changed`, read-only |
| Keys vs input map | n/a | no key, no control |
| Page numbers D16 | pass | `page` is a 1-based PDF page |
| Out of scope listed | pass | button and OCR re-read named as F-046 |
| Test plan maps every AC | pass | all fixtures exist (`rotated.pdf`, `rotated-ref`, `scanned.pdf`, `ocr-text.pdf`, `links.pdf`, `outline.pdf`, `rtl.pdf`, `highlight-text.pdf`); `renders()` now named |
| Dependencies ready/done | pass | see above |
| Open questions empty | pass | |

### Split check (F-044 against F-046)
Nothing is orphaned except the broken-page edge case, and nothing is duplicated in a harmful way. Round 1 findings: 1 (dependencies), 2 (OCR route), 3 (counter), 5 (bundles, transient state) and 6 (whole sentence) are fixed in the texts; 4 (button against link layer) moved to F-046 AC-4. The one overlap, 12 fast calls (F-044 AC-5) and 12 fast presses (F-046 AC-1), tests two layers and is fine.

### Findings
1. **Broken page and OCR-in-flight edge cases have no AC** (should)
   - Where: Edge cases "A broken page (`broken-page.pdf` page 7): a turn is saved and the error placeholder takes the turned size"; "A turn while the page's OCR is running".
   - Problem: round 1's AC-7 asserted the broken page; after the split F-046 AC-4 only asserts "no button" there. Nobody tests that a turn on an undrawable page is saved and sizes the placeholder.
   - Suggested change: add to AC-2 or AC-7: "Given `broken-page.pdf`, `setPageTurn(7, 90)` is saved and page 7's placeholder box is landscape". Move the OCR-in-flight line to F-046 (it is F-046's queue).
2. **AC-3 depends on today's wide-page loop (D17), which F-042 may switch** (should)
   - Where: AC-3 "[4] alone ... [5, 6], [7, 8]"; Rules "with or without F-042's switch".
   - Problem: F-042 is `draft` and has a switch; with the switch off the spreads differ (its table: `highlight-text.pdf` [1, 2], [3], [4]). AC-3 does not say which setting it runs under.
   - Suggested change: "with F-042's switch in its default (D17) setting"; if the default is not set yet, a second column for the other setting.
3. **AC-2 and AC-5 bundles and "at once"** (should)
   - Where: AC-2 (hook, restart, hash, `changed`, per book, backup, restore, relocate in one AC); "drawn turned at once".
   - Problem: backup/restore and relocate assertions have no steps (which backup file, which new path); "at once" is not a time.
   - Suggested change: "within 500 ms"; split the F-030/F-031 clause into its own AC or say "the steps of F-031 AC-x and F-030 AC-y, then `pageTurns()` equals the list".
4. **Item limit untested** (nice)
   - Where: Data and interfaces "at most 5,000 items" against AC-7.
   - Suggested change: add "more than 5,000 items: the rest are ignored with one log line" to AC-7 or drop the number.

### Fixed since the previous round
- Dependencies are drafts: fixed (no dependency on F-041, F-042, F-045; build order only).
- OCR re-read route unconfirmed: fixed (moved to F-046, existing `ocr:save`).
- AC-5 counter unnamed: fixed (`renders()` returns `{ running, canvasesByPage }`).
- Corner button against link areas: moved to F-046 AC-4.
- Bundled ACs and transient OCR state: fixed by the split (transient state is F-046 AC-6).
- Upside-down scan matching a short word: fixed (F-046 AC-5, whole sentence).

---

## Round 1 — 2026-12-20
Verdict: NEEDS CHANGES (1 blocker, 5 should, 0 nice). The core idea (turn added to `/Rotate` inside `pdf/`) is consistent with the geometry code the spec cites.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | Principle 6 "not cropped, stretched or rotated the wrong way"; idea 9 |
| Every AC Given/When/Then, observable | pass with notes | AC-5 counter hook unnamed (finding 3) |
| No vague words | pass | |
| Error/empty/loading states | pass | AC-6 "no text layer while read again", AC-7 `broken-page.pdf`, never-blank rule |
| Edge cases | pass | |
| Both directions | pass | AC-3 `rtl.pdf`; "button's corner mirrors" |
| Saved data via F-000, 8.1 | pass | `pageTurns` default `[]`, no bump, `changed`, read-only, per-item validation |
| Keys vs input map | pass (n/a) | no key (Question 2); pointer corner area only |
| Page numbers D16 | pass | `page` is a 1-based PDF page; label only for the tooltip |
| Out of scope listed | pass | |
| Test plan maps every AC | pass | `rotated.pdf`, `rotated-ref`, `scanned.pdf`, `broken-page.pdf` exist; `upside-down-scan.pdf` listed as new; spread examples for `outline.pdf` checked |
| Dependencies ready/done | **fail** | F-041, F-042, F-045 are draft |
| Open questions empty | pending | 5 questions |

### Findings
1. **Dependencies are drafts** (blocker, sequencing)
   - Where: front matter `depends_on` F-041, F-042, F-045.
   - Problem: Gate 1 needs them `ready` or `done`. It resolves in build order, but F-044 cannot be set `ready` before them. F-041 is only needed for one sentence (fullscreen corner rule).
   - Suggested change: set F-044 `ready` last, after F-041, F-042, F-045; consider dropping F-041 from `depends_on`.
2. **OCR re-read route is unconfirmed** (should, product decision)
   - Where: Data and interfaces, OCR: "whether it may overwrite an existing `page-<n>.json` today is for the planner to confirm".
   - Problem: AC-6's second half depends on it; if `ocr:save` refuses an overwrite, the builder must invent a route (IPC change in a "no IPC beyond the setter" feature).
   - Suggested change: settle Question 3 first: either state the route (extend `ocr:save` with a replace flag, name it) or move AC-6's OCR half to its own feature now.
3. **AC-5's counter is "named by the planner"** (should)
   - Where: AC-5 "read through a test-hook counter the planner names".
   - Suggested change: name it in Data and interfaces: `renders()` returns `{ running, canvasesByPage }`.
4. **Corner button collides with link areas and area drags** (should)
   - Where: UI "top outer corner ... 8 px inside the page box"; F-025 link layer is a full-page overlay with `pointer-events-auto` areas.
   - Problem: a link or area drag starting in the corner: which gets the press is not said (only "takes no part in F-008's selection or F-009's area drag").
   - Suggested change: add "the button is above the link layer; a link under it is not clickable inside the button's 32 px box" and one assertion in AC-7.
5. **AC-1 and AC-7 each bundle many behaviours; AC-6 timing** (should)
   - Where: AC-1 (button, ratio, screenshot x3, `/Rotate 90` case, unit test); AC-7 (validation, stored rules, `changed`, read-only, broken page, peek). AC-6 "while it is being read again the page has no text layer": a window of unknown length.
   - Suggested change: test the transient state with an injected OCR delay hook, or drop it from the AC and keep the final state.
6. **OCR result for an upside-down scan** (should)
   - Where: AC-6 "a search for the page 2 words of S1 finds nothing" before the turn.
   - Problem: OCR of 180 degree text can return partial garbage that still matches a short word.
   - Suggested change: assert "no match for the whole sentence S1" and use a distinctive word from `HIGHLIGHT_TEXT`.

### Fixed since the previous round
- First round.
