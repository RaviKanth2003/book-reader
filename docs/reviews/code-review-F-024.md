# Code review: F-024 Smooth paging and memory

## Round 2 — 2026-11-21
Verdict: APPROVED (0 blocking, 3 non-blocking for the backlog)

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass / pass / pass |
| unit (`npm test`) | pass, 53 files, 461 tests |
| e2e (smooth-paging, book-spread, navigation, open-book, reopen, page-canvas) | pass, 56/56, first run, no timing failures |
| Builder commit 54b06a1 touches no test file | yes: only `book-view.tsx` and `pdf-api.ts` |
| New test against the old code (temp copy, `book-view.tsx` from 9dd80af) | `F024_AC2_returnJumpShownFirst` fails: "page 2 started 41.8 ms before the shown spread was rendered" |

### Fixed since the previous round
- 1 Neighbours skip the gate on a return jump: **fixed**. When a page leaves the window, the releaser callback (`book-view.tsx`) now drops its report, so the old report can't open the gate. `F024_AC2_returnJumpShownFirst` checks End → Home and page 100 → End → page 100, and the new 'started' entries in the canvas log record when each render begins.
- 3 The document-level cleanup has no unit test: **fixed** (tester added one).
- 4 Stale ±2 wording: **test name fixed** (`F024_AC2_atMostSixRenderedShownFirstAndFreed`). The spec text (lines 76-78, 111) still says ±2 / 5 pages; the main session fixes this with the learner.
- 5 A kind request can put a released page back into `state.pages`: **fixed** with a per-page release counter (`pdf-api.ts`). One small case is left: the counter is read *after* the wait for a running document cleanup, so a release during that wait still slips through. Moving `releasesBefore` above the `while (state.cleaning …)` loop would close it. Backlog.
- 2 The 15 MB memory margin: still open, backlog as written in round 1.

