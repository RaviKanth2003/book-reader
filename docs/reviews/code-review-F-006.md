# Code review: F-006 Zoom and fit

## Round 1 — 2026-11-21
Verdict: APPROVED (0 blocking, 3 non-blocking)

Builder commits (`dd2f1df`, `056b785`) changed no test file: only `src/` and the spec's `status`
line. The tests come from the tester's commits (`32db859`, `20ccaeb`). Edits to existing tests
(settings objects gain `defaultZoom`, F-004 AC-4's mixed wheel/key step, the Ctrl+wheel comment)
match plan Spec problems 4 and 5 and weaken nothing. Broken-code spot-check skipped (ordinary tier).

### Checks
| Check | Result |
|---|---|
| build | pass |
| typecheck | pass |
| lint | pass (0 problems) |
| unit (`npm test`) | pass: 69 files, 555 tests |
| e2e (zoom, zoom-input, navigation, book-spread, open-book, page-canvas, render-pages, smooth-paging, themes, saved-files, app) | pass: 77 of 77 (3.0 min), no timing failures |
| check-pins | pass |
| check-ac F-006 | pass, but it counted only 7 ACs: AC-8 isn't seen (non-blocking 1). AC-8 does have tests |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `fitWidthScale`, `layoutSpreadAtScale`, scroll container with stable gutter, scroll start when a fit mode is chosen | `F006_AC1_fitWidthScale…`, `F006_AC1_layoutAtScale…` (unit); `F006_AC1_fitWidthAndFitSpread_bothDirections` (e2e, both directions, single-page) | Measures `clientWidth − 48` ±1, top start, scroll to bottom, fit spread = earlier boxes |
| AC-2 | yes: `ZOOM_STEPS`, `nextZoomStep`, zoom keys, toolbar group, disabled ends, `Ctrl+0` | `F006_AC2_zoomStepsAndNextStep`, `F006_AC2_zoomKeys` (unit); `F006_AC2_zoomStepsIndicatorAndCanvasPixels` (e2e, dpr 1.5, never-blank watcher) | Canvas pixels checked against round(css × dpr), or the AC-8 cap above 16 MP |
| AC-3 | yes: `lockZoom` in `window.ts` (visual limits 1,1 + `setZoomFactor(1)` per load), always-on Ctrl+wheel `preventDefault` in `app-events.ts`, Ctrl+wheel accumulator | `F006_AC3_ctrlWheelPreventedInEveryState` (unit); `F006_AC3_electronZoomNeverActs` (e2e: no book, loading, open) | |
| AC-4 | yes: `decideKey`/`decideWheel` in `lib/input-map.ts`, `scrollStartFor`, `modalOpen` store | `F006_AC4_*` (unit: keys, wheel rules, modal); `F006_AC4_scrollAndPageWhenZoomed_bothDirections`, `F006_AC4_rtlLeftArrowForwardAtFitSpread` (e2e) | Edge stops, PageDown start edge in both directions, modal stub step |
| AC-5 | yes: `createWheelAccumulator` (threshold 100, reset 300 ms, sign reset), `wheelDeltaPx`, still through F-004's limiter | `F006_AC5_*` (unit, fake clock); `F006_AC5_wheelAccumulation` (e2e); F-004 AC-4 e2e passes | |
| AC-6 | yes: `shared/zoom.ts` validator, `defaultZoom` field (default fit spread), `startZoomReset` on every new document, before `startLastBook` | `F006_AC6_defaultZoomValidator`, `F006_AC6_resetOnOpenUsesDefaultZoom` (unit); `F006_AC6_defaultZoomFromSettings` (e2e) | `defaultZoom` is in `rendererFields` although the plan said not renderer-writable: correct, because `rendererFields` controls what the renderer can read as well as patch (`saved-ipc.ts:31,63`), and the value is still validated on patch |
| AC-7 | yes: focus rules from F-004 reused; held `Enter` on a focused button goes through the shared limiter and a refused repeat is prevented | `F006_AC7_goToKeysAndFocusedArrows` (e2e) | |
| AC-8 | yes: `renderRadiusForZoom` (radius 0 above fit spread), `renderPixelSize` + `maxPixels` through `pdf/`, stale drawing taken over on a turn | `F006_AC8_*` in `render-size.test.ts`, `render-window.test.ts`; `F006_AC8_onlyShownSpreadDrawnAndCanvasCappedAt400` (e2e) | |

Hard rules and architecture: no network, no new dependency (lucide `Columns2`, `MoveHorizontal`,
`Minus`, `Plus` already pinned), math in `lib/` with unit tests, only `pdf/` touches the engine,
`renderPage` validates the new `maxPixels`. UI: icon-only buttons have `aria-label` and a tooltip
with the shortcut, `aria-pressed` on the fit toggle, `components/ui/Button`, tokens only, fixed-width
tabular percent, disabled state with no book.

### Findings
1. **check-ac doesn't see AC-8; AC-2's cap text predates AC-8** (non-blocking)
   - Where: `docs/features/F-006-zoom-fit.md:102` (`- AC-8 (learner decision …):`), `scripts/check-ac.mjs:28` (matches only `- AC-n:`); `docs/features/F-006-zoom-fit.md:79-80`
   - Problem: check-ac reports "all 7 ACs", so a missing AC-8 test would go unnoticed. AC-2 still says the cap is F-002's only, while AC-8 adds the 16 MP cap (the code and the e2e follow AC-8).
   - Suggested fix: at Gate 2's spec update, write the line as `- AC-8: (learner decision …)` and add "and AC-8's 16 MP cap" to AC-2's sentence.
2. **`wheelToAction` is now dead code** (non-blocking)
   - Where: `src/renderer/src/lib/navigation.ts:73`
   - Problem: `decideWheel` replaced it. Only its F-004 unit test still uses it.
   - Suggested fix: backlog: remove it with its test, or leave a note that `decideWheel` replaces it.
3. **On a turn above fit spread, the new page briefly shows the previous page's drawing** (non-blocking)
   - Where: `src/renderer/src/features/book-spread/book-view.tsx:193-197`, `page-canvas.tsx:252-257`
   - Problem: this follows AC-8's "never blank: the stale drawing rule applies", but what the reader sees is page 2's picture in page 4's slot until page 4 draws (also a cover's drawing in both slots of a pair). Worth a look during the release-gate click-through.
   - Suggested fix: none needed now; if the learner dislikes it, show the placeholder instead (spec decision).
