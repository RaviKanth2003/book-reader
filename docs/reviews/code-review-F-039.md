# Code review: F-039 Bookmarks

## Round 1 — 2026-12-25
Verdict: APPROVED (0 blocking, 3 non-blocking)

### Checks
Reported by the workflow after the last change; not re-run in full by the reviewer.

| Check | Result |
|---|---|
| build / typecheck / lint | pass |
| unit | pass (185 files, 1362 tests) |
| e2e (11 specs) | pass (123) |
| check-ac F-039 / check-pins | pass (8 ACs) / pass |
| Builder's commits change no test file | yes (e02b938, deda353); test changes are only in the tester's 22943d3 and fc9d332 |

Spot check, run by the reviewer in a temp copy outside the repo: the 6 unit test files that cover F-039's
rules, store, keys and IPC pass (56 tests). Each of these 7 breaks, one at a time, failed the expected test
on the expected assertion:

| Break | Failing test |
|---|---|
| target = first array item instead of the lower page | `F039_AC1_targetAndSpreadBookmarked` |
| remove leaves a duplicate of the page | `F039_AC5_itemsAndMerge` |
| a `changed` book's stored bookmarks used | `F039_AC5_oldFileChangedAndReadOnly` |
| no read-only guard in main | `F039_AC5_oldFileChangedAndReadOnly` |
| store ignores "newest book wins" | `F039_AC3_loadingAndNewestBook` |
| held key toggles again | `F039_AC4_bookmarkKeys` |
| no sender check | `F039_AC7_senderAndArgumentCount` |

The e2e tests were reviewed by reading their assertions, not by breaking the code.

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F039_AC1_*` (2 unit, 2 e2e) | file within 1 s, title, aria, fill, selection, restart, RTL, single page, scanned |
| AC-2 | yes | `F039_AC2_*` (4 e2e) | exact labels, jump through F-037 and Back, focus after delete, 640 x 480 |
| AC-3 | yes | `F039_AC3_*` (1 unit, 1 e2e) | the test delay holds only the store's adoption of the load (plan, spec problem 1) |
| AC-4 | yes | `F039_AC4_*` (1 unit, 1 e2e) | `Ctrl+Shift+B` over the library is covered by the unit test only |
| AC-5 | yes | `F039_AC5_*` (3 unit, 2 e2e) | invalid items kept, duplicate removed, 999 byte-identical |
| AC-6 | yes | `F039_AC6_relocateAndRestore` | byte-for-byte compare before any book is reopened |
| AC-7 | yes | `F039_AC7_*` (2 unit, 1 e2e) | check order as in the spec; one log line per refusal |
| AC-8 | yes | `F039_AC8_*` (1 unit, 1 e2e), contrast pair | e2e checks the flags' boxes and colour, not what covers them; stacking checked by reading (finding 3) |

No AC test was found that would still pass with its behaviour wrong. The updates to existing tests add the new
field and the new wording; none is loosened. Security baseline: the only new IPC channel validates its sender
and every argument, the preload adds one named function, and no path or title is logged.

### Findings
1. **`bookmarks` is optional in `BookStateLoadResult`** (non-blocking)
   - Where: `src/shared/ipc.ts` (`BookStateLoadResult.bookmarks?`), `src/renderer/src/features/open-book/index.ts` (`?? []`)
   - Problem: the spec has `bookmarks: Bookmark[]`. It was made optional only so two older test files still
     compile, so the compiler would not notice main leaving it out. Main always sends it, so nothing is wrong today.
   - Suggested fix: the tester adds `bookmarks: []` to the load results in `book-opener.test.ts` and
     `start-reopen.test.ts`; then the builder makes the field required and drops the fallback and the comment.
2. **The spec's Gate 2 document updates are still to do** (non-blocking, product-owner)
   - Where: spec, "Specs and files updated at Gate 2"
   - Problem: the branch has no change to `docs/releases/v0.2.md`, `docs/releases/v0.3.md` or
     `docs/features/F-004-navigation.md`.
   - Suggested fix: add the two key rows, the `bookmarks` row and the `sidePanel` value at Gate 2.
3. **Look of the scrubber flag** (non-blocking, product-owner)
   - Where: `src/renderer/src/features/navigation/scrubber.tsx` (`scrubber-flag`)
   - Problem: the flag is a plain 8 x 8 px square and, near the middle of the bar, is drawn over the pill's lower
     padding (plan, spec problem 2). It meets the AC's size, place and colour; whether it reads as a flag is a
     product choice.
   - Suggested fix: look at it at acceptance; a notched shape would be a small follow-up.
