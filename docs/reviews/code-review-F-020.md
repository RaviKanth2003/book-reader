# Code review: F-020 Text features on scanned pages

## Round 2 — 2026-11-28
Verdict: APPROVED (0 blocking, 2 non-blocking)

Reviewed: `git diff main...HEAD`. Only one commit since round 1: `4326c91` (tester), which changes
`e2e/library-covers.spec.ts` only. No builder commit since round 1, so no product code changed; the
builder commits `18e2f14` and `4a1a20a` still change no test file.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (exit 0, reported after the last change) |
| unit | pass, 1137/1137 in 140 files (reported) |
| e2e | pass, 13 specs, 106/106 (reported) |
| check-pins / check-ac F-020 | pass (exit 0, reported) |
| Mutation spot-checks (temp copy outside the repo) | `readOcrPageFrom` without its try/catch → `F020_AC3_searchReadsDontFillOcrMemory` fails on "promise rejected ... instead of resolving" (right reason). The turn-90 branch of `fromTextFrame` in `lib/ocr-layout.ts` broken → all 4 `ocr-layout` tests still pass (non-blocking 1) |

### AC coverage
Unchanged from round 1 (no product or AC test changed): AC-1 to AC-5 and the `'auto'` default are
implemented and tested as recorded below.

### Findings
1. **Turned text (text running down or up the shown page) has no unit test; `box` is unused** (non-blocking)
   - Where: `src/renderer/src/lib/ocr-layout.ts:89-103` (`toTextFrame`, `fromTextFrame`,
     `originFromTextFrame` for turn 90/270); `ocr-layout.test.ts:69` (`rotation0/90`)
   - Problem: both rotation cases lay out text that runs across the shown page, so `textTurn` is 0 and
     the turn 90/270 math is reached only by the e2e S4 case on `ocr-text.pdf` page 4. A broken turn-90
     mapping passed every unit test. Also, `OcrLayerNode.box` is computed but `ocr-text-layer.tsx`
     never reads it (only the unit test does).
   - Suggested fix: a unit case whose word rects run down the shown page (turn 90, and one for 270)
     asserting `left`, `top` and `rotate`; drop `box` or say in a comment it exists for tests. Backlog,
     with round 1's non-blocking 2 (vertical line merge).

2. **Merge with main still pending** (non-blocking; for the git-keeper; round 1 finding 3)
   - Where: `e2e/helpers/launch.ts` (conflicts with F-031 on main)
   - Problem: the checks ran on the branch, not the merged code. `e2e/backup-restore.spec.ts` on main
     opens no scanned fixture or real book, so it needs no `ocr` pin.
   - Suggested fix: merge main keeping both `launchApp` options, then rerun the checks before Gate 2.

### Fixed since the previous round
- 1 (blocking) memory run doesn't pin `ocr`: fixed. `library-covers.spec.ts:260` launches with
  `{ ocr: 'off' }`; `libraryScope().launch` passes it to `launchApp`, which seeds `settings.json` in the
  fresh user-data folder. A new grep of `e2e/` finds every other launch that opens a scanned fixture or
  `javabook.pdf` pinned (`highlightSession` defaults to Off; search, smooth-paging, themes, ocr pin it)
  or on the render harness page (`render-pages.spec.ts`, no OCR there).
- 2 (non-blocking) vertical line merge untested: still open (backlog).
- 3 (non-blocking) merge with main: still open (finding 2 above).
- 4 (non-blocking) doc edits at Gate 2: still open, for the main session at Gate 2.

## Round 1 — 2026-11-28
Verdict: CHANGES REQUESTED (1 blocking, 3 non-blocking)

Reviewed: `git diff main...HEAD` (the branch's own changes; `main..HEAD` also shows F-031/F-032 work
that landed on main after the branch point). Builder commits `18e2f14` and `4a1a20a` change no test
file (checked with `git show --stat`).

