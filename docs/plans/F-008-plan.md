# Plan: F-008 Text highlighter

Date: 2026-11-21 · Spec: `docs/features/F-008-text-highlighter.md` (ready) · Release: `docs/releases/v0.2.md` · Tier: hard

## Spec problems

None of these blocks the start. The plan resolves each one as described. The main session should know about 1 and 2.

1. **Rect frame: built F-025 code differs from the spec's intent.** The spec and spec review round 2
   say stored rects are **absolute PDF user space** and the geometry functions subtract
   `originX`/`originY`. F-025 instead built `getLinks` to return rects *relative to the view
   box's lower-left corner, times `userUnit`* (`pdf/page-links.ts` `linkRect`). The plan follows
   the spec, so links and highlights use one frame:
   - `linkRect` stops subtracting the origin and stops applying `userUnit`; `PageLink.rect`
     becomes absolute user space. `linkBox(rect, geometry, shown)` subtracts the origin.
   - `PageGeometry` is in user-space units **without** `userUnit`. Drawing scales by
     `shown / size`, so `userUnit` cancels out. `getPageSizes` keeps `userUnit`; that only changes
     the layout size, not the aspect ratio. Spec review round 2 asked for "the same userUnit
     handling as getPageSizes", which isn't needed.
   - The tester rewrites `F025_AC2_rectRelativeToViewOrigin` to the new contract: the rect comes
     back unchanged, and the origin check moves to `F008_AC2_linkBoxSubtractsOrigin`. The tester
     also moves the `linkBox` unit tests to the new signature. The coverage stays the same; no
     test gets weaker. The fixtures have origin 0 and `userUnit` 1, so no e2e result changes.
2. **AC-2's ink tolerance may be too tight for the text layer's boxes (risk R1).** A PDF.js text
   span is 1 em tall, placed at `baseline − ascent`. Glyph ink is about 0.93 em, and side
   bearings add up to about 0.08 em. At 200% with 11 pt text (1 em ≈ 29 CSS px), that can come
   to about 2 px. Two things limit the gap:
   - The fixture's S1 and S4 start with `T` and end with `y` (both have small side bearings),
     contain both ascenders and descenders, and have no final period.
   - Step 4 measures the gap before anything else is built on top of it.

   If the 1 px range check and the 2 px ink check can't both hold, the builder **stops and
   reports it**. Then the learner chooses: a looser ink tolerance, or boxes trimmed to the
   glyphs, which would break the 1 px range check. The builder must not reshape boxes to get
   around this.
3. **"Delete highlight" with a read-only file:** the spec doesn't say. The plan disables the
   button with the AC-7 tooltip, which matches `Delete` doing nothing.
4. **Undo toast tone:** F-001's toast has only `error` and `storage`. The plan adds an `info` tone
   (`Info` icon, `text-text-muted`, `role="status"`).
5. **Input map rows:** under the release doc's rule, the main session adds them to the spec table
   at Gate 2. The builder doesn't edit specs.
6. **Text content cache:** the spec says the cache is "shared with getPageKind". Kept for every
   page, it would grow with the book (javabook has 1,313 pages). The plan keeps a page's text
   content only while the page is loaded and drops it in `releasePage`. The kind cache stays as
   it is.

## 1. Summary
After F-008:
- Text pages on the shown spread get a PDF.js text layer, so Chromium's own selection works.
- A selection becomes one highlight per page, through a floating "Highlight" pill or `H`. It is
  saved through F-007 and drawn by a highlight layer on every page in F-024's render window, at
  any zoom, rotation and theme.
- Clicking a highlight selects it. It can be deleted with a pill, `Delete` or `Backspace`, and
  a "Highlight deleted." toast offers Undo for 10 s.
- `pdf/` gains `getPageGeometry` and `renderTextLayer`. `lib/` gains the pure geometry (`boxToPdfRect`,
  `mergeLineRects`, `highlightAt`), and F-025's `linkBox` takes a `PageGeometry`.
- F-009 and F-010 reuse the selection state, the action, the layer and the delete function.

## 2. Files

