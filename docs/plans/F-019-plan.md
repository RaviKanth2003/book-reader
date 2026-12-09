# Plan: F-019 OCR for scanned pages

Date: 2026-11-26 · Spec: `docs/features/F-019-ocr.md` (ready) · Release: v0.5 (order 1, after the
Step 0 spike) · Tier: hard

## Spec problems

None needs a learner decision now. A failed spike threshold would need one (see Risks). Below are
the places where the spec meets built code or the pipeline, and the reading this plan takes.

1. **Who runs Step 0.** The spec has the planner build and run the spike. In this pipeline the
   planner writes docs only. The workflow's spike stage runs S1–S6 (see `spikeChecks`) before any
   test or code. It writes `docs/reports/F-019-ocr-spike.md` and adds `ocr-text.pdf` to the fixture
   generator, `fixture-spec.mjs`, the verifier and `FIXTURES.md` (kept, Step 1 below). Three values
   in this plan are provisional until that report exists: the page segmentation mode (PSM 3,
   automatic), the confidence cut-off (drop words with `conf < 30`) and the time limits. The builder
   takes them from the report.
2. **`@slow` tagging.** The spec tags timing and memory tests over 30 s as `@slow`. The pipeline
   never sets `BOOK_READER_FULL=1`, so the builder and reviewer would never run AC-1/2/3/5/6. This
   plan tags only AC-4's `javabook.pdf` memory test `@slow`, as F-024 did. The other OCR e2e tests
   run normally, each with its own `test.setTimeout` (120–240 s).
3. **The page image type.** `renderForOcr` returns `ImageBitmap | ImageData`. tesseract.js's
   browser `recognize` reads images from a canvas, Blob, File, image element or URL, and may not
   take `ImageBitmap` or `ImageData`. The spike checks this (S1). If neither works, `image` becomes a
   PNG `Blob` (`canvas.toBlob`, encoded off the main thread). Only the type changes.
4. **`workerBlobURL: false` on a `file://` page.** The app loads from `file://`. `pdf/pdfjs.ts`
   already starts PDF.js's worker through a `blob:` wrapper, because Chromium may refuse
   `new Worker('file://…')`. S1 tries the spec's `false` first. If it fails, it uses `true`, which
   tesseract.js builds as a `blob:` worker that loads the local `workerPath` and which
   `worker-src 'self' blob:` already allows. That changes one engine option, not the CSP.
5. **`getPageKind` keeps pages loaded.** F-024's `getPageKind` keeps the page and its text content
   loaded until `releasePage`. The render window does that release. If the queue called it for
   every page of a 1,313-page book, all of those pages would stay loaded (an AC-4 memory risk). The
   plan adds `PdfDocument.readPageKind(page)`. It shares `getPageKind`'s cache but reads through
   `readPage`, so the page isn't kept (Step 5).
6. **OCR and search "one at a time".** F-014's search doesn't wait for an idle render window
   today, and F-020 owns F-014's changes. F-019 does two small things in `pdf/`:
   - `renderForOcr` waits until no render and no page read is running.
   - `getPageText` waits for a running OCR render.

   Search keeps its own pacing.
7. **AC-2 "Off" during a run.** The spec says "at most the page being read finishes (and is
   saved)" and also "the worker is gone within 2 s", but one recognition can take up to 10 s.
   Reading: the queue starts no new page, waits 1.5 s for the running recognition, then ends the
   worker. A page that didn't finish is dropped, not saved, and is read again the next time the book
   opens.
8. **`ocr:save`'s `result`.** The renderer sends `{ engine, lines }` only. Main builds the file
   itself: `format: 1`, `lang: 'eng'`, `page` (from the argument), `book` (from the session) and
   `createdAt`. The page can't send a wrong format, language or identity.
9. **The worker script.** The release doc says "Vite bundles the worker". The spec says
   `ocrAssets` copies it. The plan copies tesseract.js's prebuilt `dist/worker.min.js` as an asset
   and bundles nothing.
10. **The chip's total.** "12 of 240" means:
    - **done:** pages read in this run.
    - **total:** the scanned pages that need reading, meaning without a valid cache file, including
      pages found damaged.

    Kinds are read ahead of recognition: a cheap loop, one page per macrotask, waiting for an idle
    render window. So `total` settles within moments for small books and grows while a big book is
    still being sorted. The chip shows only once total > 0.
11. **"One log line" when the cache can't be written (AC-3).** Main rejects with
    `OcrCacheWriteError` without logging. The renderer logs once per book:
    `[ocr] <key8>: the cache couldn't be written: <name>`. Refusals (AC-6) are still logged by main,
    one line each.
