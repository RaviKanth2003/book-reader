# Code review: F-070 The open book shows its pages

## Round 1 — 2026-12-26
Verdict: APPROVED (0 blocking, 1 non-blocking)

Reviewed `git diff main...HEAD`. `main` has moved on since the branch point (F-061 is merged there):
the merge must bring it in and re-run the checks.

### Checks
Run by the pipeline after the last change; not repeated here, except check-suites.

| Check | Result |
|---|---|
| build / typecheck / lint | pass |
| unit | pass (203 files, 1474 tests) |
| e2e, the six named specs | pass (45/45) |
| regression | pass (97 tests, 9.0 min, over the 5-minute goal) |
| check-pins / check-ac F-070 | pass (6/6 ACs have a test) |
| check-suites (run by me) | 1 problem: F-070 has no regression case yet. Expected here: the pipeline's later regression step adds AC-1's test |

- The builder's commits (840fb00, 762ce99) changed no test file. The tester's fix (0f6afe0) touches only
  `e2e/margin-open-book.spec.ts` and weakens nothing. The `F069_AC4` title step moved to `F070_AC1`, as
  the spec says.
- No broken-code check ran. I tried no broken version: nothing is written to saved data, and the two
  places that touch data or privacy have direct tests (AC-3 unit: files unchanged, no `load`, no write,
  no extra `peek`; AC-6 e2e: log and storage folder searched).
- Security baseline: no new IPC channel, no preload change; the book is read through `library:read` with
  its allow-list and size limit. Failure log lines hold the file name and error name or reason only.

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F070_AC1_picturesAppearInPlace` | boxes compared exactly before and after; new pages after reading on |
| AC-2 | yes | `F070_AC2_openPagesTable` | a shifted page 2 follows the rule in code, not in the table (accepted gap) |
| AC-3 | yes | `F070_AC3_directionFromSameReadNoWrite`, `F070_AC3_edgeLinesMirrored`, `F070_AC3_rtlOpenBook` | |
| AC-4 | yes | `F070_AC4_chapterLineKeepsItsRoom` | |
| AC-5 | yes | `F070_AC5_themeFilterNoNewRender` | |
| AC-6 | yes | `F070_AC6_openJobOrderTimeoutCancel`, `F070_AC6_oneLoadAlwaysDestroyed`, `F070_AC6_heldRenderCancelledNothingLogged` | |

### Findings
1. **Waiting for a cancelled load counts against the 15 s** (non-blocking)
   - Where: `src/renderer/src/features/library/index.ts`, `showOpenPages` (`await before.idle()` inside
     `run`); the timer starts in `cover-queue.ts`, `runOpenJob`
   - Problem: after a new scan, the job first waits for the old queue's cancelled load, which can't be
     interrupted. With a very slow file that wait can use up the 15 s, and the book then keeps its plain
     sheets for the whole session although its own render was never slow.
   - Suggested fix: start the limit after the old queue has settled, or don't remember the key as failed
     when the time ran out before the book was read.

The book record's new layout and the open book still need the ui-designer's pictures at Gate 2; I judged
the code only.