| File | New / changed | Purpose |
|---|---|---|
| `scripts/generate-fixtures.mjs`, `scripts/lib/fixture-spec.mjs`, `scripts/verify-fixtures.mjs`, `test-fixtures/FIXTURES.md` | changed | `highlight-text.pdf` (section 5a) |
| `test-fixtures/generated/highlight-text.pdf` | new | generated; the other fixtures must stay byte-identical |
| `src/renderer/src/pdf/types.ts` | changed | `PageGeometry`, `getPageGeometry`, `TextLayerContainer`; `PageLink.rect` comment (absolute) |
| `src/renderer/src/pdf/engine.ts` | changed | `EngineTextLayer`, `PdfEngine.createTextLayer`, `EngineTextContent` passed through as is |
| `src/renderer/src/pdf/pdfjs.ts` | changed | `createTextLayer` with PDF.js `TextLayer` (the only new pdfjs import) |
| `src/renderer/src/pdf/pdf-api.ts` | changed | text-content cache, `getPageGeometry`, `renderTextLayer`, backlog fixes (readPage counted, release counter read before the wait) |
| `src/renderer/src/pdf/page-links.ts` | changed | `linkRect` returns absolute rects (spec problem 1) |
| `src/renderer/src/pdf/index.ts` | changed | exports `renderTextLayer` |
| `src/renderer/src/lib/link-geometry.ts` | changed | `linkBox(rect, geometry, shown)` |
| `src/renderer/src/lib/highlight-geometry.ts` | new | `boxToPdfRect`, `mergeLineRects`, `highlightAt` |
| `src/renderer/src/lib/text-selection.ts` | new | `selectionText`, `splitByPage` (pure) |
| `src/renderer/src/lib/highlight-keys.ts` | new | `decideHighlightKey` (pure) |
| `src/renderer/src/lib/input-map.ts` | changed | `Ctrl+A` prevented outside text inputs |
| `src/renderer/src/features/links/link-layer.tsx`, `use-page-links.ts` | changed | use `getPageGeometry` instead of `getPageRotation` + page size |
| `src/renderer/src/stores/highlights-store.ts` | changed | `selection`, `selectedId`, `setSelection`, `select`, `clearSelection`; `load` clears them |
| `src/renderer/src/stores/notices-store.ts`, `components/ui/toast.tsx`, `features/notices/notice-stack.tsx` | changed | `info` tone, optional action button, optional timeout |
| `src/renderer/src/features/highlights/use-page-geometry.ts` | new | hook: one page's `PageGeometry` |
| `src/renderer/src/features/highlights/text-layer.tsx` | new | text layer for one shown text page; reads the selection on `pointerup` |
| `src/renderer/src/features/highlights/read-selection.ts` | new | DOM: Range → `TextSelectionPart[]` (uses `lib/text-selection`, `mergeLineRects`, `boxToPdfRect`) |
| `src/renderer/src/features/highlights/highlight-layer.tsx` | new | draws one page's highlights, plus the selected highlight's outline (outside the blended layer) |
| `src/renderer/src/features/highlights/highlight-action.ts` | new | `createHighlightAction` (both kinds) |
| `src/renderer/src/features/highlights/delete-highlight.ts` | new | `createHighlightDeleter` (remove, Undo toast) |
| `src/renderer/src/features/highlights/floating-buttons.tsx` | new | "Highlight" and "Delete highlight" pills |
| `src/renderer/src/features/highlights/use-highlight-input.ts` | new | `keydown` (H, Delete, Backspace, Escape), click hit test, `selectionchange`, page-change subscription |
| `src/renderer/src/features/highlights/text-range.ts` | new | test-hook helper: the text layer's boxes for a text |
| `src/renderer/src/features/highlights/index.ts` | changed | wires the action, deleter and watchers to the app stores |
| `src/renderer/src/features/book-spread/book-view.tsx` | changed | mounts `HighlightLayer` (every window page), `TextLayer` (shown text pages), floating buttons; passes geometry to `LinkLayer` |
| `src/renderer/src/styles.css` | changed | highlight tokens per theme; `.textLayer` rules copied from pdfjs-dist 6.5.438 `web/pdf_viewer.css`; `::selection` with `--accent-soft` |
| `.claude/skills/ui-design/tokens.md` | changed | final highlight token values (the spec names this learner-owned file) |
| `src/shared/e2e.ts`, `features/open-book/test-hook.ts`, `src/renderer/src/main.tsx` | changed | `highlightBoxes`, `textRangeBoxes`, `getHighlightSelection` |
| Tests | new / changed | section 5 (the tester also cleans up `pdf/test-support/fake-engine.ts`, backlog) |

## 3. Interfaces

