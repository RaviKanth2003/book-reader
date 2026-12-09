# Spec review: F-024 Smooth paging and memory

## Round 2 — 2026-11-21
Verdict: READY FOR APPROVAL (0 blockers, 0 should, 0 nice)

All Gate 1 items pass, including "Open questions empty". The spec has 7 ACs; AC-7 (scanned case) has its own test row with existing fixtures.

### Fixed since the previous round
- 1 Open questions: fixed (learner decisions recorded; `useWasm` stays false, generated scans only).
- 2 AC-1 bundle: fixed (scanned case split into AC-7).
- 3 Dark filter flash: fixed (kind asked before first paint; F-005 AC-5 checks the first paint).
- 4 Release exit row 4: fixed.

## Round 1 — 2026-11-21
Verdict: NEEDS CHANGES (1 blocker, 2 should, 1 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | Product spec criteria 1 and 2 |
| ACs Given/When/Then, observable | pass | AC-1..6 use recorded states, `renderedPages()`, `getAppMetrics()` |
| No vague words | pass | 10 pages, 150 MB, 1 s, 3 s, 1 GB |
| Error/empty/loading states | pass | Edge cases: failed neighbour; a jump outside the window shows the loading placeholder |
| Edge cases | pass | 1 and 2 page books, single-page mode, wide pages |
| Both directions | pass | AC-1 both directions; `renderWindow` is direction-independent |
| Saved data | n/a | "Page kinds are kept in memory only" |
| Keys/mouse vs input map | n/a | uses existing keys only |
| Page numbers | pass | 1-based page numbers in `renderWindow` and `getPageKind` |
| Out of scope listed | pass | OCR, thumbnails, worker |
| Test plan maps every AC | pass | all fixtures exist (`scanned.pdf`, `mixed-scanned.pdf`, `javabook.pdf`) |
| Dependencies ready/done | pass | F-002, F-003 done |
| Open questions empty | fail | Two open questions (finding 1) |

### Findings
1. **Open questions are not empty** (blocker, needs the learner)
   - Where: Open questions 1 (`useWasm`) and 2 (a real scanned book)
   - Problem: Gate 1 requires none. Question 2 changes AC-1 and AC-5 ("plus the learner's scanned book if added").
   - Suggested change: the learner decides. If as recommended, write: "`useWasm` stays false in v0.1b (backlog: revisit if a real scanned page takes over 1 s). A real scanned book is optional: when it is in `test-fixtures/books/`, AC-1 and AC-5 include it; otherwise they run on the generated scans." Then delete both questions.
2. **AC-1 is a long bundle** (should)
   - Where: AC-1
   - Problem: one AC covers forward, five presses, back, both directions and two scan fixtures; a failure won't say which. Still testable as written.
   - Suggested change: leave it, or split the scanned fixtures into their own AC (7 ACs max).
3. **Dark filter flash on scanned pages** (should)
   - Where: Data, `getPageKind` computed on first request; F-005 "until the kind is known it uses the text filter"
   - Problem: a scanned page can show the inverted text-page Dark filter for a moment before its kind arrives, a visible flash at night.
   - Suggested change: each page in the render window asks `getPageKind` before its first paint (cached), so the kind is known when the canvas is shown; add that to Data.
4. **Release exit row 4** (nice)
   - Where: release doc row 4 cites F-024 AC-5, which doesn't check landscape visibility
   - Suggested change: cite F-003 AC-6 only.

### Fixed since the previous round
- First round.
