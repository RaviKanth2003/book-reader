# Plan: F-009 Area highlighter for scanned pages

Date: 2026-11-21 · Spec: `docs/features/F-009-area-highlighter.md` (ready) · Release: `docs/releases/v0.2.md` · Tier: ordinary

## Spec problems

None blocks the start; the plan resolves each as written.

1. **Zoom and resize don't clear a selection yet.** The spec says the area box is in CSS px and a zoom, resize or page change clears it. `startSelectionWatch` (`app-highlights.ts`) only clears on a page change or a new document. The plan clears an area selection in the area tool itself when its page box's size changes or the tool unmounts.
2. **`Escape` during a drag.** `decideHighlightKey` knows only "clear selection / deselect". The release doc puts "cancel an area drag" first. The plan handles it inside the area tool (a capture-phase `keydown` while a drag runs, which stops the event), so `highlight-keys.ts` keeps its contract.
3. **`areaSelection()` hook is new.** The hook has only `getHighlightSelection()` (the kind, no box). The plan adds `areaSelection()` and a test id for the dashed drag box.
4. **Click on a highlight inside the area tool.** The spec says a click uses "F-008's hit test". That hit test lives in `use-highlight-input.ts` (window-level, `pointerup`) and already works when the target is any element inside a shown page. The plan reuses it unchanged; the area tool does nothing for a click.

## 1. Summary

After this feature, a scanned page of the shown spread (F-024 kind `scanned`) carries a transparent crosshair layer. A drag draws a dashed box clamped to that page; releasing a box of at least 8 × 8 px sets the store's `selection` to `{ kind: 'area', page, box }`. F-008's "Highlight" pill and `H` commit it (that code is built and unit-tested). Text pages keep the text layer and nothing changes there. Two backlog items for F-009 are also handled (in-flight guard, no `text` key).

## 2. Files

