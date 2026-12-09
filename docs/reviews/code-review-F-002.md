# Code review: F-002 Render pipeline

## Round 3 — 2026-11-20
Verdict: APPROVED (0 blocking, 0 non-blocking)

I reviewed `git diff cc89308..HEAD` on `feature/F-002-render-pipeline`: 803e2f6 (tester) and
1029ad3 (builder), against round 2's findings.

### Checks
| Check | Result |
|---|---|
| build | pass. Only lucide-react's `"use client"` notices, as before |
| typecheck (3 configs) | pass (exit 0) |
| lint | pass (exit 0, no warnings) |
| unit (`npm test`) | pass: 233/233 (21 files), run twice; +1, the UNC test |
| e2e (`npm run test:e2e`) | pass: 24/24, run twice; +1, the valid → invalid → same valid test |
| e2e full (`BOOK_READER_FULL=1 --grep @slow`) | pass: `F002_AC1_allBooksRender` (9.3 s) |
| check-pins | pass |
| check-ac -- F-002 | pass: 7 of 7 ACs have a test |

**Who changed what.**
- The tester's 803e2f6 touches only `e2e/page-canvas.spec.ts`, `e2e/test-mode-off.spec.ts` and
  `src/main/ipc/test-read-pdf.test.ts`.
- The builder's 1029ad3 touches only `page-canvas.tsx` and `test-read-pdf.ts`. It changes no
  test file.
- No test was weakened or skipped.

**Can the new tests fail for the right reason?** I checked each one against broken code. I used a
copy of HEAD in a temp folder outside the repo (with a junction to `node_modules`), and deleted it
afterwards. The repo is unchanged.
- `pageCanvas_validInvalidSameValidSizeRendersAgainThroughLoading`, with round 2's
  `page-canvas.tsx`: **fails** at `writesWhileRendered` (expected 0, received 2). The tester is
  right that the `states` log can't catch the bug, because the 0 × 0 step already logs `loading`.
  The count of canvas size writes while `data-state` is `rendered` is the check that does.
  - The observer stays on for 500 ms after `update()` resolves. So `writes > 0` alone doesn't prove
    that `update()` waited for the render, despite the comment. But any write after the slot
    says `rendered` counts in `writesWhileRendered`, so an early resolve would still fail.
- `testReadPdf_refusesUncPathWithoutTouchingDiskOrNetwork`, with round 2's `test-read-pdf.ts`:
  **fails** because `realpathSync.native` was called on `\\127.0.0.1\c$\x.pdf`. So the `node:fs`
  mock really intercepts the module's import. I ran only the loopback path, so the probe made no
  lookup of an outside host.
- `testMode_offInNormalRun`, with `Root`'s `window.bookReaderE2E` check removed: **fails**,
  because the harness replaces the "Book Reader" heading. Before, this part passed even with the
  gate broken.

### Round 2 findings
1. **`PageCanvas` said "rendered" while it re-rendered: fixed.**
   - How it works now (`page-canvas.tsx:63-74`): a `Request` holds `{ id, doc, key, canRender }`.
     When any of them differs from the stored one, render bumps the id with `setRequest`. That is
     React's "adjust state when props change" pattern. React re-runs the component at once,
     before commit, so only the new id ever commits. An `Outcome` counts only when its
     `requestId` equals the current id.
   - **Stale renders.** The effect captures `requestId`, and its cleanup sets `active = false` and
     cancels. A late result is dropped twice over: by `active`, and because its id is no longer
     current.
   - **Double renders.** Each dependency of the effect (`doc`, page, sizes, `canRender`) is part
     of the request. So `requestId` changes in the same commit as any of them, and the effect
     runs once per change. Probe results:
     - Same props again: 0 canvas writes and no state change.
     - Page 1 → 2: one render, `loading → rendered`.
     - A (300 × 400) → B (150 × 200) → A, with B committed before going back: two renders
       (4 size writes), none while `rendered`, and it ends at 300 px wide with ink.
     - A → B → A in the same tick: React batches them, so nothing renders. That's correct.
   - **StrictMode** (dev, `main.tsx`). The double render computes the same `request.id + 1` from
     the same uncommitted state, so it gives the same id. With the double effect, the first run
     is cancelled by its cleanup, and the second run has the same `requestId` and sets the
     outcome. `useState`'s initializer has no side effects.
   - **dpr change.** `dpr` is in `key`, so a change makes a new request. `dpr` is left out of the
     effect's dependencies on purpose: the effect doesn't read it, and `requestId` stands in for
     it. `F002_AC2_dprChangeRerenders` still passes.
   - **Doc change.** `request.doc !== doc` makes a new request, the cleanup cancels the old
     document's render, and no old outcome can match.
   - **Invalid size.** It still gives `loading` with a hidden canvas and starts no render.
     Coming back to the same size is a new request, which was the bug.
