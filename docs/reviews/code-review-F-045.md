# Code review: F-045 Link peek

## Round 3 — 2026-12-23
Verdict: APPROVED (0 blocking, 2 non-blocking)

The round 2 blocker is fixed: `F045_AC7_failureLogHasNoBookText` reads the feature's only log line,
for a failed drawing and for a failed page size. No new finding.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (run before this review) |
| unit | pass (180 files, 1347 tests; run before this review) |
| e2e link-peek, links, links-security, link-dialog, back-after-jump, page-offset | pass (31 of 31; run before this review) |
| check-pins / check-ac F-045 | pass (7 ACs have a test; run before this review) |

No builder commit since round 1 (d99c959), and it changed no test file. The only commit since
round 2 (5d01769) is the tester's and changes `peek-controller.test.ts` only. No test was skipped
or weakened.

### Mutation spot-checks (temp copy outside the repo, removed afterwards)
Peek unit tests only; unbroken control: 10 of 10 pass. Each broken version below fails exactly one
test, the one for that rule, on its own assertion.

| Broken code | Failing test |
|---|---|
| log line holds `error.message`; holds `String(error)`; no log line | `F045_AC7_failureLogHasNoBookText` |
| rest time 100 ms | `F045_AC1_restSwitchAndBlur` |
| leave delay 0 ms | `F045_AC2_leaveDelay` |
| `canPeek` ignores the shown pages | `F045_AC4_canPeekTable` |
| render not given `maxPixels` | `F045_AC5_pixelCapReachesTheRender` |
| held page released; handle not cancelled | `F045_AC5_staleAndHeldPages` |
| always the text filter | `F045_AC6_errorAndFilter` (controller) |
| no error message in the card | `F045_AC6_errorAndFilter` (card) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | unit + e2e | ok |
| AC-2 | yes | unit + e2e | ok |
| AC-3 | yes | e2e | ok |
| AC-4 | yes | unit + e2e | ok |
| AC-5 | yes | unit + e2e | ok |
| AC-6 | yes | unit + e2e | ok |
| AC-7 | yes | unit + e2e | ok |

### Findings
1. **A pending rest's closers are untested** (non-blocking; round 1 finding 4)
2. **Two ways to compute the pixel cap** (non-blocking; round 1 finding 5)

### Fixed since the previous round
- Finding 1 (AC-7 log line never read by a test): fixed
- Findings 2 and 3 (non-blocking): still open, for the backlog

## Round 2 — 2026-12-23
Verdict: CHANGES REQUESTED (1 blocking, 2 non-blocking)

The three round 1 blockers are fixed. One more test gap in AC-7 (missed in round 1) is left. It is a
test fix only: I found no bug in the product code.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (run before this review) |
| unit | pass (180 files, 1346 tests; run before this review) |
| e2e link-peek, links, links-security, link-dialog, back-after-jump, page-offset | pass (31 of 31; run before this review) |
| check-pins / check-ac F-045 | pass (7 ACs have a test; run before this review) |

No builder commit since round 1: the only commit after it (32cb25f) is the tester's and touches two
test files. The builder's commit (d99c959) changed no test file. No test was skipped or weakened.

### Mutation spot-checks (temp copy outside the repo, removed afterwards)
| Broken code | Result |
|---|---|
| leave delay 0 ms, and 3000 ms | `F045_AC2_leaveDelay` fails, as it should |
| `enterPreview` does nothing | `F045_AC2_leaveDelay` fails |
| render not given `maxPixels` | `F045_AC5_pixelCapReachesTheRender` fails |
| filter ignores the page kind | `F045_AC6_errorAndFilter` fails |
| `pointerdown` does not close | e2e `F045_AC2_everythingCloses` fails at "a click outside" |
| the failure log line holds `error.message` instead of `error.name` | **all 9 peek unit tests pass** (finding 1) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | unit + e2e | ok |
| AC-2 | yes | unit + e2e | ok |
| AC-3 | yes | e2e | ok |
| AC-4 | yes | unit + e2e | ok |
| AC-5 | yes | unit + e2e | ok |
| AC-6 | yes | unit + e2e | ok |
| AC-7 | yes | e2e | finding 1 |

### Findings
1. **AC-7 "no log line holds a URL, a label or book text" passes with the log line wrong**
   (blocking; test fix; no failing test first, the code is right)
   - Where: `e2e/link-peek.spec.ts` `F045_AC7_labelsAndKeys` (log assertions);
     `peek-controller.test.ts` `setup()` (no `warn`); `peek-controller.ts` `fail()`
   - Problem: `fail()` writes the feature's only log line and no test ever reads it. The e2e never
     makes a drawing fail, so its log has no peek line to check, and the unit test gives the
     controller no `warn`. A message that carries the error's text (D10) passes everything.
   - Suggested fix: give `setup()` a `warn` spy; in `F045_AC6_errorAndFilter` (or an AC7 unit
     test) reject the render and the page size with a recognisable message, and assert that `warn`
     was called, names the page, and does not hold that message.
