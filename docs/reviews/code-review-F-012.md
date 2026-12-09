# Code review: F-012 Reading progress

## Round 2 — 2026-11-21
Verdict: APPROVED (0 blocking, 0 new non-blocking)

Diff reviewed: `git diff main...HEAD` (merge base `77b3166`). Since round 1 the only change is
the tester's commit `86ff545`, which adds 3 lines to `e2e/recent.spec.ts`. The builder made no
commit after round 1, and the builder's commits (`87bda97`, `a233eeb`) change no test file. The
app code is the same as in round 1, so round 1's AC coverage and security checks still hold.
Broken-code spot-check skipped (simple tier).

### Checks
| Check | Result |
|---|---|
| build | pass |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass (92 files, 735 tests) |
| e2e (book-state, recent and 13 specs that cover changed code) | pass (81 of 81) |
| e2e `F012_AC3_missingBadgeMessageAndRemoveKeepsFile` with `--repeat-each=3` | pass (3 of 3) |
| check-pins | pass |
| check-ac -- F-012 | pass (all 4 ACs have a test) |

### AC coverage
Unchanged since round 1 (all 4 ACs implemented and tested); see the table there.

### Findings
None new. Round 1's non-blocking findings 2-4 stay open and go to `docs/backlog.md` (finding 2,
the Missing badge contrast, needs a learner decision on the spec or tokens).

