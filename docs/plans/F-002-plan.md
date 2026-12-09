# Plan: F-002 Render pipeline

Date: 2026-11-20 · Spec: `docs/features/F-002-render-pipeline.md` (passed Gate 1; the main session
set `in-progress` when building started) · Branch: `feature/F-002-render-pipeline`

## Spec problems

None blocking. Two notes for the learner. Neither changes what the ACs ask:
- **R2:** in pdfjs-dist 6.5.438, `enableScripting` and `isEvalSupported` are no longer
  `getDocument` options. PDF.js ignores them. The plan still passes both, so AC-4 and `CLAUDE.md`
  are met as written. What actually keeps scripts from running is listed in R2.
- **R8:** the spec asks the planner to report if `getPageSizes()` on `javabook.pdf` can't finish
  within 2 s. I can't measure that without running code on a real book, and a planner doesn't run
  code. Step 6 measures it before any UI work. If it takes 2 s or more, the builder stops there
  and reports.

## 1. Summary

After F-002, `src/renderer/src/pdf/` is the only code that uses PDF.js. It loads a document from
bytes and exposes the page count, fingerprint, labels and rotated page sizes. It renders pages
sharply at any device pixel ratio, with a size cap, cancels a render that a newer one replaces,
and reports load and page failures as typed errors. The worker, cMaps, standard fonts and the
JPX/JBIG2 JS decoders are bundled into `out/renderer/` and loaded from local files under the
existing CSP. `PageCanvas` draws one page with loading and error placeholders, and redraws when
the device pixel ratio changes. Under `BOOK_READER_E2E=1` only, a render harness page loads
fixtures by path through the preload. The main process records blocked requests so tests can
prove there were none.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `src/shared/pdfjs-options.mjs` + `.d.mts` | new | The one copy of the safe PDF.js options and asset folder names. App, Vite plugin and scripts all import it (backlog item) |
| `scripts/lib/pdfjs-node.mjs` | changed | `APP_OPTIONS` = shared options + Node asset paths + `verbosity: 0`. No copied list any more |
| `src/shared/e2e.ts` | new | Test-only contracts: `E2E_RENDERER_ARGUMENT`, `BookReaderE2EApi`, `MainTestHook`, `RenderHarnessApi` (types only, plus 1 constant) |
| `src/shared/ipc.ts` | changed | Channel `testReadPdf: 'test:read-pdf'` |
| `src/renderer/src/lib/render-size.ts` | new | Pure: `Size`, canvas pixel size with dpr, rounding and cap; rotation; transform; fit-to-height |
| `src/renderer/src/pdf/types.ts` | new | Public types: `PdfDocument`, `RenderHandle`, `RenderSize`, `RenderCanvas` |
| `src/renderer/src/pdf/engine.ts` | new | The slice of PDF.js the module uses (real pdfjs-dist and test fakes both satisfy it) |
| `src/renderer/src/pdf/errors.ts` | new | `PdfLoadError`, `PageRenderError`, `toPdfLoadError` |
| `src/renderer/src/pdf/document-options.ts` | new | `pdfjsAssetUrls(baseUri)`, `documentOptions(urls)` |
| `src/renderer/src/pdf/pdf-api.ts` | new | `createPdfApi(deps)`: `loadDocument`, `renderPage`, per-canvas and per-document render tracking |
| `src/renderer/src/pdf/pdfjs.ts` | new | The **only** runtime import of `pdfjs-dist`: sets `GlobalWorkerOptions.workerSrc` from `pdf.worker.min.mjs?url` and exports `pdfjsEngine` |
| `src/renderer/src/pdf/index.ts` | new | Public entry: `loadDocument`, `renderPage`, `pdfDocumentOptions`, types, errors |
| `vite-plugins/pdfjs-assets.ts` | new | Vite plugin: emits `pdfjs/{cmaps,standard_fonts,wasm}/…` into the renderer build, and serves the same paths from the dev server |
| `electron.vite.config.ts` | changed | Adds `pdfjsAssets()` to the renderer plugins |
| `src/renderer/src/features/page-canvas/page-canvas.tsx` | new | `PageCanvas` component (loading and error placeholders) |
| `src/renderer/src/features/page-canvas/use-device-pixel-ratio.ts` | new | Hook: current dpr; updates on `matchMedia` resolution change |
| `src/renderer/src/root.tsx` | new | Chooses `<App/>` or the lazily loaded harness (`#render-harness`, only when `window.bookReaderE2E` exists) |
| `src/renderer/src/main.tsx` | changed | Renders `<Root/>` instead of `<App/>` |
| `src/renderer/src/env.d.ts` | changed | `bookReaderE2E?: BookReaderE2EApi`, `__renderHarness?: RenderHarnessApi` |
| `src/renderer/src/features/render-harness/render-harness.tsx` | new | Harness page (default export, lazy chunk): slots of `PageCanvas` plus raw canvases |
| `src/renderer/src/features/render-harness/harness-api.ts` | new | Builds `window.__renderHarness` |
| `src/renderer/src/features/render-harness/pixel-stats.ts` | new | Pure: distinct colors, ink share, pixel difference |
| `src/main/request-log.ts` | new | Pure: bounded log of blocked (and, in test mode, allowed) request URLs |
| `src/main/ipc/test-read-pdf.ts` | new | `validateTestPdfPath` (pure), `registerTestReadPdf` (test mode only) |
| `src/main/window.ts` | changed | `testMode` option → `additionalArguments: [E2E_RENDERER_ARGUMENT]` only in test mode |
| `src/main/index.ts` | changed | Request log in `onBeforeRequest`; in test mode: `globalThis.__bookReaderMainTest`, `registerTestReadPdf` |
| `src/preload/index.ts` | changed | Exposes `bookReaderE2E` only when `process.argv` has `E2E_RENDERER_ARGUMENT` |
| `tsconfig.web.json` | changed | Excludes `src/renderer/src/**/*.test.ts` and `**/test-support/**` |
| `tsconfig.web-test.json` | new | Extends web; `types: ["vite/client", "node"]`; includes renderer tests, test-support, `src/shared`, `test-utils` |
| `tsconfig.json`, `package.json` (`typecheck`) | changed | Reference / run the third config |
| `tsconfig.node.json` | changed | Include `vite-plugins/**/*` |
| `playwright.config.ts` | changed | `grepInvert: /@slow/` unless `BOOK_READER_FULL=1` |
| `package.json`, `package-lock.json`, `CLAUDE.md` (stack row) | changed | `lucide-react` (section 6). The `ui-design` skill says the first plan that needs icons adds it |
| Tests (tester): `*.test.ts` next to the code, `e2e/render-*.spec.ts`, `e2e/helpers/*.ts`, `src/renderer/src/pdf/test-support/{fake-engine,node-engine}.ts`, `test-utils/fixtures.ts` | new | Section 5 |

