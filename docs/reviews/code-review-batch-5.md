# Code review: backlog fast lane batch-5

## Round 2 — 2026-11-26
Verdict: CHANGES REQUESTED (1 blocking, 1 non-blocking)

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (verifier run, after the last change) |
| unit | pass (118 files, 891 tests) |
| check-pins | pass |
| e2e (11 specs, verifier) | pass (67 tests, 2.8 min) |

### Items
| Item | Done | Test(s) | Notes |
|---|---|---|---|
| v0.3 blocker 1: validate `recent:remove` and `set-direction` | yes | unchanged since round 1 | |
| Contents panel e2e: network + chevron colour | yes | unchanged since round 1 | |
| Notices flaky test | yes | unchanged since round 1 | |
| Start opens Library | partly | `book-state.spec.ts`, `reopen.spec.ts`, relaunch tests now open the book by hand | A v0.2 session's last book loses its page (finding 1) |
| Hide book tools and title under the library | yes | `library-open.spec.ts` F011_AC3, no-book checks in `contents-panel`, `search`, `zoom` specs | Hidden button and dead shortcut asserted; disabled-to-enabled step kept |
| Recent cards: overlap fix and covers | yes | unchanged since round 1 | |

### Findings
1. **A v0.2 session's last book now loses its page; the test was weakened to match** (blocking)
   - Where: `e2e/book-state.spec.ts:206-216` (F012_AC1_v02SessionWithoutBooksFolderWritesBooksFile);
     `src/renderer/src/features/reopen/start-reopen.ts:22-30`
   - Problem: F-012 AC-1 says a v0.2 `session.json` `lastBook` with no `books\` folder keeps its
     page and its books file is written with it. That copy only happened through the reopen, which
     is gone, and nothing replaced it: a v0.2 `lastBook` page is now never used, and with no
     `recentBooks` the book is not even in Recent. The test's expected page went from 120 to 1 and
     its file check from the session page to a page the test turns itself. The learner's decision
     removed the automatic open, not the upgrade; the item even says the last book "opens at its
     saved page".
   - Suggested fix: keep the v0.2 page without opening the book, e.g. main writes the books file
     from a v0.2 `lastBook` at start when the book has none (and lists it in Recent), then restore
     the test to open the book by hand and expect page 120 and a books file with 120. If the
     learner prefers to drop the v0.2 upgrade, ask first and change F-012 AC-1 at merge.

2. **Unchecked open after the relaunch** (non-blocking)
   - Where: `e2e/highlight-kill.spec.ts:63`
   - Problem: the result of `openPath` is ignored, unlike the other updated tests; a failed open
     shows up only as a 60 s poll timeout.
   - Suggested fix: expect it to be `'opened'`.

### Fixed since the previous round
- Start-up tests that expect the reopen: fixed (all listed specs now open the book by hand),
  except the v0.2 test, whose assertion was changed instead (finding 1).
- No-book tests of F-006, F-013, F-014: fixed (hidden button, shortcut still opens nothing).
- Empty `<h1>` under the library: fixed ("Book Reader").
- Unused `StartReopenDeps.opener`: fixed (removed with its wiring).

## Round 1 — 2026-11-26
Verdict: CHANGES REQUESTED (2 blocking, 2 non-blocking)

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (verifier run, after the last change) |
| unit | pass (118 files, 891 tests) |
| check-pins | pass |
| e2e (11 specs, verifier) | 63 passed, 4 failed; rerun of book-state + contents-panel: 3 failed |
| e2e (reviewer, one test to confirm a doubt) | `search.spec.ts` F014_AC3_noMatchScannedNoBookLimitsAndLogs: fail (no Search button) |

The failures are not timing. The saved snapshots in `test-results/` show the app doing exactly
what batch-5 now makes it do: no book reopened at start (book-state), and no Contents button on
the start screen (contents-panel).

### Items
| Item | Done | Test(s) | Notes |
|---|---|---|---|
| v0.3 blocker 1: validate `recent:remove` and `set-direction` | yes | `book-state.test.ts` F012_AC3_removeNeverLooksUpThePagePath, F021_AC3_setDirectionRefusesBadKeyBeforeQueueing | Page string never reaches realpath; bad or unloaded keys refused before the queue |
| Contents panel e2e: network + chevron colour | yes | `contents-panel.spec.ts:92-94`, `:372` | The spec's F013_AC3 test now fails (finding 2) |
| Notices flaky test | yes | `notices.spec.ts` F001_AC7 | Waits for the new page before `load`; the exactly-once check is kept |
| Start opens Library | partly | `start-reopen.test.ts`, `reopen.spec.ts` | Other start-up tests not updated (finding 1) |
| Hide book tools and title under the library | partly | `library-open.spec.ts` F011_AC3_libraryHidesBookToolsAndTitle | Breaks the "no book" tests of F-006, F-013, F-014 (finding 2) |
| Recent cards: overlap fix | yes | `recent.spec.ts` F012_backlog_recentCardsNeverOverlap | Grid wrapper with `minmax(0,1fr)` |
| Recent cards: covers for Recent books | yes | `library-covers.spec.ts` F012_backlog_recentBookWithoutFoldersGetsACover, `library.test.ts` | Main already allowed Recent paths; the fix is the renderer's `canMake` removal |

### Findings
1. **Start-up tests that expect the reopen were not updated** (blocking)
   - Where: `e2e/book-state.spec.ts:176-179` (F012_AC1_killAfterTurnReopensAtPageAndOtherBookKeepsItsPage)
     and `:203-205` (F012_AC1_v02SessionWithoutBooksFolderWritesBooksFile), both failing now;
     the same reliance, not run in this batch: `recent.spec.ts:312-314`
     (F012_AC3_reopenOfReplacedFileShowsOnlyF026Toast), `direction-per-book.spec.ts:137-139` and
     `:181`, `area-highlighter.spec.ts:132-134`, `text-highlighter.spec.ts:125`,
     `highlight-kill.spec.ts:60-66`, `highlights-data.spec.ts:110-115`, `:236`, `:250`.
   - Problem: the item asked to update "any start-up tests" that expect the reopen. These tests
     relaunch and wait for the last book to open by itself, which no longer happens, so they time
     out. Two are failing in the batch's own run; the rest will fail at the release gate.
   - Suggested fix: in each, after the relaunch, open the book from its first Recent card (as
     `reopen.spec.ts`'s `expectReopened` does) or with `openPath`, then keep every existing
     assertion about page, direction, highlights and toasts. Fix the comments that say "F-026
     reopens". Run those specs.

2. **Hiding the book tools breaks the "no book" tests of F-006, F-013 and F-014** (blocking)
   - Where: `src/renderer/src/app.tsx:79-89`; failing tests `contents-panel.spec.ts:313-321`
     (F013_AC3_shimmerAfter300msAndNoBook, confirmed twice) and `search.spec.ts:335-337`
     (F014_AC3_noMatchScannedNoBookLimitsAndLogs, confirmed by the reviewer); same cause, not run:
     `zoom.spec.ts:365-367` (F006_AC3_electronZoomNeverActs).
   - Problem: with no book the start screen is the library (`shown` is true), so Search, Contents
     and Zoom are now hidden there, while those ACs say the button is present and disabled with no
     book. The learner's decision changes those ACs too, not only F-011 AC-3; the tests were left
     asserting the old behaviour, so the batch has failing checks.
   - Suggested fix: update those three no-book checks to the new behaviour (the button is hidden
     on the start screen and its shortcut still opens nothing; keep the rest of each test,
     including the disabled-to-enabled step after a book opens). Note for the main session: the
     F-006, F-013 and F-014 AC wording needs the same change as F-011 AC-3 at merge, listed in the
     batch's learner question.

3. **Empty `<h1>` while the library covers a book** (non-blocking)
   - Where: `src/renderer/src/app.tsx:75`, `features/open-book/toolbar.tsx:35`
   - Problem: the title becomes `''`, leaving an empty heading for screen readers, and differs
     from the no-book start screen, which shows "Book Reader".
   - Suggested fix: show "Book Reader" while the library is shown (update the new test's
     `toBeHidden` check to match).

4. **`StartReopenDeps.opener` is now unused** (non-blocking)
   - Where: `src/renderer/src/features/reopen/start-reopen.ts:11-12`
   - Problem: a dependency kept only "for the wiring"; it misleads readers.
   - Suggested fix: drop it from the interface and its caller.

## Round 3 — 2026-11-26 (main session decision, after the 2-round limit)
The round-2 blocker is fixed in 12853d3: at start main copies a v0.2 `lastBook` page into the
book's own books file (no-op when one exists) and lists the book first in Recent;
`F012_AC1_v02SessionWithoutBooksFolderWritesBooksFile` is restored to page 120 and failed first.
`recent.spec.ts` F012_AC3 updated to D20 (click the Recent card), `highlight-kill.spec.ts:63`
expects `'opened'`. Main merged into the branch (382737e): typecheck, lint, 955 unit and 117 e2e
in 17 specs pass. Accepted by the main session; merged.
