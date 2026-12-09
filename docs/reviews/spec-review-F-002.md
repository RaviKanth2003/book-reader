# Spec review: F-002 Render pipeline

## Round 2 — 2026-11-20
Verdict: READY FOR APPROVAL (0 blockers, 4 should, 2 nice)
Decision (2026-11-20, learner): all round 1 and round 2 findings accepted and applied; status set to `ready`.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need from the product spec | pass | "every page drawn sharply and correctly, text or scanned, without the app going online": F-002 in §5, principles 4 and 6 |
| Every AC uses Given / When / Then and is observable | pass | AC-1 to AC-7: color counts, canvas size, pixel difference against reference images, rejection types, `done` results |
| No vague words in ACs | pass | tolerances (1%, at least 5 colors, 900 x 1200), exact message "Page 7 couldn't be displayed" |
| Error, empty and loading states covered where they apply | pass | AC-6 load and page errors, placeholder text; loading placeholder is in UI only (nice, finding 6) |
| Relevant edge cases listed | pass | mixed sizes, image-only pages, blank middle page, PDF.js recovering a damaged page |
| Both reading directions considered | n/a | renders one page |
| Anything saved goes through F-000 | n/a | "Nothing is saved by this feature" |
| Keys, mouse, wheel checked against the input map | n/a | no input |
| Page numbers stored as PDF page indexes | pass | "Page numbers are 1-based, as in PDF.js (`pageNumber`, never 'index')" |
| Out of scope is listed | pass | opening files, F-024 items, text layer, themes |
| Test plan maps every AC to a test type and a fixture | pass | all 7 rows; `non-embedded-fonts.pdf`, `cjk.pdf`, `scripted.pdf`, `rotated.pdf` (+ `rotated-ref/`), `broken-page.pdf` are in "Still missing" and count as existing |
| Dependencies are `ready` or `done` | pass | `depends_on: []`; the loop with F-001 is gone |
| Open questions is empty | pass | "(none)" |

### Findings
1. **No page host for the e2e tests and the placeholders** (should)
   - Where: Scope ("a per-page error placeholder"); UI; Test plan (AC-1 to AC-7 "e2e")
   - Problem: F-002 is built before F-001 and F-003, so there is no shell, no open flow and no page component. The interface lists only functions, yet the placeholder is a UI element and the e2e tests have to draw pages somewhere. The builder invents the component, and the tester invents the harness.
   - Suggested change: Add "A React component `PageCanvas({ doc, pageNumber, cssWidth, cssHeight })` owns the canvas and shows the loading and error placeholders; F-003 reuses it. e2e tests for this feature load a book through a test-only harness page, because the open flow arrives with F-001."
2. **AC-5 does not say at what size the canvases are compared** (should)
   - Where: AC-5 "each canvas matches its reference image ... (at most 1% of pixels differ)"; FIXTURES.md `rotated-ref/`
   - Problem: A pixel comparison needs both images at the same size. The reference images have one fixed size, but the render size and dpr in the test are not stated.
   - Suggested change: "...rendered at `cssWidth` 300 (height from the page's ratio) with dpr 1, then each canvas matches `rotated-ref/page-N.png` of the same size". The fixture generator writes the images at that size.
3. **`pageCount` and `getPageLabels()` have no test** (should)
   - Where: Data and interfaces (`PdfDocument`); Test plan
   - Problem: F-001 shows `pageCount` and F-004 AC-6 relies on the labels, but F-002 owns them and no row checks them. A wrong label array (off by one, `null` for a book that has labels) would show up first in F-004.
   - Suggested change: Extend the AC-1 test: "`pageCount` equals the count in FIXTURES.md; `getPageLabels()` returns `null` for `DeepWork.pdf` and, for `Effective Java (2017, Addison-Wesley).pdf`, page 13 = 'xii' and page 22 = '1'".
4. **Edge case points at a table that does not exist** (should)
   - Where: Edge cases "the test plan's table names the pages per book"
   - Problem: The test plan has no such table, and "the next page with content" has no rule, so a blank-page failure in the full-library run is left to the tester.
   - Suggested change: Define the rule ("the first page at or after the middle whose page has text per `getTextContent()`, or an image") or delete the sentence and list replacement pages for blank middle pages once the full run has been done.
