# Code review: batch-17 (backlog fast lane)

## Round 1 — 2026-11-29
Verdict: APPROVED (0 blocking, 1 non-blocking)

### Checks
Taken from the orchestrator's run after the last change (not re-run): build, typecheck, lint pass; unit 152 files / 1205 tests pass; e2e 14 tests (ocr-text, highlights-export, notices) pass; check-pins pass.

### Items
- OCR layout: turn-90/270 test and unused box: done. `ocr-layout.test.ts` adds `F020_AC1_ocrLayerLayout_textTurn90` and `_textTurn270` asserting text, rotate, left, top and box. The backlog item allows a comment instead of dropping `box`; `ocr-layout.ts:41` now says the component does not read it. No assertion weakened.
- ADV-01 export success toast stacking: done. `notices-store.ts` adds an optional `group`; a new notice replaces the earlier one of the same group and its timer is cleared. `export.ts` passes `group: 'export-saved'`. Test commit 81ca08d (test first) precedes the fix af351af. The test covers replacement, order, and the old timer being gone.

### Non-blocking
1. The test only covers the store. Nothing fails if `group: 'export-saved'` is removed from `features/highlights/export.ts:105`, which is the line that fixes the user-visible stacking. Add a cheap check of the flow (e.g. e2e: export, delete a highlight, export again, expect one toast).
