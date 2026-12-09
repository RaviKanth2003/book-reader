# Code review: F-009 Area highlighter for scanned pages

## Round 2 — 2026-11-21
Verdict: APPROVED (0 blocking, 1 non-blocking)

### Checks
| Check | Result |
|---|---|
| Builder commits change no test file | pass (`3249322` touches only `src/renderer/src/features/highlights/area-tool.tsx`; the test changes are the tester's `5f1f969`) |
| build | pass |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass (739 tests, 92 files) |
| e2e (`area-highlighter`, `text-highlighter`, `highlight-geometry`, `links`, `zoom`) | pass (47 / 47, 2.5 min) |
| check-ac -- F-009 | pass (all 6 ACs have a test) |
| check-pins | pass |
| Broken-code spot-check | skipped (ordinary tier) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | Yes | `F009_AC1_dragThenHKeyAddsAreaHighlight_{ltr,rtl}`, `F009_AC1_highlightButtonAddsAndSurvivesRestart`, `F009_AC1_doublePressOfHAddsOnce` | `expectPendingAreaBox` before `H`; the "gone after `H`" check (`toHaveCount(0)`) now proves something |
| AC-2 | Yes | `F009_AC2_cursorAndToolPerPage`, `F009_AC2_dragOnScannedPageDrawsAreaNotText` | Dashed box visible after release and within 1 px of `areaSelection().box` |
| AC-3 | Yes | `F009_AC3_boxMatchesStoredRectAtEveryZoom`, `F009_AC3_resizeClearsAreaSelection` | |
| AC-4 | Yes | `F009_AC4_classifyDrag` (unit), `F009_AC4_clickOnHighlightSelectsIt`, `F009_AC4_smallDragDoesNothing`, `F009_AC4_escapeCancelsDrag` | |
| AC-5 | Yes | `F009_AC5_clampBox` (unit), `F009_AC5_dragPastEdgeStopsAtPageEdge`, `F009_AC5_dragFromBackgroundDoesNothing` | |
| AC-6 | Yes | `F009_AC6_deleteAreaHighlightWithUndo`, `F009_AC6_darkLuminanceDiffers`, `F009_AC6_readOnlyDisablesHighlight` | Read-only: the drag still leaves the dashed selection (`expectPendingAreaBox`) |

The fix draws the dashed box from the live drag while it runs, else from the store's
`selection` when it is `kind: 'area'` on this page (`area-tool.tsx:70-72`, `:159`). The
`useHighlights` selector sits above the `if (!active) return null` early return (hooks order
is safe) and returns the stored `box` object, so it doesn't re-render on every store change.
Commit (`H`, pill), Escape, a click, zoom, resize and leaving the page all clear the store
selection, so the box goes with it; the existing `toHaveCount(0)` checks cover those paths.

### Findings
1. **A new drag on the facing scanned page leaves the old pending box drawn until release** (non-blocking, backlog)
   - Where: `src/renderer/src/features/highlights/area-tool.tsx:118` (`clearAreaSelectionOn(page)` clears only this page's selection)
   - Problem: with both pages scanned, a pending selection on page 2 stays drawn while a drag
     runs on page 3 (two dashed boxes for a moment), and survives a drag on page 3 that ends as
     `'none'` (under 8 x 8). The spec doesn't state this case; on a normal release the new
     selection replaces it.
   - Suggested fix: later, clear any area selection (not only this page's) on pointerdown.

### Fixed since the previous round
- Round 1 finding 1, pending area selection not drawn after release (blocking): fixed
  (`3249322`; proven by the tester's `expectPendingAreaBox` in AC-1, AC-2 and AC-6)
- Round 1 finding 2, `usePageKind` duplicates `TextLayer`'s effect (non-blocking): still open, backlog

## Round 1 — 2026-11-21
Verdict: CHANGES REQUESTED (1 blocking, 1 non-blocking)

### Checks
| Check | Result |
|---|---|
| Builder commits change no test file | pass (`55dd1f4`, `9ac9d89` touch only `src/` code and the spec status; `40f7e89` is the tester's) |
| build | pass |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass (739 tests, 92 files) |
| e2e (`area-highlighter`, `text-highlighter`, `highlight-geometry`, `links`, `zoom`) | pass (47 / 47, 2.5 min) |
| check-ac -- F-009 | pass (all 6 ACs have a test) |
| check-pins | pass |
| Broken-code spot-check | skipped (ordinary tier) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | Partly | `F009_AC1_dragThenHKeyAddsAreaHighlight_{ltr,rtl}`, `F009_AC1_highlightButtonAddsAndSurvivesRestart`, `F009_AC1_doublePressOfHAddsOnce` | Highlight, saved file, restart and both directions are right. "The dashed area selection is gone" is only true because it is never drawn after release (finding 1) |
| AC-2 | Partly | `F009_AC2_cursorAndToolPerPage`, `F009_AC2_dragOnScannedPageDrawsAreaNotText` | Cursor per page, no DOM selection, text drag on page 2 are right. "A dashed area selection is drawn" is not met once the button is released (finding 1); the test checks only the hook |
| AC-3 | Yes | `F009_AC3_boxMatchesStoredRectAtEveryZoom`, `F009_AC3_resizeClearsAreaSelection` | |
| AC-4 | Yes | `F009_AC4_classifyDrag` (unit), `F009_AC4_clickOnHighlightSelectsIt`, `F009_AC4_smallDragDoesNothing`, `F009_AC4_escapeCancelsDrag` | Escape is swallowed in the window capture phase, so F-008's deselect doesn't run (release doc order) |
| AC-5 | Yes | `F009_AC5_clampBox` (unit), `F009_AC5_dragPastEdgeStopsAtPageEdge`, `F009_AC5_dragFromBackgroundDoesNothing` | |
| AC-6 | Yes | `F009_AC6_deleteAreaHighlightWithUndo`, `F009_AC6_darkLuminanceDiffers`, `F009_AC6_readOnlyDisablesHighlight` | |

Backlog items (in-flight guards, held `H` / `Delete`, no `text` key) are built and unit-tested as planned.
Hard rules, security baseline, architecture (`lib/area-drag.ts` pure with tests, no PDF.js outside
`pdf/`), tokens (`--accent`, `--accent-soft`, `--radius-sm`), listener cleanup and the failed-page
check (`PageState` `'error'`) are fine.

### Findings
1. **The pending area selection is not drawn after the button is released** (blocking)
   - Where: `src/renderer/src/features/highlights/area-tool.tsx:138-145` (`onPointerUp` calls
     `endDrag()`, which does `setBox(null)` at line 73, then sets the store's selection) and
     `:165-171` (the dashed box renders only from the local drag `box` state). Nothing else draws
     `selection.kind === 'area'`: `highlight-layer.tsx` and `floating-buttons.tsx` have no dashed
     box; the pill is positioned from `selection.box` with nothing above it.
   - Problem: the spec says a released drag leaves a dashed area selection on the page until it is
     committed or cleared: AC-2 "when I drag on page 3, then a dashed area selection is drawn";
     AC-1 "the dashed area selection is gone" after `H`; UI "The area selection: a 2 px dashed
     `--accent` border … F-008's 'Highlight' pill appears 8 px below its bottom edge"; AC-6 "a drag
     still draws the area selection" (read-only). Today the box vanishes on release and the reader
     sees only a floating "Highlight" pill with no mark of which area it will highlight. The tests
     miss it because they read `areaSelection()` from the store; `areaDragBox` (helper comment:
     "shown while a drag runs") is only checked during a drag or for its absence.
   - Suggested fix: keep drawing the dashed box while the store holds an area selection for this
     page (render it from `highlightsStore`'s `selection` when `kind === 'area'` and `page` matches,
     in addition to the live drag box), so it stays after release and goes when the selection is
     committed, cleared (`Escape`, a click, zoom, resize, page change) or replaced by a new drag.
   - Failing test first: **yes**. In `e2e/area-highlighter.spec.ts`, after the release in
     `F009_AC2_dragOnScannedPageDrawsAreaNotText` (and in AC-1 before `H`, and in
     `F009_AC6_readOnlyDisablesHighlight`), assert a dashed selection box is visible on the page
     and matches `areaSelection().box` within 1 px; AC-1's existing "gone after `H`" check then
     proves something. The tester picks the test id (the existing `area-drag-box` or a new one for
     the pending selection).

2. **`usePageKind` copies `TextLayer`'s page-kind effect** (non-blocking, backlog)
   - Where: `src/renderer/src/features/highlights/use-page-kind.ts`
   - Problem: two copies of the same "ask once per document and page, ignore stale answers" logic
     can drift (the plan chose to leave `TextLayer` alone).
   - Suggested fix: later, have `TextLayer` use `usePageKind` too.