12. **Existing exact-match tests.** Adding the `ocr` setting means `ocr: 'auto'` must be added to the
    settings objects in `src/main/ipc/saved-ipc.test.ts` (4 places) and `e2e/saved-files.spec.ts`
    (3 places). The spec requires the new field, so this doesn't weaken any test (F-016 did the same
    for `highlightColor`).
13. **Backlog.** No item in `docs/backlog.md` is tagged `→ F-019`, so nothing is handled or
    deferred here. The spec's "Out" lines are not in the backlog yet (the release doc says they go
    there when the spec is `ready`). The main session adds them: other languages, OCR of
    library/closed books, correcting OCR text, "forget OCR for this book", showing confidence, and
    rendering in a worker with OffscreenCanvas.

## 1. Summary

When a book with scanned pages opens and `ocr` is `auto`, one Web Worker running tesseract.js
(LSTM WebAssembly, English `best_int`, all files bundled) reads its scanned pages in this order:
the shown spread, then onward, then from page 1. It works only while the render window is idle,
and a page turn cancels its render. Each result is turned into words with PDF rects and cached by
main in `ocr\<key>\page-<n>.json`, so a page is never read twice. While it works, a chip shows its
progress. The Settings screen has an Automatically / Off switch. F-020 reads the results through
`getOcrPage` / `onOcrPage`.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `package.json` | changed | 3 devDependencies (workflow installs, exact pins) |
| `vite-plugins/ocr-assets.ts` | new | Copies the worker script, the 2 LSTM cores (`.wasm.js` + `.wasm`) and `eng.traineddata.gz` into `out/renderer/ocr/`; serves the same allow-list in dev (like `pdfjs-assets.ts`) |
| `electron.vite.config.ts` | changed | Adds `ocrAssets()` |
| `scripts/generate-fixtures.mjs`, `scripts/lib/fixture-spec.mjs`, `scripts/verify-fixtures.mjs`, `test-fixtures/FIXTURES.md` | changed (spike) | `ocr-text.pdf` (release doc "Fixtures") |
| `src/shared/ipc.ts` | changed | `OcrWord`, `OcrLine`, `OcrPage`, `OcrSaveInput`, `OcrSetting`, `Settings.ocr`, 3 channels, preload API types |
| `src/shared/e2e.ts` | changed | Test hook additions |
| `src/main/session-books.ts` | new | `key → BookIdentity` of books loaded this session (written by `book-state:load` and `highlights:load`) |
| `src/main/book-state/book-state.ts`, `src/main/highlights/highlights.ts` | changed | Call `sessionBooks.remember(key, opened)` on load (one line each, deps-injected) |
| `src/main/ocr/ocr-rules.ts` (+ test) | new | Pure: `checkOcrInput`, `readOcrFile`, limits |
| `src/main/ocr/ocr-cache.ts` (+ test) | new | `ocr\<key>\` folder: list, read (1 MB cap), atomic save; fs injected |
| `src/main/ocr/index.ts` | new | `createOcr(deps)`: argument checks, refusal log lines, identity from `sessionBooks` |
| `src/main/ipc/ocr-ipc.ts` | new | The 3 handlers, `fromPage` check, reply wrapper like `highlights-ipc.ts` |
| `src/main/saved/app-files.ts` | changed | `ocr` field (`'auto'` default) in `settings`, in `rendererFields` (both test and normal lists) |
| `src/main/index.ts` | changed | Creates `sessionBooks` and the OCR module, registers `ocr-ipc` |
| `src/preload/index.ts` | changed | `ocrPages`, `ocrGet`, `ocrSave` (reply → rejection, like highlights) |
| `src/renderer/src/lib/ocr-order.ts` (+ test) | new | Pure order and idle rules |
| `src/renderer/src/lib/ocr-result.ts` (+ test) | new | Pure `toOcrPage` |
| `src/renderer/src/pdf/pdf-api.ts`, `pdf/types.ts`, `pdf/index.ts` | changed | `renderForOcr`, `ocrRenderActive`, `readPageKind`, `whenReadsIdle`; `getPageText` waits for an OCR render |
| `src/renderer/src/stores/render-window-store.ts` | new | `{ busy: boolean, since: number }`: set by BookView when a page of the window has no finished report |
| `src/renderer/src/features/book-spread/book-view.tsx` | changed | Publishes `busy` (from the existing reports / `neighboursMayRender` data); mounts `OcrChip` |
| `src/renderer/src/features/ocr/engine.ts` (+ test) | new | The only importer of `tesseract.js`: `engineOptions`, `startEngine` |
| `src/renderer/src/features/ocr/ocr-queue.ts` (+ test) | new | The queue (deps-injected: engine, doc, IPC, clock, stores) |
| `src/renderer/src/features/ocr/index.ts` | new | `startOcr()` wiring (book open/close, setting, page changes), `getOcrPage`, `onOcrPage`, `ocrStatus`, memory cache, hook functions |
| `src/renderer/src/features/ocr/ocr-chip.tsx` | new | Status chip |
| `src/renderer/src/features/settings/scanned-pages-section.tsx`, `settings-dialog.tsx` | new / changed | "Scanned pages" row |
| `src/renderer/src/stores/settings-store.ts` | changed | `ocr` default `'auto'`, `setOcr` |
| `src/renderer/src/stores/open-book-store.ts`, `features/open-book/book-opener.ts` | changed | The open book gets `bookKey: string \| null` (from `book-state:load`, else the highlights load) |
| `src/renderer/src/features/open-book/test-hook.ts`, `main.tsx` | changed | Hook functions; `startOcr()` once |
| `e2e/ocr.spec.ts`, `e2e/helpers/ocr.ts` | new | Feature e2e; helpers (CER, word-box union, cache paths, hook calls) |
| `e2e/packaged.spec.ts` | changed | AC-5 packaged test |

## 3. Interfaces

```ts
// src/shared/ipc.ts
export type OcrSetting = 'auto' | 'off'
export interface Settings { /* …existing… */ ocr: OcrSetting }
export interface OcrWord { text: string; rect: HighlightRect; conf: number }
export interface OcrLine { words: OcrWord[] }
export interface OcrBookIdentity { fingerprint: string; pageCount: number; fileSize: number }
export interface OcrPage {
  format: 1; lang: 'eng'; engine: string; book: OcrBookIdentity
  page: number; lines: OcrLine[]; createdAt: string
}
/** What the page sends to ocr:save; main builds the rest (spec problem 8). */
export interface OcrSaveInput { engine: string; lines: OcrLine[] }
IpcChannel.ocrPages = 'ocr:pages'   // (bookKey: unknown) → number[]
IpcChannel.ocrGet   = 'ocr:get'     // (bookKey: unknown, page: unknown) → OcrPage | null
IpcChannel.ocrSave  = 'ocr:save'    // (bookKey: unknown, page: unknown, result: unknown) → void
// preload (window.bookReader)
ocrPages(bookKey: string): Promise<number[]>
ocrGet(bookKey: string, page: number): Promise<OcrPage | null>
ocrSave(bookKey: string, page: number, result: unknown): Promise<void> // rejects on refusal / write failure
```

```ts
// src/main/ocr/ocr-rules.ts (pure)
export const OCR_LIMITS = { maxLines: 1000, maxWords: 5000, maxWordChars: 100, maxBytes: 1_048_576, maxCoord: 100_000 }
export type OcrCheck = { ok: true; value: OcrSaveInput } | { ok: false; field: string; reason: string }
/** Every OcrPage rule on the page's part, plus the 1 MB cap on JSON.stringify(value). */
export function checkOcrInput(value: unknown): OcrCheck
/** Parses one cache file; null when damaged, over 1 MB, another format/lang, page ≠ expected page,
 *  identity ≠ expected (fingerprint, pageCount, fileSize), or any line/word rule fails. */