5. **The `getPageSizes` 2 s limit sits under the wrong AC** (nice)
   - Where: Test plan AC-7 "`getPageSizes` timing on javabook.pdf"
   - Problem: AC-7 is about cancelling renders; the timing requirement has no AC of its own, so the `check-ac` name is arbitrary.
   - Suggested change: Move it to the AC-5 row (which already tests `getPageSizes`) or name it `F002_AC5_pageSizesFast`.
6. **Loading placeholder and `scripted.pdf` field read are untested** (nice)
   - Where: UI "A page that is still rendering shows a soft placeholder"; AC-4 "its form field keeps its original value"
   - Problem: No row checks the loading placeholder. For AC-4 it isn't said how the test reads the field (no annotation layer exists yet).
   - Suggested change: Add "placeholder visible before `done` resolves" to the AC-1 e2e, and say "the field value is read with PDF.js's `getFieldObjects()` / annotation storage inside `pdf/` tests".

### Fixed since the previous round
- 1 (`renderPage` size meaning): fixed (exact size, canvas formula, AC-1 rewritten)
- 2 (`RenderHandle`): fixed (`done`, `PageRenderError`, cancelled never rejects, auto-cancel on the same canvas)
- 3 (`PdfDocument`, destroy): fixed (`pageCount`, `fingerprint`, `getPageLabels`, `getPageSizes`, `destroy`; AC-7 destroy). Labels and count still untested, see finding 3
- 4 (AC-1 flaky, no tolerance): fixed (5 distinct colors, 1%, quick vs full run). Blank-page wording still open, see finding 4
- 5 (AC-3, AC-4 observations): fixed (1% pixels, console strings, `scripted.pdf` probe field)
- 6 (AC-5, AC-6 exact checks): fixed (swapped sizes for pages 2 and 4, reference images, 1-based page 7, forced draw failure)
- 7 (cap and dpr): fixed (16384 and 268,435,456 limits, unit rows, dpr change e2e)
- 8 (`pageIndex`): fixed (`pageNumber`, 1-based)
- 9 (dependency direction): fixed (`depends_on: []`)
- 10 (safe options): fixed (listed)