2. **`validateTestPdfPath` touched the file system before the root check: fixed.**
   - `test-read-pdf.ts:56` now checks the text first (`isInside(resolve(root), resolve(input))`),
     with no I/O. Only a path that passes goes through `realpathSync.native`, and it's checked
     again at `:60`.
   - Probe, with jiti on real junctions in a temp folder:
     - **Accepted:** a plain file; upper case; forward slashes; a lower-case drive letter; a
       junction inside the root; root and input both given through the same junction; a missing
       file (it gives `unreadable` later).
     - **Refused, with no I/O (0.0 ms):** UNC, `\\?\` and `\\.\` forms, other drive, `..`
       escape, trailing `.`.
     - **Refused after the lookup:** a junction leading outside.
     - (8.3 short names are turned off on this volume, so I couldn't recheck them.)
   - **One change in behavior: it now fails closed.** If the root and the input reach the same
     folder in different ways (one through a junction, the other by its real path), the input is
     now refused. Round 2 accepted it. In practice both come from the same repo path:
     `app.getAppPath()` is the path that `launch.ts` passes, and `e2e/helpers/fixtures.ts`
     builds its paths from the same `__dirname`. If this ever happens, it shows up as a
     visible `invalid-path`, not as a silent read. Acceptable for a test-only reader.
   - **Staying synchronous: acceptable.**
     - The round-2 problem was the synchronous lookup on a network or other-drive path. That
       path never reaches `realpathSync.native` now. What does reach it is a local path under
       `test-fixtures/`, which resolves in well under a millisecond.
     - What's left: a directory symlink inside `test-fixtures/` that points to a share. It
       would still be looked up (synchronously), and then refused. Making one needs admin rights
       or Developer Mode, and test mode on top.
     - Going async would mean changing `testReadPdf_validatesPath` to `await`. That's the
       tester's file, so the builder was right not to touch it.
3. **The test-mode-off check could pass with the Root gate broken: fixed.**
   - `e2e/test-mode-off.spec.ts:22-33` sets the hash inside a promise that waits for
     `hashchange`, then 5 frames and 500 ms, and checks that `location.hash` was applied.
   - It fails with the gate removed (above).

### AC coverage
Unchanged from round 2: every AC is implemented and tested, and check-ac counts 7 of 7.

### Findings
None.

### Fixed since the previous round
- #1 False "rendered" after invalid → same valid size: **fixed** (see above).
- #2 File system touched before the root check: **fixed.** Text check first; UNC and device
  paths refused with no I/O; synchronous call accepted.
- #3 Test-mode-off hash check: **fixed.**

## Round 2 — 2026-11-20
Verdict: CHANGES REQUESTED (1 blocking, 2 non-blocking)

I reviewed `git diff 36be26a..HEAD` on `feature/F-002-render-pipeline`: deccad4 (docs), b99cbd9
(tester), a0d0382 (builder) and 0569e56 (tester). I checked it against the learner's Gate 2
decision (round 1, below) and the updated spec.

### Checks
| Check | Result |
|---|---|
| build | pass. The only warnings are lucide-react's `"use client"` directive notices (harmless, already there in round 1) |
| typecheck (3 configs) | pass (exit 0) |
| lint | pass (exit 0, no warnings) |
| unit (`npm test`) | pass: 232/232 (21 files); +1 since round 1, the junction test |
| e2e (`npm run test:e2e`) | pass: 23/23, run twice; +5 `PageCanvas` contract tests, +1 test-mode-off |
| e2e full (`BOOK_READER_FULL=1 --grep @slow`) | pass: `F002_AC1_allBooksRender` (7.7 s) |
| check-pins | pass |
| check-ac -- F-002 | pass: 7 of 7 ACs have a test |

**Who changed what.**
- The builder's a0d0382 touches only `test-read-pdf.ts`, `page-canvas.tsx`, `harness-api.ts`,
  `render-harness.tsx` and `src/shared/e2e.ts`. It changes no test file.
- The tester's b99cbd9 and 0569e56 touch only `e2e/` and `*.test.ts`.
- No test was weakened. The two renames (#4) keep their bodies.

**Probes.** I ran these with scripts in a temp folder outside the repo, which I deleted
afterwards. The repo is unchanged.
- **`validateTestPdfPath`, loaded with jiti, on real junctions in a temp tree.** A Windows file
  symlink couldn't be made without privilege (EPERM), so only junctions were tested.
  - Accepted, resolved to the real path:
    - a plain file
    - the same file in upper case, with a lower-case drive letter, or with forward slashes
    - its 8.3 short name
    - the `\\?\` and `\\.\` forms
    - a junction that points inside the root
    - the root given through a junction
  - Accepted, then `unreadable` at `stat` (as intended):
    - a missing file or missing folders inside the root
    - a path through a file (`ok.pdf\x.pdf`)
    - a dangling junction inside the root
  - Refused:
    - a junction leading outside, in any case
    - a missing file behind that junction
    - `..` escapes
    - a sibling `root.pdf`
    - a missing other drive (`Q:`)
    - a trailing `.`
  - The case handling is right: `realpathSync.native` returns the true case and an upper-case
    drive, and `path.win32.relative` compares without case.
  - A UNC path (`\\127.0.0.1\…`) is refused, but only after a synchronous SMB lookup
    (finding 2).
- **`PageCanvas`, through the harness's new `update()`.** I showed page 1 at 300 × 400, updated
  it to 0 × 0, then updated it back to 300 × 400. The result is finding 1.

### AC coverage
Unchanged from round 1. Every AC is implemented and tested, and check-ac counts 7 of 7. Changes
this round:
- AC-4 (`F002_AC4_scriptedFieldKeepsOriginalValue`) now renders page 1 through
  `api.renderPage` with an `@napi-rs/canvas` canvas, and checks `'rendered'`, before it reads the
  field. That matches "loaded and rendered".
- AC-6 no longer counts the two harness and caller-bug tests (#4).

### Findings
1. **After a size goes invalid and comes back to the same value, `PageCanvas` says "rendered" while it re-renders** (blocking)
   - Where: `src/renderer/src/features/page-canvas/page-canvas.tsx:52` (state from `outcome`) and
     `:54-73` (the effect, with `canRender` in its dependencies)
   - Problem: the effect never resets `outcome` while the size is invalid. Take the steps valid S,
     then 0 × 0, then S again: the key is the same as before, so `state` becomes `'rendered'` at
     once. But `canRender` went from false to true, so the effect starts a new `renderPage`. That
     render sets `canvas.width` and clears the canvas, while `data-state` stays `rendered`, the
     canvas is visible and it carries `role="img"` / "Page 1".
   - Reproduced: `update()` resolved with the old pixels, before the new render had started. Then
     a `MutationObserver` saw `canvas.width` set while `data-state` was `rendered`, and the canvas
     held something other than the page (120000 non-white pixels, against 7306 for the finished
     page). The `states` log reads `loading, rendered, loading, rendered`, with no `loading` for
     the second render.
   - What it breaks:
     - The spec's UI rule: "A page that is still rendering shows a soft placeholder in the page's
       shape".
     - The component's own rule: "any change shows 'loading' until the new render ends".
     - The harness's `show` and `update`, and later F-001's hook, use `data-state` to know when a
       page is drawn. A test that reads pixels after such a sequence would read a blank canvas.
       F-003 can hit this sequence, for example a 0 × 0 layout during a hide or restore that comes
       back to the same size.
   - This is new this round: before the #3 fix, an invalid size crashed instead.
   - Suggested fix: make a stored outcome count only for the render that produced it. For example:
     - drop `outcome` once the inputs can't render (a "reset state when props change" pattern
       during render, not a `setState` in the effect), or
     - keep a render counter or token in the outcome and compare it.

     Test first: the tester adds an e2e test with `update()` for valid, then invalid, then the same
     valid size. It should show that the slot passes through `loading`, with the placeholder, for
     the second render, and that `update()` resolves only after that render has finished.
2. **`validateTestPdfPath` touches the file system before it checks that the path is inside the root** (non-blocking)
   - Where: `src/main/ipc/test-read-pdf.ts:45-48`, with `realpathSync.native` at `:24`
   - Problem: `resolveLinks(input)` runs on any absolute `.pdf` path before the `relative()` check.
     In round 1, a UNC path (`\\host\share\x.pdf`) or a path on another drive was refused as text,
     with no I/O. Now:
     - The UNC path is opened over SMB first (`\\127.0.0.1\…` took 50 ms before it was refused).
       Against a real host that is a network call and an NTLM handshake, which goes against hard
       rule 1.
     - Because the call is synchronous, an unreachable host can freeze the main process for
       seconds.

     This is test mode only and only from the app's own window, so the risk is low.
   - Suggested fix:
     - Keep round 1's text check first (resolve, then `relative` against the resolved root).
     - Resolve links only for a path that already passes it, then check again.
     - Use the async `realpath` from `node:fs/promises`, since the handler is already `async`.
     - Add a unit test showing that a UNC path is refused. (The junction test already covers the
       link check.)
3. **The test-mode-off check of the harness page can pass even if the Root gate breaks** (non-blocking)
   - Where: `e2e/test-mode-off.spec.ts:20-23`
   - Problem: the test sets `location.hash`, then asserts at once that "Book Reader" is visible and
     that "Render harness" has count 0. Both are true before `hashchange` reaches React and the
     lazy chunk loads. So if `Root` alone stopped checking `window.bookReaderE2E`, this part could
     still pass. The `typeof window.bookReaderE2E` check (the preload gate) and the main-process
     checks are sound.
   - Suggested fix: wait until the hash change has surely been applied, then assert. For example,
     wait for a `hashchange` event plus a frame, or give `Root` an observable marker.

### Fixed since the previous round
- #1 No test of a normal run: **fixed.** `testMode_offInNormalRun` launches with
  `BOOK_READER_E2E` removed from the environment (`launch.ts` `appEnv`). It checks
  `window.bookReaderE2E`, `__renderHarness`, `__bookReaderMainTest` and that no `test:read-pdf`
  handler is registered. (Finding 3 is a small gap in it.)
- #2 AC-4 after render: **fixed** (see AC coverage).
- #3 `RangeError` escaping `PageCanvas`: **fixed as decided, but with a new bug (finding 1).**
  - An invalid size gives `loading`, no render and a hidden canvas. A page outside the range
    gives the error placeholder, and the effect never calls `renderPage` with bad inputs.
  - Tests cover 0, negative and NaN sizes, pages 0 and 5, a remount, and a size that becomes
    valid while mounted (`update()`, with the DOM element marked to rule out a remount).
- #4 Test names: **fixed.** They are now `testReadPdf_rejectsOutsidePaths` and
  `renderPage_invalidInputThrows`.
- #5 Links not resolved: **fixed.** Both the root and the target go through `realpathSync.native`;
  the probes above show it working. The junction unit test fails without the fix and passes with
  it. Finding 2 is about the order of the checks.
- #6 Test mode in a packaged app: **done as decided.** It is in `docs/backlog.md` (Technical,
  2026-11-21) for F-018.
- #7 Plan and spec lag: **fixed.**
  - The plan's §6 has the deviation note (1.70.0, and the R10 behaviors moved to the spec).
  - The spec's "Data and interfaces" lists the four R10 behaviors, and the `PageCanvas` contract
    has the guards and the canvas name.
- #8 Canvas name: **fixed.** It has `role="img"` and `aria-label="Page N"`, only once rendered.
  `pageCanvas_renderedCanvasHasAccessibleName` checks it, including `getByRole('img', { name })`.

## Round 1 — 2026-11-20
Verdict: APPROVED (0 blocking, 8 non-blocking)

Reviewed `git diff main...HEAD` (9d4e010..5971ed4) on `feature/F-002-render-pipeline`. I judged it
against the spec (`status: in-review`), the plan, `CLAUDE.md`, process.md §5 and the ui-design
skill and tokens.

### Checks
| Check | Result |
|---|---|
| typecheck (3 configs) | pass (exit 0) |
| lint | pass (exit 0, no warnings) |
| unit (`npm test`) | pass: 231/231 (21 files), run twice, no flakes |
| e2e (`npm run test:e2e`) | pass: 17/17 (15 F-002 + C-001 smoke + F-000 AC-7), run twice, no flakes. `@slow` filtered by config as planned |
| e2e full run (`BOOK_READER_FULL=1 --grep @slow`) | pass: `F002_AC1_allBooksRender`, all 17 books (8.8 s) |
| check-pins | pass |
| verify-fixtures | pass: 131 checks, 0 failed |
| check-ac -- F-002 | pass: 7 of 7 ACs have a test |

I also ran these probes myself, with scripts outside the repo and the repo itself untouched:
- **Test-only gates.** I launched the built app three ways:
  - Normal run: `window.bookReaderE2E` and `window.__renderHarness` are undefined.
    `#render-harness` shows the normal app (h1 "Book Reader"). `globalThis.__bookReaderMainTest`
    is undefined. No `test:read-pdf` handler is registered (checked by trying to register a second
    one).
  - Normal run plus a `--book-reader-e2e` command-line flag: same result. The flag doesn't reach
    the renderer.
  - `BOOK_READER_E2E=1`: all of them are present.
