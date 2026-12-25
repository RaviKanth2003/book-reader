# Code review: F-047 Next and previous highlight keys

## Round 2 — 2026-12-25
Verdict: APPROVED (0 blocking, 2 non-blocking)

Both blockers of round 1 are fixed by two new e2e tests (`3970ae9`). The app code has not changed
since round 1; the builder's one commit (`4b5e490`) changes no test file.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (as reported) |
| unit | pass, 1355/1355 in 183 files (as reported) |
| e2e | `highlight-keys` 9/9 after the last change (as reported); earlier 8 listed specs 78/78 |
| check-pins / check-ac F-047 | pass, all 7 ACs have a test (as reported) |
| merge with `main` (with F-039) | no conflict; merged tree: typecheck pass, unit 1370/1371, the one failure is a real book my copy did not hold |

### AC coverage
As in round 1: all 7 ACs implemented and asserted. No rule of the ACs is missing from the
broken-code table.

### Broken versions tried (in a copy of the worktree, since deleted)
| Broken version | Run | Result |
|---|---|---|
| `rowOrder.start()` removed (round 1 blocker 1) | e2e highlight-keys | caught: `F047_AC1_rotatedPageNotYetDrawnKeepsTheShownOrder` |
| `clearDomSelection()` removed (round 1 blocker 2) | e2e highlight-keys, `-g TextSelection\|AC4` | caught: `F047_AC4_aStepOnTheSameSpreadClearsATextSelection` |
| row order does not follow the highlights store | e2e highlight-keys | caught: the rotated-page test |
| the keys keep the rows of the first press | e2e highlight-keys | caught: `F047_AC4_selectionIsUsableAndAPairIsOneStop` |
| the panel ignores the source's geometries (`use-panel-rows.ts`) | e2e highlight-keys, highlights-panel, cross-page-highlights, highlight-notes, highlight-colors | not caught (finding 1) |

In the last run 14 tests of the other specs failed in my copy, which held only two of the real books;
`highlight-keys` passed whole, and no spec asserts the panel's order on a rotated page.

### Findings
1. **The panel's use of the shared geometries is untested** (non-blocking)
   - Where: `src/renderer/src/features/highlights-panel/use-panel-rows.ts`.
   - Problem: the panel could order an undrawn rotated page as unrotated while `J`/`K` use the order
     as shown, and no test would fail. The code is right today. No AC states the panel's order; it is
     F-010's behaviour, which had no app-level rotated-page test before this feature either.
   - Suggested fix (tester, backlog): in the rotated-page test, open the panel and assert the two
     rows' order.
2. **Book-loading guard of the step is untested** (non-blocking, round 1 finding 3)
   - Where: `src/renderer/src/features/highlights-panel/step-highlight.ts:27`.

### Fixed since the previous round
- Row order reads page geometry, untested: fixed (the source and its start are now guarded through
  the keys; the panel side is finding 1).
- A step clears a text selection, untested: fixed.
- Book-loading guard: still open (non-blocking).

## Round 1 — 2026-12-25
Verdict: CHANGES REQUESTED (2 blocking, 1 non-blocking)

Both blockers are missing tests. I found no fault in the app code.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (as reported) |
| unit | pass, 1355/1355 in 183 files (as reported) |
| e2e | 8 listed specs 78/78, `highlight-keys` x3 21/21, and 7/7 after the broken-code check (as reported) |
| check-pins / check-ac F-047 | pass, all 7 ACs have a test (as reported) |
| builder commit `4b5e490` changes no test file | confirmed |
| merge with `main` (`git merge-tree`) | no conflict |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `stepRow` table, e2e AC1 | assertions match |
| AC-2 | yes | `stepRow` table, e2e AC2 | assertions match |
| AC-3 | yes | `stepRow` table, e2e AC3 | assertions match |
| AC-4 | yes | `stepRow` table, e2e AC4 | assertions match |
| AC-5 | yes | keys unit, e2e AC5 | assertions match |
| AC-6 | yes | e2e AC6 | assertions match |
| AC-7 | yes | keys unit, e2e AC7 | assertions match |

The broken-code table covers the rules written in the ACs. The two rules below are in the spec outside
the ACs, are not in the table and have no test.

### Broken versions tried (in a copy of the worktree, since deleted)
| Broken version | Run | Result |
|---|---|---|
| `rowOrder.start()` removed (`highlights-panel/index.ts:114`) | e2e highlight-keys, highlights-panel, cross-page-highlights, highlight-notes, highlight-colors, back-after-jump | 62/62 pass: not caught |
| `clearDomSelection()` removed from the step's `jump` (`highlights-panel/index.ts:82`) | same run | 62/62 pass: not caught |
| `books.getState().loading !== null` removed (`step-highlight.ts:27`) | `step-highlight` unit, e2e highlight-keys | 1/1 and 7/7 pass: not caught |

The first two were applied together: the whole run passing means neither is caught.

### Findings
1. **Nothing tests that the row order reads page geometry** (blocking)
   - Where: `src/renderer/src/features/highlights-panel/row-order.ts` (no test file);
     `src/renderer/src/features/highlights-panel/index.ts:114`.
   - Problem: spec "Build order / shared files" (Geometry rule, Decisions 6) says the source starts
     reading geometry when the highlights load, panel open or not, and that the panel and the keys
     share it. With `rowOrder.start()` removed, no geometry is ever read by the source, for the panel
     or the keys, and every test still passes. On a rotated page that has not been rendered, `J`, `K`
     and the panel rows would then use the unrotated order. This code also replaces F-010's own
     geometry reading, so that behaviour is unguarded too.
   - Suggested fix (tester): an e2e with two highlights on `highlight-text.pdf` page 4 (`/Rotate 90`)
     whose order as shown differs from the unrotated order, the book open at page 1, asserting which
     one the first `J` selects with the panel closed. Confirm it fails with the line removed (if page 4
     is already rendered from page 1 it will not; then use a page further from the shown spread). A
     unit test of `createRowOrderSource` with a fake document can add the order after the read, but it
     cannot catch the missing wiring by itself.
2. **Nothing tests that a step clears a text selection** (blocking)
   - Where: `src/renderer/src/features/highlights-panel/index.ts:82`.
   - Problem: spec Edge cases: "A text or area selection (not yet a highlight) exists: the step clears
     it". The line that does this for a step within one spread can be removed with every test passing;
     the browser's selection would then stay painted over the page after `J`.
   - Suggested fix (tester): in an e2e, select text on the shown spread, press `J` to a highlight on
     that same spread, and assert the window's selection is empty and the highlight is selected.
3. **Book-loading guard of the step is untested** (non-blocking)
   - Where: `src/renderer/src/features/highlights-panel/step-highlight.ts:27`.
   - Problem: removing the `loading !== null` check passes. A unit case in `step-highlight.test.ts`
     (book opening: no jump, no toast) would hold it.

### Note for the product-owner (no change asked)
A failed highlights load leaves status `none`, so `J` says "This book has no highlights yet." The
spec asks for that toast on `none` (also planner's spec problem 3).