```ts
// pdf/types.ts
export interface PageGeometry {
  /** Unrotated view-box size in PDF user-space units (userUnit not applied). */
  width: number
  height: number
  rotation: PageRotation
  /** The view box's lower-left corner in user space. */
  originX: number
  originY: number
}
export interface PdfDocument {
  // … existing members; PageLink.rect is now absolute user space
  /** Cached per page; RangeError outside 1…pageCount; a failure rejects, is logged, isn't cached. */
  getPageGeometry(pageNumber: number): Promise<PageGeometry>
}
/** What renderTextLayer touches; HTMLElement satisfies it, so unit tests pass a plain object. */
export interface TextLayerContainer {
  replaceChildren(): void
  style: { setProperty(name: string, value: string): void }
}

// pdf/engine.ts
export interface EngineTextLayer { render(): Promise<void>; cancel(): void }
export interface PdfEngine {
  getDocument(params: DocumentParams): EngineLoadingTask
  createTextLayer(params: {
    textContent: EngineTextContent
    container: TextLayerContainer
    viewport: EngineViewport
  }): EngineTextLayer
}

// pdf/index.ts (and PdfApi)
export const renderTextLayer: (
  doc: PdfDocument, pageNumber: number, container: HTMLElement, size: RenderSize
) => RenderHandle   // cancel() cancels the TextLayer and empties the container

// lib/link-geometry.ts
export function linkBox(rect: HighlightRect, geometry: PageGeometry, shown: Size): Box

// lib/highlight-geometry.ts
export const MAX_LINE_RECTS = 100
export function boxToPdfRect(box: Box, geometry: PageGeometry, shown: Size): HighlightRect
/** Boxes overlapping vertically by ≥ 50 % of the smaller height join (union) per line; empty dropped; ≤ 100, top to bottom. */
export function mergeLineRects(boxes: readonly Box[]): Box[]
/** The id of the last highlight (array order = draw order) with a rect containing `point`, or null. */
export function highlightAt(
  point: { x: number; y: number },
  highlights: readonly Pick<Highlight, 'id' | 'rects'>[],
  geometry: PageGeometry,
  shown: Size
): string | null

// lib/text-selection.ts
export const MAX_HIGHLIGHT_TEXT = 2000
/** Whitespace runs → one space, trimmed, cut to 2,000 characters; '' when blank. */
export function selectionText(raw: string): string
/** Client rects split by page box (not DOM order), clipped to it, relative to its top-left; parts outside every box dropped. */
export function splitByPage(
  rects: readonly Box[], pageBoxes: readonly { page: number; box: Box }[]
): Map<number, Box[]>

// stores/highlights-store.ts (added)
export interface TextSelectionPart { page: number; rects: HighlightRect[]; text: string }
export type HighlightSelection =
  | { kind: 'text'; pages: TextSelectionPart[] }
  | { kind: 'area'; page: number; box: Box }   // box in CSS px relative to the page box (F-009 sets it)
// HighlightsState gains:
selection: HighlightSelection | null
selectedId: string | null
setSelection(selection: HighlightSelection | null): void   // clears selectedId
select(id: string | null): void                            // clears selection
clearSelection(): void                                     // both null

// features/highlights/highlight-action.ts
export interface HighlightActionDeps {
  store: HighlightsStore
  geometryOf(page: number): PageGeometry | undefined
  shownOf(page: number): Size | undefined
  clearDomSelection(): void
}
export function createHighlightAction(deps: HighlightActionDeps): {
  /** status 'ok' or 'changed', not readOnly, a selection exists. */
  canHighlight(): boolean
  /** text → add once per page; area → add({ kind: 'area', page, rects: [boxToPdfRect(…)] }) with no `text` key.
   *  Clears selection (store + DOM) when every add resolved; a rejection keeps it. No-op when !canHighlight. */
  highlight(): Promise<void>
}

// features/highlights/delete-highlight.ts
export function createHighlightDeleter(deps: {
  store: HighlightsStore; notices: NoticesStore; books: OpenBookStore
}): { deleteHighlight(id: string): Promise<void>; dispose(): void }

// lib/highlight-keys.ts
export type HighlightKeyDecision = 'highlight' | 'delete' | 'clear-selection' | 'deselect' | null
export function decideHighlightKey(
  e: NavKey, focus: FocusKind,
  ctx: { enabled: boolean; modalOpen: boolean; canChange: boolean; hasSelection: boolean; selectedId: string | null }
): HighlightKeyDecision

// stores/notices-store.ts
export interface NoticeOptions { action?: { label: string; run(): void }; timeoutMs?: number }
push(tone: 'error' | 'storage' | 'info', message: string, options?: NoticeOptions): number

// shared/e2e.ts (BookReaderTestHook gains)
highlightBoxes(page: number): { id: string; rects: Box[] }[]   // drawn, CSS px relative to the page box
textRangeBoxes(page: number, text: string): Box[]              // mergeLineRects of the text layer range for `text`
getHighlightSelection(): { selection: 'text' | 'area' | null; selectedId: string | null }
```

