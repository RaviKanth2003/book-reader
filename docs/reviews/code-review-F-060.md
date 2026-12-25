# Code review: F-060 Shelf rows of spines

## Round 1 — 2026-12-25
Verdict: APPROVED (0 blocking, 1 non-blocking)

### Checks
Results from the pipeline, after the last change; not re-run here (the diff raised no doubt about them).

| Check | Result |
|---|---|
| build / typecheck / lint / check-pins | pass |
| unit | pass, 1453/1453 |
| e2e, listed specs | pass, 74/74 |
| margin-library, repeated 3 times | pass, 18/18 (before the last small tip change; the 74-test run came after it) |
| regression | pass, 84/84 |
| check-ac F-060 | pass, all 7 ACs |
| full e2e suite | not run (only when the learner says so) |

The build commit (110d502) changed no test; its only file under `e2e/` is `regression.json` (the planned
regression case). No broken-code check ran (speed first), and the reviewer tried no broken version: the
parts that touch saved data have direct assertions.

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F060_AC1_rowIsLongestHoldingFolder`, `F060_AC1_recentThenFolderRows` | Row order, label, full path on hover, no covers or pills, Remove folder and Undo |
| AC-2 | yes | `F060_AC2_colourFixedByTitle`, `F060_AC2_neverOpenedSpine` | Same colour checked after a real restart |
| AC-3 | yes | `F060_AC3_widthBandAndLines`, `..._positionsReadOnlyLoadedEntryWins`, `..._scanCarriesPageAndPageCount`, `..._openedSpineBandSurvivesRemove` | e2e uses `outline.pdf`; the spec's own numbers are unit tested |
| AC-4 | yes | `F060_AC4_openByClickAndKeyboard` | Saved page asserted on both `Enter` paths |
| AC-5 | yes | `F060_AC5_titleFailureSetsReasonOnlyInMargin`, `F060_AC5_missingAndDamaged` | Saved Recent list read back from disk after relocate and remove |
| AC-6 | yes | `F060_AC6_blanksEmptyAndDrop` | Also proves the spines stay during a rescan |
| AC-7 | yes | `F060_AC7_whiteContrastAndDarkEdge` | The texture is black only, so contrast can only rise |

### Saved data and security
- `positions` (`src/main/book-state/book-state.ts`) uses the loaded entry or `storage.peek`, in the book's
  queue. `peek` answers null for a missing or damaged file. No load, write, rename or notice; the test
  compares every file before and after.
- The scan's allow-list, its refusals and the IPC channels are unchanged. A failed position read logs the
  error's name only and still returns every book.
- `BOOK_READER_E2E_SCAN_DELAY` meets the product owner's three limits (`src/main/index.ts`): used only when
  `testMode` is true, whole numbers up to 10,000 only, and it only delays the scan's answer.
- `openFromLibrary` now hides the Library only for `unchanged`. This is safe in all three looks: `opened`
  always means another book path (`book-opener.ts` answers `unchanged` for the same path), and
  `startLibrary` hides the Library on every path change.

### Findings
1. **`Remove from recent` covers the head of a narrow spine** (non-blocking)
   - Where: `src/renderer/src/features/library/spine.tsx`, the button after the tip
   - Problem: the 24 px button sits in the middle of a spine 28 to 64 px wide, so a click near the head
     takes the book off Recent instead of opening it. No saved position is lost; opening the book puts it
     back. The spec asks for the button on the spine, so this is a product choice (product-owner).
   - Suggested fix: none now; F-062 redesigns these actions. Look at it in the click-through.
