---
id: F-019
title: OCR for scanned pages
release: v0.5
status: done (review)
depends_on: [F-024, F-007, F-012, F-022, F-023, F-018]
---

## User story
As a reader of scanned books, I want Book Reader to read the text on scanned pages by itself, in
the background and entirely on my PC, and to remember it, so that those pages can later be
searched and highlighted like text pages (F-020) without slowing my reading (product spec §5 v0.5
F-019, §1 "scanned books", §9 risk "scanned pages have no text"; D7; principles 4 and 6).

## Scope
In:
- **Step 0, a measuring spike** before any test or code (below)
- The OCR engine (tesseract.js 7.0.0 with the LSTM WebAssembly core and English `best_int` data),
  shipped inside the app and loaded only from the app's files (release doc "New dependencies")
- The background queue for the open book's scanned pages (order, idle rule, cancel, one worker,
  worker lifetime) within F-024's memory and smoothness limits (release doc "Shared rules")
- The `ocr\<key>\page-<n>.json` cache and `ocr:pages` / `ocr:get` / `ocr:save` (release doc)
- The `ocr` setting (`auto` / `off`) and its control in F-022's settings screen
- A status chip while pages are being read; the error states
- `getOcrPage(page)` and `onOcrPage(listener)` in the renderer for F-020
- The new fixture `ocr-text.pdf` (release doc "Fixtures")
Out (goes to docs/backlog.md):
- Using the text: selection, highlighting, search (F-020)
- Languages other than English; choosing the language per book
- OCR of books that aren't open, of text pages, or of pages with an existing hidden text layer
- Correcting OCR text; "forget OCR for this book"; showing OCR confidence
- Rendering in a worker with OffscreenCanvas (backlog)

## Step 0: measuring spike (planner, before the plan is final)
Accuracy, speed, memory and whether the engine runs under our security settings are unknown. The
planner (Opus) builds a throw-away harness on a spike branch, measures on the learner's PC, and
writes `docs/reports/F-019-ocr-spike.md`. It also adds `ocr-text.pdf` to the fixture generator
(kept). It answers, with numbers:

| # | Question | Threshold to go on |
|---|---|---|
| S1 | Does tesseract.js run in the sandboxed renderer under the production CSP (no `'unsafe-eval'`), with `workerPath`, `corePath`, `langPath` local, `cacheMethod: 'none'`, and the request log at 0 blocked and no non-app request? | Yes, with no CSP change |
| S2 | Does it load the same files from inside `app.asar` in F-018's packaged app (or with `asarUnpack` for them)? | Yes |
| S3 | Seconds per page, cold (worker start) and warm, at a render of 300 dpi capped at 6 MP, on `ocr-text.pdf`, `scanned.pdf` and three image pages of real books | Warm ≤ 10 s per page |
| S4 | Character error rate of S1, S2 and S4 on `ocr-text.pdf` (edit distance / length, after F-014's `normalizeText`) and the distance of S1's united word boxes from its line box in `fixture-spec.mjs` | ≤ 2%, ≤ 4 PDF units |
| S5 | Working set added by one worker, and the peak combined working set while `javabook.pdf` pages 50 spreads at one press per 250 ms with OCR forced on its pages | Peak below 1 GB |
| S6 | Do confidence filters help (drop words under a confidence; drop non-printable)? | Picks the cut-off used in AC-1 |

If any threshold fails, the main session stops and brings the report to the learner with the
options (for example `fast` data, a lower render scale, running OCR in a utility process, or OCR
only on request). The ACs' time limits below are the targets; the spike may tighten them, and the
learner approves any loosening.

## Acceptance criteria
- AC-1: Given `ocr-text.pdf` (4 scanned pages, `ocr` turned on to `'auto'`; the default is `'auto'` since F-020 shipped (it was `'off'` as F-019 shipped) (changed by F-020)) opened at [2, 3], when it opens, then
  the first page recognized is 2 or 3; all 4 pages are recognized within 60 s; the status chip
  reads "Reading scanned pages · <done> of 4" while it works and disappears when done; then
  `getOcrPage(2)` holds S1 and S2 and `getOcrPage(4)` (`/Rotate 90`) holds S4, each with a
  character error rate of at most 2% after F-014's `normalizeText`; the united rects of S1's words
  are within 4 PDF units of S1's line box in `fixture-spec.mjs`; and `ocr\<key>\page-1.json` …
  `page-4.json` exist with `format` 1, `lang` `'eng'` and the book's identity. Given
  `mixed-scanned.pdf`, only pages 3, 4 and 6 are recognized; given `two-pages.pdf`, nothing is.
- AC-2: Given `ocr: 'off'` (set in Settings: "Read text on scanned pages" → "Off"), when
  `scanned.pdf` opens, then no page is recognized, no OCR worker exists and no chip shows; when I
  switch it to "Automatically", recognition starts within 2 s; when I switch it back to "Off" during
  a run, then at most the page being read finishes (and is saved), no further page starts, and the
  worker is gone within 2 s; after a restart the choice is kept.
- AC-3: Given `ocr-text.pdf` fully recognized, when the app restarts and reopens it, then no page is
  recognized again (`ocrState().recognitions` stays 0) and `getOcrPage(2)` resolves within 1 s of
  the book being shown; given the copy is replaced by `scanned.pdf` under the same name, then its
  pages are recognized (the old results are ignored) and the files are overwritten with the new
  identity; given `page-2.json` damaged (`{broken`) or with `format: 2`, then page 2 alone is
  recognized again and its file overwritten; given the cache can't be written (the test makes
  `ocr\<key>` a file), then the pages are still recognized, their results used for this session,
  no toast appears, one log line says the cache couldn't be written, and nothing in `ocr\` is
  deleted.
