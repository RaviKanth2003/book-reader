---
id: F-024
title: Smooth paging and memory
release: v0.1b
status: done
depends_on: [F-002, F-003]
---

## User story
As a reader of books up to 1,300+ pages, I want the next spread to be ready before I turn to it
and the app's memory to stay flat however far I read, so that turning a page feels like turning
paper and a long evening never ends in a slow or crashed app (product spec criteria 1 and 2;
gap report 2026-11-21 finding 4).

## Scope
In:
- A **render window**: the shown spread plus up to 1 spread on each side are rendered; the
  others are not (product spec F-024). Learner decision 2026-11-21: ±1, not ±2, because ±2 (10
  canvases) peaked at 1.05–1.14 GB on javabook.pdf, over criterion 2's 1 GB
- Prefetch order, so the shown spread is always drawn first
- Releasing what leaves the window: the canvas memory and PDF.js's page resources
- Memory and timing checks for large books (criteria 1 and 2) and the slow page-every-book test
  (release doc, exit criteria)
- Marking each page as `text` or `scanned` for later features (F-005, F-009)
- The scanned case: `scanned.pdf` and `mixed-scanned.pdf` page as smoothly as text books
- Backlog items for this feature: F-003 test polish (2) a width-limited case (900 × 1000) for
  `F003_AC5_lonePageLikeAPair`, (3) `F003_ui_spreadInThemes` emulates `reducedMotion: 'reduce'`;
  the `APP_OPTIONS` copy in `scripts/lib/pdfjs-node.mjs` already imports
  `src/shared/pdfjs-options.mjs` (done; the backlog line is removed); the `useWasm` decision
  (below)
- **Learner decisions 2026-11-21:** ~~`useWasm` stays `false`~~ revisited the same day: the Spring
  book's cover (a JPEG 2000 image) took 1.8–5.6 s with the JS decoders and 4–6× less with
  WebAssembly, so **`useWasm: true`** and the CSP gains `'wasm-unsafe-eval'` in `script-src`
  (WebAssembly compilation only; JavaScript eval stays blocked).
  No real scanned book is added: the scanned case runs on the generated `scanned.pdf` and
  `mixed-scanned.pdf` only
Out (goes to docs/backlog.md):
- OCR (F-019), thumbnails and a page-image cache on disk (F-011)
- Rendering in a worker with OffscreenCanvas
- Saving page kinds (they are cheap to compute again)

## Acceptance criteria
- AC-1: Given `DeepWork.pdf` showing [2, 3] and the render window idle (every page in it rendered),
  when I press `→`, then [4, 5] is shown with both canvases already rendered: their recorded
  states never include `loading` after the press; the same holds for 5 more presses at one press
  per 500 ms and for `←` going back, in both reading directions.
- AC-2: Given `javabook.pdf` showing any spread, then at most 6 pages (3 spreads) have a rendered
  canvas at any time, the shown spread's render starts before any neighbour's, and when a page
  leaves the window its canvas is freed (0 × 0 pixels or removed) and its PDF.js page is cleaned
  up (`releasePage` called once for it).
- AC-3: Given `javabook.pdf` opened at the first spread in a 1600 × 900 window, when I page forward
  300 spreads at one press per 250 ms, then the combined working set of all the app's processes
  (`app.getAppMetrics()`) levels off: after spread 300 it is at most 50 MB above its value after
  spread 100, and it is below 1 GB at every sample (taken every 50 spreads). Learner decision
  2026-11-21: Chromium's graphics process grows once while warming up (about 180 MB by spread
  100), so the check targets a real leak, not the warm-up.
- AC-4: Given `javabook.pdf` open at the first spread, when I enter "1200" in go-to-page and press
  `Enter`, then every page of the spread go-to opens (labels first, D19: page 1235, labelled
  "1200"; learner decision 2026-11-21) is rendered within 1 s of the key
  press, and the combined working set is below 1 GB (product spec criterion 2).
- AC-5: Given each book in `test-fixtures/books/`, in each reading direction, when it is opened
  through the test hook, then page 1 is rendered within 3 s of the open call (criterion 1); when
  I press `End`, then every page of the last spread is rendered and none shows the error
  placeholder; when I press `Home`, the first spread is rendered; and the request log shows 0
  blocked requests.
- AC-6: Given `mixed-scanned.pdf`, when the kinds of its pages are read, then pages 1–6 are
  `text, text, scanned, scanned, text, scanned`; every page of `scanned.pdf` is `scanned`, and
  pages 1 and 2 of `two-pages.pdf` are `text`.
