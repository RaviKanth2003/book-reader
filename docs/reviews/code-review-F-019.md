# Code review: F-019 OCR for scanned pages

## Round 2 — 2026-11-27
Verdict: APPROVED (0 blocking, 3 non-blocking)

### Checks
Taken from the workflow's run after the last change. I did not re-run them. I ran only the
mutation spot-checks below, in a temp copy outside the repo.

| Check | Result |
|---|---|
| build / typecheck / lint | pass / pass / pass |
| unit | pass, 964/964 (127 files) |
| e2e | pass, 57/57 across ocr, packaged, settings, saved-files, smooth-paging, search, area-highlighter, book-spread (packaged and `@slow` skipped by design) |
| check-ac F-019 / check-pins / verify-fixtures | pass (6/6 ACs) / pass / pass (181 checks, 0 failed) |
| Builder changed no test file | pass: 3989308 touches only `engine.ts` and `ocr-queue.ts`; the new test came from the tester (59113d7) |
| Broken-code spot-check | pass, see below |

Spot-check of `F019_AC4_pageTurnWhileGeometryLoadsDoesNotHangTheQueueOnATerminatedWorker`:
- With `ocr-queue.ts` reverted to its round-1 version, the test fails for the right reason: "no
  render right after the page turn, without the 1 s of quiet" (1 render).
- With that assertion disabled as well, it still fails: "every page is still read: expected []".
  That is the hang from round-1 finding 1.
- Removing either of the two new guards alone (the page-turn check or the engine-identity check)
  keeps it passing. Each guard covers this path by itself, so this is fine.

### AC coverage
Unchanged from round 1: all 6 ACs implemented and tested. The fix only adds an AC-4 test.

### Findings
1. **The AC-4 memory test still has to be measured before merging** (non-blocking for the code; a
   merge condition from learner decision 1)
   - Where: `e2e/ocr.spec.ts` `F019_AC4_pagingPrerenderedAndUnder1GB @slow`.
   - Suggested fix: as in round 1. The main session runs it once with `BOOK_READER_FULL=1` on a
     quiet machine and records the peak. A peak at or above 1 GB stops for the learner.
2. **No test covers the engine's ended-rejection** (non-blocking)
   - Where: `src/renderer/src/features/ocr/engine.ts:110-145` (`unlessEnded`, `engineEndedError`),
     `ocr-queue.ts:273-276`.
   - Problem: the queue test uses a fake engine, so if the `AbortError` on a terminated worker were
     removed, no test would fail. The code reads correctly: `whenEnded` is pre-caught, and `race`
     handles a late rejection of the job. It only matters for the close/off-grace leak.
   - Suggested fix: backlog. Add a unit test that mocks `createWorker` and checks that `recognize`
     rejects with `AbortError` after `terminate()` and while it is pending.
3. **Round-1 findings 3 (spike report file) and 4 (Off then Automatically within the grace can run
   two workers)** are still open. Both are non-blocking and go to the backlog.

### Fixed since the previous round
- 1 (page turn while geometry loads leaves the queue stuck): **fixed**.
  - `readPage` now re-checks after every await (ensureEngine, geometry, render) for three things:
    stopped, a page turn since the quiet wait, and that the engine is still the same one. If any
    changed, it returns with the page still pending, so the next pass waits for quiet again.
  - Nothing can loop tightly: every early return follows a page turn (so the next quiet wait lasts
    1 s) or a stop.
  - `OcrEngine.recognize` rejects with `AbortError` once `terminate()` has run, and the queue keeps
    that page pending instead of counting it as failed.
- 2 (memory test): still open (finding 1 above).
- 3 (spike report): still open.
- 4 (two workers in the grace): still open.

## Round 1 — 2026-11-27
Verdict: CHANGES REQUESTED (1 blocking, 3 non-blocking)

### Checks
Taken from the workflow's run after the last change. I did not re-run them. I ran only the
mutation spot-checks and one throw-away reproduction, both in a temp copy outside the repo.

| Check | Result |
|---|---|
| build | pass (only rolldown "use client" warnings from lucide-react) |
| typecheck / lint | pass / pass |
| unit | pass, 963/963 (127 files) |
| e2e | pass, 57/57 across the 8 specs (ocr, settings, saved-files, smooth-paging, search, area-highlighter, book-spread, …); `@slow` AC-4 memory test not run (see non-blocking 1) |
| check-pins | pass |
| check-ac F-019 | pass, all 6 ACs have a test |
| Builder changed no test file | pass: commits 028d7d9, 347a4d8 and 42f2cee touch only source files and the spec status |
| Broken-code spot-check (hard tier) | pass, 9 mutations and each one fails its AC test for the right reason: U+202E allowed in `checkOcrInput` (AC6 + AC3 tests fail on U+202E); identity ignored in `readOcrFile` (AC3 "another fingerprint"); `pageChanged` doesn't abort (AC4 "running OCR render is aborted"); no idle wait (AC4 "no render after 900 ms"); worker ends at 1 s / never ends (AC4 "still there 29 s" / "ended 30 s after"); save without `.tmp` (AC3 tmp-then-rename); no wrap in `ocrOrder` (AC1); no confidence cut-off (AC1); `cacheMethod` not `'none'` (AC5) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F019_AC1_ocrOrderShownFirstOnwardThenWrap`, `F019_AC1_toOcrPageMapsBoxesCleansAndLimits`, `F019_AC1_readsShownSpreadFirstAccuratelyAndCaches`, `F019_AC1_onlyScannedPagesAreRead_mixedAndTextBooks` | First page, 60 s, chip text, CER, S1 box, cache files, mixed and text books are all asserted |
| AC-2 | yes | `F019_AC2_offSwitchStopsStartsAndIsKept` | Off mid-run gets a 1.5 s grace, then the worker ends (plan spec problem 7) |
| AC-3 | yes | `F019_AC3_readOcrFileIgnoresBadFiles`, `F019_AC3_cacheSaveWritesTmpThenRenames`, `F019_AC3_cacheReusedReplacedDamagedUnwritable` | |
| AC-4 | yes, with a bug (finding 1) | `F019_AC4_queueCancelsWaitsIdleEndsWorker_*`, `F019_AC4_pageChangeAbortsRender…`, `F019_AC4_workerEndsThirtySeconds…`, `F019_AC4_scannedTurnsPrerenderedAndWorkerEnds_bothDirections`, `F019_AC4_pagingPrerenderedAndUnder1GB @slow` | The memory test has not run yet (non-blocking 1) |
| AC-5 | yes | `F019_AC5_engineOptionsLocalCacheOff`, `F019_AC5_noNetworkNoIndexedDbExactCsp`, `F019_AC5_packagedReadsPageAndShipsOnlyLstm @package` | Packaged check runs at the release gate (learner decision 2) |
| AC-6 | yes | `F019_AC6_checkOcrInputRefusals`, `F019_AC6_engineAndPageFailuresNoTextInLog`, `F019_AC6_ocrSaveRefusalsWriteNothing` | |