## Round 1 — 2026-11-20
Verdict: NEEDS CHANGES (3 blockers, 6 should, 1 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need from the product spec | pass | "every page drawn sharply and correctly, text or scanned, without the app going online" matches F-002 in §5 and principles 4 and 6 |
| Every AC uses Given / When / Then and is observable | pass with gaps | all 7 have the three parts; AC-3 "their text is drawn" and AC-4 "its script does not run" have no concrete observation (findings 5, 6) |
| No vague words in ACs | fail | AC-1 "correct aspect ratio" has no tolerance; AC-5 "upright"; AC-3 "their text is drawn" (findings 4, 5, 6, 7) |
| Error, empty and loading states covered where they apply | pass with gaps | error: AC-6 placeholder; loading: UI "soft placeholder" with no AC; document-level errors belong to F-001 |
| Relevant edge cases listed | pass | different sizes, image-only pages, very large pages, DPR change. Two have no number or no test (finding 3) |
| Both reading directions considered | n/a | renders one page; direction is F-003 |
| Anything saved goes through F-000 | n/a | "Nothing is saved by this feature" |
| Keys, mouse, wheel checked against the input map | n/a | no input |
| Page numbers stored as PDF page indexes | pass with gap | `renderPage(doc, pageIndex, ...)` uses the word "index" without saying 1-based (finding 8) |
| Out of scope is listed | pass | F-024, text-vs-scanned, text layer, themes |
| Test plan maps every AC to a test type and a fixture | pass | all mapped; `non-embedded-fonts.pdf`, `cjk.pdf`, `scripted.pdf`, `rotated.pdf`, `broken-page.pdf` are in "Still missing" and count as existing |
| Dependencies are `ready` or `done` | pending | F-001 is `draft`; clears when the learner sets it `ready`. Not counted. See finding 9 |
| Open questions is empty | pass | "(none)" |

### Findings
1. **`renderPage` size meaning is ambiguous: a box to fit, or the exact size?** (blocker)
   - Where: Data and interfaces `renderPage(doc, pageIndex, canvas, { cssWidth, cssHeight })`; AC-1 "rendered into a 1000 px tall box ... correct aspect ratio"; AC-2 "a box of 600 × 800 CSS pixels ... canvas has 900 × 1200 real pixels"
   - Problem: If the options are an exact size, AC-1 has no width and "correct aspect ratio" depends on the caller; if they are a box to fit inside, AC-2's 900 × 1200 only holds for a page with a 3:4 ratio, and `java precisely.pdf` is not known to be 3:4. Either reading changes what the builder writes and what F-003 passes in.
   - Suggested change: State "`cssWidth` × `cssHeight` is the exact displayed size; the caller (F-003) computes it from `pageSize` and keeps the aspect ratio; the canvas is `round(cssWidth × dpr)` × `round(cssHeight × dpr)` pixels". AC-1: "...rendered at the size that fits the page's aspect ratio into a box 1000 px tall (width = 1000 × pageWidth / pageHeight, rounded), then each canvas shows the page and its width / height equals the page's width / height within 1%." AC-2 then uses `java precisely.pdf`'s own size, or a page size of exactly 3:4 in the unit test.

2. **`RenderHandle` can't report completion, failure or cancellation** (blocker)
   - Where: Data and interfaces "`RenderHandle` with `cancel()`"; AC-6 (placeholder on failure); AC-7 (old render cancelled, new completes)
   - Problem: The caller needs to know when a render finished (to remove the placeholder), that it failed (AC-6), or that it was cancelled (and must not be shown as an error, AC-7). A handle with only `cancel()` offers none of that, so the builder invents it. It is also unsaid whether `renderPage` cancels an earlier render on the same canvas itself or the caller must (`CLAUDE.md`: "Cancel a render task before starting another on the same canvas").
   - Suggested change: `RenderHandle = { cancel(): void, done: Promise<'rendered' | 'cancelled'> }`; `done` rejects with `PageRenderError` (with the 1-based page number) when drawing fails; a cancelled render never rejects and is never logged as an error. Say `renderPage` cancels any unfinished render on the same canvas before it starts, so callers can't trigger "canvas is already in use". AC-7 test: start A, start B on the same canvas, then A.done resolves 'cancelled', B.done resolves 'rendered', no error is logged.

3. **`PdfDocument` shape and closing are missing; other specs need them** (blocker)
   - Where: Data and interfaces `loadDocument(bytes) → PdfDocument`, `pageSize(doc, pageIndex)`; F-001 (page count, close on new book), F-003 (`computeSpreads(pageSizes ...)`), F-004 (`getPageLabels()`); `CLAUDE.md` "Destroy a document when its book is closed"
   - Problem: Only `pdf/` may import `pdfjs-dist`, yet no function exposes the page count, the page labels (F-004 AC-6), the fingerprint (needed later by F-007), or all page sizes at once (F-003 needs a size for every page of a 1313-page book up front). There is also no `destroy`, but F-001 AC-7 closes the previous book. Each spec assumes another one supplies these.
   - Suggested change: `PdfDocument = { pageCount: number, fingerprint: string, getPageLabels(): Promise<string[] | null>, getAllPageSizes(): Promise<Size[]> /* 1-based order, after rotation */, destroy(): Promise<void> }`. Add one AC or test row: "Given a book is replaced, then the old document's `destroy` is called and no render of it continues". Say how fast `getAllPageSizes` must be on `javabook.pdf` (it affects success criterion 2), or that it loads sizes lazily and F-003 gets a size function instead.

4. **AC-1 can be flaky and has no tolerance** (should)
   - Where: AC-1 "first page and a middle page ... not blank: the pixels vary ... correct aspect ratio"; Test plan "every book in `test-fixtures/books/`"
   - Problem: A first page or a middle page can be legitimately blank (an intentional blank page in a book), so "pixels vary" would fail for the wrong reason. "Correct aspect ratio" has no tolerance. 17 books including the 61 MB alla-prima PDF make a slow e2e.
   - Suggested change: "...the page 1 and the page `floor(pageCount / 2)`, then each canvas has at least 5 distinct color values among its pixels, ..." and pick a different middle page (+1) if a book's middle page has no content, or state which page numbers to use in a table in the test plan. Mark the full-library run as a slow test that runs on demand and run the quick one on `Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf` by default.

5. **AC-3 and AC-4 don't say what the test observes** (should)
   - Where: AC-3 "their text is drawn ... PDF.js logs no warning about missing cMap or standard font data"; AC-4 "its script does not run"; FIXTURES.md `scripted.pdf` "contains PDF JavaScript (an open action)"
   - Problem: "Text is drawn" has no check; capturing a PDF.js warning needs a defined log level or console hook. For the script, nothing says what the script does, so there is nothing to look for: a script that does nothing visible can't show it "did not run".
   - Suggested change: AC-3: "...then each canvas has dark pixels inside the page's text area (at least 1% of the pixels differ from the page background), the network block reports 0 attempted requests, and the console has no message containing 'cMap' or 'standardFont' or 'Unable to load font data'." Ask the fixture generator for a `scripted.pdf` whose open action calls `app.alert("SCRIPT RAN")` and sets a form field; AC-4: "...then no dialog opens, the field keeps its original value, and `getDocument` was called with `enableScripting: false` and `isEvalSupported: false`". Add a note in FIXTURES.md describing the script.

6. **AC-5 and AC-6: "upright" and "damaged" need exact fixtures and checks** (should)
   - Where: AC-5 "each page appears upright as its `/Rotate` value specifies (90 and 180 degrees)"; AC-6 "the damaged page"; Edge cases
   - Problem: "Upright" is judged by eye. The interface says `pageSize` is after rotation, but no AC checks the swapped size for a 90-degree page. For AC-6: PDF.js often renders partly damaged pages without throwing, so `broken-page.pdf` may not hit the placeholder. "Page N" doesn't say N is the 1-based PDF page number rather than a printed label (D16).
   - Suggested change: AC-5: "Given `rotated.pdf` whose page 2 has `/Rotate 90` and page 3 has `/Rotate 180`, then `pageSize` for page 2 returns the swapped width and height, and the canvases match the reference images in `test-fixtures/generated/rotated-ref/` within a small pixel difference." Ask the generator to put an arrow and the word TOP on each page, and add 0 and 270 pages. AC-6: "...shows 'Page 7 couldn't be displayed' (7 = the 1-based PDF page number)". Define `broken-page.pdf` as a PDF whose page content makes `page.render` reject, and add a unit test that makes the render function throw so the placeholder path is covered even if PDF.js recovers.

7. **Canvas cap and DPR change have no number and no test** (should)
   - Where: Edge cases "canvas size is capped below Chromium's canvas limit"; "The device pixel ratio changes while the app runs ... pages re-render"; AC-2; Test plan
   - Problem: "Below Chromium's canvas limit" gives the builder no value. Neither edge case has a test, and the size math is already a pure function. The rounding rule for fractional ratios (1.25, 1.75) is not stated either.
   - Suggested change: In Data and interfaces: "canvas width and height are each at most 16384 px and the area at most 268,435,456 px; beyond that the page is rendered at the largest size that keeps the aspect ratio and is scaled up by CSS" (the learner can change the numbers). Add unit tests under AC-2 for ratio 1.25, 1.5, 2, and for a size that hits the cap, and an e2e that changes the device scale factor from 1 to 2 and checks that the canvas size follows.

8. **`pageIndex` is not stated as 1-based** (should)
   - Where: `renderPage(doc, pageIndex, ...)`, `pageSize(doc, pageIndex)`
   - Problem: `CLAUDE.md` says page numbers are 1-based everywhere, D16 calls the stored value a "PDF page index", but "index" sounds 0-based to a builder and PDF.js `getPage` takes 1-based numbers. An off-by-one here shifts every page in the book.
   - Suggested change: Rename the parameter to `pageNumber` and write "1-based, as in PDF.js", in all three signatures.

9. **Dependency direction conflicts with F-001** (should)
   - Where: `depends_on: [F-001]`
   - Problem: F-001 needs `loadDocument` from this spec (see F-001 review, finding 1), so the dependency runs both ways.
   - Suggested change: Once the learner decides how to break the loop, update `depends_on` here to match.

10. **Safe options list is implicit** (nice)
    - Where: "wraps `pdfjsLib.getDocument` with the fixed safe options"
    - Problem: The options are named in `CLAUDE.md` (PDF.js rules) but not here, so a reader of the spec alone can't see them.
    - Suggested change: List them: `enableScripting: false`, `isEvalSupported: false`, local `cMapUrl` (packed), `standardFontDataUrl`, and the worker path.

### Fixed since the previous round
- First round; nothing to compare.