- **Dev server.** I ran Vite with `pdfjsAssets()`:
  - Served with 200: `/pdfjs/cmaps/UniGB-UTF16-H.bcmap`, `/pdfjs/standard_fonts/LiberationSans-Regular.ttf`
    and `/pdfjs/wasm/openjpeg_nowasm_fallback.js`.
  - Refused with 404: `/pdfjs/wasm/quickjs-eval.js`, `openjpeg.wasm`, `LICENSE_QUICKJS`,
    raw unnormalized `/pdfjs/cmaps/../../package.json`, `/pdfjs/wasm/../wasm/quickjs-eval.js`,
    `?x=1` and `//` variants, and `..%2F`.
- **Worker console.** A `console.warn` from a blob worker reaches Playwright's page `console`
  event. So AC-3's "no cMap / font message" check also covers the PDF.js worker.
- **Build output.** `out/renderer/pdfjs/wasm/` has only the two `*_nowasm_fallback.js` files and
  four OpenJPEG/JBIG2 licenses. There is no `quickjs` or `.wasm` file anywhere in `out/`. All 169
  cMaps and the standard fonts are there, with their `LICENSE` files. The worker keeps its Apache
  header. `index-*.js` has no scripting manager or sandbox.
- **lucide-react on the npm registry.** 1.69.0 was published 2026-11-05T06:12Z, 1.70.0 on
  2026-11-06T06:15Z and 1.77.0 on 2026-11-20T06:17Z. It has no install scripts and no
  dependencies, the license is ISC, and `TriangleAlert` exists.

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `getPageSizes` + `fitToHeight` + `PageCanvas`; `pageCount`, `fingerprint`, `getPageLabels` in `pdf-api.ts` | e2e `F002_AC1_quickBookRendersSharp`, `_pageLabels`, `_allBooksRender @slow` (ran it: all 17 books pass); unit `_fitToHeight`, `_documentExposesCountFingerprintLabels` | Checks ≥ 5 distinct colors and pixel w/h within 1% of the page ratio for page 1 and `floor(n/2)` (or the first later page with 5 colors), CSS height 1000, the loading placeholder seen before `rendered`, page counts from FIXTURES.md, and the labels `xii`/`1`. Matches the AC |
| AC-2 | yes: `canvasPixelSize` (round, ≥ 1, side/area cap); CSS size set to the exact `cssWidth`/`cssHeight`; `useDevicePixelRatio` re-renders | unit: 8 `render-size` tests, `_renderSetsPixelAndCssSize`, `_renderCapsHugeCanvas`; e2e `_hiDpiCanvasSize` (900×1200 px, 600×800 CSS from `getBoundingClientRect`), `_dprChangeRerenders` (1 → 2: 1200×1600, `renders === 2`) | Exact, not approximate, assertions |
| AC-3 | yes: bundled assets, `useSystemFonts: false`, local URLs, request log | e2e `_standardFontsAndCMapsOffline`, `_networkBlockReportsAttempts` (positive control); unit `_assetUrlsAreLocal`, `_requestLogCountsBlocked` | `inkShare ≥ 0.01` on every page of both files. `blocked` is `[]` for the whole app run. `allowed` contains `/pdfjs/standard_fonts/` and `UniGB-UTF16-H.bcmap`, which proves the local files were used. The console check covers main, page and worker messages (worker probe above) and also catches "fake worker" and CSP messages. Stronger than the AC |
| AC-4 | yes: `SAFE_PDFJS_OPTIONS` passed on every `getDocument` call; no sandbox/quickjs shipped | unit `_getDocumentCalledWithSafeOptions` (params given to the engine), `_documentOptionsAreSafe`, `_scriptedFieldKeepsOriginalValue` (the fixture really carries `app.alert`); e2e `_scriptedPdfRunsNoScript` (no dialog, 1 window, no "SCRIPT RAN") | The field value is checked after load only, not after a render (finding 2) |
| AC-5 | yes: `pageSizeFromView` swaps for 90/270; the transform fills the canvas | unit `_rotationSwapsSize`, `_viewOffsetAndUserUnit`, `_pageSizesRotatedAndCached`, `_rotatedPageSizesSwapped` (real PDF.js); e2e `_rotatedPagesMatchReference`, `_pageSizesFast` | Compares the `PageCanvas` canvases with `rotated-ref/page-N.png`: same width and height asserted, then ≤ 1% of pixels differ, using the verifier's tolerance of 32 on any RGBA channel. javabook: 1313 sizes, timed in the page around `getPageSizes` only, `< 2000` ms; spot sizes match FIXTURES.md |
| AC-6 | yes: `toPdfLoadError`, `PageRenderError`, error placeholder | unit: 3 load-mapping tests, 4 real-PDF.js load tests, `_forcedDrawFailureRejects`, `_getPageFailureRejects`, `_canvasUsableAfterFailure`, `_getPageFailureAfterCancelIsNotReported`; e2e `_loadFailuresReported`, `_brokenPageShowsPlaceholder` | Page 7 shows "Page 7 couldn't be displayed" with `page-error` visible, the other 9 pages render with ink, and a raw render rejects with `PageRenderError` page 7. The forced draw failure covers the edge case of a page PDF.js recovers |
| AC-7 | yes: per-canvas `WeakMap`, per-document set, `destroy()` cancels before `task.destroy()` | unit: 6 cancel tests (incl. order of cancels vs `destroy`, idempotent cancel, late rejection after cancel); e2e `_newRenderCancelsOld` (pair + burst of 10), `_destroyCancelsRenders` (3 big pages) | No `error` message, and none mentioning "same canvas" or "Rendering cancelled" |