Geometry math: `linkBox` keeps F-025's rotation table, using `W = geometry.width`, `H = geometry.height`,
`u = x − originX`, `v = H − (y − originY)` and `s = shown.width / (sideways ? H : W)`.
`boxToPdfRect` is its exact inverse: map both box corners back, add the origin, then min/max.

## 4. Steps

1. **Fixture.** Add `highlight-text.pdf` (section 5a) to the generator, `fixture-spec.mjs` (literal
   numbers), the verifier and `FIXTURES.md`. *Check:* `npm run fixtures` and `npm run verify-fixtures`
   pass, and `git status` shows only the new file under `test-fixtures/generated/`. (AC-1, 2, 3)
2. **`pdf/`.** Make these changes:
   - Backlog: `readPage` counts itself (rename `kindsRunning` → `readsRunning`; it increments,
     and `cleanupDocumentWhenIdle` runs in `finally`), and `getPageKind` reads the release
     counter before it waits for `state.cleaning`.
   - Text content: a per-page `textContents` cache used by `getPageKind` and
     `renderTextLayer`, dropped in `releasePage`.
   - `getPageGeometry`, cached per page, through `readPage`.
   - `linkRect` returns absolute rects.
   - `createTextLayer` in the engine and `pdfjs.ts`.
   - `renderTextLayer`: it sets the scale CSS variables that pdfjs-dist 6.5.438's `TextLayer`
     reads (check `--scale-factor` / `--total-scale-factor` / `--user-unit` in its
     `pdf_viewer.css`) from `size.cssWidth / viewport.width`.

   *Check:* unit tests U7–U10, the F-025 tests on the new contract, and typecheck. (AC-1, AC-2)
3. **Geometry.** Move `linkBox` to `PageGeometry`. Add `highlight-geometry.ts`. Switch
   `LinkLayer`/`usePageLinks` to `getPageGeometry`. *Check:* U1–U4 and `e2e/links.spec.ts`. (AC-2, 3, 4)
4. **Text layer + early probe (R1).** Add `text-layer.tsx` on the shown spread's `text` pages
   (from `getPageKind`). Mount it above the highlight layer and below the link layer, re-created
   when the size changes. Copy the `.textLayer` CSS rules from pdfjs-dist. Add an
   `endOfContent` div and toggle `selecting` on `pointerdown`/`pointerup`, as PDF.js's
   `TextLayerBuilder` does, so a drag past a line end doesn't jump to the whole page. Add the
   `textRangeBoxes` hook. *Check:* write and run `F008_AC2_coversInkAtThreeZooms` against the
   text range boxes only (no highlight yet). If the 2 px ink check fails at 200%, stop and
   report (spec problem 2). (AC-2)
5. **Selection → highlight.** Make these changes:
   - Store selection state.
   - `lib/text-selection.ts` and `read-selection.ts`: on `pointerup` with a non-blank selection,
     split the rects by page box, then per page `mergeLineRects` → `boxToPdfRect`. A page's
     text is the Range clamped to that page's `.textLayer`, through `selectionText`.
   - `highlight-action.ts`.
   - `highlight-layer.tsx`: one per window page, `pointer-events: none`, drawn only when the
     status is `ok`. The layer div sets `mix-blend-mode`/`opacity` from the tokens; each rect div
     sets `background-color` and fades in over 150 ms under `motion-safe`.
   - The "Highlight" pill: 8 px below the last line, or above it when there's no room, inside
     the reading area; hidden while `loading`/`none`; disabled with the AC-7 tooltip when
     read-only.
   - The `highlightBoxes` hook.
   - A zoom or resize empties the text layer, so `selectionchange` with a collapsed DOM
     selection clears a `text` selection in the store.

   *Check:* U5, U6, U11–U13, U16, and the AC-1/AC-2/AC-3 e2e. (AC-1, 2, 3)