### For the backlog (main session)
1. Memory margin (round 1 #2): record working set per process in E3's `memory.json`, before v0.2 adds memory.
2. Spec wording (round 1 #4): `radius = 2`, "next 2, previous 2" and "so 5 pages" → ±1 / 3 pages.
3. Kind request vs release during a document cleanup (above): read the release counter before waiting for the cleanup.

## Round 1 — 2026-11-21
Verdict: CHANGES REQUESTED (1 blocking, 4 non-blocking)

### Checks
| Check | Result |
|---|---|
| build | pass (`out/renderer/pdfjs/wasm/` holds only openjpeg/jbig2 `.wasm`, their JS fallbacks and licenses; no QuickJS, no `qcms_bg.wasm`) |
| typecheck / lint | pass / pass |
| unit (`npm test`) | pass, 53 files, 460 tests |
| e2e (the 11 specs named in the plan) | pass, 73/73, first run |
| e2e `@slow` (E3, E6) | not rerun (builder's run is recent). Builder's numbers, read from `test-results/f024/` before my run cleared it: E3 samples 710 / 884 / **1009** / 983 / 959 / 934 / 934 MB at spreads 10…300; 100→300 = −75 MB; covers 121–472 ms on all 17 books |
| check-ac -- F-024 | pass, 7/7 ACs have a test |
| check-pins | pass |
| Builder commits touch no test file | yes: 96646ea, 0a31cb5 and 3870d46 change only `src/`, `vite-plugins/`, `scripts/lib/pdfjs-node.mjs`, `electron.vite.config.ts` and the spec status |
| Spot checks (temp copy outside the repo) | 7 mutations, 7 caught: cleanup before cancel in `releasePage` → U1 fails; whitespace counts as text → U3; failed kind cached → U5; releaser never releases → U10; neighbour gate ignores the key → U9; `RENDER_RADIUS = 2` → E1 and E2 fail |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F024_AC1_turnsArePrerendered_bothDirections` | MutationObserver log, the forward and back key of each direction, 500 ms gap |
| AC-2 | yes, with one gap (finding 1) | U1, U7–U10, `F024_AC2_atMostTenRenderedShownFirstAndFreed` | Asserts ≤ 6 rendered, page 1's canvas freed, the shown spread done before any neighbour after a first-visit jump |
| AC-3 | yes | `F024_AC3_memoryFlatOver300Spreads @slow` | Spread-100 baseline, ≤ 50 MB growth, < 1024 MB every sample; no warm-up, retry or forced GC; one idle wait per sample (the plan's "same state") |
| AC-4 | yes | `F024_AC4_goTo1200Within1s` | Asserts page 1235 / spread [1234, 1235] (learner decision), timed from an in-page Enter stamp |
| AC-5 | yes | `F024_AC5_quickBooksCoverEndHome_bothDirections`, `…allBooks… @slow` | Timed in the page from the `openPath` call; soft expects still fail the test |
| AC-6 | yes | U3–U6, `F024_AC6_pageKindsThroughHook` | Also checks every `rendered` entry on scanned.pdf already has `kind: scanned` (F-005's first-paint handoff) |
| AC-7 | yes | `F024_AC7_scannedTurnsPrerendered_bothDirections` | |

Checked and fine:
- **CSP**: `src/renderer/index.html:7` adds exactly `'wasm-unsafe-eval'` to `script-src`. Nothing else changed, and there's no other CSP in `src/`. The built `out/renderer/index.html` has the same CSP. The e2e probe shows wasm compiles while `eval` and `new Function` throw `EvalError`.
- **Local wasm**: `vite-plugins/pdfjs-assets.ts` allow-lists two `.wasm` files by name, and `wasmUrl` points to the bundled folder.
- **PDF.js imports**: still only `pdf/pdfjs.ts`, plus `pdf/test-support/node-engine.ts`.
- **Cleanup timing**: `pdf-api.ts:293` runs a document cleanup only when no render is tracked and no kind request is running. Both counters are set synchronously before any await, so a cleanup can't start between a render's `getPage` and its `render`. New renders and kind requests wait for `state.cleaning`. A rejected cleanup is logged by error name and tried again. `releasePage` cancels and then cleans up. `destroy` cancels, cleans up every page, then destroys.
- **`PageCanvas` contract**: the harness keeps its defaults. The latch (R4) holds: a started request isn't cancelled when `active` turns false. `rendered` and `data-page-kind` arrive in one commit, with the placeholder covering the canvas until then. A failed kind counts as `text`. The canvas is set to 0 × 0 on unmount.
- **No book text in logs**: new log lines name only the page number and the error name, and U5 asserts this.

### Findings
1. **Neighbours skip the gate when you jump back to a spread you've already seen** (blocking)
   - Where: `src/renderer/src/features/book-spread/book-view.tsx:95-113`, plus `onReport` at `:97-109`.
   - Problem: the reports map keeps every page's last report and never drops a page when it leaves the window. When a page comes back as the shown page (Home after End, or go-to back to a spread already seen), its old `{ rendered, same key }` report is still there. So on the first render of the new window, `neighboursMayRender` returns true. The new neighbours mount with `active = true` and latch, so they start in the same commit as the shown page. The spec says "A neighbour starts rendering only after the shown spread is rendered (or has failed)" (Data and interfaces, BookView). The shown spread then shares the worker with its neighbours, which is the delay AC-2's ordering exists to prevent. Proof: an instrumented build in a temp copy, DeepWork.pdf, 1600 × 900. On first open, page 1 rendered at 314 ms and pages 2–3 started at 315 ms (gated). After End then Home, page 1 started at 4.7 ms, **pages 2 and 3 at 4.8 ms**, and page 1 rendered at 43.5 ms. AC-5's End → Home flow hits this every time. E2 doesn't catch it because 700 is a first visit.
   - Suggested fix: make a report count only for the canvas currently mounted. Either drop the reports of pages that left the window (for example in the same effect that runs the releaser, or when a `PageCanvas` unmounts), or ignore reports for pages outside the current window when computing the gate. The tester should add a check to E2 (or a new AC-2 test) that the gate also holds when you return to a visited spread.

2. **The memory margin is 15 MB: worth a backlog note** (non-blocking)
   - Where: builder's E3 run, peak 1009 MB at spread 100 against the 1024 MB limit.
   - Problem: the measurement itself is sound: a fresh app, DPR 1, a fixed area, the same idle state at each sample, and no warm-up, retry or GC. But 1.5 % of headroom is within normal run-to-run variance of Chromium's GPU process. The full suite at the release gate may fail E3 or AC-4 now and then. Any v0.2 feature that adds memory (F-005 filters, highlight layers) will push it over. Going from ±2 to ±1 saved only about 50–130 MB, so most of the gigabyte isn't canvases.
   - Suggested fix: add a backlog item for the v0.2 release gate: record per-process working set (`getAppMetrics()` by `type`) in `memory.json`, to see whether the GPU process, the renderer or the PDF.js worker holds the gigabyte, before the next feature adds memory.

3. **The document-level cleanup has no unit test** (non-blocking)
   - Where: `src/renderer/src/pdf/pdf-api.ts:287-319`; `fake-engine.ts` has no `cleanup` on the document, so this path never runs in a unit test.
   - Problem: the only proof that it never runs during a render or kind request, and that new work waits for it, is reading the code (correct today) plus the slow E3.
   - Suggested fix: backlog a tester item: give the fake document an optional held `cleanup`, then check that it doesn't run while a render or kind request is in flight and that a new render waits for it.

4. **Stale ±2 wording** (non-blocking)
   - Where: spec `docs/features/F-024-smooth-paging.md:76-78` (`radius = 2`, "next 2, previous 2") and `:111` ("single-page mode… so 5 pages"). Also the e2e name `F024_AC2_atMostTenRenderedShownFirstAndFreed`, which asserts ≤ 6.
   - Problem: since the ±1 decision, these say 10 / 5 where the code and AC-2 say 6 / 3.
   - Suggested fix: the main session updates the spec text with the learner. The tester renames the test (`…atMostSixRendered…`) when it next touches the file.

5. **A kind request can put a released page back into `state.pages`** (non-blocking)
   - Where: `pdf-api.ts:153-154`.
   - Problem: if `releasePage(n)` runs while page n's kind request is still waiting for `getPage`, the request then stores the page again. It stays loaded until the document is destroyed. That's a small leak per fast pass, cleared when the book closes.
   - Suggested fix: only store the page if it is still wanted, the same way the render path checks `cancelled`. Backlog.

### Fixed since the previous round
- (first round)

### Learner's decision (Gate 2, 2026-11-21)
F-024 is `done`; the remaining findings go to `docs/backlog.md`.
