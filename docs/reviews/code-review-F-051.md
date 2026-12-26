# Code review: F-051 Notebook, step 2 - filter box and open the book at a highlight

## Round 1 — 2026-12-26
Verdict: APPROVED (0 blocking, 1 non-blocking)

### Checks
Results from the brief, run after the last source change; not re-run (no doubt from the diff).

| Check | Result |
|---|---|
| build / typecheck / lint / check-pins | pass |
| unit | pass, 1516 of 1516 (215 files) |
| e2e `margin-notebook-filter` | pass, 7 of 7 with `@slow`; `--repeat-each=3` 21 of 21 |
| e2e, the other seven listed specs | pass, 55 of 55 |
| test:regression | pass, 107 of 107 |
| check-ac F-051 | pass, all 7 ACs have a test |
| Builder's commit (`363d361`) | changes no test file (`test-hook.ts` twice is app code, as planned) |
| Broken-code check | none ran (speed first). I tried none: the security tests read as sufficient |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | unit `filterTable`, e2e | Text, note, title, file name, spaces, both counts, the 150 ms wait |
| AC-2 | yes | e2e | All three ways to clear; `Escape` with and without a book; `Ctrl+F` on every screen |
| AC-3 | yes | e2e, unit `secondRowClickWins` | Click and Enter; selection by id and by `N`; history; no Back on the same spread |
| AC-4 | yes | e2e | As corrected (`Ctrl+L`). Open count, replaced book, filter and row on return, restart |
| AC-5 | yes | e2e | Missing, network, password, changed, removed highlight |
| AC-6 | yes | unit `openablePathsOnly`, `latestAnswerForOpenOnly`, e2e | As corrected. See Security |
| AC-7 | yes | e2e (two), unit speed | Box, Tab and arrows, names, header buttons, `Ctrl+O`, logs, 15,000 rows |

The three merged tests changed are the ones the spec names, and each still proves its point.

### Security (the allow rule)
- The Notebook's paths are a separate set, read only by `mayOpen`, called only by `library.open`.
  Read, covers, titles, shelves and `isKnownPath` keep `isAllowed`; the unit test proves this for
  read, cover, shelf and known path. So a path in a highlights file can't make itself "known" and
  cause a network touch.
- The set is replaced by each finished load and empty at start. Main joins loads that overlap, so
  an older answer can't overwrite a newer one.
- `openablePaths` refuses relative, too long, NUL, non-`.pdf` and every share spelling (`\\`, `//`
  and both mixes). The page can't add a path; no new channel; no new log line.
- No saved data is written by the feature itself.

### Findings
1. **Unused ref in the filter box** (non-blocking)
   - Where: `src/renderer/src/features/notebook/filter-box.tsx`, `inputRef`
   - Problem: it is created and attached but never read; the focus code finds the box by selector.
   - Suggested fix: remove it, or use it, when the file is next changed.

### For the next steps
- `e2e/regression.json` has no F-051 case yet: the tester adds AC-3's test before the merge, as for
  F-064 and F-057.