6. **Select, delete, Undo.** Make these changes:
   - Click hit test on the page boxes: the pointer moved under 4 px, the DOM selection is
     collapsed, and the target isn't a `page-link` → `highlightAt` → `select`. A miss deselects.
   - The `--highlight-selected` outline is drawn outside the blended layer.
   - The "Delete highlight" pill: Trash icon, `--danger`.
   - The toast gets an action and a timeout.
   - `delete-highlight.ts`: one Undo toast at a time, closed when another book opens.
   - Page change (subscription to `currentPage`) → `clearSelection` +
     `getSelection().removeAllRanges()`.

   *Check:* U14, U15, and the AC-4 e2e. (AC-4)
7. **Keys.** Add `decideHighlightKey` and `use-highlight-input.ts`. `H` → highlight;
   `Delete`/`Backspace` with `selectedId` → delete. `Escape`: clear the selection first, then
   deselect (go-to-page's own `Escape` wins because its focus is in a text input). None of these
   act while `modalOpen`, in a text input, while `loading`/`none`, or when read-only (`H`,
   `Delete`). Add `Ctrl+A` to `decideKey` as `{ kind: 'none', prevent: true }` whenever focus
   isn't a text input. *Check:* U17, U18, and the AC-7 e2e, plus `e2e/navigation.spec.ts`. (AC-4, AC-7)
8. **Tokens.** Add `--highlight-sunny`, `--highlight-blend`, `--highlight-opacity` and
   `--highlight-selected` per theme, starting from the spec's values, and tune them until AC-5
   passes. Write the final values into `tokens.md`. *Check:* the AC-5 e2e and
   `e2e/themes.spec.ts`. (AC-5)
9. **Kill + memory probe.** Write the AC-6 e2e and the memory probe (it runs only at the release
   gate). *Check:* AC-6 passes. Then run the full list in section 5 once. (AC-6)

## 5. Tests

### 5a. Fixture `highlight-text.pdf`
- Size: 4 pages, 432 × 648 pt, Helvetica (`fonts.plain`) 11 pt, leading 15 pt, x = 54.
- `fixture-spec.mjs` `HIGHLIGHT_TEXT`: `{ pages, size, fontSize, rotatedPage: 4, sentences: { S1…S4: { text, lines: [{ page, text, x, baseline, box: [x1, y1, x2, y2] }] } } }`.
  - Each box: `x2 = x + width`, `y1 = baseline − 0.207·size`, `y2 = baseline + 0.718·size`.
- Pages and sentences (each sentence's lines hold nothing else, with at least 40 pt above and below):
  - Page 1: "Cover".
  - Page 2:
    - S1, one line: `The quick brown fox jumps over the lazy dog quietly`
    - S2, wrapping onto exactly two lines: `Two lines of text make this sentence wrap onto a second line, so its highlight needs two rects and nothing in between them`
    - S3 part 1, as the last line near the bottom: `This third sentence starts near the bottom of page two`
  - Page 3: S3 part 2, as the first line at the top: `and ends at the top of page three, neatly`. S3's text is the two parts joined by a space.
  - Page 4: `/Rotate 90`, S4: `Turned pages keep their highlight exactly in place, precisely`.
- The verifier checks:
  - 4 pages, page 4 rotation 90.
  - Every line's text is found on its page with its PDF.js item origin and width within 0.5 pt of the spec.
  - Every line fits in 324 pt.

### 5b. Unit tests (Vitest)

| # | Name | File | Asserts |
|---|---|---|---|
| U1 | `F008_AC2_boxToPdfRectRoundTrip` | `lib/highlight-geometry.test.ts` | Rotations 0/90/180/270 × scales 0.5, 1, 4 × origins (0, 0) and (−20, 30): `boxToPdfRect(linkBox(r))` ≈ r and `linkBox(boxToPdfRect(b))` ≈ b within 0.01 |
| U2 | `F008_AC2_linkBoxSubtractsOrigin` | `lib/link-geometry.test.ts` | Rect `[30, 50, 80, 70]` with origin (−20, 30) is drawn the same as `[50, 20, 100, 40]` with origin 0 (replaces the origin case of `F025_AC2_rectRelativeToViewOrigin`) |
| U3 | `F008_AC3_mergeLineRects` | `lib/highlight-geometry.test.ts` | Table: spans of one line join into their union; < 50 % overlap stays separate; zero-size boxes dropped; 150 lines → 100 |
| U4 | `F008_AC4_highlightAtLastWins` | `lib/highlight-geometry.test.ts` | Overlap → the later id; a point outside → null; on a 90° page a point inside the drawn box hits |
| U5 | `F008_AC1_selectionTextCollapsedAndCut` | `lib/text-selection.test.ts` | `"  a \n\t b "` → `"a b"`; 2,500 chars → first 2,000; whitespace only → `''` |
| U6 | `F008_AC3_rectsMatchedToPagesByBox` | `lib/text-selection.test.ts` | Pages 2 and 3 placed LTR and RTL (page 3 on the left): each rect goes to the box it lies in; rects relative and clipped; a rect in the gap is dropped |
| U7 | `F008_AC2_getPageGeometryFromView` | `pdf/pdf-api.test.ts` | Fake page view `[10, 20, 310, 420]`, rotate 450, userUnit 2 → `{ 300, 400, 90, 10, 20 }`; second call loads no page; page 0 → RangeError |
| U8 | `F008_AC1_textLayerUsesCachedTextContent` | `pdf/pdf-api.test.ts` | `getPageKind(2)` then `renderTextLayer(…, 2, …)`: `getTextContent` called once; `cancel()` → `done` 'cancelled', the fake layer cancelled, the container emptied; after `releasePage(2)` the next text layer reads the content again |
| U9 | `getPageKind keeps no page that was released during a document cleanup` | `pdf/pdf-api.test.ts` | Backlog (F-024): a release while the kind request waits for `cleaning` → the page isn't kept (`releasePage` later frees nothing twice) |
| U10 | `document cleanup waits for a running link read` | `pdf/pdf-api.test.ts` | Backlog (F-025): with enough releases, `engine.cleanup` isn't called while `getLinks` is in flight; it is called after it ends |
| U11 | `F008_AC3_textSelectionAddsOncePerPage` | `features/highlights/highlight-action.test.ts` | A 2-page text selection → 2 `add` calls (kind, page, rects, text); the selection is cleared only after both resolve; one rejection → the selection is kept |
| U12 | `F008_AC7_areaSelectionAddsAreaHighlight` | same | Stub `{ kind: 'area', page: 3, box }` → `add({ kind: 'area', page: 3, rects: [boxToPdfRect(box, g, shown)] })`, and the input has **no `text` key** (handles F-009 backlog item) |
| U13 | `F008_AC7_actionIdleWhileLoadingNoneOrReadOnly` | same | status `loading`, `none`, or `readOnly` → `canHighlight()` false, `highlight()` makes no `add` |
| U14 | `F008_AC4_undoToastFor10s` | `features/highlights/delete-highlight.test.ts` | Fake timers. After `remove` resolves: one `info` toast "Highlight deleted." with action "Undo"; Undo → `restore` with the same object, the toast closes. A second run: at 10,000 ms the toast is gone and nothing can restore |
| U15 | `F008_AC4_secondDeleteReplacesToast` | same | Two deletes → one toast (the latest), whose Undo restores the second highlight; a new document in the open-book store closes it |
| U16 | `F008_AC4_oneSelectionAtATime` | `stores/highlights-store.test.ts` | `setSelection` clears `selectedId` and the other way round; `load()` clears both |
| U17 | `F008_AC7_highlightKeysFollowFocusRules` | `lib/highlight-keys.test.ts` | `h`/`H` with focus `text` → null; no selection → null; `canChange` false → null for H and Delete; Delete/Backspace with `selectedId` → `delete`; Escape → `clear-selection` before `deselect`; `modalOpen` → null; a focused button doesn't block `H` |
| U18 | `F008_AC7_ctrlAPreventedOutsideTextInputs` | `lib/input-map.test.ts` | Ctrl+A with focus `other`/`button` → `{ none, prevent: true }` (also with no book); with focus `text` → not prevented |

The tester also does these jobs (test code, so the builder doesn't touch them):
- Moves the existing `linkBox` tests to the new signature.
- Rewrites `F025_AC2_rectRelativeToViewOrigin` (spec problem 1).
- Adds `createTextLayer` and per-page `view`/`rotate`/`userUnit` options to `fake-engine.ts`.
- Drops the fake engine's `as unknown as EngineDocument` cast and its stale comments (backlog, F-025).

### 5c. End-to-end tests (Playwright)
Feature e2e files: `e2e/text-highlighter.spec.ts`, `e2e/highlight-geometry.spec.ts`,
`e2e/highlight-themes.spec.ts`, `e2e/highlight-kill.spec.ts` and `e2e/highlight-memory.spec.ts`
(`@slow` only). Shared helpers go in `e2e/helpers/text-highlighter.ts`: `dragAcross(window, page, boxes)`
starts 2 px before the first box and ends 2 px past the last one, at mid-line; plus `inkBox(png, region)`
and `expectBoxClose(a, b, tolPx)`.

Shared rules:
- Fit spread unless stated.
- "Both directions" means a loop over `ltr`/`rtl`.
- Highlights needed before launch are written with `writeHighlightsFile`.
- Every spec ends by checking 0 blocked requests.

| Name | File | Fixture | Asserts |
|---|---|---|---|
| `F008_AC1_dragAndHighlightButton` | text-highlighter | highlight-text | Both directions, [2, 3]: drag S1. The "Highlight" pill shows, 8 px under the line. Click it: one drawn highlight whose rect union is within 1 px of the union of `textRangeBoxes(2, S1)`. The DOM selection is empty, the pill gone. Store and file: one item, `kind: 'text'`, `page: 2`, `text` = S1 |
| `F008_AC1_keyHAndRestart` | same | highlight-text | Drag S1, press `H` → a highlight as above. Relaunch with the same user data: drawn within 1 px of the boxes before |
| `F008_AC1_blankSelectionNoButton` | same | highlight-text | A drag in the empty space between S1 and S2 → no pill. `H` → 0 highlights in the store and no file |
| `F008_AC1_rtlBook` | same | rtl.pdf | RTL direction: drag the heading of page 2 and press `H` → drawn union within 1 px of its `textRangeBoxes`; the stored text equals the heading |
| `F008_AC2_storedRectMatchesFixture` | highlight-geometry | highlight-text | After highlighting S1, the stored rect is within 2 PDF units horizontally and 3 vertically of `HIGHLIGHT_TEXT.sentences.S1.lines[0].box` |
| `F008_AC2_coversInkAtThreeZooms` | same | highlight-text | At 50, 100 and 200% (F-006 keys from fit; S1 scrolled into view): the canvas screenshot with the highlight layer hidden gives the inked-pixel box of S1's region. The drawn box's edges are within 2 px of it and within 1 px of `textRangeBoxes` |
| `F008_AC2_fitWidthAndSinglePage` | same | highlight-text | Fit width, then an 800 × 900 window (single page): drawn boxes within 1 px of `textRangeBoxes` |
| `F008_AC2_rotatedPageS4` | same | highlight-text | Page 4 (`/Rotate 90`), S4 highlighted, at 50% and 200%: the same ink (2 px) and range (1 px) checks |
| `F008_AC3_twoLinesTwoRects` | text-highlighter | highlight-text | Both directions: S2 → one highlight with exactly 2 drawn rects, each within 1 px of its line in `textRangeBoxes(2, S2)`; no rect overlaps the gap between the lines |
| `F008_AC3_acrossPagesTwoHighlights` | same | highlight-text | Both directions: drag from S3's start on page 2 to its end on page 3, press `H` → two highlights from one action, page 2 `text` = part 1 and page 3 `text` = part 2; each drawn on its own page |
| `F008_AC4_selectDeleteUndo` | same | highlight-text | S1 written before launch. A click on it shows the outline and the "Delete highlight" pill. Click the pill → not drawn, not in the file, toast "Highlight deleted." with "Undo". Click Undo → drawn in the same place; the file has the same `id`, `page`, `rects` and `text` |
| `F008_AC4_keysEscapeClickAndPageTurn` | same | highlight-text | S1 and S2 written. Select S1, press `Delete` → gone; select S2, press `Backspace` → gone, and only one toast (the latest). Re-select one: `Escape` deselects; a click on bare page deselects. Select a highlight and make a text selection on another page, then a page turn → `getHighlightSelection()` all null and the DOM selection empty |
| `F008_AC4_undoExpiresAfter10s` | same | highlight-text | Delete, then wait 10.5 s → no toast; the file still lacks the highlight |
| `F008_AC5_visibleAndReadableInEveryTheme` | highlight-themes | one-page | For Light, Sepia and Dark: highlight the heading "Page 1". Luminance of the box's mean colour vs a same-size bare box beside it differs by ≥ 0.05. Heading colour (darkest pixel in Light/Sepia, lightest in Dark) vs the median pixel: contrast ≥ 4.5:1. The layer's computed `mix-blend-mode`/`opacity` and the rect's `background-color` equal the tokens |
| `F008_AC6_survivesKill1sAfter` | highlight-kill | DeepWork.pdf (copied to temp) | `getPageKind(20)` is `text`, otherwise the test fails with that message. Go to page 20, drag the first text line of the page, click "Highlight", wait 1 s, `killApp`. Relaunch: F-026 shows page 20 and the highlight is drawn within 1 px of its boxes before the kill |
| `F008_AC7_scannedPageHasNoTextLayer` | text-highlighter | mixed-scanned | Page 3's box has no `.textLayer`; a drag across it leaves `getSelection().toString()` `''` |
| `F008_AC7_goToInputAndCtrlA` | same | highlight-text | Select S1, Ctrl+G, type `h` → the input holds `h` and there are 0 highlights. Escape, blur, then Ctrl+A → the DOM selection is empty |
| `F008_AC7_idleWhileLoading` | same | highlight-text | `setHighlightsLoadDelay(3000)`, open the book, drag S1 while `loading` → no pill, `H` → nothing; after `ok`, `H` works |
| `F008_AC7_readOnlyFile` | same | highlight-text | File written with `schemaVersion: 2` and S2. Drag S1 → the pill is disabled with the tooltip "Highlights for this book can't be changed"; `H` → no add; select S2 and press `Delete` → still drawn and in the file |
| `memory at 200% with text layers (java precisely) @slow` | highlight-memory | java precisely.pdf | Backlog (gap v0.1b #5): 200% zoom, page through 20 spreads, `workingSetMB` after each settle written to `test-results/f008/memory.json`; asserts < 1024 MB. Run at the release gate only; the main session records the number next to F-024's 1009 MB |

The builder and reviewer also run the specs covering code this feature changes:
`e2e/links.spec.ts`, `e2e/navigation.spec.ts`, `e2e/zoom.spec.ts`, `e2e/notices.spec.ts`,
`e2e/highlights-data.spec.ts`, `e2e/themes.spec.ts` and `e2e/smooth-paging.spec.ts` (its
timing tests can fail when another team is testing; report that as timing only).

Counts: 18 unit, 19 e2e, plus 1 `@slow` probe.

## 6. Dependencies
None. `TextLayer` and `pdf_viewer.css` come with pdfjs-dist 6.5.438.

## 7. Risks and unknowns
- **R1 Span boxes vs ink (AC-2):** spec problem 2. Checked first, in step 4.
- **R2 TextLayer scale variables:** pdfjs-dist 6.x sizes the layer from CSS variables (`--scale-factor`,
  `--total-scale-factor`, perhaps `--user-unit`) and rotates it with `data-main-rotation`. Copy
  the exact rules from `node_modules/pdfjs-dist/web/pdf_viewer.css` (read only). Check: the layer's
  bounding box equals the page box within 1 px at 50% and 200%, and on page 4.
- **R3 Selection jumping:** without `TextLayerBuilder`'s `endOfContent` handling, a drag past
  the text selects up to the end of the page. Step 4 copies that small piece. The AC-3 drags
  check it.
- **R4 RTL across pages:** the page boxes are in the DOM in page order within a spread
  (`spreads.ts` slots), so a Range from page 2 to page 3 is correct in both directions. The
  split goes by page box (`splitByPage`). AC-3 runs in both directions.
- **R5 Blend inside the page box:** the canvas has `--page-filter`. The highlight layer is a
  sibling above it in the same page box, so `multiply` blends with the drawn page and isn't
  filtered. Dark starts at `normal` 0.35, and the AC-5 contrast in Dark is the likely one to need
  tuning.
- **R6 Copy (`Ctrl+C`), backlog F-025 R5:** Chromium's built-in copy doesn't go through
  `navigator.clipboard`, so **no permission is opened**, and `denyAllPermissions` stays as it is.
  No e2e checks it: the system clipboard is shared with the other team's runs. The learner
  checks it by hand at the release-gate click-through.
- **R7 Memory:** text layers exist only on the shown spread and text content is dropped on
  release (spec problem 6). The `@slow` probe measures this at the release gate.
- **R8 Backlog items tagged → F-008:** all handled:
  - Memory at 200%: the probe (R7).
  - F-024 release counter: U9, step 2.
  - Clipboard permission: not needed (R6).
  - `readPage` not counted: U10, step 2.
  - `fake-engine.ts` cast: the tester's job.

  The main session removes them from `docs/backlog.md` when F-008 is merged.
