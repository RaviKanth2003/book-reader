# Code review: F-029 Cross-page highlights

## Round 2 — 2026-11-27
Verdict: APPROVED (0 blocking, 2 non-blocking carried over)

### Checks
| Check | Result |
|---|---|
| build | pass (only lucide-react's "use client" warnings), workflow run after the last change |
| typecheck / lint | pass / pass (workflow run) |
| unit | pass, 133 files, 998 tests (workflow run) |
| e2e | pass, 6 highlight specs, 60 of 60, 2.4 min (workflow run) |
| check-pins / check-ac F-029 | pass / pass (all 6 ACs have a test) |
| Builder changed no test file | yes: no builder commit since round 1. The only new commit, `b0e578d` (tester), changes 2 lines of `src/main/highlights/highlights.test.ts` and no production code |

Broken-code spot-check (temp copy of HEAD outside the repo):

| Mutation | Result |
|---|---|
| none (HEAD as is) | `F029_AC5_mainChangesOnlyTheItemForNonPairs` passes |
| `partsFor` uses the raw file list (`const valid = all as Highlight[]`) | **now caught**: `F029_AC5_mainChangesOnlyTheItemForNonPairs` fails with "a valid half next to an invalid half: remove: expected [ …(2) ] to deeply equal [ { page: 2, … } ]", i.e. main would delete the invalid half. The other 6 F-029 main tests pass, as expected |

### AC coverage
Unchanged from round 1; AC-5's invalid-half case now tests what it names.

### Findings
None blocking. Round 1's non-blocking findings 2 (layer colour of a pair with differing halves has no e2e) and 3 (`restore` log line order and "a pair" wording) stay open and go to the backlog.

### Fixed since the previous round
- 1. AC-5 invalid half not really tested: **fixed** in `b0e578d`. `badHalf` keeps `page: 3` and the shared `groupId` and is invalid only through `createdAt: 'not a date'` (`highlights.test.ts:946`); the `validItems` filter matches it (`:960`). Passes on the current code and fails on the raw-list mutation for the right reason.
- 2. Pair's differing colours in the layer: still open (non-blocking, backlog).
- 3. `restore` log line: still open (non-blocking, backlog).

## Round 1 — 2026-11-27
Verdict: CHANGES REQUESTED (1 blocking, 2 non-blocking)

### Checks
| Check | Result |
|---|---|
| build | pass (only lucide-react's "use client" warning), from the workflow's run after the last change |
| typecheck / lint | pass / pass (workflow run) |
| unit | pass, 133 files, 998 tests (workflow run) |
| e2e | pass, 6 specs, 60 of 60 (workflow run). Reviewer also ran `highlight-colors.spec.ts` + `highlights-export.spec.ts` (they cover the changed layer colour and export toast, and weren't among the 6): 7 of 7 pass |
| check-pins / check-ac F-029 | pass / pass (all 6 ACs have a test) |
| Builder changed no test file | yes: `ecede41` and `3aee572` touch only `src/` and the spec's `status` line. Tests changed only in the tester's `54ffed2` and `d3e4e86` (shape updates as the plan's "Shared surfaces" lists; the AC-3 pill check was relaxed because a 380 px pill can't fit inside a 360 px page, and it still proves the pill is anchored to page 3) |

Broken-code spot-check (temp copy outside the repo, one mutation at a time):

| Mutation | Caught by |
|---|---|
| `isLinkedPair` drops the n/n+1 check | `F029_AC5_isLinkedPairTable`, `F029_AC5_brokenGroupsAreSingleRows` ("pages 2 and 4") |
| `groupHighlights` joins parts with `''` | `F029_AC2_groupHighlightsJoinsPairInPageOrder` |
| main `remove`/`update` act on the item only | `F029_AC3_pairUpdateRemoveRestoreOnePatch` |
| pair `add` counts 1 against the limit | `F029_AC6_pairOverLimitRefusedWhole` |
| export count = items, not rows | `F029_AC4_pairIsOneQuoteUnderFirstPage` |
| pair label ignores page labels | `F029_AC2_rowLabelForTwoPages` |
| row colour from the last part | `F029_AC3_rowUsesFirstPartColourAndNote` |
| main applies the pair rule to the **raw** list (invalid items included) | **not caught** (finding 1) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `checkNewPair`, `addPair` (one `keepAside` on a changed book, read-only refused, one patch with `rejectOnSaveFailure`) | `F029_AC1_addPairOnePatchSameGroupId`, `_addPairFailedSaveSavesNeither`, `_addPairChangedBookAndReadOnly`; e2e `F029_AC1_pairSavedInOneSave_ltr` / `_rtl` | |
| AC-2 | yes: `groupHighlights`, `rowLabel(…, lastPage)`, `sortRows`, panel `row.ids`, jumper selects `parts[0]`, layer outlines every part of the selected row | `F029_AC2_groupHighlightsJoinsPairInPageOrder`, `F029_AC2_rowLabelForTwoPages`; e2e `F029_AC2_panelOneRowCountJumpSelectsBoth` | |
| AC-3 | yes: `applyUpdate` / `remove` through `partsOf`, `restore` of 1–2 items, badge and controls on `firstShownPart`, row colour from the first part, `needsRecolor` rejoins differing halves | `F029_AC3_pairUpdateRemoveRestoreOnePatch`, `_pairRestoreAllOrNone`, `_rowUsesFirstPartColourAndNote`; e2e `F029_AC3_colourNoteDeleteUndoActOnPair` | differing colours: unit only (non-blocking 2) |
| AC-4 | yes: Markdown folds rows, heading = first page, count and toast = rows | `F029_AC4_pairIsOneQuoteUnderFirstPage`; e2e `F029_AC4_exportOneQuote` | |
| AC-5 | yes in code: main and renderer both call `isLinkedPair` on the valid items; remove and update replace by object, so an invalid item is never touched | `F029_AC5_isLinkedPairTable`, `_brokenGroupsAreSingleRows`, `_mainChangesOnlyTheItemForNonPairs` | the invalid-half case doesn't test what it names (finding 1) |
| AC-6 | yes: store `checkLimit(2)` (toast, main not asked); main refuses the pair whole | `F029_AC6_pairOverLimitRefusedWhole`; e2e `F029_AC6_limitPairRefusedToastOnce` | |

Hard rules, security, architecture: IPC input still checked in main (`checkNewPair`: array of exactly 2, each `checkNewHighlight`, so a renderer `groupId` is refused; `checkRestoreItems`: 1–2 items, size cap each, distinct ids); preload adds only named functions on the existing channels; logs hold pages and counts only (D10); the pair rule is pure in `src/shared/`, grouping pure in `lib/`; no new dependency; no `schemaVersion` change. No UI tokens or controls added.

### Findings
1. **AC-5 "invalid half is never deleted or edited" is not really tested** (blocking; test file, tester fixes; no builder change: the code is correct)
   - Where: `src/main/highlights/highlights.test.ts:946` (`badHalf = { …, page: 'x' }`), used at `:954` and `:988–992` in `F029_AC5_mainChangesOnlyTheItemForNonPairs`
   - Problem: the invalid half is invalid only through its page (`'x'`). `isLinkedPair` already refuses that pair on its own (`Math.abs(2 - 'x')` is `NaN`), so the case passes even when main counts invalid items. Confirmed in a temp copy: with `partsFor` changed to use the raw file list (`const valid = all as Highlight[]`, which would delete an invalid half on disk), all F-029 unit tests still pass. With the half made invalid in a way that keeps page 3 (e.g. `createdAt: 'yesterday'`), the same mutation fails the test (`remove` returns 2 items), and the correct code passes. This is exactly the data-loss branch of the plan's Spec problem 2.
   - Suggested fix: make `badHalf` invalid by a field other than `page` (a non-ISO `createdAt`, a bad rect, or a non-UUID `id`), keeping `page: 3` and the shared `groupId`, and update the `validItems` filter in the loop to match. No failing test is needed first (the code is already right); the strengthened test should pass on the current code.

2. **The pair's differing colours are drawn by the layer without a test that looks at the layer** (non-blocking)
   - Where: `src/renderer/src/features/highlights/highlight-layer.tsx:46` (`colorOf` from the row)
   - Problem: AC-3's "both parts are drawn in the first part's colour" is proven only through `groupHighlights` (unit). The layer wiring is simple and visible, so this is a backlog item.
   - Suggested fix: a short e2e that seeds a pair with mint/pink halves and reads `data-highlight-color` on both pages.

3. **`restore`'s log line can read "a pair (pages 3–2)"** (non-blocking)
   - Where: `src/main/highlights/highlights.ts:285` (`what`), called from `restore` at `:340`
   - Problem: `what` prints the items in the order the caller sent them, and says "a pair" for any two items. The renderer always sends `remove`'s page-ordered result, so only a hand-made call shows it. Cosmetic.
   - Suggested fix: sort by page before formatting, or say "2 items" when the two don't form a linked pair.

### Fixed since the previous round
- First round.
