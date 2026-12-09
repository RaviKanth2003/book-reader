---
id: F-002
title: Render pipeline
release: v0.1a
status: done
depends_on: []
---

## User story
As a reader, I want every page drawn sharply and correctly, text or scanned, without the app
going online or running anything hidden in the PDF, so that I can trust what I see and trust
the app with any file.

## Scope
In:
- The `pdf/` module: the only code that uses PDF.js. It loads documents, exposes their page count,
  fingerprint, page labels and page sizes, renders pages, and closes documents
- The PDF.js worker, cMaps and standard font data bundled with the app (offline)
- Safe PDF.js settings
- Sharp output on high-DPI screens, with a canvas size cap
- Respecting a page's `/Rotate`
- Cancelling renders; reporting load and render failures; a per-page error placeholder
Out (goes to docs/backlog.md):
- Opening files and showing load errors to the user (F-001)
- Which pages stay rendered and memory limits (F-024)
- Text-vs-scanned detection (F-024)
- The text layer for selecting text (F-008)
- Themes applied to pages (F-005)

## Acceptance criteria
- AC-1: Given a book, when page 1 and page `floor(pageCount / 2)` are rendered at the size that
  fits each page's aspect ratio into a box 1000 px tall, then each canvas has at least 5 distinct
  colors and its width / height equals the page's width / height within 1%.
- AC-2: Given a device pixel ratio of 1.5, when a page is rendered with `cssWidth` 600 and
  `cssHeight` 800, then the canvas has 900 × 1200 pixels and is displayed at 600 × 800 CSS pixels.
- AC-3: Given network requests are blocked, when `non-embedded-fonts.pdf` and `cjk.pdf` are
  rendered, then at least 1% of each page's pixels differ from the page background, the network
  block reports 0 attempted requests, and the console has no message containing "cMap",
  "standardFont" or "Unable to load font data".
- AC-4: Given `scripted.pdf`, when it is loaded and rendered, then no dialog opens, its form field
  keeps its original value, and `getDocument` was called with `enableScripting: false` and
  `isEvalSupported: false`.