Delete `src/renderer/src/pdf/.gitkeep`, `lib/.gitkeep` and `features/.gitkeep` once those
folders have files.

## 3. Interfaces

```js
// src/shared/pdfjs-options.mjs: plain JS so Node scripts, Vite config and the renderer share it
export const SAFE_PDFJS_OPTIONS = Object.freeze({
  enableScripting: false, isEvalSupported: false, enableXfa: false,
  cMapPacked: true,
  useSystemFonts: false, // always the bundled standard fonts: same output on every PC, and AC-3 really uses them
  useWasm: false         // CSP has no 'wasm-unsafe-eval'; PDF.js uses its JS decoders (R3)
})
export const PDFJS_ASSET_ROOT = 'pdfjs'   // folder in out/renderer and URL prefix on the dev server
export const PDFJS_ASSET_DIRS = Object.freeze({ cMaps: 'cmaps', standardFonts: 'standard_fonts', wasm: 'wasm' })
// .d.mts declares the same with literal types (enableScripting: false, …).
```
`pdfjs-node.mjs`: `APP_OPTIONS = { ...SAFE_PDFJS_OPTIONS, cMapUrl, standardFontDataUrl, wasmUrl:
asDirUrl(join(pdfjsDir, PDFJS_ASSET_DIRS.wasm)), verbosity: 0 }`. The folder names come from
`PDFJS_ASSET_DIRS`.

```ts
// src/renderer/src/lib/render-size.ts (pure)
export interface Size { width: number; height: number }
export const MAX_CANVAS_SIDE = 16384
export const MAX_CANVAS_AREA = 268_435_456
export interface CanvasPixelSize { width: number; height: number; capped: boolean }
/** w = round(cssWidth·dpr), h = round(cssHeight·dpr), each ≥ 1. Over a limit: k = min(SIDE/w, SIDE/h,
 *  √(AREA/(w·h))), w' = min(SIDE, floor(w·k + 1e-6)), same for h', capped = true.
 *  Throws RangeError unless cssWidth, cssHeight and dpr are finite and > 0. */
export function canvasPixelSize(cssWidth: number, cssHeight: number, dpr: number): CanvasPixelSize
/** |x2−x1|·userUnit × |y2−y1|·userUnit; rotate normalized to 0/90/180/270 (anything else → 0);
 *  90 and 270 swap. */
export function pageSizeFromView(view: readonly number[], rotate: number, userUnit?: number): Size
/** [pixels.width / page.width, 0, 0, pixels.height / page.height, 0, 0]: fills the canvas exactly. */
export function renderTransform(page: Size, pixels: { width: number; height: number }): [number, number, number, number, number, number]
/** AC-1's size: { cssWidth: round(height·page.width/page.height), cssHeight: height } */
export function fitToHeight(page: Size, height: number): { cssWidth: number; cssHeight: number }
```

```ts
// src/renderer/src/pdf/types.ts
export type { Size } from '../lib/render-size'
export interface RenderSize { cssWidth: number; cssHeight: number }
export interface PdfDocument {
  readonly pageCount: number
  readonly fingerprint: string                 // fingerprints[0]
  getPageLabels(): Promise<string[] | null>
  getPageSizes(): Promise<Size[]>              // index 0 = page 1; computed once, then cached
  destroy(): Promise<void>
}
export type RenderOutcome = 'rendered' | 'cancelled'
export interface RenderHandle { cancel(): void; readonly done: Promise<RenderOutcome> }
/** What renderPage touches; HTMLCanvasElement satisfies it, so unit tests can pass a plain object. */
export interface RenderCanvas { width: number; height: number; style: { width: string; height: string } }
```

```ts
// src/renderer/src/pdf/engine.ts (method syntax on purpose: real pdfjs-dist types must be assignable)
export interface EngineViewport { readonly width: number; readonly height: number }
export interface EngineRenderTask { readonly promise: Promise<void>; cancel(): void }
export interface EnginePage {
  readonly view: number[]; readonly rotate: number; readonly userUnit: number
  getViewport(params: { scale: number }): EngineViewport
  render(params: { canvas: RenderCanvas; viewport: EngineViewport; transform: number[] }): EngineRenderTask
}
export interface EngineDocument {
  readonly numPages: number
  readonly fingerprints: ReadonlyArray<string | null>
  getPageLabels(): Promise<string[] | null>
  getPage(pageNumber: number): Promise<EnginePage>
}
export interface EngineLoadingTask { readonly promise: Promise<EngineDocument>; destroy(): Promise<void> }
export type DocumentParams = Readonly<PdfDocumentOptions> & { data: Uint8Array }
export interface PdfEngine { getDocument(params: DocumentParams): EngineLoadingTask }
/** true for PDF.js's RenderingCancelledException (checked by `name`). */
export function isRenderCancelled(error: unknown): boolean
```

```ts
// src/renderer/src/pdf/errors.ts: both set `name` to the class name
export type PdfLoadErrorReason = 'damaged' | 'password'
export class PdfLoadError extends Error {
  readonly reason: PdfLoadErrorReason
  constructor(reason: PdfLoadErrorReason, options?: { cause?: unknown })
}
export class PageRenderError extends Error {           // message: "Page N couldn't be displayed"
  readonly pageNumber: number
  constructor(pageNumber: number, options?: { cause?: unknown })
}
/** name 'PasswordException' → 'password'; anything else (InvalidPDFException, unknown) → 'damaged'. */
export function toPdfLoadError(error: unknown): PdfLoadError
```