### The builder's deviations
- **lucide-react 1.70.0 instead of 1.69.0: accepted.** It was pinned in 5971ed4
  (2026-11-20T15:40Z), when 1.70.0 was 14 days 9 hours old. So it meets the plan's own rule
  ("the newest that is at least 2 weeks old"). The planner read the cache before 06:15Z that day,
  when 1.70.0 was still under 14 days old. The `CLAUDE.md` row records the dates. Only the plan
  text is stale (finding 7).
- **Only the OpenJPEG/JBIG2 licenses bundled: accepted, and it's the better reading of the plan.**
  The plan asked for both "`LICENSE_*`" and "no `quickjs` file in `out/`". Those conflict, because
  `LICENSE_QUICKJS` has `quickjs` in its name. The licenses that stay out cover code that isn't
  shipped. The cMaps and standard fonts keep their own `LICENSE` files.
- **Two casts in `pdfjs.ts` (`adaptPage`): accepted.** `canvas as HTMLCanvasElement` is safe
  because the public `renderPage` in `index.ts` accepts only `HTMLCanvasElement`. Only unit tests
  pass plain objects, and they use the fake or Node engines, never `pdfjs.ts`.
  `viewport as PageViewport` is the object the same page's `getViewport` just returned. No
  `any`. The comment explains both casts.