- AC-7: Given `scanned.pdf`, and separately `mixed-scanned.pdf`, showing their second spread with
  the render window idle, when I press `→` and then `←`, then each newly shown spread's canvases
  never record `loading` after the press, in both reading directions (the scanned case; split
  from AC-1, spec-review-F-024 finding 2).

## Data and interfaces
- **Render window** (pure, `lib/render-window.ts`, unit-tested):
  `renderWindow(spreads, shownIndex, radius = 1) → number[]` = the page numbers to keep rendered,
  in render order: the shown spread, then next 1, previous 1 ("next" in
  reading order, so it is direction-independent); fewer near the ends
- **BookView** (F-003) mounts one `PageCanvas` per page in the window, each laid out with
  `layoutSpread` for its own spread at the current area size; only the shown spread is visible
  (`visibility: hidden` and `aria-hidden` for the rest, so screen readers and `getByRole` see only
  the shown pages). A neighbour starts rendering only after the shown spread is rendered (or has
  failed). A resize or a device-pixel-ratio change re-renders the window in the same order
- **`pdf/` additions** (still the only PDF.js importer):
  - `releasePage(doc, pageNumber): void`: cancels the page's render if any, then calls PDF.js
    `page.cleanup()`; safe to call for a page that was never rendered or on a destroyed document
  - `getPageSizes()` releases each page's resources after reading its size (no change to its
    result or its 2 s limit)
  - `PdfDocument.getPageKind(pageNumber): Promise<'text' | 'scanned'>`: `text` when the page's
    `getTextContent()` has at least one non-whitespace character, otherwise `scanned`. Computed on
    first request and cached per document; never logged with any text (D10). If text
    extraction fails, it rejects, the failure isn't cached (retried next time), one log line
    names only the page number and error name, and `PageCanvas` treats the page as `text`;
    drawing is never blocked (learner decision 2026-11-21, plan spec problem 2)
  - Each page in the render window asks `getPageKind` before its first paint (cached), so its
    kind is known when its canvas is shown and F-005's Dark filter never flashes the text-page
    filter on a scanned page (spec-review-F-024 finding 3)
- **Test hook** (test mode only): `__bookReaderTest.getPageKind(n)` and
  `__bookReaderTest.renderedPages(): number[]` (pages whose canvas holds a render)
- **Memory** is read in e2e with `electronApp.evaluate(({ app }) => app.getAppMetrics())`, summing
  `memory.workingSetSize` (KB) over all processes
- Page kinds are kept in memory only; nothing is saved by this feature

## UI
- No new controls. A page turn inside the window shows the new spread at once; a jump outside it
  (go-to, `Home`, `End`) shows F-002's loading placeholder until the page is drawn, as today
- Follows the `ui-design` skill

## Edge cases
- Books with 1 or 2 pages (`one-page.pdf`, `two-pages.pdf`): the window is just what exists
- Single-page mode (narrow window): the window counts single-page spreads, so 3 pages
- Wide pages alone in a spread (`buffalo-nationalism-1.pdf`, the alla-prima PDF): one page per
  spread in the window
- A page that fails to render (`broken-page.pdf` page 7) as a neighbour: its error placeholder is
  ready when it is shown; the failure never blocks the other neighbours
- A new book opened while neighbours render: everything of the old document is cancelled and
  released before the old document is destroyed (F-001 AC-6)
- A scanned page with a hidden OCR text layer counts as `text` (its text can be selected); a
  scanned page with only a printed page number as text also counts as `text` (accepted)
- Fast paging past the window (held `→`, rate-limited by F-004): renders for pages that have left
  the window are cancelled, not finished

## Test plan
AC-3, AC-4 and the full AC-5 run on the learner's PC; their limits are the product spec's.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e, both directions (MutationObserver on the new spread's `data-state`) | DeepWork.pdf |
| AC-2 | unit (`renderWindow` table: ends, single-page mode, both directions; render order; `releasePage` spy when a page leaves) + e2e (`renderedPages()` never longer than 6 while paging) | javabook.pdf |
| AC-3 | e2e, tagged `@slow` (300 presses, samples every 50) | javabook.pdf |
| AC-4 | e2e (timed from the `Enter` press to `rendered`) | javabook.pdf |
| AC-5 | e2e: quick run on 2 books by default; every book in `@slow` (`BOOK_READER_FULL=1`) | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf, java precisely.pdf; all books |
| AC-6 | unit (`getPageKind` with the fake engine: no items, whitespace only, one character) + e2e through the hook | mixed-scanned.pdf, scanned.pdf, two-pages.pdf |
| AC-7 | e2e, both directions (same observer as AC-1) | scanned.pdf, mixed-scanned.pdf |
| Backlog | e2e changes in `book-spread.spec.ts` (900 × 1000 case, reduced motion) | mixed-sizes.pdf |

## Open questions
(none)