### Checks
| Check | Result |
|---|---|
| build | pass (exit 0, reported after the last change) |
| typecheck | pass (exit 0, reported) |
| lint | pass (exit 0, reported) |
| unit | pass, 1137/1137 in 140 files (reported) |
| e2e | pass, full suite 363/363 in 11.2 min (reported; `@slow` runs need `BOOK_READER_FULL=1` and are not in it) |
| check-pins | pass (exit 0, reported) |
| check-ac F-020 | pass (exit 0, reported) |
| Mutation spot-checks (temp copy outside the repo) | 7 of 8 mutations caught by the right test: no space items in `ocrSearchItems` → `F020_AC3_ocrWordsToSearchItems`; zero-gap space with a width, font size ignoring metrics → both `F020_AC1_ocrLayerLayout_*`; `off` counted as unread → `F020_AC3_runnerCountsUnreadAndOff`; scanned-only sentences swapped → `F020_AC3_searchNoteSentences`; memory hit ignored → `F020_AC3_searchReadsDontFillOcrMemory`; default back to `'off'` → `F020_ocrDefaultAutoStoredOffKept` and 3 `saved-ipc` tests. Survived: `mergeLineRects(…, vertical)` ignored (non-blocking 1) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `ocr-text-layer.tsx`, `lib/ocr-layout.ts` (band layout, space spans, `scaleX`, turned text via `--rotate` and `data-text-turn`), `isVerticalLayer` in `read-selection.ts` | `F020_AC1_ocrLayerLayout_rotation0/90` (unit), `F020_AC1_highlightCopyRotateRestart_bothDirections` (e2e) | Words go in with `textContent` only; no `innerHTML` in `features/ocr` |
| AC-2 | yes: `.ocrTextLayer` pointer routing (container `none`, words `auto`, spaces/br `none`, `.selecting > .endOfContent` `auto`); layer reloads on `onOcrPage` for its own page | `F020_AC2_wordDragSelectsMarginDrawsArea`, `F020_AC2_layerAppearsDuringAreaDrag` | Area tool keeps pointer capture, so a drag in progress completes when the layer appears |
| AC-3 | yes: `getText` OCR path via `readOcrPage` (memory or cache only, never remembers, never starts the worker), `PageSkip` counts, `searchNote`, `SCANNED_ONLY_SENTENCE` removed | `F020_AC3_searchNoteSentences`, `F020_AC3_runnerCountsUnreadAndOff`, `F020_AC3_ocrWordsToSearchItems`, `F020_AC3_searchReadsDontFillOcrMemory` (unit), `F020_AC3_searchRecognizedNotesAndOff` (e2e) | Sentences match the spec word for word |
| AC-4 | yes: DOM built with `createElement` + `textContent` | `F020_AC4_markupWordsStayText` | Search and the layer log no words (D10) |
| AC-5 | yes: unchanged F-008/F-029 path; OCR layer sits in the page slot; the `:has(.textLayer.selecting) .area-tool` rule keeps page 2's selection when page 3 is unread | `F020_AC5_splitByPageTextAndOcrParts` (unit), `F020_AC5_crossPagePairs_bothDirections`, `F020_AC5_mixedTextPlusOcrAndHeldPage` (e2e) | |
| Scope: default `'auto'`, stored Off kept | yes: `app-files.ts` `ocrField.default`, `ocrSettingOf` | `F020_ocrDefaultAutoStoredOffKept`, `F020_ocrSettingFallbackIsAuto` | Settings load before `startOcr` and the reopen (`main.tsx`), so a stored Off is known before any book opens |

Hard rules and security: no new IPC channel, preload unchanged, no network, no dependency change, no
`git stash`, no book committed. Architecture: layout and search items are pure in `lib/ocr-layout.ts`
with unit tests; no PDF.js import outside `pdf/`. UI: no new controls; notes keep `text-xs text-muted`,
the scanned-only line keeps its Info icon.

### Findings
1. **A memory run that opens `javabook.pdf` doesn't pin `ocr`** (blocking; test file)
   - Where: `e2e/library-covers.spec.ts:255-263` (`F011_AC2_workingSetBelow1GBWhileAllCoversAreMade @slow`,
     launched through `libraryScope().launch()` with no `ocr` option)
   - Problem: the spec's Test plan says every other e2e test that opens a scanned fixture, naming "the
     memory runs", pins `ocr` itself, because the default is now `'auto'`. The plan's own list counts
     `javabook.pdf`'s memory runs as scanned-fixture tests (search, smooth-paging, highlight-memory are
     pinned), but this one was missed. With the new default, F-019's kind sort and OCR worker can start
     while the test measures the 1 GB working set, so it can fail at the release gate for a reason
     outside F-011 (`@slow` runs need `BOOK_READER_FULL=1` and weren't part of the 363/363 run).
   - Suggested fix: the tester passes `ocr: 'off'` at that launch (or as the default in `libraryScope`,
     as `highlightSession` does), then greps `e2e/` once more for every launch that opens a real book.
     No failing test first: it's a pin in a test, not a product bug.

2. **The vertical line merge has no unit test** (non-blocking)
   - Where: `src/renderer/src/lib/highlight-geometry.ts:81` (`mergeLineRects(boxes, vertical)`)
   - Problem: with the `vertical` branch removed, all 249 `lib/` unit tests still pass; only the
     rotated-page e2e (S4) would notice.
   - Suggested fix: a case in `highlight-geometry.test.ts` with word boxes in one column (two columns
     → two rects, left to right). Backlog.

3. **The branch doesn't merge cleanly with main** (non-blocking; for the git-keeper)
   - Where: `e2e/helpers/launch.ts` (conflict with F-031 on main; `src/shared/ipc.ts` and
     `docs/backlog.md` auto-merge)
   - Problem: the checks ran on the branch, not on the merged code. F-031's e2e tests on main were
     written while the default was Off.
   - Suggested fix: merge main, keep both `launchApp` options, check whether `e2e/backup-restore.spec.ts`
     opens a scanned fixture (pin `ocr` if so), and rerun the checks before Gate 2.

4. **Doc edits left for Gate 2** (non-blocking; reminder)
   - Where: spec "Changes to earlier specs"; plan "Spec problems" 5
   - Problem: the F-014 "changed by F-020" line, the note under v0.5's input map table and the
     backlog's ADV-25 follow-up line are not in the branch (the builder may not edit specs).
   - Suggested fix: the main session makes them at Gate 2, as the plan says.

### Fixed since the previous round
- First round.
