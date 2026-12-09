# Code review: batch-15 (backlog fast lane, Team B)

## Round 1 — 2026-11-29
Verdict: APPROVED (0 blocking, 2 non-blocking)

### Checks
Ran by the pipeline after the last change; not re-run (no doubt to confirm).

| Check | Result |
|---|---|
| build | pass (only the harmless lucide-react "use client" warning) |
| typecheck / lint | pass / pass |
| unit | pass (149 files, 1187 tests) |
| e2e | pass (28 of 28: highlights-data, cross-page-highlights, highlight-notes, backup-restore) |
| check-pins | pass |

### Items
| Group | Done | Test(s) | Notes |
|---|---|---|---|
| restore-log-pair-rule | yes | existing `highlights.test.ts:292-295` (pair / 2 items log lines) | `what()` now uses `isLinkedPair` from `shared/highlight-pairs`; the hand-written `groupId` casts are gone. Log wording only |
| cross-page-and-area-e2e | yes | `F029_ADV25_noteRightAfterHighlightKeyOnPair`, `F016_ADV25_noteRightAfterAreaHighlightKey` | Rename to `...WithDifferentColours...` done; AC-3 test moved above the AC-4 heading. New cases make the highlight with H, check the first part (page 2) is selected, press N, type, and assert the note is saved (both halves for the pair) |
| merge-line-rects-vertical-test | yes | `F020_mergeLineRects_vertical` | Covers one column joining, two columns ordered left to right, empty box dropped, and side-by-side boxes kept apart in vertical mode but joined in horizontal mode, so removing the `vertical` branch fails the test. Expected numbers checked by hand |
| restore-cancel-escape-test | yes | `F031_cancelAndEscapeForgetTheCheckedBackup` | Failing-first recorded in commit e7a067e (with the call removed from `dismiss`, the confirm resolved instead of being refused). Checks both Cancel and Escape, then nothing restored, no pending file, no set-aside folder |

### Findings
1. **New ADV-25 pair test sits under the AC-4 heading** (non-blocking)
   - Where: `e2e/cross-page-highlights.spec.ts:286-289`
   - Problem: the item moved the AC-3 test out from under the AC-4 heading, but the new `F029_ADV25_...` test now sits there instead; AC-4 is export, so the heading mislabels it again.
   - Suggested fix: move the ADV-25 test above the AC-4 heading (after the AC-3 tests) or give it its own short heading.
2. **Cast in the log helper is not needed** (non-blocking)
   - Where: `src/main/highlights/highlights.ts:299`
   - Problem: `isLinkedPair([first, second] as Highlight[])` sorts and casts only to call a check that doesn't depend on order; `isLinkedPair(items)` reads simpler. No test pins the non-UUID `groupId` case the item named (it logs "2 items" now, by the shared rule).
   - Suggested fix: pass `items` directly; optionally add a unit line for two items sharing a non-UUID `groupId`.