- **`PageCanvas` derives "loading" from its inputs: accepted.** It keeps an `Outcome` keyed by
  `doc` and `pageNumber:cssWidth:cssHeight:dpr`. Any change in those inputs shows the placeholder
  until the new render ends, with no extra `setState` in the effect. StrictMode's double effect
  and fast changes are safe: the cleanup cancels, and a stale `then` is dropped through `current`.
  A render cancelled from outside, by `doc.destroy()`, leaves the slot showing "loading". That's
  correct, because the owner unmounts it.
- **`show()` waits on slot states: accepted.** It polls every 16 ms until every slot of the
  current `generation` has a non-`loading` `data-state`. Then it reads pixels once. The
  `MutationObserver` still records `states`, `placeholderSeenWhileLoading` and `renders`, as the
  plan asked.

### History check: the second session and the tester's CSP fix
- **Every changed file is in plan §2.** There are no untracked files: `git status` shows only
  ignored `node_modules/`, `out/`, `test-fixtures/books/` and `test-results/`.
- **The second session's files match the plan.**
  - `src/shared/pdfjs-options.mjs` and `.d.mts` match plan §3 exactly.
  - `scripts/lib/pdfjs-node.mjs` builds `APP_OPTIONS` from the shared options and adds
    `wasmUrl`, as planned. `verify-fixtures` passes, and no fixture was regenerated.
  - `render-size.ts` uses the plan's formulas: `k`, `floor(… + 1e-6)`, rotation normalizing.
  - `tsconfig*.json` match plan §2.
  - Lint passes, so there's no duplicate import.
  - The diff has no `TODO`, `ts-ignore`, `eslint-disable` or `any`.