export function readOcrFile(text: string, expected: { page: number; book: OcrBookIdentity }): OcrPage | null
export const ocrFileName = (page: number): string => `page-${page}.json`
export const OCR_FILE_PATTERN = /^page-([1-9][0-9]{0,6})\.json$/

// src/main/ocr/ocr-cache.ts
export interface OcrCacheFs { mkdir; readdir; stat; readFile; writeFileDurable; rename; } // node:fs subset
export interface OcrCache {
  pages(key: string): Promise<number[]>                 // [] when the folder is missing or unreadable
  read(key: string, page: number): Promise<string | null> // null when missing or over 1 MB (stat first)
  /** mkdir, write page-<n>.json.tmp, rename. Rejects OcrCacheWriteError; never deletes anything. */
  save(key: string, page: number, file: OcrPage): Promise<void>
}
export function createOcrCache(deps: { dir: string; fs: OcrCacheFs }): OcrCache

// src/main/session-books.ts
export interface SessionBooks { remember(key: string, book: BookIdentity): void; get(key: string): BookIdentity | undefined }

// src/main/ocr/index.ts
export function createOcr(deps: { cache: OcrCache; books: SessionBooks; log: Log; now?: () => Date }): {
  pages(bookKey: unknown): Promise<number[]>
  get(bookKey: unknown, page: unknown): Promise<OcrPage | null>
  save(bookKey: unknown, page: unknown, result: unknown): Promise<void>
}
// Refusal log line: `[ocr] <key8 | unknown book>: refused <op>: "<field>" (<reason>)`, never text.
```

```ts
// src/renderer/src/lib/ocr-order.ts (pure)
/** The shown pages (ascending), then currentPage+1…pageCount, then 1…currentPage-1; no repeats. */
export function ocrOrder(pageCount: number, shownPages: readonly number[], currentPage: number): number[]
/** OCR may render: the window has been idle (busy false) for at least 1,000 ms at `now`. */
export const OCR_IDLE_MS = 1000
export function mayRenderForOcr(window: { busy: boolean; since: number }, now: number): boolean
export const WORKER_IDLE_END_MS = 30_000

