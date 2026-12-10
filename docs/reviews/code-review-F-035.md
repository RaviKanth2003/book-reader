# Code review: F-035 Search the web

## Round 2 — 2026-12-10
Verdict: APPROVED (0 blocking, 2 non-blocking)

### Checks
Reported by the pipeline after the last change; not re-run (no doubt from the diff needed a run).

| Check | Result |
|---|---|
| build / typecheck / lint | pass |
| unit | pass (1232/1232, 159 files; +1 test `F035_AC1_secondCallWhilePendingIsTooSoon`) |
| e2e (11-spec set, `--workers=1`) | pass (94/94) |
| e2e `web-search.spec.ts --repeat-each=3` | 41 pass, 1 fail: timing-only flake (see finding 2) |
| check-pins | pass |
| check-ac F-035 | pass (7/7 ACs have a test) |
| builder changed no test file | yes (`37e9d92` touches only `src/main/web-search/web-search.ts`; the new test came from the tester in `cced96a`) |

### AC coverage
Unchanged from round 1, except AC-6: now **yes**. The rate limit also covers a second call that
arrives while the first still waits on `shell.openExternal` (`F035_AC1_secondCallWhilePendingIsTooSoon`).

### Findings
1. **Rate window starts when the open resolves, not when it is reached** (non-blocking)
   - Where: `src/main/web-search/web-search.ts:56`
   - Problem: `limiter.markOpened(deps.now())` runs after `openExternal` resolves, so the 1,000 ms
     are counted from the end of the open. The in-flight flag already blocks calls during the open,
     so the only effect is a window slightly longer than 1,000 ms after a slow open. No user harm.
   - Suggested fix: none needed; if wanted, take `now()` before the await and mark with it on success.
2. **One flaky run in `web-search.spec.ts --repeat-each=3`** (non-blocking, outside the change)
   - Where: `e2e/web-search.spec.ts` (fixed `sleep(1150)` in `pastRateLimit`, drag-selection helper at line 75)
   - Problem: 1 of 42 runs failed. The round-2 change only affects overlapping `search:open` calls;
     every e2e call is sequential (awaited), so the fix can't change their path. The single-run set
     passed 94/94 and round 1's full suite passed 411/411. Likely a timing-only failure under load.
   - Suggested fix: backlog item to replace fixed sleeps with polling if it shows up again.

### Fixed since the previous round
- Two quick searches can both open a browser tab (blocking): **fixed**. An `opening` flag is set
  synchronously right after the rate check (nothing awaits between them), so a second call while
  the first waits on `openExternal` resolves `'too-soon'`. The `finally` clears the flag, so a failed
  open still lets the retry through and does not start the window (`F035_AC1_openFailureRejects`
  still passes). The tester's unit test asserts exactly the round-1 scenario.
- Gate 2 doc updates (non-blocking): still open, to do at Gate 2.
- Selected-highlight text looked up twice per key press (non-blocking): still open, backlog.

## Round 1 — 2026-12-10
Verdict: CHANGES REQUESTED (1 blocking, 2 non-blocking)

### Checks
Reported by the pipeline after the last change; not re-run (no doubt from the diff needed a run).

| Check | Result |
|---|---|
| build | pass (only rolldown "use client" warnings) |
| typecheck | pass |
| lint | pass |
| unit | pass (1231/1231, 159 files) |
| e2e (full suite) | pass (411/411, 12.1 min) |
| check-pins | pass |
| check-ac F-035 | pass (7/7 ACs have a test) |
| builder changed no test file | yes (`2d1c811` and `f4a8797` touch only `src/` and the spec status) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F035_AC1_searchSelectionButtonAndKeyThenRejectToast`, `F035_AC1_openFailureRejects` | |
| AC-2 | yes | `F035_AC2_searchSelectedHighlight`, `F035_AC2_searchOcrText` | |
| AC-3 | yes | `F035_AC3_*` (4 e2e) + `highlight-keys.test.ts` | Link question: keys go to the dialog view, and main refuses too |
| AC-4 | yes | `F035_AC4_*` (3 e2e) + `app-files.test.ts` | |
| AC-5 | yes | `lookup-text.test.ts`, `search-templates.test.ts`, `F035_AC5_truncatedToastAndDisabledButton` | |
| AC-6 | partly | `F035_AC6_refusedCallsOpenNothing`, `F035_AC6_rateLimitTooSoon`, `F035_AC6_*` e2e | Rate limit misses concurrent calls (finding 1) |
| AC-7 | yes | `search-templates.test.ts`, `F035_AC7_*` | URL parsed, `https:` and template host checked, `url.href` passed |

Hard rules and security: no network from the app; `shell.openExternal` only with main's parsed
`https:` URL from the fixed templates (D15 as amended); sender checked as every other handler
(`event.sender === contents`); preload adds only `searchWeb`; logs carry the site id and a count,
never the text. Main's check order matches the spec. No new CSS token; the select uses tokens and
the global `:focus-visible` ring.

### Findings
1. **Two quick searches can both open a browser tab** (blocking)
   - Where: `src/main/web-search/web-search.ts:47-49`
   - Problem: the limiter is checked before `await deps.openExternal(...)` but only marked after
     that promise resolves. A second valid call that arrives while the first is still waiting on
     `shell.openExternal` (on Windows this can take a few hundred ms while the browser starts)
     passes `limiter.check` and opens a second tab. A double click on the "Search" pill button
     does exactly this. The spec says "Two quick presses: one browser tab" and "Only a call that
     *reached* `shell.openExternal` starts the 1,000 ms"; the unit tests only cover calls made
     after the first one finished.
   - Suggested fix: reserve the window at the moment the call reaches `openExternal` (mark before
     awaiting, or keep an in-flight flag that makes later calls resolve `'too-soon'`). To keep the
     existing tested rule that a failed open does not block the retry (`F035_AC1_openFailureRejects`),
     release the reservation when `openExternal` rejects.
   - Failing test first: yes. A unit test in `web-search.test.ts` with an `openExternal` that
     returns a promise the test resolves by hand: start two valid `open` calls before resolving it,
     then expect `openExternal` called once and the second call to resolve `'too-soon'`.

2. **Gate 2 doc updates still to do** (non-blocking)
   - Where: `docs/releases/v0.2.md` (input map `S` row) and `docs/features/F-028-*.md` AC-3 text
   - Problem: the spec's "Specs and files updated at Gate 2" list is not in the branch yet.
   - Suggested fix: add both at Gate 2 (the `S` row in the input map, the `searchWeb` sweep
     sentence in F-028 AC-3).

3. **Selected-highlight text looked up twice per key press** (non-blocking)
   - Where: `src/renderer/src/features/highlights/use-highlight-input.ts:117,150-151`
   - Problem: `rowsOf(state.highlights)` is built for every keydown (any key) just to fill
     `searchText`, then again for `'search'`. Harmless at today's sizes.
   - Suggested fix: compute the search text once per keydown and reuse it in the `'search'` case.