- **Dependencies didn't change beyond the plan.** `package.json` changes only `lucide-react` and
  the 3-config `typecheck`. `package-lock.json` adds only the `lucide-react` entry, and
  `overrides` is unchanged.
- **Tests were not weakened.** After the tester's commit (6d869a9), the only test change is
  5461147.
- **The CSP is unchanged.** `src/renderer/index.html` isn't in the diff. 5461147 only switches
  `waitForFunction` from a string predicate (which needs eval, blocked by the CSP) to a function
  predicate.

### Security baseline
- **Three gates, all tied to `testMode` (`BOOK_READER_E2E === '1'`).**
  - `additionalArguments` (`window.ts:30`) and the preload check (`preload/index.ts:35`).
  - `registerTestReadPdf` and `__bookReaderMainTest`, registered only when `testMode` is set
    (`main/index.ts:64-69`).
  - `Root` mounts the harness only when `window.bookReaderE2E` exists (`root.tsx:21`).
  - Confirmed at runtime (probe above). The harness chunk ships in the build, which plan R4
    accepted, but it can't be reached.
- **The test file reader accepts only valid fixture paths** (`test-read-pdf.ts:18-25`). The path
  must be:
  - a string of at most 1024 characters
  - absolute
  - a `.pdf`
  - strictly inside `test-fixtures/` after `resolve`
  - sent by this window's `webContents`

  A file over 256 MB, or one that can't be read, gives `unreadable`. Unit tests cover `..`, other
  drives, relative paths, `.txt`, non-strings, length and a sibling-prefix folder. The e2e test
  covers outside paths. Symlinks and junctions are not resolved (finding 5).
