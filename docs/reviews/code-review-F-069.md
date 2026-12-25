# Code review: F-069 Library in piles

## Round 1 — 2026-12-25
Verdict: APPROVED (0 blocking, 1 non-blocking)

Reviewed `git diff main...HEAD`. `main` is ahead by docs-only commits (README, backlog, orchestration).

### Checks
Run by the pipeline after the last change; not repeated here.

| Check | Result |
|---|---|
| build / typecheck / lint | pass |
| unit | pass (202 files, 1469 tests) |
| e2e | pass: `margin-piles` + `margin-library` 14/14 after the tester's fix; builder's listed set had 40 passed, 4 failed, and the failures were in those two files |
| regression | pass (94/94) |
| check-pins / check-ac F-069 | pass (8/8 ACs have a test) |

- Builder's commits (8f219ee, b2c8acd) changed no test file. The tester's fix (5694021) weakens nothing.
- No broken-code check ran. I tried no broken versions: the feature writes no saved data and adds no IPC,
  main or preload change. The only new exposure is `libraryShelves()` on the test-mode hook.
- `--repeat-each=3` gave one AC3 failure before the tester's fix (title read timeout raised to 20 s); it
  was not repeated after the fix.

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F069_AC1_*` unit and e2e | |
| AC-2 | yes | `F069_AC2_*` unit and e2e | fixed case as the product-owner clarified |
| AC-3 | yes | `F069_AC3_*` unit and e2e | |
| AC-4 | yes | `F069_AC4_*` unit and e2e | |
| AC-5 | yes | `F069_AC5_recentAndSheets` | |
| AC-6 | yes | `F069_AC6_*` unit and e2e | |
| AC-7 | yes | `F069_AC7_showAll` | |
| AC-8 | yes | `F069_AC8_pictures` | pictures judged by the ui-designer at Gate 2 |

### Findings
1. **Focus after `Remove from recent` can land on the Library heading** (non-blocking)
   - Where: `src/renderer/src/features/library/book-record.tsx`, `recentNeighbour` / `remove`
   - Problem: when the removed book is the open one and the neighbour is also being read, the neighbour
     becomes the new open book, a new element. The saved one is no longer in the page, so focus goes to
     the heading instead of the next book. Nothing is lost.
   - Suggested fix: find the neighbour again by its `data-key`, as `closeRecord` does.