| File | Action | Purpose |
|---|---|---|
| `src/renderer/src/lib/area-drag.ts` | create | Pure: `clampBox`, `classifyDrag`, thresholds |
| `src/renderer/src/lib/area-drag.test.ts` | create | Unit tests for both |
| `src/renderer/src/features/highlights/area-tool.tsx` | create | The layer: pointer handling, dashed box, Escape, clearing on resize |
| `src/renderer/src/features/highlights/use-page-kind.ts` | create | `usePageKind(doc, page)` → `PageKind \| null \| undefined` (same logic as `TextLayer`'s effect; `TextLayer` is left alone) |
| `src/renderer/src/features/highlights/area-selection.ts` | create | `areaSelection()` for the test hook (reads the store's selection plus the page box element) |
| `src/renderer/src/features/highlights/index.ts` | change | Export `AreaTool`, `areaSelection` |
| `src/renderer/src/features/book-spread/book-view.tsx` | change | Mount `AreaTool` on shown pages, after `TextLayer`, before `LinkLayer`; pass `failed` from the canvas report |
| `src/renderer/src/features/highlights/use-highlight-input.ts` | change | Import `CLICK_SLOP_PX` from `lib/area-drag.ts` (one constant for 4 px) |
| `src/renderer/src/features/highlights/highlight-action.ts` | change | In-flight guard (backlog) |
| `src/renderer/src/features/highlights/delete-highlight.ts` | change | In-flight guard per id (backlog) |
| `src/renderer/src/lib/highlight-keys.ts` | change | Ignore `e.repeat` for `H` and `Delete` (backlog) |
| `src/renderer/src/features/open-book/test-hook.ts`, `src/renderer/src/main.tsx` | change | Add `areaSelection()` to the hook |
| `src/renderer/src/styles.css` | change | `.area-tool` (crosshair, `user-select: none`, `touch-action: none`) and `.area-box` (2 px dashed `--accent`, `--accent-soft` at 40%, `--radius-sm`) |
| `e2e/area-highlighter.spec.ts`, `e2e/helpers/area-highlighter.ts` | create | Owned e2e spec and helpers (drag by page-box fractions, `areaSelection`) |
| `docs/features/F-004-navigation.md` | no change | The Input map rows come from the release doc; verify they match |

## 3. Interfaces

```ts
// lib/area-drag.ts
import type { Box } from './link-geometry'
import type { Size } from './render-size'
export const CLICK_SLOP_PX = 4
export const MIN_AREA_PX = 8
export interface Point { x: number; y: number }
/** Both points in page-box CSS px; each is clamped into [0,w]x[0,h]; the box is normalised (x,y = top-left). */
export function clampBox(start: Point, current: Point, pageBox: Size): Box
/** `moved`: pointer travel in px from press to release (unclamped). */
export function classifyDrag(moved: number, box: Box): 'click' | 'area' | 'none'
// moved < 4 → 'click'; else width >= 8 && height >= 8 → 'area'; else 'none'.

// features/highlights/area-tool.tsx
export interface AreaToolProps { doc: PdfDocument; page: number; width: number; height: number; failed: boolean }
export function AreaTool(props: AreaToolProps): React.JSX.Element | null
// features/highlights/area-selection.ts
export function areaSelection(): { page: number; box: Box } | null
```

Spec test hook: `areaSelection() → { page, box } | null` on `window.__bookReaderTest` (box relative to the page box, CSS px).

Area tool behaviour:
- Renders only when `usePageKind` is `'scanned'` and `!failed`. Root: `<div data-testid="area-tool" data-page class="area-tool absolute inset-0">`.
- `pointerdown` (button 0, not on a `[data-testid="page-link"]`; the link layer is above, so it gets those): `preventDefault()` (also on `mousedown`), `setPointerCapture`, remember start (relative to the layer's `getBoundingClientRect`), clear an existing area selection. `pointermove`: update the dashed box with `clampBox`. `pointerup`: `classifyDrag(hypot(dx, dy), box)`: `'area'` → `setSelection({ kind: 'area', page, box })`; `'click'` and `'none'` → nothing here (the click is the window-level hit test). Remove the dashed box.
- `Escape` while a drag runs: a `window` capture `keydown` listener, added at `pointerdown` and removed at the end, calls `stopPropagation()` and cancels (box gone, the later `pointerup` makes nothing). `pointercancel` and `lostpointercapture` also cancel.
- Size change or unmount: if the store's selection is `area` on this page, `setSelection(null)`; cancel any drag.
- Dashed box: `data-testid="area-drag-box"`, no transition.

Area inputs are built by F-008's `highlight-action.ts` without a `text` key (already so; see backlog handling).

## 4. Steps

1. **Pure helpers** (AC-4, AC-5). Write `lib/area-drag.ts` and its unit tests first. Check: `npm test -- --reporter=dot`.
2. **Backlog guards** (no AC; F-008 backlog). Failing unit tests first: in `highlight-action.test.ts` a second `highlight()` call while the first `add` is pending adds once; in `delete-highlight.test.ts` a second delete of the same id while pending removes once; in `highlight-keys.test.ts` `repeat: true` gives `null` for `H` and `Delete`. Then add an `inFlight` flag in the action, an in-flight `Set<string>` in the deleter, and the `repeat` check. Check: unit tests.
3. **Page kind hook and styles.** `use-page-kind.ts`, `.area-tool` and `.area-box` CSS. Check: typecheck and lint.
4. **Area tool** (AC-1, 2, 4, 5). Write `area-tool.tsx` as described. Check: typecheck, lint.
5. **Mount in the book view** (AC-2, AC-5). In `book-view.tsx`: `{p.shown && <AreaTool .../>}` between `TextLayer` and `LinkLayer`; `failed` from the page's report (`reports.get(p.page)?.state`; the builder confirms the name of the failed state in `PageReport`). Check: open `scanned.pdf` by hand; a text page still selects text.
6. **Test hook and helpers.** `area-selection.ts`, `test-hook.ts`, `main.tsx`; the e2e helper. Check: typecheck.
7. **e2e and release checks.** Make the owned spec pass, then `typecheck`, `lint`, `test`, `check-ac -- F-009`, and the specs listed in section 5.

## 5. Tests

Unit tests are in `src/renderer/src/lib/area-drag.test.ts` unless noted. e2e tests are in `e2e/area-highlighter.spec.ts` (owned) and use `highlightSession`, `openBookAt`, `highlightBoxes`, `dragPoints`, `pageRect` from the F-008 helpers. Drags are given as fractions of the page box (`pageRect`).

| Test name | Type | Fixture | Asserts |
|---|---|---|---|
| `F009_AC1_dragThenHKeyAddsAreaHighlight` | e2e | scanned.pdf, page 2 of [2, 3] | Drag 20/20% to 60/40%, `H`: `highlightBoxes(2)` box matches the drag within 1 px; no `area-tool` drag box and `areaSelection()` null; store and saved file hold one `{ kind: 'area', page: 2 }`, one rect, no `text` key. Run in `ltr` and `rtl` |
| `F009_AC1_highlightButtonAddsAndSurvivesRestart` | e2e | scanned.pdf | Same drag, click "Highlight"; relaunch with the same user-data dir; drawn in the same place |
| `F009_AC1_doublePressOfHAddsOnce` | e2e | scanned.pdf | Backlog: a held or repeated `H` makes one highlight (also covers no `text` key in the saved file) |
| `F009_AC2_cursorAndToolPerPage` | e2e | mixed-scanned.pdf [2, 3] | Computed `cursor` is `text` over page 2's text, `crosshair` over page 3 |
| `F009_AC2_dragOnScannedPageDrawsAreaNotText` | e2e | mixed-scanned.pdf | Drag on page 3: `areaSelection()` set, `getSelection().toString()` empty; drag across page 2 text: text selected, `areaSelection()` null; no toolbar control used |
| `F009_AC3_boxMatchesStoredRectAtEveryZoom` | e2e | scanned.pdf | After AC-1's highlight: at 50, 100, 200% (scrolled into view), fit width and single-page mode (800 × 900) the drawn box equals the stored rect converted for that size, within 1 px |
| `F009_AC3_resizeClearsAreaSelection` | e2e | scanned.pdf | A pending area selection is gone after a zoom step (spec: selection clears on zoom or resize) |
| `F009_AC4_classifyDrag` | unit | – | 3 px → `click`; 5 px with 7 × 20 box → `none`; 5 px with 8 × 8 → `area`; 4 px exactly is not a click |
| `F009_AC4_clickOnHighlightSelectsIt` | e2e | scanned.pdf, highlight written with `writeHighlightsFile` | A click under 4 px on it selects it; a click elsewhere on the page selects nothing |
| `F009_AC4_smallDragDoesNothing` | e2e | scanned.pdf | A 5 px drag: `areaSelection()` null and no highlight selected |
| `F009_AC4_escapeCancelsDrag` | e2e | scanned.pdf | `Escape` mid-drag removes the dashed box; releasing makes no selection; `Escape` is not passed on (an existing highlight stays selected if one was) |
| `F009_AC5_clampBox` | unit | – | Points beyond any edge clamp to the page; start/current in any order give the same normalised box; a start on an edge gives a zero-size box |
| `F009_AC5_dragPastEdgeStopsAtPageEdge` | e2e | scanned.pdf [2, 3] | Drag from page 2 onto page 3 and past the edge: the area selection's box ends at page 2's edge, `page` stays 2 |
| `F009_AC5_dragFromBackgroundDoesNothing` | e2e | scanned.pdf | A drag that starts outside every page draws and selects nothing |
| `F009_AC6_deleteAreaHighlightWithUndo` | e2e | scanned.pdf, highlight written before launch | Click, `Delete`: removed from the page and file, toast "Highlight deleted.", Undo restores it |
| `F009_AC6_darkLuminanceDiffers` | e2e | scanned.pdf | In Dark the relative luminance of the area's mean colour differs from the same area without the highlight by at least 0.05 (screenshot region, `withoutOverlays` as in F-008's theme test) |
| `F009_AC6_readOnlyDisablesHighlight` | e2e | scanned.pdf, file with a newer `schemaVersion` | A drag draws the area selection; the button is disabled; `H` adds nothing |
| `F009_backlog_noTextKeyOnAreaInput` | unit (in `highlight-action.test.ts`) | – | The input passed to `add` for an area selection has no own `text` property (extends `F008_AC7_areaSelectionAddsAreaHighlight`) |
| `F009_backlog_secondHighlightWhileSavingIsIgnored` | unit (`highlight-action.test.ts`) | – | A second `highlight()` during a pending add calls `add` once |
| `F009_backlog_secondDeleteWhileRemovingIsIgnored` | unit (`delete-highlight.test.ts`) | – | A second delete of the same id during a pending remove calls `remove` once |
| `F009_backlog_heldHIsIgnored` | unit (`highlight-keys.test.ts`) | – | `repeat: true` gives `null` for `H` and `Delete` |

Counts: 21 tests (7 unit, 14 e2e). Owned e2e spec: `e2e/area-highlighter.spec.ts`. Other specs to run because code they cover changes: `e2e/text-highlighter.spec.ts` (hit test, keys, action), `e2e/highlight-geometry.spec.ts`, `e2e/links.spec.ts` (layer order), `e2e/zoom.spec.ts` (area box clearing on zoom).

Backlog items tagged `→ F-009`: (1) "no `text` key on area inputs" is already built in `highlight-action.ts`; handled by the `noTextKeyOnAreaInput` test and the AC-1 saved-file check. (2) "double H or double Delete" is handled in step 2. None deferred.

## 6. Dependencies

None.

## 7. Risks and unknowns

- **R1: a drag from a scanned page into a text page's layer may select text** (mixed-scanned). Mitigation: `preventDefault` on `pointerdown` and `mousedown`, `user-select: none` on the tool, pointer capture so the move events stay on the tool. `F009_AC2_dragOnScannedPageDrawsAreaNotText` checks `getSelection()`; add a drag from page 3 across page 2 text if it leaks. Fallback is CSS only, no decision needed.
- **R2: `pointerup` on a captured element.** F-008's window listeners run in the capture phase on `document` and see the event first; a drag of 4 px or more reads an empty DOM selection and does nothing. If the hit test fires after an area drag, move the `classifyDrag` check into the tool and stop the event there.
- **R3: failed-page signal.** `PageReport.state` is the source for "page failed to render"; the builder confirms the exact value.
- **R4: Dark luminance (AC-6)** depends on `--highlight-blend` and `--highlight-opacity` giving at least 0.05 on a dimmed page. If it does not, it is a F-005/F-008 token question for the learner, not a test change.
- **R5: `two-up-scan.pdf`, rotated and cropped scanned pages** use F-008's geometry (its unit tests); no extra test here (spec: accepted).