### Fixed since the previous round
- 1. Flaky AC-3 e2e (the "before" listing taken during another book's atomic save): fixed.
  `e2e/recent.spec.ts:175` now waits until `one-page.pdf`'s file holds page 1 before the
  listing is taken at `:177`, so no `.tmp` file can be in it. The assertion at `:209` is
  unchanged, so the test still proves that removing the card leaves the files alone.
- 2. Missing badge contrast in Light and Sepia: still open (non-blocking, spec decision)
- 3. Start screen without library folders doesn't show Recent: still open (non-blocking)
- 4. A new scan drops every card's image; a remade cover can shimmer forever: still open
  (non-blocking)

## Round 1 — 2026-11-21
Verdict: CHANGES REQUESTED (1 blocking, 3 non-blocking)

The one blocker is in a test file (the tester fixes it); the app code needs no change for this
round.

Diff reviewed: `git diff main...HEAD`, the branch's own changes since its merge base `77b3166`.
`main` has moved on since then with F-008, so the two-dot diff also shows F-008's files as
removed. Those files aren't part of this branch. The builder's commits (`87bda97`, `a233eeb`)
change no test file.

### Checks
| Check | Result |
|---|---|
| build | pass |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass (92 files, 735 tests) |
| e2e (book-state, recent and 13 specs that cover changed code) | 80 of 81 passed, 1 failed: `recent.spec.ts` `F012_AC3_missingBadgeMessageAndRemoveKeepsFile`. The test has a race (finding 1); a rerun with `--repeat-each=3` passed all 3 |
| check-pins | pass |
| check-ac -- F-012 | pass (all 4 ACs have a test) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | U5-U8, U18-U20, U22, U24, U26, U28; e2e `everyRouteOpensAtTheSavedPage` (dialog, library card, Recent card, drop, second launch), `turnThenOpenOtherWithin100msKeepsTurnedPage`, `killAfterTurnReopensAtPageAndOtherBookKeepsItsPage`, `v02SessionWithoutBooksFolderWritesBooksFile` | The pending page is flushed in the saver, not at the start of the opener (plan spec problem 1). The result is the same |
| AC-2 | yes | U1, U2, U15, U16, U21, U23, U29; e2e `recentOrderLabelsBarsAndClick`, `cap12OldestGoneButKeepsItsPage` | |
| AC-3 | yes | U9, U10, U17, U25; e2e `missingBadgeMessageAndRemoveKeepsFile`, `replacedFileOpensPageOneToastOldFileKept`, `reopenOfReplacedFileShowsOnlyF026Toast` | The `missingBadge` e2e is flaky (finding 1) |
| AC-4 | yes | U3, U4, U11-U14, U27; e2e `damagedFileKeptAsideToastPageOne`, `newerVersionUsesPageNeverWrites`, `saveFailedToastOncePerBook`, `badCallsRejectNothingChanges` | When the library's Recent list reads a damaged file, the file is kept aside at that moment, not when the book opens (plan spec problem 4, accepted) |

Security and rules checked:
- The preload adds only two named invokes, and both handlers check `fromPage`.
- `book-state:load` checks the identity and F-001's access list; `recent:remove` checks the type.
- Log lines carry the first 8 characters of the key and never a path; the e2e checks `main.log`.
- `recentBooks` is main-only: it isn't a renderer field (U20).
- The reading-position file goes through `createSavedFile` with `patch`.
- `flushAll()` is part of `quitAfterFlush`.
- No new dependency.

### Findings
1. **Flaky AC-3 e2e: the "before" listing of the `books` folder is taken while another book's file is still being written** (blocking. The fix is in the test file, so the tester makes it. No app change and no new failing test are needed)
   - Where: `e2e/recent.spec.ts:174` (`const listing = await booksListing(userDataDir)`), checked at `:206`
   - Problem: the test waits only for the file of `java precisely.pdf` (`expectSavedPage`, `:172`). But opening `one-page.pdf` just before that (`:171`) also writes that book's file with F-023's atomic save. In this run the listing was taken in the middle of that write:
     - expected (the "before" listing): `["08654b….json", "ac00974a….json.tmp"]`
     - received: `["08654b….json", "ac00974a….json"]`

     The final state is correct (removing the card left the files alone); the "before" listing is what's wrong. The test will fail again at random, including in the release gate's full run.
   - Suggested fix: before taking `listing`, also wait until the file of `one-page.pdf` holds page 1 (`expectSavedPage(userDataDir, generated('one-page.pdf'), 1)`), or poll until the listing has no `.tmp` entry. Don't change the assertion itself: it proves the files weren't touched.

2. **The "Missing" badge text has less than 4.5:1 contrast in Light and Sepia** (non-blocking; needs a spec decision)
   - Where: `src/renderer/src/features/library/library-card.tsx:172`
   - Problem: `--warning` text on `--surface-raised` at `--text-xs` gives 3.4:1 in Light (#C27C0E on #FFFFFF) and 4.3:1 in Sepia. Dark gives 8.2:1. The builder did what the spec's UI section says, so the problem is in the spec and the tokens. `tokens.md` doesn't list this pair.
   - Suggested fix (the learner decides): keep the icon in `--warning` and show the word in `--text`, or add a darker warning token for text.

3. **The start screen doesn't show Recent when there are no library folders** (non-blocking)
   - Where: `src/renderer/src/features/library/library-screen.tsx:25` (not changed by this branch)
   - Problem: plan spec problem 3 said to show the library view when there are folders *or* Recent books, but this wasn't built. Example: the reader has no library folders and the last book was moved, so F-026 has nothing to reopen. With no book open, they get F-001's empty state and can't reach Recent until they open a book. (The library shown over an open book does show Recent.)
   - Suggested fix: in `LibraryScreen`, show the empty state only when both `scan.folders` and `recent` are empty.

4. **Every new scan drops every card's image, and a cover being made again can wait forever** (non-blocking)
   - Where: `src/renderer/src/features/library/library-card.tsx:67` and `:83`
   - Problem:
     - The condition at `:67` changed from "a newer scan says the cover is `missing`" to "any newer scan". Showing the library always starts a scan, so every show, and every Rescan, reads every visible cover again and makes it shimmer briefly. The image's `onError` handler already covers the backlog item (a cached cover that can't be decoded).
     - If a scan arrives while a cover is being made again, the cover queue and the made covers are reset. `remaking` stays true and `made` stays null, so that card shimmers for the rest of the session.
   - Suggested fix: go back to F-011's condition (keep `onError` for the backlog item), and reset `remaking` when the scan changes.

### Fixed since the previous round
- (first round)
