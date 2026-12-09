# Code review: F-008 Text highlighter

## Round 1 — 2026-11-21
Verdict: APPROVED (0 blocking, 1 non-blocking)

### Checks
| Check | Result |
|---|---|
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass: 637 tests, 81 files |
| build (`electron-vite build`, run by `test:e2e`) | pass (only the usual rolldown "use client" warnings) |
| e2e: text-highlighter, highlight-geometry, highlight-themes, highlight-kill, links, navigation, zoom, notices, highlights-data, themes, smooth-paging | pass: 69 of 69 (3.5 min), no timing failures |
| check-pins | pass |
| check-ac F-008 | pass: all 7 ACs have a test |
| Builder changed no test file | yes: builder commits `8cf99b0` and `c667bdf` touch only `src/`, `styles.css`, `tokens.md` (named by the spec) and the spec's status |
| Broken-code spot-check (temp copies outside the repo) | 22 of 22 mutations caught, each by the AC test for that rule, with the expected assertion (list below) |

Spot-check mutations (each failed its test for the right reason, then reverted):
- Unit: wrong inverse for rotation 90 (`F008_AC2_boxToPdfRectRoundTrip`); merge threshold 0.9 and no
  100-line cap (`F008_AC3_mergeLineRects`); first highlight wins (`F008_AC4_highlightAtLastWins`);
  `H` on read-only and `H` in a text input (`F008_AC7_highlightKeysFollowFocusRules`); Undo after
  the timeout (`F008_AC4_undoToastFor10s`); toast not closed on a new book
  (`F008_AC4_secondDeleteReplacesToast`); selection cleared after a rejected add
  (`F008_AC3_failedAddKeepsTheSelection`); `text: undefined` on an area add
  (`F008_AC7_areaSelectionAddsAreaHighlight`); no 2,000-character cut
  (`F008_AC1_selectionTextCollapsedAndCut`); rects split by DOM order instead of page box
  (`F008_AC3_rectsMatchedToPagesByBox_*`); `linkBox` ignores the origin
  (`F008_AC2_linkBoxSubtractsOrigin`); text content not cached / kept after release
  (`F008_AC1_textLayerUsesCachedTextContent`); userUnit applied to the geometry
  (`F008_AC2_getPageGeometryFromView`); `readPage` not counted (`document cleanup waits for a
  running link read`); `Ctrl+A` not prevented (`F008_AC7_ctrlAPreventedOutsideTextInputs`);
  `select` keeps the text selection (`F008_AC4_oneSelectionAtATime`); timed toast never closes
  (`F008_AC4_noticeActionAndTimeout`).