- **Request blocking is unchanged.** It only adds recording, and the policy and `callback` are
  the same.
- **The PDF.js options are passed as planned.** pdfjs-dist 6.5.438 still reads
  `disableWorkerRendering`, `useWorkerFetch`, `useWasm`, `wasmUrl` and `useSystemFonts` in
  `getDocument`. `enableScripting` appears in `pdf.mjs` only as an annotation-layer parameter, and
  `isEvalSupported` appears nowhere, which confirms plan R2. Only `pdf/` imports `pdfjs-dist`.

### UI (ui-design checklist)
- [x] **Only tokens.** The components use `bg-surface-raised`, `bg-surface`, `text-danger`,
  `text-text`, `rounded-sm` (8 px), `p-4`, `gap-2`, `size-8` and `shadow-page`. There are no raw
  colors, and the Tailwind default palette is dropped.
- [x] **Light, Sepia and Dark checked.** I looked at the screenshots in `test-results/f002-ui/`.
  The icon's computed color equals `--danger` in each theme, and the text is readable.
  Danger-on-surface contrast is about 4.8:1 (light), 5.5:1 (sepia) and 6.5:1 (dark), all above
  3:1 for icons.
- [x] **Loading and error states exist.** Loading is a soft `animate-pulse` placeholder in the
  page's shape. Error is the `--danger` `TriangleAlert` plus "Page N couldn't be displayed",
  1-based, as the spec says.
- [x] **Aria labels.** Loading has `role="status"` and `aria-label="Loading page N"`. Error has
  `role="alert"`, and the icon is `aria-hidden`. The canvas has no name (finding 8).
- [x] **Reduced motion.** The global rule turns off `animate-pulse`.
- [n/a] Keyboard, icon buttons, `components/ui/`: F-002 adds no controls.