```ts
// src/renderer/src/pdf/document-options.ts
export interface PdfAssetUrls { cMapUrl: string; standardFontDataUrl: string; wasmUrl: string }
/** new URL('pdfjs/cmaps/', baseUri).href etc.: trailing slash, same origin as the page. */
export function pdfjsAssetUrls(baseUri: string): PdfAssetUrls
export type PdfDocumentOptions = typeof SAFE_PDFJS_OPTIONS & PdfAssetUrls & {
  verbosity: 1                   // warnings stay visible, so AC-3's console check means something
  useWorkerFetch: false          // the page fetches assets in dev and production alike
  disableWorkerRendering: true   // render on the page's canvas: readable pixels, re-render on the same canvas
}
export function documentOptions(urls: PdfAssetUrls): Readonly<PdfDocumentOptions>  // frozen
```

```ts
// src/renderer/src/pdf/pdf-api.ts
export interface PdfApiDeps {
  engine: PdfEngine
  options: Readonly<PdfDocumentOptions>
  devicePixelRatio(): number          // app: () => window.devicePixelRatio
  warn(message: string): void         // app: console.warn
}
export interface PdfApi {
  /** Hands `bytes` to PDF.js, which detaches them (the caller gives up ownership). */
  loadDocument(bytes: Uint8Array): Promise<PdfDocument>
  renderPage(doc: PdfDocument, pageNumber: number, canvas: RenderCanvas, size: RenderSize): RenderHandle
}
export function createPdfApi(deps: PdfApiDeps): PdfApi
```
Behavior (the tester's reference):
- `loadDocument` calls `engine.getDocument({ ...options, data: bytes })` once. On rejection it
  calls `task.destroy()` (errors ignored), then rejects with `toPdfLoadError(error)`.
- `PdfDocument` objects map to their engine document through a module `WeakMap`, so no PDF.js
  type is public. `getPageSizes` runs `Promise.all` over `getPage(1…n)` →
  `pageSizeFromView(page.view, page.rotate, page.userUnit)` and caches the promise.
- `renderPage` throws `RangeError` synchronously for a `pageNumber` outside `1…pageCount` or an
  invalid size. Otherwise:
  1. It cancels the canvas's unfinished handle (`WeakMap<RenderCanvas, Handle>`) and registers
     the new one with the canvas and the document.
  2. `await getPage(n)`.
  3. It sets `canvas.width/height` from `canvasPixelSize(cssW, cssH, devicePixelRatio())` and
     `style.width/height` to `${cssWidth}px` / `${cssHeight}px`.
  4. It calls `page.render({ canvas, viewport: getViewport({ scale: 1 }), transform })`.
  - Steps 3 and 4 run only if the handle wasn't cancelled meanwhile.
  - `cancel()` is idempotent. It sets the flag, calls `task.cancel()` if a task exists, and
    resolves `done` with `'cancelled'` at once.
  - Once the flag is set, any later rejection (cancelled or not) resolves `'cancelled'`, and
    nothing is logged.
  - Any other failure in `getPage` or `render`: `warn("[pdf] page N couldn't be rendered: <error
    name>")` (D10: never page text), then reject with `PageRenderError(n, { cause })`.
  - When the render settles, the handle is removed from both maps.
- `destroy()` sets `destroyed`, cancels every unfinished handle of the document, then
  `await task.destroy()` (once; later calls return the same promise). `renderPage` on a destroyed
  document returns a handle whose `done` resolves `'cancelled'` without calling `getPage`.

```ts
// src/renderer/src/pdf/pdfjs.ts  — the only runtime import of pdfjs-dist
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
GlobalWorkerOptions.workerSrc = workerUrl
export const pdfjsEngine: PdfEngine
// src/renderer/src/pdf/index.ts
export const pdfDocumentOptions: Readonly<PdfDocumentOptions>   // documentOptions(pdfjsAssetUrls(document.baseURI))
export const loadDocument: (bytes: Uint8Array) => Promise<PdfDocument>
export const renderPage: (doc: PdfDocument, pageNumber: number, canvas: HTMLCanvasElement, size: RenderSize) => RenderHandle
export { PdfLoadError, PageRenderError } from './errors'; export type * from './types'
```

**How the assets load (Vite and the CSP).**
- **Worker.** `?url` makes Vite copy `pdf.worker.min.mjs` to
  `out/renderer/assets/pdf.worker.min-<hash>.mjs`. A `file://` page has origin `null`, so PDF.js
  starts the worker from a `blob:` module whose only line is `await import("file:///…/assets/
  pdf.worker.min-<hash>.mjs")`. `worker-src 'self' blob:` allows the blob worker. The import is
  a `'self'` script, like the app's own bundle.
- **cMaps, fonts, decoders.** `pdfjsAssets()` emits `node_modules/pdfjs-dist/cmaps/*`,
  `standard_fonts/*` and, from `wasm/`, only `openjpeg_nowasm_fallback.js`,
  `jbig2_nowasm_fallback.js` and `LICENSE_*` as `out/renderer/pdfjs/<dir>/<file>`
  (`generateBundle` + `this.emitFile`). It never emits `quickjs-eval.*`, the scripting engine.
- **Fetching them.** With `useWorkerFetch: false`, PDF.js fetches cMaps and fonts on the page
  through XHR (`connect-src 'self'`). The worker `import()`s the decoder JS files.
- **Request block.** All of these are `file:` URLs inside `rendererRoot`, so the existing request
  policy allows them unchanged.
- **Dev server.** `configureServer` serves `/pdfjs/<dir>/<file>` from the same allow-listed
  folders. It returns 404 for anything else, including `..`.
- **CSP.** No change.

```ts
// src/shared/e2e.ts (types + one constant; the tester may create it verbatim so tests compile)
export const E2E_RENDERER_ARGUMENT = '--book-reader-e2e'
export type TestReadPdfResult = { ok: true; bytes: Uint8Array } | { ok: false; reason: 'invalid-path' | 'unreadable' }
export interface BookReaderE2EApi { readPdf(path: string): Promise<TestReadPdfResult> }
export interface RequestLogSnapshot { blocked: string[]; allowed: string[] }
export interface MainTestHook { requests(): RequestLogSnapshot }   // globalThis.__bookReaderMainTest (main)
export interface HarnessPage { pageNumber: number; cssWidth: number; cssHeight: number }
export interface HarnessError { name: string; message: string; reason?: 'damaged' | 'password'; pageNumber?: number }
export type HarnessOpenResult = { ok: true; pageCount: number; fingerprint: string } | { ok: false; error: HarnessError }
export type HarnessRenderResult = 'rendered' | 'cancelled' | { error: HarnessError }
export interface CanvasReport {
  pixelWidth: number; pixelHeight: number; cssWidth: number; cssHeight: number  // css from getBoundingClientRect
  distinctColors: number   // distinct RGBA values, counting stops at 256
  inkShare: number         // share of pixels with any channel > 32 away from white
}
export interface SlotReport {
  pageNumber: number
  state: 'loading' | 'rendered' | 'error'     // PageCanvas's data-state
  states: string[]                            // every data-state seen (MutationObserver), in order
  placeholderSeenWhileLoading: boolean
  renders: number                             // times the state became 'rendered'
  text: string                                // slot's visible text
  canvas: CanvasReport | null                 // null unless rendered
}
export interface RenderHarnessApi {
  open(path: string): Promise<HarnessOpenResult>         // destroys any previous document first
  pageLabels(): Promise<string[] | null>
  pageSizes(): Promise<{ sizes: Array<{ width: number; height: number }>; ms: number }>  // ms timed in the page
  documentOptions(): Record<string, unknown>             // pdfDocumentOptions
  show(pages: HarnessPage[]): Promise<SlotReport[]>      // mounts one PageCanvas per entry; resolves when none is 'loading'
  slots(): SlotReport[]
  startRender(canvasKey: string, page: HarnessPage): number   // raw renderPage on a harness canvas; returns a handle id
  result(handleId: number): Promise<HarnessRenderResult>
  destroy(): Promise<void>
  compareCanvas(target: { slot: number } | { canvasKey: string }, pngBase64: string, tolerance: number):
    Promise<{ width: number; height: number; refWidth: number; refHeight: number; differingShare: number }>
  devicePixelRatio(): number
}
```
`window.__renderHarness` exists only on the harness page. The app's single test hook is still
F-001's `window.__bookReaderTest` (R4).

```ts
// src/main/request-log.ts (pure). URLs are cut to 200 characters (data: URLs can be megabytes).
export interface RequestLog { recordBlocked(url: string): void; recordAllowed(url: string): void; snapshot(): RequestLogSnapshot }
export function createRequestLog(options: { limit: number; keepAllowed: boolean }): RequestLog  // keeps the newest `limit` of each
// src/main/ipc/test-read-pdf.ts
/** Resolved absolute path, or null unless: a string ≤ 1024 chars, absolute, ends in .pdf (any case),
 *  and inside fixturesRoot after path.resolve (no `..` escape, same drive). */
export function validateTestPdfPath(input: unknown, fixturesRoot: string): string | null
/** ipcMain.handle(testReadPdf): ignores senders other than win.webContents; invalid → {ok:false,'invalid-path'};
 *  stat > 256 MB or read error → {ok:false,'unreadable'}; else {ok:true, bytes}. */
export function registerTestReadPdf(win: BrowserWindow, fixturesRoot: string): void
```
In `index.ts`: `const requestLog = createRequestLog({ limit: 500, keepAllowed: testMode })`. Each
request is recorded in the existing `onBeforeRequest` as allowed or blocked. In test mode it sets
`globalThis.__bookReaderMainTest = { requests: () => requestLog.snapshot() }` and calls
`registerTestReadPdf(win, join(app.getAppPath(), 'test-fixtures'))`. `createMainWindow` gets
`testMode`.

**Why the harness is test-only.** There are three gates, and all three depend on the main process
being in test mode:
1. Main passes `--book-reader-e2e` through `additionalArguments`, and only in test mode.
2. The preload exposes `window.bookReaderE2E` only when it sees that argument.
3. Main registers the `test:read-pdf` handler only in test mode, and that handler reads only
   `.pdf` files inside `test-fixtures/`.

`Root` mounts the lazy harness only when `window.bookReaderE2E` exists and `location.hash ===
'#render-harness'`. It listens to `hashchange`; a hash change is not a navigation, so
`will-navigate` doesn't fire. The renderer still has no file system access: it gets bytes, never
paths it can open.

```tsx
// src/renderer/src/features/page-canvas/page-canvas.tsx
export interface PageCanvasProps { doc: PdfDocument; pageNumber: number; cssWidth: number; cssHeight: number }
export function PageCanvas(props: PageCanvasProps): React.JSX.Element
```
DOM contract (the tests rely on it):
- **Root.** `div[data-testid="page-canvas"][data-page-number=N][data-state=loading|rendered|error]`,
  `relative`, inline size `cssWidth × cssHeight` px. The page's white comes from the canvas.
- **Canvas.** Fills the root. It is hidden while in the error state.
- **Loading.** `div[data-testid="page-placeholder"]`, `aria-label="Loading page N"`, `absolute
  inset-0 rounded-sm bg-surface-raised animate-pulse` (a soft shimmer in the page's shape).
- **Error.** `div[data-testid="page-error"]`, `role="alert"`: the `TriangleAlert` icon in
  `text-danger` with `aria-hidden`, and `<p>Page N couldn't be displayed</p>`, centered on
  `bg-surface`.
- **Effect.** It depends on `[doc, pageNumber, cssWidth, cssHeight, dpr]`, where `dpr` comes from
  `useDevicePixelRatio()`. It sets the state to `loading` and calls `renderPage`, then
  `done` → `rendered`, `'cancelled'` → no change, and `PageRenderError` → `error`. The cleanup
  calls `handle.cancel()`, so StrictMode's double effect is safe.
- **`useDevicePixelRatio()`.** A `useSyncExternalStore` over
  `matchMedia(`(resolution: ${devicePixelRatio}dppx)`)`, re-subscribing after each change.

## 4. Steps

Each step ends with `npm run typecheck` and `npm run lint` passing.

| # | Do | ACs | Check |
|---|---|---|---|
| 1 | `src/shared/pdfjs-options.mjs` + `.d.mts`; `pdfjs-node.mjs` builds `APP_OPTIONS` from it (adds `wasmUrl`) | 3, 4 | `npm run verify-fixtures` passes; `pdfjsNode_usesSharedSafeOptions` passes; no fixture regenerated |
| 2 | tsconfig split (`tsconfig.web-test.json`, `typecheck` runs 3 configs); `lib/render-size.ts` | 2, 5 | `render-size.test.ts` passes |
| 3 | `pdf/types.ts`, `engine.ts`, `errors.ts`, `document-options.ts`, `pdf-api.ts` (no pdfjs-dist import) | 1, 2, 4–7 | `document-options.test.ts`, `pdf-api.test.ts`, `pdf-api.pdfjs.test.ts` pass |
| 4 | `vite-plugins/pdfjs-assets.ts`, config, `pdf/pdfjs.ts`, `pdf/index.ts` | 3 | `npm run build`: `out/renderer/pdfjs/cmaps/UniGB-UTF16-H.bcmap`, `pdfjs/standard_fonts/LiberationSans-Regular.ttf`, `pdfjs/wasm/openjpeg_nowasm_fallback.js` and `assets/pdf.worker.min-*.mjs` exist; no `quickjs` file in `out/` |
| 5 | `shared/e2e.ts`, `ipc.ts` channel, `request-log.ts`, `test-read-pdf.ts`, `window.ts`, `index.ts`, preload, `env.d.ts` | 3 | `request-log.test.ts`, `test-read-pdf.test.ts` pass; `C001_smoke_…` and `F000_AC7_…` still pass |
| 6 | `root.tsx`, `main.tsx`, harness without slots (`open`, `pageLabels`, `pageSizes`, `documentOptions`, raw `startRender`/`result`/`destroy`, canvas reports), `pixel-stats.ts`. **Early checks (R1, R8):** run AC-3, AC-5-fast, AC-6-load and AC-7 e2e. **Stop and report** if `getPageSizes` on javabook takes ≥ 2 s, if the worker falls back to a "fake worker", or if cMaps or fonts don't load | 3, 5, 6, 7 | those e2e tests pass |
| 7 | `use-device-pixel-ratio.ts`, `page-canvas.tsx`; add `lucide-react`; `CLAUDE.md` stack row | 1, 2, 6 | typecheck; check-pins |
| 8 | Harness slots (`show`, `slots`, MutationObserver log, `compareCanvas`) | 1, 2, 4, 5, 6 | all of `e2e/render-*.spec.ts` pass |
| 9 | Final: `typecheck`, `lint`, `test`, `test:e2e`, `check-pins`, `verify-fixtures`, `check-ac -- F-002`. In `npm run dev`, `GET <dev url>/pdfjs/cmaps/UniGB-UTF16-H.bcmap` returns 200 and `/pdfjs/wasm/quickjs-eval.js` returns 404 | all | all green; check-ac 7 of 7 |

## 5. Tests

**Rules for all tests:**
- No runtime skips (`test.skip()` in a body still counts for check-ac, per the backlog). A test
  whose real book is missing fails and names the file.
- Pixel rule: a pixel "differs" when any channel is more than 32 away. This is the verifier's
  tolerance.
- Unit tests that use real PDF.js use the legacy build in Node through `test-support/
  node-engine.ts`. That engine wraps `pdfjs-dist/legacy/build/pdf.mjs` and records each
  `getDocument` params and loading task. Its options are `SAFE_PDFJS_OPTIONS` plus Node asset
  paths.
- `fake-engine.ts` gives controllable fakes: deferred `getPage` and render tasks, a spy on
  `cancel`/`destroy`, and pages with `view`/`rotate`.
- Fixture bytes come from `test-utils/fixtures.ts` (`readGenerated(name)`).
- Real books are named as in FIXTURES.md.

**Unit: `src/renderer/src/lib/render-size.test.ts`**

| Test | Asserts |
|---|---|
| `F002_AC2_canvasSizeForDpr125` | `canvasPixelSize(600, 800, 1.25)` = `{750, 1000, capped:false}` |
| `F002_AC2_canvasSizeForDpr15` | `(600, 800, 1.5)` = `{900, 1200, false}` |
| `F002_AC2_canvasSizeForDpr2` | `(600, 800, 2)` = `{1200, 1600, false}` |
| `F002_AC2_fractionalSizesRounded` | `(333, 444, 1.25)` = `{416, 555}`; `(0.3, 0.3, 1)` = `{1, 1}` |
| `F002_AC2_sizeOverSideCapScaledDown` | `(12000, 9000, 2)` = `{16384, 12288, capped:true}`; width/height within 0.1% of 4/3; area ≤ `MAX_CANVAS_AREA` |
| `F002_AC2_sizeAtCapNotScaled` | `(8192, 8192, 2)` = `{16384, 16384, capped:false}` (area exactly 268,435,456) |
| `F002_AC2_invalidSizeThrows` | `0`, `-1`, `NaN`, `Infinity` for width, height or dpr → `RangeError` |
| `F002_AC2_renderTransformMatchesPixelSize` | page 300×400, pixels 450×600 → `[1.5,0,0,1.5,0,0]` |
| `F002_AC5_rotationSwapsSize` | view `[0,0,300,400]`: rotate 0, 180 → 300×400; 90, 270, −90, 450 → 400×300; 45 → 300×400 |
| `F002_AC5_viewOffsetAndUserUnit` | view `[10,20,310,420]`, rotate 0, userUnit 2 → 600×800 |
| `F002_AC1_fitToHeight` | page 432×648, height 1000 → `{ cssWidth: 667, cssHeight: 1000 }` |

**Unit: `src/renderer/src/pdf/document-options.test.ts`**

| Test | Asserts |
|---|---|
| `F002_AC4_documentOptionsAreSafe` | `documentOptions(urls)` has `enableScripting:false`, `isEvalSupported:false`, `enableXfa:false`, `cMapPacked:true`, `useSystemFonts:false`, `useWasm:false`, `useWorkerFetch:false`, `disableWorkerRendering:true`, `verbosity:1`; is frozen; every `SAFE_PDFJS_OPTIONS` entry is present unchanged |
| `F002_AC3_assetUrlsAreLocal` | `pdfjsAssetUrls('file:///C:/app/out/renderer/index.html')` = `file:///C:/app/out/renderer/pdfjs/cmaps/`, `…/pdfjs/standard_fonts/`, `…/pdfjs/wasm/` (trailing `/`, same protocol and folder as the page) |

**Unit: `src/renderer/src/pdf/pdf-api.test.ts`** (fake engine, recording `warn`; `console.error` and `console.warn` spied and expected uncalled unless stated)

| Test | Asserts |
|---|---|
| `F002_AC4_getDocumentCalledWithSafeOptions` | One `getDocument` call; params include `enableScripting:false`, `isEvalSupported:false`, every `documentOptions` entry, and `data` equal to the given bytes |
| `F002_AC1_documentExposesCountFingerprintLabels` | numPages 65, fingerprints `['abc', null]`, labels `['i','ii']` → `pageCount` 65, `fingerprint` `'abc'`, `getPageLabels()` → the same array; labels `null` → `null` |
| `F002_AC5_pageSizesRotatedAndCached` | 3 fake pages (rotate 0, 90, 270) → sizes swapped for 2 and 3; a second `getPageSizes()` makes no new `getPage` call |
| `F002_AC6_passwordErrorMapsToPassword` | `getDocument` rejects `{ name: 'PasswordException' }` → rejects `PdfLoadError`, `reason 'password'`, `cause` kept; `task.destroy` called |
| `F002_AC6_invalidPdfMapsToDamaged` | `InvalidPDFException` → `'damaged'`; a plain `Error` → `'damaged'` |
| `F002_AC6_forcedDrawFailureRejects` | Page 7's render task rejects `Error('boom')` → `done` rejects `PageRenderError`, `pageNumber 7`, message `"Page 7 couldn't be displayed"`; `warn` called once and the text contains `7`; `console.error` not called |
| `F002_AC6_getPageFailureRejects` | `getPage(7)` rejects → same `PageRenderError(7)` |
| `F002_AC2_renderSetsPixelAndCssSize` | dpr 1.5, size 600×800 → fake canvas `width 900`, `height 1200`, `style.width '600px'`, `style.height '800px'`; render got `transform` from `renderTransform` |
| `F002_AC7_secondRenderCancelsFirst` | A and B on one canvas: A's task `cancel` called; `A.done` → `'cancelled'`; B's task resolves → `B.done` → `'rendered'`; `warn` not called |
| `F002_AC7_cancelWhilePageLoads` | `cancel()` before `getPage` settles → `'cancelled'`; `render` never called; canvas size untouched |
| `F002_AC7_cancelledRenderNeverRejects` | After `cancel()` the task rejects with `RenderingCancelledException`, and in a second case with `Error('x')` → both `'cancelled'`; no `warn` |
| `F002_AC7_otherCanvasesUnaffected` | Renders on canvases 1 and 2 → both `'rendered'`; neither task cancelled |
| `F002_AC7_destroyCancelsUnfinishedRenders` | Two unfinished renders, `destroy()` → both `'cancelled'`; `task.destroy` called once, after both cancels; `renderPage` afterwards → `'cancelled'`, no `getPage` call; a second `destroy()` makes no new call |

**Unit: `src/renderer/src/pdf/pdf-api.pdfjs.test.ts`** (real legacy PDF.js in Node, generated fixtures)

| Test | Asserts |
|---|---|
| `F002_AC4_scriptedFieldKeepsOriginalValue` | `loadDocument(scripted.pdf)` resolves; through the recorded task, `getJSActions()` has the `app.alert("SCRIPT RAN")` open action (the fixture is real), and `getFieldObjects()` gives `probe` the value `'untouched'` |
| `F002_AC5_rotatedPageSizesSwapped` | `rotated.pdf` → `[300×400, 400×300, 300×400, 400×300]` |
| `F002_AC6_corruptPdfIsDamaged` | rejects `PdfLoadError` `'damaged'` |
| `F002_AC6_passwordPdfIsPassword` | rejects `PdfLoadError` `'password'` |
| `F002_AC6_ownerPasswordPdfLoads` | resolves; `pageCount` 3; `fingerprint` a non-empty string (never compared to a fixed value) |

**Unit: other files**

| File | Test | Asserts |
|---|---|---|
| `src/main/request-log.test.ts` | `F002_AC3_requestLogCountsBlocked` | 3 blocked → snapshot has 3 in order; limit 2 keeps the newest 2; a 5000-character URL is stored as 200; `keepAllowed:false` → `allowed` stays empty, `true` → recorded |
| `src/main/ipc/test-read-pdf.test.ts` | `testReadPdf_validatesPath` | Root `C:\app\test-fixtures`: `…\generated\a.pdf` and `…\books\B.PDF` accepted; `..\x.pdf`, `C:\app\test-fixtures\..\secret.pdf`, `D:\a.pdf`, `a.pdf` (relative), `…\a.txt`, `42`, a 2000-char string → `null` |
| `src/renderer/src/features/render-harness/pixel-stats.test.ts` | `pixelStats_countsDistinctColors` | 4-pixel RGBA array with 3 colors → 3; limit stops at the limit |
| ″ | `pixelStats_inkShareUsesTolerance` | white, (230,230,230), (200,255,255), black → 0.5 (only the last two differ by > 32) |
| ″ | `pixelStats_differingShare` | identical → 0; 1 of 4 changed → 0.25; different sizes → throws |
| `scripts/lib/pdfjs-node.test.mjs` | `pdfjsNode_usesSharedSafeOptions` | `APP_OPTIONS` contains every `SAFE_PDFJS_OPTIONS` entry unchanged, `verbosity 0`, and the three URLs ending in `/` |

**e2e (`e2e/helpers/launch.ts`):**
- `launchApp({ args?: string[] })`: a temp `--user-data-dir` and `BOOK_READER_E2E=1`. It returns
  `{ app, window, messages, dialogs, close }`.
- `messages` collects `{ source: 'main' | 'renderer', type, text }` from `app.on('console')`, the
  first window's `console` (Playwright 1.65 reports dedicated-worker messages on the page too)
  and `pageerror`. `dialogs` records `window.on('dialog')`.
- `openHarness(window)` sets `location.hash = '#render-harness'` and waits for
  `window.__renderHarness`.
- `requests(app)` = `app.evaluate(() => globalThis.__bookReaderMainTest.requests())`.
- `e2e/helpers/fixtures.ts`: `generated(name)`, `book(name)` (throws if missing),
  `BOOK_PAGES` (the 17 page counts from FIXTURES.md).
- Default launch args always include `--force-device-scale-factor=1` unless a test sets its own.
  Each spec file launches once in `beforeAll` and clears `messages` per test, except the AC-2 and
  AC-5 tests, which launch with their own dpr.

**`e2e/render-pages.spec.ts`**

| Test | Asserts |
|---|---|
| `F002_AC1_quickBookRendersSharp` | `open(Buddha)` → ok, `pageCount` 65. Pages 1 and 32 at `fitToHeight(size, 1000)` via `show`: each canvas has `distinctColors ≥ 5`, or for the middle page the first later page that has 5 (pages 33, 34, …). `pixelWidth/pixelHeight` within 1% of `width/height`; CSS 1000 tall; `states[0] === 'loading'`, `placeholderSeenWhileLoading`, final `rendered` |
| `F002_AC1_pageLabels` | DeepWork → `pageLabels()` `null`. Effective Java → 413 labels, `[12] === 'xii'`, `[21] === '1'` |
| `F002_AC1_allBooksRender @slow` | Runs only with `BOOK_READER_FULL=1` (config `grepInvert`, not a skip); timeout 30 min. For every book in `BOOK_PAGES`: `pageCount` matches, then the same checks as the quick test |
| `F002_AC2_hiDpiCanvasSize` | Launch `--force-device-scale-factor=1.5`; `devicePixelRatio()` 1.5; java precisely page 1 at 600×800 → canvas 900×1200, CSS rect 600×800 |
| `F002_AC2_dprChangeRerenders` | Launch at dpr 1; page 1 at 600×800 → 600×800 px. CDP `Emulation.setDeviceMetricsOverride({ width: 0, height: 0, deviceScaleFactor: 2, mobile: false })` (R7) → poll `slots()` until canvas 1200×1600, CSS still 600×800, `renders === 2` |
| `F002_AC5_rotatedPagesMatchReference` | Launch at dpr 1; `pageSizes()` swapped for pages 2 and 4. Each page at `cssWidth 300`, height `round(300·h/w)` (400, 225, 400, 225). `compareCanvas({slot}, base64 of rotated-ref/page-N.png, 32)`: same width and height, `differingShare ≤ 0.01` |
| `F002_AC5_pageSizesFast` | `open(javabook)`; `pageSizes()` → 1313 sizes, `ms < 2000`; page 4 ≈ 530×657, page 5 ≈ 531×657 (rounded) |

**`e2e/render-safety.spec.ts`**

| Test | Asserts |
|---|---|
| `F002_AC3_standardFontsAndCMapsOffline` | For `non-embedded-fonts.pdf` and `cjk.pdf`, every page at height 1000 → `inkShare ≥ 0.01`. `requests().blocked` is `[]`. `allowed` contains a URL with `/pdfjs/standard_fonts/` and one ending `/pdfjs/cmaps/UniGB-UTF16-H.bcmap` (proof that the local files were used). No message (case-insensitive) contains `cmap`, `standardfont`, `unable to load font data`, `fake worker` or `Content Security Policy` |
| `F002_AC3_networkBlockReportsAttempts` | A positive control, so 0 means something: `app.evaluate(({ session }) => session.defaultSession.fetch('https://example.com/'))` rejects, and `requests().blocked` then has exactly 1 entry, starting `https://example.com/` |
| `F002_AC4_scriptedPdfRunsNoScript` | `open(scripted.pdf)` ok; page 1 `rendered`; `dialogs` empty; `BrowserWindow.getAllWindows().length === 1`; `documentOptions()` has `enableScripting:false` and `isEvalSupported:false`; no message contains `SCRIPT RAN` |

**`e2e/render-errors.spec.ts`**

| Test | Asserts |
|---|---|
| `F002_AC6_loadFailuresReported` | `open(corrupt.pdf)` → `{ok:false, error:{name:'PdfLoadError', reason:'damaged'}}`; `password.pdf` → `reason 'password'`; `owner-password.pdf` → `ok`, `pageCount` 3 |
| `F002_AC6_brokenPageShowsPlaceholder` | `broken-page.pdf`, pages 1–10 at height 600 via `show`: page 7 `state 'error'`, text `Page 7 couldn't be displayed`, `[data-testid=page-error]` visible; the other 9 `rendered` with `inkShare > 0`. Raw `startRender('x', page 7)` → `{error:{name:'PageRenderError', pageNumber:7}}` |
| `F002_AC7_newRenderCancelsOld` | Intelligent Investor. In one `evaluate`: `startRender('c', 100)` then `startRender('c', 101)` → results `'cancelled'`, `'rendered'`. Then a burst of 10 on `'c'` → 9 `'cancelled'`, the last `'rendered'`. No message of type `error`, none containing `same canvas` or `Rendering cancelled` |
| `F002_AC7_destroyCancelsRenders` | Pages 200, 300 and 400 at 1500 px tall on 3 canvases, then `destroy()` in the same `evaluate` → all 3 `'cancelled'`; no `error` message |

**`e2e/render-ui.spec.ts`**

| Test | Asserts |
|---|---|
| `F002_ui_errorPlaceholderInThemes` | For `light`, `sepia`, `dark` (set `data-theme` on `<html>`): `broken-page.pdf` pages 6–7. The error text is visible, and the icon's computed `color` equals `--danger` for that theme. A screenshot is saved to `test-results/f002-ui/<theme>.png` for the reviewer |

**Totals:** 52 tests, 46 of them named with an AC id. 37 are unit tests and 15 are e2e. Every AC
has at least 3 tests, and at least one of them runs by default.

## 6. Dependencies

> Deviation (built): `lucide-react` was pinned at **1.70.0** (2026-11-06), not 1.69.0; see the
> `CLAUDE.md` stack table. The R10 behaviors (section 7) were added to the spec at Gate 2.

| Package | Version | License | Why |
|---|---|---|---|
| `lucide-react` | **1.69.0** (published 2026-11-05; the newest that is at least 2 weeks old, the rule used for `@napi-rs/canvas`. Latest is 1.76.0, from 2026-11-19) | ISC | The error placeholder's `--danger` icon (`TriangleAlert`). The `ui-design` skill names lucide-react and says the first plan that needs icons adds it, pinned, with a row in the `CLAUDE.md` stack table. It has no dependencies, peer `react ^19` is allowed, and it has no install scripts. Read from the local npm cache on 2026-11-20; the builder confirms with `npm view lucide-react@1.69.0` and checks that `TriangleAlert` exists |

`pdfjs-dist` 6.5.438 is already in `dependencies`. No other package is added: the asset copy is
a ~40-line plugin, not `vite-plugin-static-copy`.

## 7. Risks and unknowns

- **R1 Asset loading under `file://` and the CSP. Checked in step 6, before the UI.**
  - What to check:
    - The worker starts as a real worker: no "Setting up fake worker" message.
    - The cMap and font XHRs to `file://` succeed under `connect-src 'self'`.
    - `webRequest` sees those requests.
    - Worker console messages reach Playwright.
    - The modern build runs in Electron 45's Chromium. It uses `Map#getOrInsertComputed` and
      `Uint8Array#toHex`.
  - Fallbacks:
    - Modern build fails: the `legacy` build plus its worker, the same build the scripts use.
    - Blob-wrapped worker fails: `GlobalWorkerOptions.workerPort = new Worker(new URL(…,
      import.meta.url), { type: 'module' })`.
    - `file://` fetching fails: a privileged custom protocol. That changes the security baseline,
      so the builder stops and the main session asks the learner.
- **R2 `enableScripting` and `isEvalSupported` are gone from pdfjs-dist 6.5.438.**
  - Neither appears in `pdf.mjs`, `pdf.worker.mjs` or `DocumentInitParameters`. Passing them
    meets AC-4 and `CLAUDE.md`. Pass them through a typed variable, not an object literal,
    because TypeScript rejects unknown keys in an object literal.
  - What actually keeps scripts from running:
    - The core API never runs PDF JavaScript.
    - The app never imports `pdf.sandbox.mjs` or the viewer's scripting manager.
    - `quickjs-eval.*` is never copied.
    - PDF.js 6 has no `eval` path.
  - The observable AC-4 checks (no dialog, field unchanged) carry the proof. Suggest the learner
    reword the `CLAUDE.md` PDF.js rule later.
- **R3 `useWasm: false`.**
  - WebAssembly needs `'wasm-unsafe-eval'` in `script-src`, which would change the `CLAUDE.md`
    baseline. Without it, PDF.js would try wasm, log a CSP error and fall back anyway.
  - Cost: JPX and JBIG2 images (common in scans) decode with slower JS, and ICC profiles are
    ignored (`useWorkerFetch: false` already disables them), so colors can shift slightly.
  - Enabling wasm is a learner decision (backlog candidate; F-024 measures speed).
- **R4 Harness shape.**
  - The harness is a lazy chunk inside the normal build, but no normal run can reach it (the
    three gates in section 3).
  - It uses its own `window.__renderHarness`, only on `#render-harness`, because the spec says
    F-001 adds the shared hook later. F-001 still defines `__bookReaderTest`. Tell the main
    session in case `CLAUDE.md`'s "one test hook" line needs a word about it.
- **R5 Reference images.**
  - The `rotated-ref` PNGs were rendered by Skia in Node; the app renders with Chromium's Skia,
    so anti-aliased edges can differ.
  - "Differs" means a channel off by more than 32, and at most 1% of pixels may differ.
  - If that fails, report it. Never loosen the tolerance or regenerate references to pass.
- **R6 Stalled renders in e2e.**
  - PDF.js paints in `requestAnimationFrame` steps, and Windows' occlusion detection can pause
    rAF when the window is covered. If renders stall, add `--disable-features=
    CalculateNativeWinOcclusion` and `--disable-renderer-backgrounding` to the e2e launch args.
- **R7 Changing dpr while the app runs.**
  - The plan uses `app.context().newCDPSession(window)`. If Playwright's CDP session isn't
    available for Electron, use `webContents.debugger` from `app.evaluate`.
  - If emulation doesn't fire the `matchMedia` change, report it rather than adding a polling
    hack.
- **R8 `getPageSizes` speed (spec item for the planner).** Not measured (see Spec problems). I
  expect well under 2 s: 1313 `getPage` messages go to the worker at once, and sizes need no
  rendering. Step 6 measures it in the app; if it takes 2 s or more, stop and report.
- **R9** The area cap is never the binding limit: 16384² = 268,435,456, so the side cap always
  hits first. It is kept as written and tested.
- **R10 Choices left to the implementation** (all are in section 3):
  - `renderPage` on a destroyed document → `'cancelled'`.
  - An invalid size or page number → `RangeError`, thrown synchronously (a caller bug, not a
    page failure).
  - Unknown load errors → `'damaged'`.
  - `loadDocument` detaches the bytes.
  - `userUnit` is applied.
  - `fingerprint = fingerprints[0]`.
  - Page failures go to `console.warn` with the page number and error name only.
  - Form appearances are drawn (PDF.js default `AnnotationMode.ENABLE`).
- **Backlog → Technical:**
  - *Shared PDF.js options:* done in step 1. The scripts still use the legacy build, which has
    the same core.
  - *check-ac and runtime skips:* this plan's tests are not affected. No test skips at runtime,
    the slow full run is excluded with `grepInvert`, and missing books fail. check-ac counts
    `F002_AC1_allBooksRender @slow` even when it doesn't run, but AC-1 also has two tests that
    run by default. Tightening check-ac stays in the backlog.
  - *Recording blocked requests:* the in-memory part arrives here, because AC-3 needs it. Writing
    them to a log file stays with F-023.
  - *Not affected:* the `web-contents-created` / permission-handler hardening (no new
    webContents) and `@napi-rs/canvas` in the packaged app. The renderer bundle never includes
    it, because pdfjs-dist's `browser` field maps `canvas` to false; packaging stays F-018.
- **Other candidates (not added):**
  - Allow `'wasm-unsafe-eval'` for faster scans (R3).
  - The `CLAUDE.md` PDF.js rule wording (R2).
  - The modern vs legacy build split between app and scripts, if a fixture ever behaves
    differently in the app.
