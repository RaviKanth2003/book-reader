# Spec review: F-045 Link peek

## Round 1 — 2026-12-20
Verdict: READY FOR APPROVAL (0 blockers, 4 should, 1 nice), after the product-owner answers the six questions.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | idea 6 "following one throws me to another page and I lose my place" |
| Every AC Given/When/Then, observable | pass with notes | findings 2 and 3 |
| No vague words | pass | 500 ms, 200 ms, 360 x 480 px, 720 x 960 px |
| Error/empty/loading states | pass | AC-6 shimmer after 300 ms, `This page can't be shown.` |
| Edge cases | pass | |
| Both directions | pass (unit) | AC-6 placement "both reading directions"; `rtl.pdf` has no links, so unit only (stated) |
| Saved data | n/a | "No IPC, no preload, no saved data" |
| Keys/mouse vs input map | pass | clash check by grep; `link-layer.tsx` areas are `div role="link"`, so `Alt` + click has no default browser action |
| Page numbers D16 | pass | `canPeek` on PDF page; label only for caption (AC-7) |
| Out of scope listed | pass | |
| Test plan maps every AC | pass | `links.pdf` (5 pages; page 1 links to 3, 5 and a web link; 3 and 5 link back) |
| Dependencies ready/done | pass | F-037, F-040 `ready`; others done |
| Open questions empty | pending | 6 questions; Question 1 asks whether the feature is still wanted after F-037 |

### Findings
1. **`Escape` order is stated two ways** (should)
   - Where: The rules "Escape (before every other `Escape` step except go-to-page's own)" vs Input map rows "placed after 'closes go-to-page' and 'closes the meaning popup'".
   - Problem: with the meaning popup (F-036) open, which closes first is unclear; nor does the spec say whether a peek can open while the popup is open.
   - Suggested change: pick the Input map wording and add "the popup opening closes the peek" to the closing list.
2. **AC-5 release counts depend on F-024's window** (should)
   - Where: AC-5 "pages 3 and 5 were released as many times as they were peeked while outside the book view's render window".
   - Problem: at spread [1] page 3 is probably inside the prefetch window; the expected number differs per page and is computed in the test.
   - Suggested change: state it: "from [1], page 5 is outside the window: 10 peeks, 10 releases; page 3 is held by the window: 0 releases".
3. **AC-3 "no preview flashing after the jump" is not observable** (should)
   - Suggested change: "...then `peek().open` is `false` 500 ms after the click and no `canvases` exist".
4. **Peek vs the F-044 corner button** (should): F-044 will add a corner button over the link layer; say here that a peek is not opened while the pointer is on it (one line, no AC).
5. **Wording** (nice): AC-5's last sentence ("Given the pointer leaves 50 ms after...") should start a new AC line or be its own sentence for readability.

### Fixed since the previous round
- First round.