Security baseline:
- The three handlers check `fromPage`.
- The book key must match `^[0-9a-f]{32}$` and be loaded this session.
- Main checks the page range and builds every file name, the format, the language and the identity.
- Reads are capped at 1 MB, writes are atomic and nothing is deleted.
- The preload exposes named functions only.
- The CSP is unchanged, the three packages are exact devDependencies, and no log line holds text.

All of these are in order.

### Findings
1. **A page turn while the OCR page's geometry loads leaves the queue stuck for the session** (blocking)
   - Where: `src/renderer/src/features/ocr/ocr-queue.ts:232-256` (`readPage`), `:360-366`
     (`pageChanged`), `src/renderer/src/features/ocr/engine.ts:113-128`.
   - Problem: `readPage` takes the engine (`started`) before it awaits `getPageGeometry(page)`, and
     `renderAbort` is set only after that await.
     1. A page turn lands in that gap. For a page outside the render window, the gap is a PDF.js
        `getPage` round trip.
     2. `pageChanged()` finds `recognizing === null` and calls `endEngine()`, which terminates the
        worker. It aborts nothing.
     3. `readPage` goes on and renders at once, without the 1 s of quiet the spec asks for.
     4. It then calls `started.recognize(...)` on the terminated worker. In tesseract.js 7, a job
        after `terminate()` is posted to a `null` worker inside an `async` `send`. The job's promise
        never settles (`node_modules/tesseract.js/src/createWorker.js` `startJob`/`terminate`,
        `src/worker/browser/send.js`).
     5. `readPage` hangs, the `work()` loop never ends and `kick()` can't start a new one.
     - Result: the chip shows "Reading scanned pages · n of N" for the rest of the session, no
       further page of the book is read until it is reopened, and `recognizing` stays set.
     - I reproduced it against the real queue in a temp copy: a fake engine that never settles after
       `terminate`, a deferred geometry and `pageChanged()` during it. After 50 s the status was
       `{"running":true,"done":0,"total":2,...}` with `workerAlive: false`. The same hanging promise
       also leaks a recognition (and its PNG blob) whenever `stop('close')`, or `stop('off')` after
       the grace, ends the worker mid-recognition.
   - Suggested fix:
     - In `readPage`, after every await (geometry, render), check that the page wasn't turned since
       the quiet wait and that `started` is still the live engine. If either changed, leave the page
       pending and return, as an abort does.
     - Make `OcrEngine.recognize` reject (an `AbortError`-like name, not counted as a failed page)
       when it is called after `terminate()` or when `terminate()` runs while it waits. That way a
       terminated worker can never hang the queue.
   - Write a failing test first: yes, a unit test in `ocr-queue.test.ts`. Use a fake engine whose
     `recognize` never settles after `terminate`, a `getPageGeometry` held open, and `pageChanged()`
     while it is held. Assert that the queue still reads every page and ends with `running: false`.

2. **The AC-4 memory test hasn't been measured yet** (non-blocking for the code; it is a condition before merging)
   - Where: `e2e/ocr.spec.ts:306` (`@slow`, filtered out unless `BOOK_READER_FULL=1`).
   - Problem: learner decision 1 (plan, 2026-11-26) says the `@slow` memory test is measured in the
     real build before Gate 2, and a peak at or above 1 GB stops for the learner. The 57/57 e2e run
     didn't include it, and no result is recorded.
   - Suggested fix: the main session runs
     `BOOK_READER_FULL=1 npm run test:e2e -- e2e/ocr.spec.ts -g pagingPrerenderedAndUnder1GB` once
     (with no other team testing) before merging, and records the peak.

3. **The spike report file is missing** (non-blocking)
   - Where: `docs/reports/F-019-ocr-spike.md` (spec Step 0) doesn't exist. The results are only
     summarized in `docs/plans/F-019-plan.md` "Spike results".
   - Suggested fix: add the short report (S1–S6 numbers, S2 deferred), or note in the spec that the
     plan section replaces it.

4. **Off → Automatically within the 1.5 s grace can run two workers and read a page twice** (non-blocking)
   - Where: `src/renderer/src/features/ocr/index.ts:116-129`, `:219-229`.
   - Problem: `stopCurrent('off')` clears `current` at once, so `maybeStart` starts a new queue
     while the old one still finishes its page (not saved yet). This is brief, but there are two
     workers in memory.
   - Suggested fix: in `maybeStart`, wait for the queues in `stopping` to settle.

### Fixed since the previous round
- First round.