// src/renderer/src/lib/ocr-result.ts (pure)
export interface TesseractWord { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }
export interface TesseractLike { blocks: Array<{ paragraphs: Array<{ lines: Array<{ words: TesseractWord[] }> }> }> | null }
export const OCR_CONFIDENCE_CUTOFF = 30 // from the spike (S6)
/** Image-pixel boxes → boxToPdfRect(box, geometry, imageSize); drops conf < cut-off and words empty
 *  after cleaning; strips Cc, U+2028/2029, U+202A–202E, U+2066–2069; cuts text to 100 chars;
 *  keeps engine order; stops at 1,000 lines / 5,000 words; drops lines left empty. */
export function toOcrPage(result: TesseractLike, geometry: PageGeometry, shown: Size): { lines: OcrLine[] }
export function cleanOcrText(text: string): string
```

```ts
// src/renderer/src/pdf (types.ts / index.ts)
export interface OcrImage { image: ImageBitmap | ImageData /* or Blob, spec problem 3 */; scale: number; shown: Size }
/** Renders the page as shown (with /Rotate) at 300/72, lowered so width × height ≤ 6,000,000, on
 *  one detached canvas freed (0 × 0) before it resolves or rejects. Waits until no render and no
 *  read of the document runs. Rejects AbortError when `signal` aborts (the render is cancelled). */
export function renderForOcr(doc: PdfDocument, pageNumber: number, signal: AbortSignal): Promise<OcrImage>
/** True while a renderForOcr render is running (test hook: ocrRenderActive). */
export function ocrRenderActive(): boolean
// PdfDocument
/** Same cache as getPageKind; reads through readPage, so the page isn't kept loaded (spec problem 5). */
readPageKind(pageNumber: number): Promise<PageKind>
```

```ts
// src/renderer/src/features/ocr/engine.ts
export interface EngineOptions { workerPath: string; corePath: string; langPath: string; cacheMethod: 'none';
  gzip: true; workerBlobURL: boolean; logger: undefined }
/** All paths under new URL('ocr/', baseURI); never http(s). */
export function engineOptions(baseURI: string): EngineOptions
export interface OcrEngine {
  recognize(image: OcrImage['image']): Promise<TesseractLike & { confidence: number }>
  terminate(): Promise<void>
}
/** createWorker('eng', OEM.LSTM_ONLY, options) + setParameters({ tessedit_pageseg_mode }).
 *  Rejects when the worker or core can't start. `corePathOverride` is the test hook's missing file. */
export function startEngine(options: EngineOptions): Promise<OcrEngine>

// src/renderer/src/features/ocr/ocr-queue.ts
export interface OcrQueueDeps {
  doc: Pick<PdfDocument, 'pageCount' | 'readPageKind' | 'getPageGeometry'>
  bookKey: string
  shown(): { pages: number[]; currentPage: number }
  renderWindow(): { busy: boolean; since: number }
  renderForOcr(page: number, signal: AbortSignal): Promise<OcrImage>
  startEngine(): Promise<OcrEngine>
  ipc: { pages(key: string): Promise<number[]>; get(key: string, page: number): Promise<OcrPage | null>;
         save(key: string, page: number, input: OcrSaveInput): Promise<void> }
  now(): number; setTimeout(fn: () => void, ms: number): unknown; clearTimeout(id: unknown): void
  log(message: string): void
  onEngineFailure(): void               // the toast, once per session (index.ts guards "once")
  onResult(page: number, result: OcrPage | { lines: OcrLine[] }): void
  onStatus(status: OcrStatus): void
  failPage?(page: number): boolean      // test hook
  forced?: readonly number[]            // test hook forceOcr
}
export interface OcrStatus { running: boolean; done: number; total: number; failed: number; off: boolean }
export interface OcrQueue {
  pageChanged(): void   // re-orders, aborts a running OCR render, waits OCR_IDLE_MS of idle
  stop(mode: 'close' | 'off'): Promise<void> // off: 1.5 s grace for a running recognition (spec problem 7)
  stats(): { recognitions: number; workerAlive: boolean }
}
export function createOcrQueue(deps: OcrQueueDeps): OcrQueue