2. **A pending rest's closers are untested** (non-blocking; round 1 finding 4)
3. **Two ways to compute the pixel cap** (non-blocking; round 1 finding 5)

### Fixed since the previous round
- Finding 1 (AC-2 "click outside" and the 200 ms leave delay): fixed
- Finding 2 (AC-5 pixel cap where it is applied): fixed
- Finding 3 (AC-6 filter of the target page's kind): fixed
- Findings 4 and 5 (non-blocking): still open, for the backlog

## Round 1 — 2026-12-23
Verdict: CHANGES REQUESTED (3 blocking, 2 non-blocking)

All three blockers are test gaps. I found no bug in the product code, so the fixes belong to the
tester and the builder has nothing to change.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (run before this review) |
| unit | pass (180 files, 1344 tests; run before this review) |
| e2e link-peek, links, links-security, link-dialog, back-after-jump, page-offset | pass (31 of 31; link-peek x3 21 of 21; run before this review) |
| check-pins / check-ac F-045 | pass (7 ACs have a test; run before this review) |

Builder's commit (d99c959) changed no test file. `git diff main..HEAD` also shows flaky-1 changes;
they come from `main` having moved on (merge base c726733), not from this branch.

### Mutation spot-checks (temp copy outside the repo, removed afterwards)
| Broken code | Result |
|---|---|
| rest time 100 ms | `F045_AC1` unit fails, as it should |
| a held page is released too | `F045_AC5` unit fails, as it should |
| leave delay 3000 ms | only `F045_AC5` e2e fails (its 2000 ms draw finishes first) |
| leave delay 0 ms, no pixel cap on the render, filter ignores the page kind, no `pointerdown` closer, no `watch()` while the rest is pending, all at once | **all 7 unit and all 7 e2e tests pass** |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | unit + e2e | ok |
| AC-2 | yes | e2e | finding 1 |
| AC-3 | yes | e2e | ok |
| AC-4 | yes | unit + e2e | ok |
| AC-5 | yes | unit + e2e | finding 2 |
| AC-6 | yes | unit + e2e | finding 3 |
| AC-7 | yes | e2e | ok |

### Findings
1. **AC-2 tests pass with two closing rules broken** (blocking; test fix; no failing test first,
   the code is right)
   - Where: `e2e/link-peek.spec.ts` `F045_AC2_everythingCloses`; `peek-controller.test.ts`
   - Problem: (a) "a click outside" passes with the `pointerdown` closer removed, because moving
     the mouse to the spot leaves the link and the leave timer closes the preview within the 5 s
     wait. (b) The 200 ms leave delay is not asserted: 0 ms passes everything.
   - Suggested fix: (a) pause the page clock before the click, so only the press itself can close.
     (b) With fake timers: `leaveLink()`, still open at 199 ms, closed at 200 ms; `enterPreview()`
     in between keeps it open.
2. **AC-5 pixel cap is not asserted where it is applied** (blocking; test fix; no failing test
   first)
   - Where: `peek-controller.ts` (`maxPixels` passed to `renderPage`); both AC-5 tests
   - Problem: without `maxPixels` all tests pass. The e2e runs at device pixel ratio 1, and the
     unit test checks `peekSize(...).maxPixels`, which the controller does not use. At ratio 3 the
     canvas would pass 720 x 960.
   - Suggested fix: a controller test with `view().dpr` 3 asserting the size handed to `renderPage`
     (`maxPixels` for ratio 2, at most 720 x 960).
3. **AC-6 page filter of the target's kind is not asserted** (blocking; test fix; no failing test
   first)
   - Where: `peek-controller.test.ts` `F045_AC6_errorAndFilter`; `peek-controller.ts`
     (`canvas.style.filter = peekFilter(kind)`)
   - Problem: the unit test checks `peekFilter` alone and `links.pdf` has only text pages, so a
     controller that always uses the text filter passes; a scanned target would look wrong.
   - Suggested fix: a controller test with `getPageKind` answering `scanned` asserting the
     canvas's `style.filter`.
4. **A pending rest's closers are untested** (non-blocking)
   - Where: `peek-controller.ts` `arm` (`watch()`)
   - Problem: without it, losing focus or turning the page during the 500 ms still opens a preview
     (spec edge case), and no test notices. Cheap to cover with a `watch` spy in finding 1's test.
5. **Two ways to compute the pixel cap** (non-blocking)
   - Where: `src/renderer/src/lib/link-peek.ts` `peekSize().maxPixels` and `peekPixels`
   - Problem: the controller uses only `peekPixels`; the tested `maxPixels` field has no user.
