# Plan: F-020 Text features on scanned pages

2026-11-28 · planner (Team C) · spec `docs/features/F-020-text-on-ocr-pages.md` (ready) · release `docs/releases/v0.5.md`

## Spec problems

None blocks the build. Each one below is settled inside the spec's intent. The main session only
needs to note them; no learner decision is needed.

1. **Search items as written join words with no space.** "Search" says a page's words become
   `{ str: word, hasEOL: last word of a line }`. `normalizeText` adds nothing between items, so
   "quick brown" would become "quickbrown". AC-3's S2 search would then fail, and the i-th match
   would no longer be the i-th mark that `markBoxes` finds in the DOM. **Plan:** the items are the
   layer's own text nodes in order: word, `' '`, word, …, and the last word of each line gets
   `hasEOL: true` (the layer's `<br>`). One function (`ocrSearchItems`) produces them, and a unit
   test checks it against the layer's node list.
2. **A bare space text node would be lost.** Between absolutely positioned spans, a whitespace-only
   text node is collapsed by CSS: it gets no box and, in Chromium, likely drops out of `Ctrl+C`.
   **Plan:** each space is its own transparent span over the gap between the two words (still a
   space text node, as the spec says).
3. **`getPageKind` in search keeps pages loaded.** It stores every page it reads, so a search over
   `javabook.pdf` would grow memory (F-014 AC-4). F-014's `getPageText` already returns `''`
   exactly when F-024 calls a page `scanned`, and it fills the kind cache. **Plan:** the runner
   calls `getPageText` first, and `''` takes the OCR path. This matches the spec's "a page whose
   kind is `scanned`" with no second PDF.js read.
4. **"F-019 slowed by the test hook" (AC-2):** F-019 has no slow hook, only `holdOcr`. **Plan:**
   the test holds OCR, starts the area drag, releases the hold (`holdOcr(false)`) while the mouse
   is still down, and finishes the drag after the layer appears. No new hook.
5. **Doc edits under "Changes to earlier specs".** The builder may not change specs
   (`process.md`). The main session makes these at Gate 2: the "changed by F-020" line in F-014,
   the note under v0.5's input map table, and the backlog's ADV-25 follow-up line.
6. **The `'off'` default sits in more places than the three the spec names.** These expectations
   also change with the spec, which does not weaken them:
   - `src/main/ipc/saved-ipc.test.ts`: 4 expectations
   - `e2e/saved-files.spec.ts`: 3 expectations

## 1. Summary

On a recognized scanned page of the shown spread, a transparent OCR text layer is built from
F-019's words. It carries F-008's text-layer marker, so the following work unchanged:
- F-008's selection, `H` and `Ctrl+C`
- F-016's colours and notes
- F-029's linked pairs
- F-014's marks

A drag that starts on a word selects text. A drag that starts anywhere else reaches F-009's area
tool. Search reads cached OCR words without filling F-019's memory and never starts the worker.
It counts pages "not read yet" and pages skipped because OCR is "off" separately, with new
sentences. The `ocr` default becomes `'auto'`, and a stored `'off'` is kept.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `src/renderer/src/lib/ocr-layout.ts` (+ `.test.ts`) | new | Pure: span layout from word rects (`linkBox`), line band, font size, `scaleX`; `ocrSearchItems` |
| `src/renderer/src/features/ocr/ocr-memory.ts` (+ `.test.ts`) | new | F-019's in-memory results (window pages + latest 10), moved out of `index.ts`; `readOcrPageFrom` that never remembers |
| `src/renderer/src/features/ocr/index.ts` | changed | Uses `ocr-memory`; exports `readOcrPage`; header comment (default `'auto'`) |
| `src/renderer/src/features/ocr/ocr-text-layer.tsx` | new | The layer component (DOM built with `textContent` only) |
| `src/renderer/src/features/book-spread/book-view.tsx` | changed | Mounts `<OcrTextLayer>` after `<AreaTool>`, before `<LinkLayer>` |
| `src/renderer/src/styles.css` | changed | OCR layer rules, scoped to `.ocrTextLayer` (F-008's `.textLayer` rules untouched) |
| `src/renderer/src/features/highlights/text-range.ts` | changed | `textRangeBoxes` takes a layer selector; adds `ocrLayerBoxes` |
| `src/renderer/src/main.tsx`, `src/shared/e2e.ts` | changed | Hook `ocrLayerBoxes`; `searchState()` gains `unreadSkipped`, `offSkipped` |
| `src/renderer/src/lib/search-runner.ts` | changed | `getText` may return a `PageSkip`; counts unread and off (`scannedSkipped` stays as their total) |
| `src/renderer/src/lib/search-labels.ts` | changed | `searchNote` replaces `noteFor` |
| `src/renderer/src/stores/search-store.ts` | changed | `unreadSkipped`, `offSkipped` |
| `src/renderer/src/features/search/index.ts` | changed | OCR path in `getText`; snapshot fields |
| `src/renderer/src/features/search/search-box.tsx` | changed | `SCANNED_ONLY_SENTENCE` removed; notes from `searchNote` |
| `src/renderer/src/stores/settings-store.ts` | changed | `ocrSettingOf` falls back to `'auto'` |
| `src/main/saved/app-files.ts` | changed | `ocrField.default: 'auto'` |
| `e2e/ocr-text.spec.ts` | new | F-020's e2e (owned) |
| `e2e/helpers/ocr-text.ts` | new | `ocrLayerBoxes`, `waitOcrLayer(page)`, `cursorAt(point)`, clipboard read |
| `e2e/helpers/launch.ts` | changed | `launchApp({ ocr?: 'auto' \| 'off' })` writes `{ schemaVersion: 1, ocr }` to `settings.json` only when no file exists yet |
| `e2e/helpers/search.ts` | changed | Snapshot type gains the two counts |

## 3. Interfaces

```ts
// lib/ocr-layout.ts — pure, no DOM
import type { Box } from './link-geometry'
import type { TextItem } from './search-text'
/** Font box per 1 px of font size (canvas fontBoundingBoxAscent/Descent ÷ size). */
export interface FontMetrics { ascent: number; descent: number }
export type OcrLayerNode =
  | { kind: 'word' | 'space'; text: string; left: number; top: number; fontSize: number; scaleX: number; box: Box }
  | { kind: 'br' }
/**
 * One line at a time, in the engine's order: word, space, word, …, br. Each word's box is
 * linkBox(word.rect, geometry, shown) horizontally and the line's band vertically (min top, max
 * bottom of the line's word boxes), so every span on a line has the same height and
 * mergeLineRects makes one clean rect per line. fontSize = band height / (ascent + descent);
 * top = band top − (fontSize − band height) / 2 (line-height 1); scaleX = box width ÷
 * measure(text, fontSize). A space spans the gap to the next word (width max(gap, 0); scaleX 0
 * when the gap is 0). A br follows every line, the last one too.
 */
export function ocrLayerNodes(
  page: Pick<OcrPage, 'lines'>, geometry: PageGeometry, shown: Size,
  metrics: FontMetrics, measure: (text: string, fontSize: number) => number
): OcrLayerNode[]
/** The items F-014's normalizeText reads: the same text nodes as ocrLayerNodes, br → hasEOL on the item before. */
export function ocrSearchItems(page: Pick<OcrPage, 'lines'>): TextItem[]

// features/ocr/ocr-memory.ts
export interface OcrMemory {
  get(page: number): OcrPage | undefined         // no reordering
  remember(page: number, result: OcrPage): void   // F-019's rule: window pages + latest 10
  clear(): void
  size(): number
}
export function createOcrMemory(deps: { windowPages(): readonly number[]; latest: number }): OcrMemory
/** Memory first, else fetch; never remembers, never starts anything; a rejection → null. */
export function readOcrPageFrom(memory: Pick<OcrMemory, 'get'>, fetch: (page: number) => Promise<OcrPage | null>, page: number): Promise<OcrPage | null>

// features/ocr/index.ts (added)
/** F-020 search: the open book's result without filling memory or starting the worker (null when none, or another book). */
export function readOcrPage(page: number): Promise<OcrPage | null>

// features/ocr/ocr-text-layer.tsx
export function OcrTextLayer(props: { doc: PdfDocument; page: number; width: number; height: number; failed: boolean }): React.JSX.Element | null

// lib/search-runner.ts
export type PageSkip = { skipped: 'unread' | 'off' }
// RunnerDeps.getText(page): Promise<string | PageSkip>   ('' still counts as 'unread': F-014's tests keep working)
// onProgress(update: { matches; scannedSkipped; unreadSkipped; offSkipped; failedPages; capped })

// lib/search-labels.ts
export interface SearchCounts { unread: number; off: number; failed: number; pageCount: number }
/**
 * scannedOnly: when unread + off === pageCount > 0 — ocrMode 'off' →
 * 'This book has only scanned pages. Turn on "Read text on scanned pages" in Settings to search it.'
 * 'auto' → 'This book has only scanned pages, and none has been read yet. Search again in a moment.'
 * notes (when not scanned-only): unread line, then off line, then F-014's "couldn't be searched" line.
 *   unread: "1 scanned page hasn't been read yet, so it wasn't searched." / "<n> scanned pages haven't been read yet, so they weren't searched."
 *   off: "1 scanned page wasn't searched because reading text on scanned pages is off. Turn it on in Settings."
 *        / "<n> scanned pages weren't searched because reading text on scanned pages is off. Turn it on in Settings."
 */
export function searchNote(counts: SearchCounts, ocrMode: OcrSetting): { scannedOnly: string | null; notes: string[] }

// test hook (shared/e2e.ts)
ocrLayerBoxes(page: number, text: string): HookBox[]   // as textRangeBoxes, inside [data-testid="ocr-text-layer"]
searchState(): { …F-014's fields; unreadSkipped: number; offSkipped: number }
```

**The layer's DOM** (built in an effect, like `TextLayer`):

```html
<div class="textLayer ocrTextLayer" data-testid="ocr-text-layer" style="--total-scale-factor:1">
  <span>The</span><span> </span><span>quick</span>…<br/> … <div class="endOfContent"></div>
</div>
```

- **Spans:** each one is created with `document.createElement` and filled with
  `span.textContent = text`. Nothing uses `innerHTML` or `dangerouslySetInnerHTML`.
- **Span style:** `left`, `top`, `--font-height: <fontSize>px` and `--scale-x`. F-008's
  `.textLayer` CSS then gives `color: transparent`, `cursor: text` and `user-select: text`.
- **Fonts:** the font family is `sans-serif`. Glyph widths are measured with one cached
  offscreen-canvas `measureText`.
- **Pointer routing** (`.ocrTextLayer` rules):
  - The container has `pointer-events: none`.
  - Word spans get `pointer-events: auto`, and so do F-008's 4 px `::before` and `::after`.
  - Space spans and `br` get `pointer-events: none`, so a press in a word gap reaches the area tool.
  - `.ocrTextLayer.selecting .endOfContent` gets `pointer-events: auto`, so a drag that leaves a
    word stays a text selection.
- **`selecting` class:** `onMouseDown` adds it, as in `TextLayer`. `use-highlight-input` removes it
  on `pointerup`, which it already does for every `.textLayer`.
- **Ready event:** after building, the layer appends `.endOfContent` and sends the bubbling
  `text-layer-ready`, so F-014's marks redraw.

**When the layer shows:** the layer renders only when all of these hold:
- `usePageKind` is `'scanned'`
- the page didn't fail to render (`!failed`)
- `ocrSettingOf(settings) === 'auto'`
- `getOcrPage(page)` resolved

**When it rebuilds or goes away:**
- It rebuilds on `width` or `height` changes, and on `onOcrPage(page)` for its own page only.
- It goes away when `ocr` turns `'off'` (spec edge case: no layer while Off).
- It is not mounted for hidden window pages.

**Search `getText`** (`features/search/index.ts`):
1. `text = await doc.getPageText(page)` (counted as today). A non-empty text is returned as is.
2. For `''`: if `ocrSettingOf(...) === 'off'` → `{ skipped: 'off' }`.
3. Otherwise `ocr = await readOcrPage(page)`. With no result → `{ skipped: 'unread' }`. With one →
   `normalizeText(ocrSearchItems(ocr)).text`.

## 4. Steps

Step 0 is the spike (below, in "Risks"). The tester then writes every test in section 5. The
builder steps follow; each one compiles on its own.

1. **Default `'auto'`** (Scope)
   - `app-files.ts`: `ocrField.default` becomes `'auto'`, and its comment changes with it.
   - `ocrSettingOf` falls back to `'auto'`.
   - Fix the header comments in `features/ocr/index.ts`.
   - Check: `npm test -- --reporter=dot`. The default tests and the saved-ipc expectations pass.
2. **`ocr-memory.ts`** (AC-3)
   - Move `memory`/`remember` out of `index.ts` with no behaviour change.
   - Add `readOcrPageFrom` and `readOcrPage`. `readOcrPage` uses `openKey()` and
     `window.bookReader.ocrGet`, and returns null for another document.
   - Check: the ocr-memory unit test, F-019's unit tests, and `e2e/ocr.spec.ts` (non-`@slow`).
3. **`lib/ocr-layout.ts`** (AC-1, AC-3). Check: its unit tests.
4. **`OcrTextLayer`, CSS, mount in `book-view.tsx`, hook `ocrLayerBoxes`** (AC-1, AC-2, AC-4,
   AC-5)
   - In the effect, check that the `doc`/`page` are still current when `getOcrPage` resolves.
   - Check: `F020_AC1`, `AC2`, `AC4` and `AC5` e2e.
5. **Search** (AC-3)
   - Change the runner's `PageSkip`, the store fields, `getText`, `searchNote` and `search-box`.
   - Remove `noteFor` and `SCANNED_ONLY_SENTENCE`.
   - Keep the Info icon on the scanned-only line.
   - Check: the `F020_AC3` unit and e2e tests, and `e2e/search.spec.ts`.
6. **Finish**
   - Run `typecheck`, `lint`, `npm test`, `npm run check-ac -- F-020`, and the e2e list in §5.
   - Grep `src/renderer/src/features/ocr` for `innerHTML` (must find none).

## 5. Tests

Tests that need recognition seed `ocr: 'auto'` (`launchApp({ ocr: 'auto' })`) and wait with
`waitOcrDone`. Tests that need a page not yet read call `holdOcr(true)` before opening the book.
Every F-020 e2e test ends by checking 0 blocked requests and `expectNoPageErrors`.

**Unit (Vitest)**

| Test | File | Asserts |
|---|---|---|
| `F020_AC1_ocrLayerLayout` | `lib/ocr-layout.test.ts` | Two-line page, rotation 0 and 90 (`rotated.pdf`-like geometry): node order word/space/…/br per line; word box = `linkBox` horizontally, line band vertically; `fontSize` and `top` from metrics; `scaleX` = width ÷ measure (fake measure); space spans the gap, zero-width gap → `scaleX` 0 |
| `F020_AC3_ocrWordsToSearchItems` | `lib/ocr-layout.test.ts` | `ocrSearchItems` equals items derived from `ocrLayerNodes` the way `markBoxes` derives them (text nodes; br → hasEOL); `normalizeText` of ["Two lines", "of TEXT"] = "two lines of text " |
| `F020_AC3_searchNoteSentences` | `lib/search-labels.test.ts` | Table: unread 1 / 3; off 1 / 3; unread + failed (failed line last); scanned-only off and auto sentences (exact text above); scanned-only takes over the notes; nothing skipped → no note |
| `F020_AC3_runnerCountsUnreadAndOff` | `lib/search-runner.test.ts` | Fake pages: text, `{skipped:'unread'}`, `{skipped:'off'}`, `''` → unread 2, off 1, `scannedSkipped` 3; matches only on text pages |
| `F020_AC3_searchReadsDontFillOcrMemory` | `features/ocr/ocr-memory.test.ts` | 30 `readOcrPageFrom` calls with a fake fetch → `size()` unchanged, fetch called 30 times; a memory hit doesn't fetch; a rejecting fetch → null |
| `F020_AC5_splitByPageTextAndOcrParts` | `lib/text-selection.test.ts` | `splitByPage` with a text-page rect and an OCR-page rect, page boxes in LTR and RTL order → two parts, page 2 and page 3, each clipped to its box |
| `F020_ocrDefaultAutoStoredOffKept` | `src/main/saved/app-files.test.ts` | No `ocr` in the file → `'auto'`; `"ocr": "off"` → `'off'`; an invalid value → `'auto'` |

**E2E (`e2e/ocr-text.spec.ts`)**

| Test | Fixture | Asserts |
|---|---|---|
| `F020_AC1_highlightCopyRotateRestart_bothDirections` | ocr-text.pdf | Recognize all 4. In LTR, then RTL, on [2, 3]:<br>• `Ctrl+C` with S1 selected → the clipboard (Electron `clipboard.readText`) is within CER 2 % of S1.<br>• Drag S1 (`ocrLayerBoxes`) and press `H` → the file holds one `kind:'text'` on page 2, `text` within CER 2 %, the stored rect within 4 units of S1's box; `highlightBoxes` within 1 px of `ocrLayerBoxes`. After `H`: no DOM selection, `getHighlightSelection().selectedId` is the new id; `N` with no click opens its note editor.<br>• S2 → 2 rects.<br>• S4 on page 4 → its rect within 4 units.<br>• Close, delete `ocr\`, relaunch with `holdOcr(true)` → `highlightBoxes` for page 2 within 1 px of before. |
| `F020_AC2_wordDragSelectsMarginDrawsArea` | mixed-scanned.pdf | Recognize all. On page 3, the cursor (`getComputedStyle(elementFromPoint)`) is `text` over "Page" and `crosshair` in the bottom margin. A drag from "Page" gives a text selection and `areaSelection()` null. A drag from the margin gives an area box, no DOM selection, and `H` → `kind:'area'`. Highlight "Page", then click it → selected; a drag starting on a word across it → a text selection, `selectedId` null |
| `F020_AC2_layerAppearsDuringAreaDrag` | mixed-scanned.pdf | `holdOcr(true)` and open [2, 3]: page 3 has no OCR layer and a crosshair over the word's spot. Mouse down in the margin and move. `holdOcr(false)`; an in-page rAF probe records when `ocrState().done` first grows and when the layer exists (≤ 500 ms apart). Move and release → `areaSelection()` on page 3 |
| `F020_AC3_searchRecognizedNotesAndOff` | ocr-text.pdf, mixed-scanned.pdf, scanned.pdf | Launch A (auto, recognized):<br>• S2 in capitals → "1 of 1", page 2, the current mark within 2 px of `ocrLayerBoxes(2, S2)`.<br>• mixed "page" → match pages ⊇ {1,2,3,4,5,6}, empty note.<br>Launch B (auto, `holdOcr(true)`):<br>• mixed → "3 scanned pages haven't been read yet, so they weren't searched."<br>• scanned.pdf → "…none has been read yet. Search again in a moment."; `ocrState()` `workerAlive` false, `recognitions` 0.<br>• Then Off in Settings: mixed → the off sentence (3); scanned.pdf → the off scanned-only sentence. |
| `F020_AC4_markupWordsStayText` | scanned.pdf (copy) | Before launch, write `ocr\<key>\page-2.json` (format 1, eng, `bookIdentity`) with the words `<img src=x onerror="window.__xss=1">` and `zebra-quartz-7`. Auto, `holdOcr(true)`, open [2, 3]: the layer's `textContent` holds both strings; no `img` in the layer and the document's `img` count unchanged; `__xss` undefined. Highlight and search `zebra-quartz-7` (1 of 1); `main.log` lacks it; 0 blocked requests |
| `F020_AC5_crossPagePairs_bothDirections` | ocr-text.pdf | Recognize. LTR and RTL: drag S3 from page 2's line to page 3's line, then `H` → two `kind:'text'` items, pages 2 and 3, same `groupId`, joined text within CER 2 % of S3; `panelRows()` one row "Pages 2–3"; both selected; `Delete` with no click removes both; Undo restores both |
| `F020_AC5_mixedTextPlusOcrAndHeldPage` | mixed-scanned.pdf | (a) Recognized: drag from page 2's last text line into "Page" on page 3 → pair as above (one direction is enough; AC-5's both-directions rule is in the test above).<br>(b) Fresh launch with `holdOcr(true)`: the same drag and `H` → one item on page 2, no `groupId`, no toast.<br>(c) Select on page 2, `holdOcr(false)`, wait for page 3's layer → `domSelectionText` unchanged |

**Existing tests that change with the spec** (the tester makes these changes; none is weakened):

| File | Test | Change |
|---|---|---|
| `src/renderer/src/stores/settings-store.ocr.test.ts` | `F019_AC2_ocrIsOffUntilChosen` | Rename to `F020_ocrSettingFallbackIsAuto`: `{}` → `'auto'`, `{ocr:'off'}` → `'off'` |
| `src/main/ipc/saved-ipc.test.ts` | `F023_AC3_ipcViewsHideMainOnlyAndUnknownFields`, `F023_AC3_ipcEmptyPatchReturnsViewWithoutSaving`, `F005_AC2_ipcPatchesThemeAndRejectsInvalid` | `ocr: 'off'` → `'auto'` in the default views |
| `e2e/saved-files.spec.ts` | `F023_AC3_twoQuickPatchesSurviveRestart`, `F023_AC3_testFieldsAbsentInNormalRun` | `ocr: 'off'` → `'auto'` |
| `src/renderer/src/lib/search-labels.test.ts` | `F014_AC3_labelsAndStates` | The `noteFor` lines move to `searchNote`'s new sentences; `statusFor` lines unchanged |
| `e2e/search.spec.ts` | `F014_AC1_mixedScannedNoteAndRtlEveryPage`, `F014_AC3_noMatchScannedNoBookLimitsAndLogs` | Launch with `ocr: 'off'`; expect the off sentences |
| Specs that open a scanned fixture and don't test OCR: `area-highlighter`, `highlight-colors`, `smooth-paging`, `text-highlighter`, `themes`, and the `@slow` memory runs on `javabook.pdf` (`search`, `smooth-paging`, `highlight-memory`) | All their tests | Pin `ocr: 'off'` (`launchApp` option, or `ocr: 'off'` added where the test writes `settings.json` itself). Before finishing, the tester greps `e2e/` for `scanned.pdf`, `mixed-scanned`, `two-up-scan`, `ocr-text`, `9780140449464` and `ReignoftheStoics` to complete the list. `zoom-input` already holds OCR; `ocr.spec`/`packaged.spec` seed `'auto'` (comments only) |

**E2E specs to run:** `e2e/ocr-text.spec.ts`, `e2e/ocr.spec.ts`, `e2e/search.spec.ts`,
`e2e/text-highlighter.spec.ts`, `e2e/area-highlighter.spec.ts`, `e2e/cross-page-highlights.spec.ts`,
`e2e/highlight-notes.spec.ts`, `e2e/saved-files.spec.ts`, `e2e/settings.spec.ts`, and every spec
pinned above (`e2e/highlight-colors.spec.ts`, `e2e/smooth-paging.spec.ts`, `e2e/themes.spec.ts`,
`e2e/zoom-input.spec.ts`).

## 6. Dependencies

None. Everything uses F-019's packages and existing code.

## 7. Risks and unknowns

- **Spike (Step 0, before any test, about 15 min).** OCR quality decides whether AC-2, AC-3 and
  AC-5 can pass as written. F-019 measured only S1, S2 and S4 by CER. Run one throwaway e2e (not
  committed) with `ocr: 'auto'`: recognize `ocr-text.pdf` and `mixed-scanned.pdf`, then read
  `getOcrPage` with `e2e/helpers/ocr.ts`. Record:
  - **S2 exact:** S2's recognized text, normalized, equals S2 normalized. AC-3's "1 of 1" needs an
    exact match.
  - **S3 CER:** S3's CER across pages 2 and 3 is ≤ 2 %.
  - **"page" words:** pages 3, 4 and 6 of `mixed-scanned.pdf` each hold a word that normalizes to
    contain "page", and the word list of page 3 is written down for the tester.

  A failure goes to the learner: change the query or the fixture, or accept a looser AC.
- **Vertical fit of the spans.** A text node's rect is the font's content area, not the span box.
  The `FontMetrics` formula handles this. If Chromium's rect still differs by more than about 1 px
  from the band, measure one span after building and correct the top offset. The 4-unit AC-1
  check has room for it.
- **Selection jumping** when a drag leaves a word over the area tool, which has `user-select:
  none`. The `.selecting > .endOfContent { pointer-events: auto }` rule follows PDF.js's own fix.
  If a drag still jumps, report it; never loosen AC-2.
- **The default flips to `'auto'`:**
  - Every book opened in tests that don't pin `ocr` now runs F-019's kind sort in the background.
    This was the suite's state before batch-9.
  - Backlog line "Detected N diacritics" (dropped in batch-10) may come back in specs that open
    scanned books. The pins prevent it. If it appears elsewhere, report it as outside this change
    and re-open that line.
- **No layer while Off, even with a cache.** This follows the spec's edge case. The AC-3 Off
  sentences rely on it.
- **Out of scope (stays out):**
  - OCR text correction
  - low-confidence styling
  - re-searching automatically as pages are recognized (backlog, 2026-11-28)
  - F-017 export check (optional in the spec; skipped to keep the plan lean)

## 8. Shared surfaces

| Surface | Change | Existing tests that rely on it |
|---|---|---|
| `settings.json` `ocr` default (start-up behaviour) | `'off'` → `'auto'` | `saved-ipc.test.ts` (3 tests), `saved-files.spec.ts` (2 tests), `settings-store.ocr.test.ts F019_AC2_ocrIsOffUntilChosen`; every e2e that opens a book with scanned pages (pins, §5) |
| `e2e/helpers/launch.ts` `launchApp` | New optional `ocr` (seeds `settings.json` only when absent and only when given) | All e2e: no change when the option is not passed |
| Test hook `searchState()` | Adds `unreadSkipped`, `offSkipped` (`scannedSkipped` kept as their total) | `e2e/search.spec.ts` via `helpers/search.ts` (reads fields, no exact-object compare) |
| Test hook `textRangeBoxes` / new `ocrLayerBoxes` | `textRangeBoxes` gets an internal selector parameter, same default (`.textLayer`) | `text-highlighter.spec.ts`, `highlight-geometry.spec.ts`, `search.spec.ts F014_AC2_marksMatchTextRangeAndScrollAndThemes` |
| F-014 runner and notes | `getText` may return `PageSkip`; `noteFor` → `searchNote`; `SCANNED_ONLY_SENTENCE` removed | `search-runner.test.ts` (all F014 tests; `''` keeps meaning a skipped scanned page), `search-labels.test.ts F014_AC3_labelsAndStates`, `search.spec.ts` (two tests above) |
| F-019 memory in `features/ocr/index.ts` | Moved to `ocr-memory.ts`, same rule | `e2e/ocr.spec.ts` (all F019 tests), `ocr-queue.test.ts` (doesn't import it) |
| Page box layers (`book-view.tsx`) | New layer above the area tool on recognized pages only | `area-highlighter.spec.ts` (cursor and hit tests): unchanged with `ocr: 'off'` pinned |
| `.textLayer` CSS / `use-highlight-input` | No change; OCR rules scoped to `.ocrTextLayer` | `text-highlighter.spec.ts`, `cross-page-highlights.spec.ts` |