// src/renderer/src/features/ocr/index.ts (renderer API for F-020)
export function getOcrPage(page: number): Promise<OcrPage | null> // memory (window pages + latest 10), then ocr:get
export function onOcrPage(listener: (page: number) => void): () => void
export function ocrStatus(): OcrStatus
export function startOcr(): void // once from main.tsx
```

Test hook additions (`src/shared/e2e.ts`, test mode only):
`ocrState(): { running, done, total, failed, recognitions, workerAlive, ocrRenderActive }`,
`forceOcr(pages: number[]): void` (queues pages, ignoring kind and cache), `getOcrPage(page)`,
`setOcrFailure({ engine?: boolean; page?: number }): void` (engine: the core path points at
`ocr/missing-core.wasm.js`; page: that page's recognize rejects), and `holdOcr(on: boolean)`.

Log line (renderer → `log:write`):
`[ocr] <key8>: page <n> read in <ms> ms, <words> words, mean confidence <c>`. A failure is
`[ocr] <key8>: page <n> couldn't be read: <error name>` and an engine failure is
`[ocr] the engine couldn't start: <error name>`.

## 4. Steps

Each step leaves `typecheck` and `lint` passing.

0. **Spike (workflow, before any of this).** S1–S6, the report, and `ocr-text.pdf` in the generator
   (kept). The builder reads the report for PSM, cut-off, `workerBlobURL` and the image type.
1. **Fixture and assets.** The 3 packages are installed by the workflow. Add `vite-plugins/ocr-assets.ts`
   (allow-list: `tesseract.js/dist/worker.min.js`;
   `tesseract.js-core/tesseract-core-{relaxedsimd,simd}-lstm.wasm{,.js}`;
   `@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz`) → `out/renderer/ocr/`. Wire it in
   `electron.vite.config.ts`. Check: `npm run build` puts exactly those 6 files in
   `out/renderer/ocr/`. (AC-5)
2. **Shared types and the setting.** Add the `ipc.ts` types and channels and `Settings.ocr`; the
   `ocr` field in `app-files.ts` (both field lists); `settings-store` `ocr` and `setOcr`. Update the
   exact-match expectations (spec problem 12). Check: `npm test`. (AC-2)
3. **Main.** Add `session-books.ts` (+ the two `remember` calls), `ocr-rules.ts`, `ocr-cache.ts`,
   `ocr/index.ts`, `ocr-ipc.ts`, the preload API and the wiring in `index.ts` (cache dir
   `<storage dir>\ocr`). Check: unit tests AC-3/AC-6 (main). (AC-3, AC-6)
4. **Pure renderer logic.** Add `lib/ocr-order.ts` and `lib/ocr-result.ts`. Check: unit tests
   AC-1. (AC-1, AC-4)
5. **`pdf/`.** Add `readPageKind`, `renderForOcr` (detached canvas from `createCanvas`, waits for
   `renders.size === 0 && readsRunning === 0` and no cleanup, abort cancels its render) and
   `ocrRenderActive`. `getPageText` awaits a running OCR render. Check: existing
   `pdf-api.test.ts` passes. (AC-4)
6. **Render window signal.** Add `stores/render-window-store.ts`. BookView sets
   `busy = !every window page has a current non-loading report`, with `since` = when it last
   changed. Check: `smooth-paging.spec.ts` is unchanged and passing. (AC-4)
7. **Engine and queue.** Add `engine.ts` (`engineOptions`, `startEngine`) and `ocr-queue.ts`:
   - `ocr:pages` once.
   - The kind loop: `readPageKind` in `ocrOrder` order, while the window is idle.
   - The recognize loop for each scanned page without a valid cache file, in order:
     `ocr:get` → wait `mayRenderForOcr` → `renderForOcr` → `recognize` → `toOcrPage` →
     `ocr:save` → `onResult`.
   - A save rejection keeps the result in memory and logs once per book.
   - `pageChanged`, the 30 s worker end, `stop`, failed pages, engine failure.

   Check: unit test AC-4 (queue). (AC-1–AC-4, AC-6)
