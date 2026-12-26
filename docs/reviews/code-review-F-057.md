# Code review: F-057 Shelves of my own

## Round 1 — 2026-12-26
Verdict: APPROVED (0 blocking, 2 non-blocking)

Reviewed `git diff main...HEAD` (from the merge base): `main` has moved on (F-063, F-064), so `main..HEAD`
also shows that work as removed.

### Checks
Results from the brief (run after the last change); I re-ran only `check-ac`.

| Check | Result |
|---|---|
| build / typecheck / lint | pass |
| check-pins | pass (builder's run; no dependency changed) |
| unit | pass (208 files, 1500 tests) |
| e2e `margin-shelves.spec.ts` | pass (11 of 11) after the test fix |
| e2e, the 15 listed specs | 114 passed, 3 failed in the builder's run; all 3 are in `margin-shelves` and pass now. Only tests changed since |
| regression | 103 of 103 (builder's run) |
| check-ac | pass, but it counts 9 of the 10 ACs (finding 2) |

Builder's commits (8f96c1d, cceff91, b87e4b6) changed no test file; `open-book/test-hook.ts` is app code.
The tester's fix (e52de3c) weakened nothing: it waits for titles and changes names in one unit fixture.
I tried no broken version myself: the tester's nine cover the data rules, and the two gaps I found by
reading are not at a level that needs one.

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F057_AC1_newShelfAndRestart`, `F057_AC1_rowsAndOrder` | order, label, restart |
| AC-2 | yes | `F057_AC2_dragOntoShelf`, `F057_AC2_dropPlace` | look measured; Escape and a drop elsewhere compared with the saved bytes; PDF size and time |
| AC-3 | yes | `F057_AC3_moveAddTakeOff`, `_dropResultTable`, `_selectionAndLateScan` | each step checked in the book file |
| AC-4 | yes | `F057_AC4_recordByKeyboard` | keyboard only |
| AC-5 | yes | `F057_AC5_newShelfByDropAndScroll` | |
| AC-6 | yes | `F057_AC6_renameDeleteUndo`, `_deleteAndRestoreExact` | book files byte-equal after a delete; Undo exact |
| AC-7 | yes | `F057_AC7_namesAndThirty`, `_cleanAndCheckNames` | same rules in page and main |
| AC-8 | yes | `F057_AC8_backupAndRestore`, `_relocateFolderAndHandWritten`, 7 unit tests | |
| AC-9 | yes | `F057_AC9_refusalsThroughPreload`, 9 unit tests | disk, memory and the log line compared for each refusal |
| AC-10 | yes | `F057_AC10_looksLikeTheDesign` | the pictures are for the ui-designer at Gate 2 |

### Saved data and security, read in the code
- Every shelf change starts from the stored list, so items the app can't read stay in the file.
- A damaged or newer book file is refused before `load` could rename it; a `changed` book's old file is kept aside first.
- The new strict rollback in `saved-file.ts` restores only its own fields and saves again if another patch
  came in between; `flush` waits for that second save.
- The five channels check the sender as the library's do; paths must be exact strings from the allow-list
  and the file must exist; ids must be live. `shelves` is not a renderer field. Logs hold no name, path or title.
- An older scan can't undo a newer shelf change on screen (`library-store.ts`, `newer`; `runScan` keeps only the newest result).

### Findings
1. **Merge conflict in ROADMAP.md** (non-blocking)
   - Where: `ROADMAP.md` (`git merge-tree main HEAD`); the code and `styles.css` merge by themselves.
   - Problem: F-063 also changed `styles.css` and the Margin panels, and the reported runs were before that merge.
   - Suggested fix: git-keeper takes `main` first, then runs `margin-shelves` and the regression suite on the result.
2. **check-ac doesn't see AC-10** (non-blocking)
   - Where: `scripts/lib/ac-ids.mjs:5`; the note in brackets of the spec's AC-10 runs over two lines.
   - Problem: a missing AC-10 test would not be reported. Here the test exists and passes.
   - Suggested fix: let the note span lines, or put the spec's note on one line.

Two missing tests are in the plan's new section "Gaps for the QA team"; neither can lose a book file.