- AC-5: Given `rotated.pdf`, when its pages are rendered at `cssWidth` 300 (height from the
  page's ratio) with device pixel ratio 1, then `getPageSizes` returns swapped width and height
  for page 2 (`/Rotate 90`) and page 4 (`/Rotate 270`), and each canvas matches
  `test-fixtures/generated/rotated-ref/page-N.png` of the same size (at most 1% of pixels differ).
- AC-6: Given a file that can't be used, when it is loaded or rendered, then the failure is
  reported, never swallowed: `corrupt.pdf` → `loadDocument` rejects with `PdfLoadError` reason
  `damaged`; `password.pdf` → reason `password`; `owner-password.pdf` loads normally;
  `broken-page.pdf` page 7 → its render rejects with `PageRenderError` (page 7) and the page shows
  "Page 7 couldn't be displayed", while the other pages render.
- AC-7: Given a render is running on a canvas, when another render starts on the same canvas, then
  the first one's `done` resolves `'cancelled'`, the second resolves `'rendered'`, and no error is
  logged; when a document is destroyed, its unfinished renders resolve `'cancelled'`.

## Data and interfaces
- Renderer module `pdf/` (the only importer of `pdfjs-dist`):
  - `loadDocument(bytes: Uint8Array) → Promise<PdfDocument>`; rejects with
    `PdfLoadError { reason: 'damaged' | 'password' }`
  - `PdfDocument = { pageCount, fingerprint, getPageLabels(): Promise<string[] | null>,
    getPageSizes(): Promise<Size[]>, destroy(): Promise<void> }`
  - `getPageSizes()`: one `{ width, height }` per page in PDF units, after rotation, in page
    order (index 0 = page 1). Must finish within 2 s for `javabook.pdf` (1313 pages) on this PC;
    if it can't, the planner reports it before building
  - `renderPage(doc, pageNumber, canvas, { cssWidth, cssHeight }) → RenderHandle`
  - `RenderHandle = { cancel(): void, done: Promise<'rendered' | 'cancelled'> }`; `done` rejects
    with `PageRenderError { pageNumber }` when drawing fails; a cancelled render never rejects
    and is never logged as an error
  - `renderPage` cancels any unfinished render on the same canvas before starting
  - `renderPage` throws `RangeError` at once (no handle) for a `cssWidth` or `cssHeight` that
    isn't a positive finite number, or a page outside `1…pageCount`: a caller bug, not a bad file
  - `renderPage` on a destroyed document returns a handle whose `done` resolves `'cancelled'`
  - `loadDocument` takes ownership of `bytes`: the array is detached (PDF.js transfers it to
    its worker), so the caller must not reuse it
  - `fingerprint` is `''` when PDF.js reports none
- **Page numbers are 1-based**, as in PDF.js (`pageNumber`, never "index")
- `cssWidth` × `cssHeight` is the exact displayed size; the caller (F-003) keeps the aspect ratio.
  The canvas is `round(cssWidth × dpr)` × `round(cssHeight × dpr)` pixels, at most 16384 px per
  side and 268,435,456 px in area; beyond that the page is rendered at the largest size with the
  same aspect ratio and scaled up by CSS
- Safe `getDocument` options, always: `enableScripting: false`, `isEvalSupported: false`,
  `cMapUrl` (local, `cMapPacked: true`), `standardFontDataUrl` (local), local worker path
- Size math (dpr, rounding, cap, rotation) is pure functions with unit tests
- **`PageCanvas({ doc, pageNumber, cssWidth, cssHeight })`**: a React component that owns one
  canvas, calls `renderPage`, and shows the loading and error placeholders. F-003 reuses it.
  It never lets `renderPage`'s `RangeError` reach React: while `cssWidth` or `cssHeight` isn't a
  positive finite number (for example a first 0 × 0 layout measurement) it starts no render and
  shows the loading placeholder; for a page outside `1…pageCount` it shows the error
  placeholder. A rendered canvas has `role="img"` and `aria-label="Page N"`
- **Test harness:** because the open flow arrives with F-001, this feature's e2e tests load a
  book through a test-only harness page (present only when `BOOK_READER_E2E=1`) that takes a
  file path and renders chosen pages with `PageCanvas`. F-001 later adds the shared test hook.
- When the device pixel ratio changes (window moved to another monitor), visible pages re-render
- Nothing is saved by this feature

## UI
- A page that is still rendering shows a soft placeholder in the page's shape
- The error placeholder: the page's shape, a `--danger` icon and "Page N couldn't be displayed"
  (N = 1-based page number)
- Follows the `ui-design` skill

## Edge cases
- Pages of different sizes in one book (`TheReignoftheStoics_10033347.pdf`, the alla-prima PDF)
- Image-only pages (`two-up-scan.pdf`, image pages in `9780140449464.pdf`)
- A legitimately blank page at `floor(pageCount / 2)` (fewer than 5 distinct colors): the AC-1
  test uses the first later page that has at least 5
- PDF.js recovers a damaged page without throwing: the unit test also makes the draw call throw,
  so the placeholder path is always covered

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e: quick run on `Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf` by default; full run on every book in `test-fixtures/books/` on demand (slow); loading placeholder visible before `done` resolves; `pageCount` equals FIXTURES.md; `getPageLabels()` is `null` for `DeepWork.pdf`, and for `Effective Java (2017, Addison-Wesley).pdf` page 13 is "xii" and page 22 is "1" | books |
| AC-2 | unit (size math for dpr 1.25, 1.5, 2; a size over the cap) + e2e (device scale factor 1.5, then changed from 1 to 2) | java precisely.pdf |
| AC-3 | e2e (network blocked, console captured) | non-embedded-fonts.pdf, cjk.pdf |
| AC-4 | unit (options; the field value read with PDF.js `getFieldObjects()` inside `pdf/` tests) + e2e | scripted.pdf |
| AC-5 | unit (`getPageSizes` rotation) + e2e (comparison with reference images); `getPageSizes` timing on javabook.pdf, test `F002_AC5_pageSizesFast` | rotated.pdf, rotated-ref/, javabook.pdf |
| AC-6 | unit (load error mapping; forced draw failure) + e2e | corrupt.pdf, password.pdf, owner-password.pdf, broken-page.pdf |
| AC-7 | unit (cancel logic) + e2e (rapid renders, destroy during render) | THE-INTELLIGENT-INVESTOR.pdf |

## Open questions
(none)