8. **Wiring and UI.** `features/ocr/index.ts` handles these events:
   - A book opens and its first spread is rendered: queue if `ocr === 'auto'` and `bookKey` exists.
   - The current page changes: `pageChanged`.
   - A book closes or changes: `stop('close')`. The result is dropped and the worker ends.
   - `ocr` changes to off: `stop('off')`. Back to auto: start.

   Also add `getOcrPage` / `onOcrPage` / `ocrStatus`, the AC-6 toast through `noticesStore` (danger,
   sticky, once per session), `OcrChip` and the Settings row. Check: e2e AC-1, AC-2. (AC-1, AC-2,
   AC-6)
9. **Test hooks.** Add `ocrState`, `forceOcr`, `getOcrPage`, `setOcrFailure` and `holdOcr`. Check:
   the e2e list below. (AC-3–AC-6)
10. **Packaged check.** Confirm that no tesseract package is in production `dependencies`, so
    electron-builder packs only `out/**`, then add the `@package` test. Check: `npm run package`
    (release gate). (AC-5)

## 5. Tests

e2e spec owned by this feature: **`e2e/ocr.spec.ts`** (+ `e2e/helpers/ocr.ts`); the packaged test
goes into `e2e/packaged.spec.ts`. Run with them: `settings.spec.ts`, `saved-files.spec.ts`,
`smooth-paging.spec.ts`, `search.spec.ts`, `area-highlighter.spec.ts`, `book-spread.spec.ts`
(changed code, or OCR now runs during their scanned-page tests). New timing tests run with
`--repeat-each=3`. Copies of books go into the test's temp folder. CER means
`levenshtein(a, b) / b.length` after F-014's `normalizeText`.