### Findings
1. **No automated test proves the test-only surface is absent in a normal run** (non-blocking)
   - Where: `e2e/helpers/launch.ts:34` (every launch sets `BOOK_READER_E2E=1`); no spec launches
     without it
   - Problem: the three gates work: I checked them by hand above. But nothing keeps them working.
     A later change that sets `additionalArguments` always, or registers `test:read-pdf` outside
     `testMode`, would pass every test. It would also put a file reader and `__bookReaderMainTest`
     into the shipped app.
   - Suggested fix: add one e2e test that launches without `BOOK_READER_E2E` and asserts these:
     - `window.bookReaderE2E` is undefined
     - `#render-harness` still shows the app
     - `globalThis.__bookReaderMainTest` is undefined
     - no `test:read-pdf` handler is registered (registering one doesn't throw)

     F-001 can reuse the same test for `__bookReaderTest`.
2. **AC-4's "form field keeps its original value" is checked after load, not after render** (non-blocking)
   - Where: `src/renderer/src/pdf/pdf-api.pdfjs.test.ts:32-44`
   - Problem: the AC says "when it is loaded and rendered". The test only loads `scripted.pdf` and
     reads `getFieldObjects()`. The e2e test renders it but doesn't read the field. In PDF.js 6 the
     core API never runs JS, so the risk is low. Still, the test proves a slightly weaker
     statement than the AC.
   - Suggested fix: in the Node test, render page 1 through `api.renderPage` (with an
     `@napi-rs/canvas` canvas) before reading `getFieldObjects()`.
3. **`PageCanvas` lets `renderPage`'s `RangeError` escape into React** (non-blocking)
   - Where: `src/renderer/src/features/page-canvas/page-canvas.tsx:42`
   - Problem: `renderPage` throws synchronously for a size ≤ 0 or NaN, or a page outside
     `1…pageCount`, as plan R10 chose. In `PageCanvas` that throw happens inside `useEffect`.
     There's no error boundary, so the whole app unmounts to a blank window. F-003 will compute
     sizes from layout, and a 0 × 0 first measurement is a common case.
   - Suggested fix: either catch it in the effect and show the error placeholder (or render
     nothing until the size is valid), or state the precondition in the spec's `PageCanvas`
     contract so F-003's plan guards it. Add a test for whichever is chosen.
4. **Some test names carry an AC id for something the AC doesn't cover** (non-blocking)
   - Where:
     - `e2e/render-errors.spec.ts:65` `F002_AC6_testReadPdfRejectsOutsidePaths`: a check of the
       test harness's own security
     - `src/renderer/src/pdf/pdf-api.test.ts:150` `F002_AC6_renderPageOutOfRangeThrows`: a
       caller-bug guard, not a "file that can't be used"
   - Problem: check-ac counts them as AC-6 coverage, and readers take them for AC proof.
   - Suggested fix: rename them without the AC id, for example
     `testReadPdf_rejectsOutsidePaths` and `renderPage_invalidInputThrows`, like
     `testReadPdf_validatesPath`.
5. **The test file reader checks the path as text and doesn't resolve links** (non-blocking)
   - Where: `src/main/ipc/test-read-pdf.ts:18-25`, then `stat`/`readFile` at `:34-36`
   - Problem: a symlink or junction inside `test-fixtures/` (for example in the learner-filled
     `books/`) passes the `relative()` check, and `stat`/`readFile` then follow it outside the
     folder. This only matters in test mode, so the risk is low.
   - Suggested fix: compare `realpath` of both the target and the root before the `relative()`
     check, and add a unit test with a junction.
6. **Test mode is not limited to an unpackaged app** (non-blocking, backlog for F-018)
   - Where: `src/main/test-mode.ts:9` (from F-000), which F-002 relies on at `main/index.ts:64`
     and `window.ts:30`
   - Problem: `BOOK_READER_E2E=1` in the environment of an installed copy turns on the harness,
     the request log's allowed list and `test:read-pdf`. The reader's root would be inside
     `app.asar`, so today it reads nothing. F-002 widens what this one environment variable
     unlocks, and F-001's hook will widen it again.
   - Suggested fix: add a backlog item for packaging (F-018) to decide whether test mode needs
     `!app.isPackaged`, or a build-time flag.
7. **The plan and spec lag behind what was built** (non-blocking)
   - Where: `docs/plans/F-002-plan.md` §6 (still "1.69.0"); `docs/features/F-002-render-pipeline.md`
     "Data and interfaces"
   - Problem: the plan names a different version than the one pinned. The spec doesn't mention
     the R10 behaviors that F-001 and F-003 will depend on:
     - `renderPage` throws `RangeError` synchronously
     - `loadDocument` detaches the bytes
     - `renderPage` on a destroyed document resolves `'cancelled'`
     - `fingerprint` is `''` when PDF.js has none

     DoD asks for "the spec is updated to match what was built".
   - Suggested fix: add a one-line deviation note to the plan. The learner decides whether to add
     the four behaviors to the spec.
8. **The rendered page canvas has no accessible name** (non-blocking)
   - Where: `src/renderer/src/features/page-canvas/page-canvas.tsx:67`
   - Problem: once a page renders, the placeholder's `aria-label` goes away, and a screen reader
     finds an unnamed canvas. The ui-design checklist doesn't require more, and F-008's text
     layer will add real text.
   - Suggested fix: give the canvas `role="img"` and `aria-label="Page N"` now, or note it for
     F-008.

### Fixed since the previous round
- (first round)

### Learner's decision (Gate 2, 2026-11-21)
Option (a): a short polish round before `done`.
- #1, #2, #4: the tester adds or changes the tests
- #3: `PageCanvas` never lets `renderPage`'s `RangeError` escape. A size that isn't a positive
  finite number starts no render and shows the loading placeholder; a page outside
  `1…pageCount` shows the error placeholder. Added to the spec's `PageCanvas` contract
- #5, #8: the builder fixes them, after the tester's failing tests
- #6: backlog for F-018
- #7: the main session adds the deviation note to the plan and the four R10 behaviors to the spec
