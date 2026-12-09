# Spec review: F-026 Reopen the last book at the last page

## Round 2 — 2026-11-21
Verdict: READY FOR APPROVAL (0 blockers, 0 should, 0 nice)

All Gate 1 items still pass.

### Fixed since the previous round
- 1 Start flow depended on F-005: fixed (starts after `getSaved('session')`; F-005 and the release doc state the order).
- 2 Debounce not flushed on close: fixed (Data, AC-1 and its test step).
- 3 Release doc wording: fixed.

## Round 1 — 2026-11-21
Verdict: READY FOR APPROVAL (0 blockers, 2 should, 1 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | Long evening sessions; D20, gap finding 2 |
| ACs Given/When/Then, observable | pass | AC-1..5: open book, page, title, empty state, exact toasts |
| No vague words | pass | 300 ms, 1 s, exact message text |
| Error/empty/loading states | pass | AC-2 loading, AC-3 missing/damaged/password, AC-5 empty |
| Edge cases | pass | Removable drive, locked file, read-only session |
| Both directions | pass | Edge cases: page number stored, never a spread (D16) |
| Saved data via F-000, section 8.1 | pass | `patchSaved('session', { lastBook })`; fingerprint + pageCount + fileSize; changed file handled (AC-4) |
| Keys/mouse vs input map | n/a | none |
| Page numbers | pass | `page` is a PDF page number |
| Out of scope listed | pass | F-012, relocate, "Open with" |
| Test plan maps every AC | pass | fixtures exist (one-page.pdf, corrupt.pdf, password.pdf, not-a-pdf.pdf) |
| Dependencies ready/done | n/a | F-001 done; F-023 is a draft approved in the same batch and built first |
| Open questions empty | pass | "(none)" |

### Findings
1. **Start flow depends on F-005, which is built after F-026** (should)
   - Where: Data, "Renderer start flow (once F-005 exists, after its settings store is filled)"
   - Problem: the order is F-023, F-026, F-005. The planner can't build "once F-005 exists", and F-005's spec doesn't say the reopen must wait for the store.
   - Suggested change: F-026: "The reopen starts after `getSaved('session')` returns." F-005: add "and before F-026's reopen starts" to "filled once ... before the app's first render".
2. **A normal close within 300 ms of a page turn loses the last page** (should)
   - Where: Data, "300 ms after the last change of `currentPage`"; AC-1 ("the same holds after a normal close")
   - Problem: AC-1 waits 1 s, so it never tests this. The debounce isn't flushed on close.
   - Suggested change: "a pending save is flushed when the window closes", plus one e2e step (turn a page, close at once, relaunch).
3. **Release doc wording** (nice)
   - Where: release doc "main accepts only a `path` the reader chose in this session" versus F-026 "main adds a valid `lastBook.path` at startup"
   - Suggested change: add "or the saved `lastBook.path` read at startup" to the release doc line.

### Fixed since the previous round
- First round.