- AC-4: Given `javabook.pdf` open at the first spread in a 1600 × 900 window with OCR forced on pages
  1–60 (test hook), while it runs: pressing `→` 5 times at one press per 500 ms shows spreads whose
  canvases never record `loading` after the press (F-024 AC-1's check); paging forward 50 spreads at
  one press per 250 ms keeps the combined working set below 1.2 GB (1.2 GB = 1,229 MB while OCR runs: learner decision 2026-11-27 after the quiet run peaked at 1,167 MB) at every sample (every 2 s); a page
  turn cancels a running OCR page render (no OCR render is active in `pdf/` 200 ms after the
  press); and 30 s after the queue empties no OCR worker exists. Given `scanned.pdf` showing its
  second spread while page 6 is being recognized, F-024 AC-7's check holds for `→` and `←`.
- AC-5: Given AC-1's run, then the request log shows 0 blocked requests and every allowed request
  is to one of the app's own files (no `http:` or `https:` URL); `indexedDB.databases()` lists no
  database made by the engine; the Content-Security-Policy of the page is exactly `CLAUDE.md`'s
  production policy; and the packaged app (F-018) recognizes `ocr-text.pdf` page 2 (packaged smoke
  test: the cache file appears), and its asar holds exactly one `eng.traineddata.gz` and only the
  `relaxedsimd-lstm` and `simd-lstm` cores (no other `tesseract.js-core` build).
- AC-6: Given the engine can't start (test hook: the core file path points at a missing file), when
  a scanned book opens, then the toast `Couldn't start text recognition, so scanned pages can't be
  searched or highlighted as text. Everything else works as before.` appears once per session, no
  chip shows, and paging works; given one page fails to recognize (test hook), it is skipped, not
  cached, the others are recognized, and it is tried again the next time the book opens; when
  `ocr:save` receives an unknown `bookKey`, a page of 0 or above the page count, more than 5,000
  words or 1,000 lines, a word of 0 or 101 characters or with a control character, a U+2028 or
  U+2029 or a bidirectional override or isolate character (one case with U+202E), an invalid rect,
  a non-object, or more than 1 MB, then it rejects, writes nothing and logs one line (field and
  reason); after AC-1's run, `main.log` contains none of S1's words longer than 5 letters (D10).

## Data and interfaces
- **Engine setup** (renderer, `features/ocr/engine.ts`; the only importer of `tesseract.js`):
  `createWorker('eng', OEM.LSTM_ONLY, { workerPath, corePath, langPath, cacheMethod: 'none',
  gzip: true, workerBlobURL: false, logger: none })` with every path an app file; the files come
  from `node_modules` through a Vite plugin like `pdfjsAssets` (`ocrAssets`): the worker script,
  the `relaxedsimd-lstm` and `simd-lstm` cores, and `4.0.0_best_int/eng.traineddata.gz` only.
  Page segmentation mode and the confidence cut-off come from the spike (S6). The three packages
  (`tesseract.js`, `tesseract.js-core`, `@tesseract.js-data/eng`) are build-time inputs (Vite
  bundles the worker; `ocrAssets` copies the files into `out/`): list them in `devDependencies`, or
  exclude `!**/node_modules/tesseract.js-core/**` and `!**/node_modules/@tesseract.js-data/**` in
  `electron-builder.yml`, so the whole packages don't land in the asar
- **Page image** (`pdf/`, still the only PDF.js importer): `renderForOcr(doc, pageNumber, signal)
  → Promise<{ image: ImageBitmap | ImageData, scale, shown }>`: renders the page as shown (with its
  `/Rotate`) at 300 dpi (scale 300/72), lowered so the image is at most 6 MP, on one canvas freed
  after; rejects when `signal` aborts; never runs while F-024's render window has a render pending
- **Converting results** (pure, `lib/ocr-result.ts`, unit-tested): `toOcrPage(tesseractResult,
  geometry, shown) → { lines }`: word boxes from image pixels → CSS px of the shown size → F-008's
  `boxToPdfRect(box, geometry, shown)`; words below the cut-off or empty after trimming dropped;
  text cut to 100 characters, with control characters (category Cc), U+2028/U+2029 and
  bidirectional override or isolate characters (U+202A-202E, U+2066-2069) removed; lines in the
  engine's reading order;
  limits applied (first 1,000 lines, 5,000 words)
- **Queue** (renderer, `features/ocr/ocr-queue.ts`; order and idle logic pure and unit-tested in
  `lib/ocr-order.ts`):
  - starts after a book opens and its first spread is rendered, when `ocr` is `auto`
  - `ocrOrder(pageCount, shownPages, currentPage) → number[]` (release doc order); for each page in
    order: F-024's `getPageKind` (cached; `text` → skip) → `ocr:get` (a result → done) → wait until
    the render window is idle → `renderForOcr` → worker `recognize` → `toOcrPage` → `ocr:save`
    (a rejection is logged once per book; the result is kept in memory either way) → notify
  - a page change re-orders the remaining pages from the new current page, cancels a running page
    render (`AbortController`) and waits 1 s of idle; a running recognition finishes (it doesn't use
    PDF.js)
  - one worker; ended 30 s after the queue empties, on book close or change, and on `ocr: 'off'`
  - a failed page: counted, not cached, not retried in this session
  - an engine start failure: AC-6's toast once per session; the queue stops for the session
- **Renderer API for F-020:** `getOcrPage(page) → Promise<OcrPage | null>` (memory first, then
  `ocr:get`; memory keeps only pages in F-024's render window plus the latest 10), `onOcrPage(
  listener: (page) => void) → unsubscribe` (called when a page's result arrives), `ocrStatus()`
  (`{ running, done, total, failed, off }`)
- **Main** (`src/main/ocr/`): the cache folder `<storage dir>\ocr\<key>\` (created on the first
  save), names built by main (`page-<n>.json`), atomic write (F-000's tmp-and-rename helper with
  its retry), the `OcrPage` checks (pure `checkOcrPage`, unit-tested), identity from the session's
  loaded book (F-012 / F-007), reads capped at 1 MB; `ocr:pages` lists the folder's
  `page-<n>.json` names
- **Setting:** `ocr` added to F-023's field table (renderer field, default `'auto'` for new installs since F-020 shipped, with a saved choice always kept (see F-020); it was `'off'` as F-019 shipped (learner 2026-11-27) (changed by F-020), valid = `'auto'
  | 'off'`); F-022's screen gains the control
- **Test hooks (test mode):** `__bookReaderTest.ocrState() → { running, done, total, failed,
  recognitions, workerAlive, ocrRenderActive }`, `forceOcr(pages)` (queues the given pages even if
  they are `text`; AC-4), `getOcrPage(page)`, `setOcrFailure({ engine?: boolean, page?: number })`, `holdOcr(boolean)` (keeps the queue from
  starting while `true`; in `ocr-queue.ts`; F-020 only uses it)
- **Logging:** `[ocr] <key first 8>: page <n> read in <ms> ms, <words> words, mean confidence
  <c>`; failures with the error name; never text (D10)

## UI
- **Status chip:** while the queue has work, a small `--surface-raised` pill at the bottom-left of
  the reading area (clear of F-003's arrow strip and the centered page indicator), `--radius-pill`,
  `--text-xs` `--text-muted`: a ScanText icon and "Reading scanned pages · 12 of 240"; tooltip
  "Book Reader is reading the text on scanned pages so you can search and highlight it. You can turn
  this off in Settings."; at 640 px wide only the icon and "12/240". The icon pulses gently (opacity)
  and is still under reduced motion. Hidden when done, when off, and when the book has no scanned
  pages. It is not a live region (no announcements while reading)
- **Settings screen (F-022):** a "Scanned pages" row: label "Read text on scanned pages", a
  two-option segmented control "Automatically" / "Off" (like the theme control), hint in
  `--text-xs` `--text-muted`: "Uses one CPU core in the background while a book with scanned pages
  is open. Everything stays on this PC."
- **Error:** AC-6's toast (F-001's stack, `--danger` icon, stays until dismissed). A failed page
  shows no toast; the chip's tooltip adds "1 page couldn't be read."
- Follows the `ui-design` skill

## Edge cases
- A book with 0 scanned pages: no worker is ever created (no cost)
- Very low-resolution scans (`scanned.pdf`, 90 dpi): recognized with lower accuracy; no AC on its
  accuracy (the spike reports it)
- Photos, diagrams, covers: few or no words; a page with no words is cached with `lines: []`
- `two-up-scan.pdf` (two book pages per PDF page): recognized as one page; the engine's reading
  order decides the line order (accepted)
- Right-to-left scans: recognized with English data only (poor); Hebrew data is a later choice
  (release open question 2)
- The book is closed or another opens during a recognition: its result is dropped (not saved under
  the new book), the worker is ended
- A page that is both in `forceOcr` and `text`: test-only
- A cache file from another key put into the folder by hand: identity differs → ignored
- Opening the same book again while it is still being read: the queue restarts from the cache;
  pages saved before are skipped
- The PDF.js worker is shared with F-014's search: OCR renders and search extractions both wait for
  an idle render window and never run at the same moment as each other (one at a time)
- Both reading directions: the order is by page number, not by direction

## Test plan
The timing and memory parts of AC-1 and AC-4 run on the learner's PC (tagged `@slow` where over
30 s). Copies of books go into the test's temp folder first (AC-3 replaces one).

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`ocrOrder`: shown spread first, wrap, ends; `toOcrPage` with a recorded engine result: rotation, cut-off, limits) + e2e (`ocr-text.pdf` at [2, 3]: first page, 60 s, chip text, CER and box checks against `fixture-spec.mjs`, cache files; `mixed-scanned.pdf` pages; `two-pages.pdf` none) | ocr-text.pdf (new), mixed-scanned.pdf, two-pages.pdf |
| AC-2 | e2e (Off → nothing, worker absent; On → starts; Off mid-run; relaunch keeps it) | scanned.pdf |
| AC-3 | unit (`checkOcrPage`; identity compare; damaged and other-format files read as `null`) + e2e (relaunch: 0 recognitions, 1 s; replaced copy; damaged page file; cache folder blocked by a file) | ocr-text.pdf copy, scanned.pdf |
| AC-4 | unit (queue: cancel on page change, idle wait with a fake clock, worker end after 30 s) + e2e (`forceOcr` on `javabook.pdf`: F-024 AC-1 observer, memory samples `@slow`, `ocrRenderActive` after a press, worker gone after 30 s; `scanned.pdf` AC-7 observer) | javabook.pdf, scanned.pdf |
| AC-5 | unit (engine options: all paths local, cache off) + e2e (request log after AC-1's run; `indexedDB.databases()`; CSP read from the page) + packaged smoke (`@package`: page 2's cache file appears) | ocr-text.pdf |
| AC-6 | unit (`checkOcrPage` refusals and the 1 MB cap) + e2e (engine failure toast once; one failing page skipped then retried after relaunch; `ocr:save` refusals through the preload; search `main.log` for S1's long words) | ocr-text.pdf, scanned.pdf |

## Open questions
(Decided at Gate 1, 2026-11-21: see `docs/releases/v0.5.md` open questions 1, 2, 3, 5 and 6. Must
be empty before `ready`.)