- e2e (built app from a temp copy): `startSelectionWatch()` not started →
  `F008_AC4_keysEscapeClickAndPageTurn` fails at "page turn clears the selection"; the pill gap
  8 → 24 px → `F008_AC1_dragAndHighlightButton_ltr` fails at "the pill is 8 px under the last line".

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `text-layer.tsx`, `read-selection.ts`, `highlight-action.ts`, `floating-buttons.tsx`, `use-highlight-input.ts` | `F008_AC1_dragAndHighlightButton_{ltr,rtl}`, `F008_AC1_keyHAndRestart`, `F008_AC1_blankSelectionNoButton`, `F008_AC1_rtlBook`, `F008_AC1_selectionTextCollapsedAndCut`, `F008_AC1_textLayerUsesCachedTextContent` | Box within 1 px of the range union, selection and pill cleared, store and file checked, restart checked |
| AC-2 | yes: `getPageGeometry`, `boxToPdfRect`, `linkBox` on `PageGeometry` | `F008_AC2_storedRectMatchesFixture`, `F008_AC2_coversInkAtThreeZooms`, `F008_AC2_fitWidthAndSinglePage`, `F008_AC2_rotatedPageS4`, `F008_AC2_boxToPdfRectRoundTrip`, `F008_AC2_linkBoxSubtractsOrigin`, `F008_AC2_getPageGeometryFromView` | Tolerances match the spec as amended by the learner's line-height decision (2 px along, 0.35 em across, 3 px to the range) |
| AC-3 | yes: `mergeLineRects`, `splitByPage`, one `add` per page | `F008_AC3_twoLinesTwoRects_{ltr,rtl}`, `F008_AC3_acrossPagesTwoHighlights_{ltr,rtl}`, `F008_AC3_mergeLineRects`, `F008_AC3_rectsMatchedToPagesByBox_*`, `F008_AC3_textSelectionAddsOncePerPage`, `F008_AC3_failedAddKeepsTheSelection` | |
| AC-4 | yes: `highlightAt`, `select`, outline, `delete-highlight.ts`, toast action and timeout, page-change watch | `F008_AC4_selectDeleteUndo`, `F008_AC4_keysEscapeClickAndPageTurn`, `F008_AC4_undoExpiresAfter10s`, `F008_AC4_undoToastFor10s`, `F008_AC4_secondDeleteReplacesToast`, `F008_AC4_oneSelectionAtATime`, `F008_AC4_highlightAtLastWins`, `F008_AC4_noticeActionAndTimeout` | Same `id`, `page`, `rects`, `text` after Undo is checked in the file |
| AC-5 | yes: tokens per theme in `styles.css` and `tokens.md` | `F008_AC5_visibleAndReadableInEveryTheme` | Luminance, contrast and computed styles vs tokens in all three themes; starting values passed unchanged |
| AC-6 | yes (F-007 save path, F-026 reopen) | `F008_AC6_survivesKill1sAfter` | Waits for F-026's reopen at page 20 before checking the box |
| AC-7 | yes: `getPageKind` gate, `decideHighlightKey`, `Ctrl+A` in `decideKey`, status and read-only gates | `F008_AC7_scannedPageHasNoTextLayer`, `F008_AC7_goToInputAndCtrlA`, `F008_AC7_idleWhileLoading`, `F008_AC7_readOnlyFile`, `F008_AC7_highlightKeysFollowFocusRules`, `F008_AC7_ctrlAPreventedOutsideTextInputs`, `F008_AC7_areaSelectionAddsAreaHighlight`, `F008_AC7_actionIdleWhileLoadingNoneOrReadOnly` | |

Rules checked with no finding: only `pdf/` imports pdfjs-dist (`pdfjs.ts` adds `TextLayer`); geometry
and key logic are pure functions in `lib/` with unit tests; text layers only on the shown spread
and cancelled/emptied on unmount or resize; text content dropped in `releasePage` and on destroy;
logs carry page numbers and error names only (D10); no new IPC, dependency or network path; layer
order canvas → highlight → text → link as the release doc says; the Escape order and focus rules
match the release doc's Input map; `.textLayer` rules copied from pdfjs-dist with one documented
addition (span hit-area pseudo-elements, no text, so the measured rects don't change).

### Findings
1. **A second `H` or pill click while the first add is still saving makes a duplicate highlight** (non-blocking)
   - Where: `src/renderer/src/features/highlights/highlight-action.ts:57-70`;
     `src/renderer/src/lib/highlight-keys.ts:33-35` (no `e.repeat` check);
     the same shape in `delete-highlight.ts:119-122` for a double `Delete`.
   - Problem: `highlight()` keeps the selection until every `add` resolves and has no
     in-flight guard, so a second call before that (double-click on the pill, `H` pressed twice or
     held, on a slow disk) sends the same `add` again and saves two identical highlights; deleting
     one then leaves the other, which looks like delete didn't work. A double `Delete` sends a second
     `remove` for the same id, which can end in an error toast. With a normal save (milliseconds)
     the window is small, so it isn't blocking.
   - Suggested fix: keep an "in flight" flag in the action (and the deleter, per id) and make a
     call while it is set do nothing; ignore repeated `H` (`e.repeat`). Start with a failing unit
     test: two concurrent `highlight()` calls → one `add` per page. Goes to `docs/backlog.md`.

### Fixed since the previous round
- (first round)