| # | Test | File | Type | Fixture | Asserts |
|---|---|---|---|---|---|
| 1 | `F019_AC1_ocrOrderShownFirstOnwardThenWrap` | `src/renderer/src/lib/ocr-order.test.ts` | unit | – | [2,3] of 6, current 2 → 2,3,4,5,6,1; last spread; single page; no repeats; same in both directions (order by page number) |
| 2 | `F019_AC1_toOcrPageMapsBoxesCleansAndLimits` | `src/renderer/src/lib/ocr-result.test.ts` | unit | hand-built engine result | rotation 0 and 90 boxes → expected PDF rects; conf < cut-off dropped; U+202E, U+2028, Cc stripped; 101 chars → 100; empty word dropped; 1,001 lines → 1,000; 5,001 words → 5,000 |
| 3 | `F019_AC3_readOcrFileIgnoresBadFiles` | `src/main/ocr/ocr-rules.test.ts` | unit | – | `{broken`, `format: 2`, `lang: 'deu'`, another fingerprint / pageCount / fileSize, page mismatch, > 1 MB → null; a valid file → the page |
| 4 | `F019_AC3_cacheWriteFailureRejectsDeletesNothing` | `src/main/ocr/ocr-cache.test.ts` | unit | fake fs | mkdir fails (ENOTDIR) → rejects `OcrCacheWriteError`, no `rm`/`unlink` call; a good save writes `.tmp` then renames to `page-<n>.json` |
| 5 | `F019_AC4_queueCancelsWaitsIdleEndsWorker` | `src/renderer/src/features/ocr/ocr-queue.test.ts` | unit | fake engine, doc, clock | `pageChanged` aborts the running OCR render's signal; no render before 1,000 ms of idle; a running recognize finishes and is saved; worker `terminate` at 30 s after empty, not before |
| 6 | `F019_AC5_engineOptionsLocalCacheOff` | `src/renderer/src/features/ocr/engine.test.ts` | unit | – | every path `file:` under the base `ocr/` folder; `cacheMethod: 'none'`; gzip true; no `http` anywhere |
| 7 | `F019_AC6_checkOcrInputRefusals` | `src/main/ocr/ocr-rules.test.ts` | unit | – | each refusal from AC-6 (word 0 / 101 chars, Cc, U+2028, U+2029, U+202E, U+2066, bad rect: x1 ≥ x2 / NaN / > 100,000, conf 101, 1,001 lines, 5,001 words, non-object, > 1 MB) → `{ ok: false, field, reason }`; a valid input passes |
| 8 | `F019_AC1_readsShownSpreadFirstAccuratelyAndCaches` | `e2e/ocr.spec.ts` | e2e | ocr-text.pdf (saved page 2), mixed-scanned.pdf, two-pages.pdf | first `[ocr] … page <n> read` line is 2 or 3; `done === 4` within 60 s; chip text matched `Reading scanned pages · \d of 4` while running and is gone after; CER ≤ 2 % for S1, S2 (page 2) and S4 (page 4); union of S1's word rects within 4 units of `HIGHLIGHT_TEXT.S1` box; `page-1…4.json` exist with format 1, lang `eng`, identity; mixed-scanned → read pages exactly {3,4,6}; two-pages → total 0, `workerAlive` false |
| 9 | `F019_AC2_offSwitchStopsStartsAndIsKept` | `e2e/ocr.spec.ts` | e2e | scanned.pdf | Off set in Settings → open: recognitions 0, `workerAlive` false, no chip; Automatically → `running` within 2 s; Off mid-run → at most one more page saved, no new page starts, `workerAlive` false within 2 s; relaunch → Off radio checked and nothing read |
| 10 | `F019_AC3_cacheReusedReplacedDamagedUnwritable` | `e2e/ocr.spec.ts` | e2e | ocr-text.pdf copy, scanned.pdf | after a full run and a relaunch: recognitions 0, `getOcrPage(2)` within 1 s of shown; the copy replaced by scanned.pdf (same name) → its pages read, files carry the new identity; `page-2.json` = `{broken` (then `format: 2`) → only page 2 read again, file rewritten; `ocr\<key>` made a file → pages still read and `getOcrPage` works, no toast, exactly one `cache couldn't be written` line, the blocking file still there |
| 11 | `F019_AC4_pagingPrerenderedAndUnder1GB @slow` | `e2e/ocr.spec.ts` | e2e | javabook.pdf, 1600 × 900 | `forceOcr(1…60)`: 5 × `→` at 500 ms with F-024 AC-1's observer (no `loading` after press); 50 spreads at 250 ms with `workingSetMB` every 2 s < 1024; `ocrRenderActive` false 200 ms after a press |
| 12 | `F019_AC4_scannedTurnsPrerenderedAndWorkerEnds_bothDirections` | `e2e/ocr.spec.ts` | e2e | scanned.pdf | in each direction, second spread shown while page 6 is being read (`forceOcr([6])` in the second direction): F-024 AC-7's check for `→` and `←`; after the queue empties, `workerAlive` true at 25 s and false by 32 s |
| 13 | `F019_AC5_noNetworkNoIndexedDbExactCsp` | `e2e/ocr.spec.ts` | e2e | ocr-text.pdf | after `done === total`: request log 0 blocked, every allowed URL `file:` / `blob:` / `data:` inside the app; `indexedDB.databases()` is `[]`; the page's CSP meta equals CLAUDE.md's production policy exactly |
| 14 | `F019_AC5_packagedReadsPageAndShipsOnlyLstm @package` | `e2e/packaged.spec.ts` | e2e (packaged) | ocr-text.pdf copy | packaged app opens the copy → `ocr\<key>\page-2.json` appears; `asarFileList`: exactly one `eng.traineddata.gz`, core files only `relaxedsimd-lstm` and `simd-lstm`, no `node_modules/tesseract.js-core` |
| 15 | `F019_AC6_engineAndPageFailuresNoTextInLog` | `e2e/ocr.spec.ts` | e2e | ocr-text.pdf, scanned.pdf | `setOcrFailure({ page: 3 })`: 3 skipped (`failed` 1, no `page-3.json`), others read, chip tooltip has "1 page couldn't be read."; `main.log` has no S1 word longer than 5 letters; relaunch → page 3 read. `setOcrFailure({ engine: true })` + scanned.pdf → the AC-6 toast once (again none after opening a second scanned copy), no chip, `→` shows the next spread |
| 16 | `F019_AC6_ocrSaveRefusalsWriteNothing` | `e2e/ocr.spec.ts` | e2e | ocr-text.pdf (hold on) | through `window.bookReader.ocrSave`: unknown key, page 0 and 5, a U+202E word, > 1 MB, a non-object → each rejects, no file in `ocr\`, one `[ocr] … refused` log line each |

16 tests: 7 unit, 9 e2e (1 `@slow`, 1 `@package`).

## 6. Dependencies

All three go in `devDependencies` and are pinned exactly. Vite and `ocrAssets` take what they need
into `out/`, so `electron-builder.yml` needs no change (release doc "New dependencies").

| Package | Version | License | Why |
|---|---|---|---|
| `tesseract.js` | 7.0.0 | Apache-2.0 | The OCR API and its worker script |
| `tesseract.js-core` | 7.0.0 | Apache-2.0 | The WebAssembly engine; only the 2 LSTM builds are copied |
| `@tesseract.js-data/eng` | 1.0.0 | MIT (data Apache-2.0) | English `4.0.0_best_int` data; only `eng.traineddata.gz` is copied |

Notes:
- `tesseract.js` 7.0.0 brings `opencollective-postinstall` (prints only), plus `node-fetch` and
  `idb-keyval`, which this setup doesn't use.
- Its range for `tesseract.js-core` must resolve to the pinned 7.0.0 (one copy in `node_modules`).

## 7. Risks and unknowns

- **Spike thresholds (S1–S5).** Any failure stops the work for a learner decision. The options are
  in the spec: `fast` data, a lower render scale, OCR in a utility process, or OCR on request.
- **Memory (AC-4).** F-024 peaked at 1,009 MB on `javabook.pdf` (backlog). One worker holding the
  `best_int` model plus a 24 MB canvas could cross 1 GB. S5 measures it. If it's tight, lower the
  pixel cap (6 MP → 4 MP) before asking.
- **Existing scanned-page e2e tests.** The default is `auto`, so tests that open `scanned.pdf` or
  `mixed-scanned.pdf` (smooth-paging AC-7, area-highlighter, themes, search) now run OCR in the
  background. Run them. A failure caused only by OCR load is a real AC-4 problem to report, not a
  test to change. A test-only fix, such as seeding `ocr: 'off'` in a helper, goes to the backlog
  fast lane.
- **Run time.** `ocr.spec.ts` takes several minutes (each test waits for real recognition). Each
  test sets its own timeout. A timing-only failure while another team runs tests on this PC is
  reported as such.
- **Packaged load from `app.asar` (S2).** If a Worker or `fetch` can't read inside the asar, the
  fallback is `asarUnpack: ['out/renderer/ocr/**']` (spec-allowed). The AC-5 asar check then reads
  the unpacked folder too.
- **Click-through items for `docs/click-through.md`:**
  - A real scanned book reads in the background.
  - The chip at 640 px.
  - Reduced motion.
  - The Settings row.
  - The engine-failure toast text.

## Dependencies installed

Installed 2026-11-26 with `npm install --save-exact --save-dev` (all pinned, all dev):

- tesseract.js@7.0.0 (Apache-2.0, published 2025-12-15)
- tesseract.js-core@7.0.0 (Apache-2.0, published 2025-12-15)
- @tesseract.js-data/eng@1.0.0 (MIT, published 2023-09-04)

`check-pins` and `typecheck` pass. npm blocked the tesseract.js postinstall script (a funding message only); not needed.

## Spike results and learner decisions (2026-11-26)
Spike (Step 0) on Team B, harness kept outside the repo:
- S1 pass: tesseract.js runs in the file:// renderer under the production CSP with `workerBlobURL: false`; every request was file://, none blocked, no IndexedDB. **Only a PNG Blob works as input** (ImageBitmap and ImageData fail in Leptonica), so `OcrImage.image` is a PNG Blob from `canvas.toBlob`.
- S3 pass: 0.3-0.6 s per page warm on ocr-text.pdf, 2.3 s on scanned.pdf, worker start 0.2 s.
- S4/S6 pass: **PSM 3** (PSM 4 and 6 fail on the /Rotate 90 page), CER 0% at every cut-off, S1 box within 0.48 PDF units; **confidence cut-off 30**.
- S5 not measured in the app; one worker adds ~140 MB, projecting ~1,150 MB over F-024's 1,009 MB peak.
- S2 not run (needs a visible packaged window).

Learner decisions:
1. Memory (S5): **render OCR pages at a 4 MP cap (not 6 MP) and end the OCR worker while the reader is paging actively**, restarting it when paging settles. AC-4's @slow memory test is measured in the real build before Gate 2; if the peak is still at or above 1 GB, stop and report to the learner (options then: `fast` traineddata, OCR on request, or a higher budget).
2. Packaging (S2): **checked at the v0.5 release gate** with the packaged smoke test (visible window, learner warned first). If loading from app.asar fails, use `asarUnpack` for `out/renderer/ocr/**` only.

The spike's prototype fixture generator for `ocr-text.pdf` is at
`C:/Users/mesar/AppData/Local/Temp/claude/41fab089d976eba3/8441d0ce-a2be-4f63-b50a-ebbec9dcde19/scratchpad/f019/prep.mjs`
(output `.../scratchpad/f019/ocr-text.pdf`): fold it into `npm run fixtures` (C-002) and FIXTURES.md.

## Memory decision (learner, 2026-11-27)
AC-4 on a quiet machine: 731-913 MB while paging, 1,167 MB at the last sample (OCR restart after
paging settles). The learner raised the limit with OCR running to 1.2 GB (1,229 MB); without OCR the
1 GB limits (F-024) are unchanged. Re-measured at the v0.5 release gate.
