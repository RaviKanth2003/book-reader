# Spec review: F-042 Facing-pages shift

## Round 1 — 2026-12-20
Verdict: NEEDS CHANGES (1 blocker, 3 should, 0 nice). The blocker clears by itself when F-041 is set `ready`; the pairing rule itself is sound.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | Principle 1 "Feels like a book"; idea 2 |
| Every AC Given/When/Then, observable | pass | AC-1..AC-7 name pages, spreads, `aria-pressed`, file field |
| No vague words | pass | tables of exact spreads |
| Error/empty/loading states | pass | AC-3 bad value, AC-4 `changed` and read-only |
| Edge cases | pass | odd/even, wide pages, mixed sizes, two-up scans |
| Both directions | pass | AC-1 "in `ltr` and `rtl`", AC-2 `rtl.pdf` |
| Saved data via F-000, 8.1 | pass | `books\<key>.json`, default `false`, no bump, `changed`, read-only |
| Keys vs input map | pass (n/a) | "no new key" |
| Page numbers D16 | pass | AC-2 "current page is still 4" |
| Out of scope listed | pass | |
| Test plan maps every AC | pass | `wide-middle.pdf` listed as to be generated (matches FIXTURES.md rules); table examples checked against `outline.pdf`, `highlight-text.pdf`, `links.pdf` (5 pages, [1,2],[3,4],[5]) |
| Dependencies ready/done | **fail** | `depends_on` holds F-041 (draft); F-037..F-040 are ready |
| Open questions empty | pending | 5 questions; Question 1 is the learner's (D17) |

### Findings
1. **F-041 in `depends_on` is still a draft** (blocker, sequencing)
   - Where: front matter.
   - Problem: Gate 1 needs dependencies `ready` or `done`. F-042 uses F-041 only for toolbar order, not for behaviour.
   - Suggested change: either remove F-041 from `depends_on` (keep the order in "Build order") or review and ready F-041 first.
2. **AC-5 holds four behaviours and the 640 x 480 toolbar check has no AC** (should)
   - Where: AC-5 (bookmark, pages left, go-to label, ribbon, history); UI "in a 640 x 480 window ... stay on one line".
   - Problem: a failing test cannot name what broke; the toolbar claim (now with F-039's and F-041's buttons too) is untested.
   - Suggested change: split AC-5 into "bookmark and ribbon" and "indicator, go-to label and history" only if AC count stays at 7 (merge AC-6's relocate/backup half into AC-3); add to AC-6: "at 640 x 480 the toolbar buttons do not overlap (boxes disjoint)".
3. **AC-7 mixes two features' behaviour** (should)
   - Where: AC-7 (cross-page highlight and link jump).
   - Suggested change: keep, but state the single check per fixture so each is one test: "each half drawn in its own spread" and "link lands on [3, 4]".
4. **Consequence of Question 2 for the learner** (should, product decision)
   - Where: Edge cases "A wide page mid-book".
   - Problem: after a wide page both settings pair the same, so the switch can be "used up". D17 already says so; the spec only needs the learner to accept it knowingly.

### Fixed since the previous round
- First round.
