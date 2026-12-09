# Code review: F-001 Open a book

## Round 2 — 2026-11-21
Verdict: APPROVED (0 blocking, 5 non-blocking)

I reviewed `git diff 1a4e282..HEAD`: fc28fb8 (main session: spec edge case, Sepia token in
`tokens.md`, backlog), 71f7b41 (tester) and c136cb5 (builder), against the learner's decisions at
the end of round 1, the spec's AC-2 and UI sections, and the `ui-design` skill.

### Checks
| Check | Result |
|---|---|
| build | pass. Only lucide-react's `"use client"` notices, as before |
| typecheck (3 configs) | pass |
| lint | pass, no warnings |
| unit (`npm test`) | pass: 303/303 (34 files). The two new path cases sit inside `bookPath_checkRules`, so the count is unchanged |
| e2e (`npm run test:e2e`), run 1 | pass: 57/57. The alla-prima open took 219 ms, 0 indicator sightings (the "under 250 ms" branch was asserted) |
| e2e, run 2 | pass: 57/57. The alla-prima open took 269 ms, 0 sightings (in the no-claim band) |
| check-pins | pass |
| check-ac -- F-001 | pass: 7 of 7 ACs have a test |

No flake in either run: `F000_AC7_secondLaunchHandsPathToRunningWindow` passed both times (round-1
finding 6 stays on watch).

**Who changed what.** c136cb5 touches only `app.tsx`, `loading-indicator.tsx` and `styles.css`,
and no test file. 71f7b41 touches only tests and the e2e helper. Nothing was skipped or weakened:
the rewritten large-file test follows the learner's decision and now also checks that no toast
appears.

**Can the new and changed tests fail for the right reason?** As in round 1, I broke the code in a
copy of HEAD in a temp folder outside the repo (the two needed books copied in, `node_modules`
linked), then deleted the copy. The repo is unchanged.

| Mutation | Result |
|---|---|
| The rooted-path (`\book.pdf`) refusal removed from `checkPath` | `bookPath_checkRules` fails ("a rooted path with backslash and no drive: expected { ok: true, path: 'C:\book.pdf' }"). Round-1 finding 3 is closed |
| `app.tsx` reverted to round 1 (pill over the empty state) | `F001_ui_loadingDoesNotCoverHeading` fails ("the loading indicator covers the empty-state heading") |
| Same, plus the heading text changed | **every F-001 UI test passes** (finding 1) |
| `LOADING_DELAY_MS = 0` (indicator at once) | `F001_AC2_largeFileShowsLoadingIndicator`, run alone, fails in 2 of 3 runs (234 and 249 ms: "open took only … but the indicator appeared"); the third run took 310 ms and made no claim |
| Sepia `--text-muted` back to `#74624a` | `F001_ui_sepiaMutedTextContrast` fails (it compares the computed token with `#705e46`) |

**Does `F001_ui_loadingDoesNotCoverHeading` still guard anything?** Yes: it fails if the pill is
drawn over a visible heading again, which is the regression the learner asked to prevent. Today it
always takes its "heading hidden" branch, so in a passing run it only asserts that the indicator
is visible and the open succeeds. Its weak spot is that "hidden" and "not found" look the same
(finding 1).

**The large-file timing test.** The logic is sound. `ms` is measured in the page around
`hook.openPath`, so it is never shorter than the time the 300 ms timer had. Under 250 ms the timer
can't have fired; over 400 ms it must have. On this PC the open takes 219–331 ms, so the "over
400 ms" branch never runs here and the test can't catch "the indicator never shows". That is the
trade-off accepted in decision #1: `F001_AC2_loadingShownAfter300ms` (manual timer) and
`F001_AC2_loadingIndicator` (stubbed slow read) prove the indicator. The test keeps the real 61 MB
open through IPC and PDF.js.

**Sepia contrast.** `#705E46` gives 4.70:1 on `--reading-bg` (`#EADFC6`), 5.71:1 on `--surface`,
5.28:1 on `--bg` and 5.97:1 on `--surface-raised`. `styles.css` and `tokens.md` agree, and no
other file still has `#74624A`. In `sepia-empty.png` the hint reads clearly.

**The new empty-state/loading behavior** (`app.tsx:44-51`):

```
no book:   open starts ─► empty state ─300 ms─► pill only ─┬─ opened ─► page 1
                                                           └─ failed ─► empty state + toast
book open: open starts ─► page ─300 ms─► page + pill ─► new page, or same page + toast
```

- AC-2 and the UI section: the indicator still appears after 300 ms with the file name, and the
  toolbar's Open button stays (AC-2: "the toolbar shows the Open button"). The empty state is back
  whenever there is no book and nothing is loading. The spec doesn't ask the empty state to stay
  during loading, and hiding it was one of the two fixes offered in round 1.
- `{light,sepia,dark}-loading.png`: the pill sits alone in the center of the reading area in all
  three themes, with nothing behind it. Calm, and in line with the skill ("a spinner only for
  actions over 300 ms").
- A failed open: `fail()` → `finish()` → `setLoading(null)`, so the empty state comes back with
  the toast. Correct, but keyboard focus is lost (finding 3).
- A second open while one is loading: `open()` calls `stopLoading()` first, so the empty state
  comes back for 300 ms and then disappears again (finding 2). Latest-wins is unchanged.
- Drop and Ctrl+O while loading: both listen on `window`, so they don't depend on the hidden empty
  state. The drop zone overlay sits outside `<main>` and still shows.

### AC coverage
Unchanged from round 1 except AC-2: `F001_AC2_largeFileShowsLoadingIndicator` now passes and tests
the reworded edge case (329 pages, no error, indicator by measured time). All 7 ACs are
implemented and tested.

### Findings
1. **`F001_ui_loadingDoesNotCoverHeading` passes if the heading is renamed** (non-blocking)
   - Where: `e2e/open-ui.spec.ts:115-116`.
   - Problem: a `getByText('Pick a book to start reading')` that matches nothing is "not
     visible", so the overlap check is skipped. With the round-1 layout and a renamed heading,
     all three F-001 UI tests pass (mutation above). No other e2e test looks at the heading:
     `F001_AC1_emptyStateAndTitle` checks the button and the hint only.
   - Suggested fix: the tester asserts the heading is visible before starting the slow open, so
     the locator is proven to match. Then the "hidden, or not overlapping" check means something.
2. **A second open during a slow open makes the empty state flash back** (non-blocking, UI)
   - Where: `src/renderer/src/features/open-book/book-opener.ts:80` (`stopLoading()` at the start
     of every `open`), with `app.tsx:49`.
   - Problem: with no book open, open A is slow and the pill shows. Then the reader drops B. The
     pill goes, the illustration, heading and button come back for 300 ms, then B's pill replaces
     them. With a book open, the pill blinks off for 300 ms (that was already so in round 1). The
     spec only says the latest wins, so this isn't a spec breach, but it looks jumpy.
   - Suggested fix: when a newer open starts while the indicator is showing, switch the indicator
     to the new file name at once instead of hiding it and waiting another 300 ms (the reader has
     already waited longer than that). A unit test in `book-opener.test.ts` with the manual timer
     can pin it. Or leave it as it is: the learner decides.
3. **Keyboard focus is lost when a slow open from the big button fails** (non-blocking,
   accessibility)
   - Where: `src/renderer/src/app.tsx:49`.
   - Problem: a keyboard user presses Enter on "Open a book" and picks a file. If opening takes
     longer than 300 ms, the empty state unmounts, so the focused button is removed and focus
     falls to `<body>`. If the open then fails, a new button is mounted but not focused, and the
     next Tab starts from the top. In round 1 the button stayed mounted and kept focus. I found
     this by reading the code and didn't run it. Ctrl+O and the toolbar button still work.
   - Suggested fix: when the empty state comes back after a failed open and focus is on
     `<body>`, move focus to the "Open a book" button. Or keep the empty state mounted but hidden
     (`invisible`, `aria-hidden`) during loading, if Chromium keeps the focus there. Check which
     one works.
4. **`checkBookPath`'s doc comment still omits the rooted-path rule** (non-blocking)
   - Where: `src/main/book-files.ts:36-40`.
   - Problem: this is the second half of round-1 finding 3. The comment lists the checks in
     order, but not "a rooted path without a drive (`\book.pdf`, `/book.pdf`) → 'unreadable'".
     The inline comment at lines 24-26 explains the rule and the test now covers it, so this is
     documentation only.
   - Suggested fix: the builder adds that case to the list the next time it touches the file.
5. **Two small text slips from fc28fb8** (non-blocking, for the main session)
   - Where: in this file, under "Learner's decisions", decision #3/#4: the `\b` of `\book.pdf`
     was written as a backspace control character (byte 0x08), so it shows as "ook.pdf". In
     `docs/backlog.md:17`, "…finding 6) F-001 adds…" lacks a full stop between the two sentences.
   - Suggested fix: retype `\book.pdf` and add the full stop.

### Fixed since the previous round
- 1, the large-file e2e test: fixed (spec reworded; the test times the open; it passed in both
  runs)
- 2, Sepia drop hint below 4.5:1: fixed (`#705E46`, 4.70:1 on `--reading-bg`; test added)
- 3, no test for the `\book.pdf` refusal: fixed (two cases in `bookPath_checkRules`, proven by
  mutation). The doc-comment half is still open (finding 4)
- 4, the pill covers the heading: fixed (the indicator replaces the empty state). See findings
  1-3
- 5, `.lnk` real-drag check: moved to the Gate 2 click-through (learner decision)
- 6, F-000 AC-7 flake: on watch. It didn't recur in two full runs
- 7, the test allow-list keeps the path as written: in the backlog's F-018 test-mode item
- 8, backlog upkeep: done (the check-ac and subscribe-once items are removed, the network item now
  points at the log file in F-023, and F-001's test-mode additions are listed)

## Round 1 — 2026-11-20
Verdict: CHANGES REQUESTED (2 blocking, 6 non-blocking)

I reviewed `git diff main..HEAD` on `feature/F-001-open-book`: 72e32fd (tester: failing tests,
shared contracts in `src/shared/ipc.ts` and `src/shared/e2e.ts`) and 3833a08 (builder), against
the spec (status `in-review`, with the learner's UI decisions), the plan, `CLAUDE.md` and the
`ui-design` skill.

Both blocking findings need a decision from the learner rather than a code fix: one is a spec
edge case that this PC's speed can't meet, the other is a token pair that the design skill
itself prescribes.

### Checks
| Check | Result |
|---|---|
| build | pass. Only lucide-react's `"use client"` notices, as before |
| typecheck (3 configs) | pass |
| lint | pass, no warnings |
| unit (`npm test`) | pass: 303/303 (34 files) |
| e2e (`npm run test:e2e`) | **fail**, two full runs. Run 1: 53/55 (`F001_AC2_largeFileShowsLoadingIndicator`; `F000_AC7_secondLaunchHandsPathToRunningWindow`, intermittent, see finding 6). Run 2: 54/55 (only the large-file test) |
| check-pins | pass |
| check-ac -- F-001 | pass: 7 of 7 ACs have a test |

**Who changed what.** 3833a08 touches no test file. It changes only source files, the spec's
`status`, `scripts/lib/test-names.mjs` (plan step 1) and `env.d.ts` (a type declaration). No test
was weakened or skipped.

**Can the new tests fail for the right reason?** I checked by breaking the code in a copy of HEAD
in a temp folder outside the repo, with junctions to `node_modules` and `test-fixtures/books`.
I deleted the copy afterwards and the repo is unchanged. Each mutation below makes the named
tests fail:

| Mutation | Fails |
|---|---|
| No stale check after `readBook` | `F001_AC6_staleReadResultIsDropped`, `F001_AC6_supersededFailureIsSilent` |
| No stale check after `loadDocument` | `F001_AC6_latestWinsEarlierFinishesLast/First`, `F001_AC6_sameBookWhileAnotherLoads` |
| Previous document destroyed before `setOpen` | `F001_AC6_previousDocumentDestroyedOnce` |
| No same-book check | `F001_AC6_sameBookChangesNothing`, `F001_AC6_sameBookWhileAnotherLoads` |
| No `finish()` on failure | all 6 `F001_AC5_failuresKeepOpenBook` cases |
| Loading timer ignores "latest" | `F001_AC2_loadingTimerOfStaleRequestSetsNothing` |
| Dialog re-entry allowed | `F001_AC1_dialogCancelChangesNothing` |
| Allow-list check removed (main) | `bookPath_checkRules`, `readBook_refusedPathsNeverReachTheDisk` |
| `%PDF-` check removed | `F001_AC5_readBookResults` (zero bytes, text) |
| 512 MiB cap removed | `F001_AC5_readBookResults` (size over the limit) |
| Subscribe-once guard removed | `F001_AC7_subscribesOnceAtStartup` |
| Test allow without the roots check | `testAllowOpenPath_onlyFixturesAndTemp` |
| Ctrl+Shift+O accepted | `F001_AC1_openShortcutIsCtrlO` |
| Folder accepted as a drop | `F001_AC4_checkDropRules` (a folder named like a PDF) |
| e2e: preload never sends `book:allow-dropped` | `F001_AC3_dropOpensBook` (book stays `null`) |
| e2e: test hook installed without `BOOK_READER_E2E` | `testMode_offInNormalRun` (`__bookReaderTest` is `object`) |
| The `\book.pdf` refusal removed | **nothing fails** (finding 3) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | e2e `F001_AC1_emptyStateAndTitle`, `F001_AC1_buttonsAndCtrlOUsePdfFilter`; unit `F001_AC1_dialogOptionsHaveSinglePdfFilter`, `F001_AC1_openShortcutIsCtrlO`, `F001_AC1_ctrlOListenerOpensDialog`, `F001_AC1_dialogCancelChangesNothing` | The filter is checked for all three routes (big button, Ctrl+O, toolbar) |
| AC-2 | yes | e2e `F001_AC2_dialogOpensBook`, `F001_AC2_loadingIndicator`, `F001_AC2_namesWithSpacesAndUpperCase`, `F001_AC2_largeFileShowsLoadingIndicator` (**failing**); unit `F001_AC2_loadingShownAfter300ms`, `F001_AC2_windowTitle`, `F001_AC2_setOpenStartsAtPage1`, `F001_AC2_titleFollowsStore` | The 300 ms rule is proven with a manual timer, and in e2e with a stubbed slow read. Finding 1 covers the large-file test |
| AC-3 | yes | e2e `F001_AC3_dropOpensBook` | Real drop path through CDP: `webUtils` path, then `book:allow-dropped`, then `book:read`. URL unchanged, one window, nothing blocked |
| AC-4 | yes | e2e `F001_AC4_dropNonPdfShowsMessage`, `…ShortcutShowsMessage`, `…FolderShowsMessage`, `…SeveralFilesShowsMessage`; unit `F001_AC4_checkDropRules`, `F001_AC4_rejectedDropShowsMessage`, `F001_AC4_dropWithoutPathShowsMessage`, `F001_AC4_dropMessage` | `.lnk` is only tested with a synthetic drop (finding 5) |
| AC-5 | yes | e2e `F001_AC5_notPdf/damaged/password/unreadableKeepsOpenBook`, `F001_AC5_ownerPasswordOpens`; unit `F001_AC5_pdfHeaderCheck`, `F001_AC5_readBookResults`, `F001_AC5_openErrorMessages`, `F001_AC5_failuresKeepOpenBook` | Exact message text, page 40 kept, title unchanged |
| AC-6 | yes | e2e `F001_AC6_replaceViaButton/CtrlO/Drop/SecondLaunch`, `F001_AC6_sameBookChangesNothing`, `F001_AC6_latestOpenWins`; unit `F001_AC6_previousDocumentDestroyedOnce` (the `destroy` spy, plan P2), latest-wins, same-book and path-rule tests | All four routes covered |
| AC-7 | yes | e2e `F001_AC7_storageNoticesStackNewestFirst`, `F001_AC7_noticeSentDuringReloadIsShown`; unit `F001_AC7_subscribesOnceAtStartup`, `F001_AC7_noticesNewestFirstUntilDismissed` | Notices stay with no timers; newest first in the DOM |

### Findings
1. **The e2e suite is red: `F001_AC2_largeFileShowsLoadingIndicator`** (blocking: a check
   fails; the learner decides, not a code defect)
   - Where: `e2e/open-book.spec.ts:123-136`; spec Edge cases, "Large files: the 61 MB alla-prima
     PDF shows the loading indicator".
   - Problem: in both of my runs the indicator never appeared ("the loading indicator never
     appeared", 0 sightings), and the book opened with 329 pages. The builder measured
     264–273 ms once Windows has the file cached, under the 300 ms threshold. The code does
     what AC-2 says:
     - the timer starts at the beginning of `open()` and covers both the read and the PDF.js
       load (`book-opener.ts:86-88`);
     - `F001_AC2_loadingShownAfter300ms` proves the threshold with a manual timer;
     - `F001_AC2_loadingIndicator` proves the indicator in the real app with a stubbed slow
       read.

     The edge case assumes the 61 MB file always takes longer than 300 ms on this PC, and that
     isn't true with a warm disk cache. As written, the test checks the disk cache, not the
     code: it passes on a cold cache and fails on a warm one. Gate 2 needs every test green,
     so this has to be resolved before then.
   - Suggested fix (my recommendation for the learner):
     - Reword the edge case to what the app can promise. For example: "Large files: the 61 MB
       alla-prima PDF opens (329 pages); the loading indicator shows if opening takes longer
       than 300 ms".
     - Then the tester rewrites the test to match. It measures how long the open took, in the
       page, from the call to `openPath` until it returns:
       - Above about 400 ms, the indicator must have appeared, with the file name.
       - Below about 250 ms, it must not have appeared.
       - In between, no claim either way: that band absorbs timer and frame jitter.
       - In every case: 329 pages, no toast, no error.

       This still tests AC-2 both ways, and it keeps the useful part of the test: a 61 MB book
       goes through IPC and PDF.js. It doesn't weaken anything, because the 300 ms behavior
       stays proven by the two tests above.
     - Alternatives:
       - (b) Keep the spec as it is and make the alla-prima indicator a manual check at Gate 2
         on a cold cache (after a reboot), with the test removed. That loses the automated
         61 MB open.
       - (c) Delete the test and rely on the stubbed test. That loses the same coverage.

     I recommend against stubbing a delay into this test: the stubbed test already exists.
2. **Sepia: the drop hint is below 4.5:1** (blocking: ui-design accessibility rule)
   - Where: `src/renderer/src/features/open-book/empty-state.tsx:13` (`text-muted`), on
     `bg-reading-bg` from `src/renderer/src/app.tsx:43`.
   - Problem: "or drop a PDF here" is 16 px body text in `--text-muted` on `--reading-bg`. The
     ratios are Light 4.71:1, **Sepia 4.42:1** (`#74624A` on `#EADFC6`), and Dark 7.73:1. The
     skill asks for at least 4.5:1 in every theme and says new pairs must be checked.
     `tokens.md` lists `--text-muted` only against `--surface` (5.4:1 in Sepia). This is the
     first time text sits directly on `--reading-bg`. The builder followed the skill's own
     layout ("drop hint in `--text-muted`" in the reading area), so the cause is the token
     pair, not the code.
   - Suggested fix: the learner chooses.
     - (a) Darken Sepia's `--text-muted` in `tokens.md` and `styles.css`. For example,
       `#705E46` gives 4.70:1 on `--reading-bg`, 5.71:1 on `--surface` and 5.28:1 on `--bg`.
       Then record the reading-bg ratio in `tokens.md`.
     - (b) Have the builder put the empty state's text on a token background that already
       passes.

     I recommend (a): F-003's page indicator and other text will sit near `--reading-bg` too.
3. **The `\book.pdf` refusal has no test** (non-blocking)
   - Where: `src/main/book-files.ts:24-27`. The doc comments at `book-files.ts:36-40` and in the
     plan don't mention it.
   - Problem: the builder's extra check refuses a rooted path without a drive (`\book.pdf`,
     `/book.pdf`, which depend on the current drive). The check is right, but when I removed
     it, every test still passed. A later refactor could drop it silently.
   - Suggested fix: the tester adds `'\\book.pdf'` and `'/book.pdf'` (→ `unreadable`, fake fs
     never called) to `bookPath_checkRules`. The builder mentions the rule in the
     `checkBookPath` doc comment.
4. **The loading indicator covers the empty state's heading** (non-blocking, UI)
   - Where: `src/renderer/src/features/open-book/loading-indicator.tsx:6-8` (centered over the
     whole reading area); screenshots `test-results/f001-ui/{light,sepia,dark}-loading.png`.
   - Problem: when no book is open, the "Opening …" pill sits on top of "Pick a book to start
     reading". The heading shows half-hidden behind it, which looks like a layout glitch.
   - Suggested fix: while `loading !== null` and no book is open, show the indicator in place
     of the empty state's content, or hide the empty state's heading and hint. With a book
     open, the overlay on the page is fine.
5. **AC-4 `.lnk` is only tested with a synthetic drop** (non-blocking)
   - Where: `e2e/open-drop.spec.ts` (`F001_AC4_dropShortcutShowsMessage`) uses CDP
     `Input.dispatchDragEvent` with a file named `Book.pdf.lnk`.
   - Problem: a CDP drop never goes through the Windows shell. Whether a real Explorer drag of
     a shortcut hands Chromium the `.lnk` path, or the shortcut's target, isn't proven. If it
     were the target, a shortcut to a PDF would open the book, and AC-4 says nothing opens.
   - Suggested fix: add to the Gate 2 click-through: drag a real shortcut to a PDF from
     Explorer onto the window, and expect "Drop one PDF file to open it." If it opens the
     book, report it for a spec decision.
6. **`F000_AC7_secondLaunchHandsPathToRunningWindow` failed once** (non-blocking, watch)
   - Where: `e2e/single-instance.spec.ts:30`, "page.evaluate: Target page, context or browser
     has been closed", 5.5 s into the test, in my first full run.
   - Problem: it passed in my second full run and in 8 runs on its own (`--repeat-each`), so I
     couldn't reproduce it. Since F-001, the app itself subscribes to `onOpenPath` and opens the
     handed-over book next to the test's own listener. A connection to F-001 is possible, but
     I found no code path that closes the page.
   - Suggested fix: no change now. If it fails again, the tester looks at the trace before the
     builder changes anything.
7. **Test mode: the test allow-list keeps the path as written, not the checked real path**
   (non-blocking, test mode only)
   - Where: `src/main/ipc/test-allow-open-path.ts:12-14`.
   - Problem: `validateTestPdfPath` resolves links and checks the real path is inside
     `test-fixtures/` or `%TEMP%`, but `access.allow(input)` stores the path as written. The
     later read follows links again, so a junction swapped between "allow" and "read" could
     reach outside the roots. It applies only under `BOOK_READER_E2E=1`, and `%TEMP%` is a
     broad root already.
   - Suggested fix: add it to the F-018 test-mode backlog item rather than change it now.
8. **Backlog upkeep from the plan isn't done** (non-blocking, for the main session)
   - Where: `docs/backlog.md:20` (check-ac runtime skips: done in step 1) and `:23` (subscribe
     once: done by `startAppEvents`). Plan R8 also asks to reword the "record blocked network
     requests" item to "log file only (F-023)", and to list F-001's test-mode additions in the
     F-018 item (`window.__bookReaderTest`, `test:allow-open-path`, `setReadDelay`,
     `pushStorageNotice`).
   - Problem: the backlog still lists finished work.
   - Suggested fix: the main session updates `docs/backlog.md` as plan R8 says.

### The builder's deviations
- **`checkBookPath` refuses `\book.pdf`:** correct and safer. It needs a test (finding 3).
- **`flushSync` in the ResizeObserver callback** (`use-element-size.ts:25-29`): acceptable.
  - The callback runs outside React's render and effects, after layout and before paint. So
    the fitted page shrinks in the same frame as the window, and the 1-in-3 flake in
    `bookView_refitsOnResize` goes away.
  - The cost is one synchronous render per resize notification, which is small for one page.
  - F-003 can revisit this when spreads come.
- **`PageCanvas` keyed per document** (`first-page-view.tsx:64`): harmless. `PageCanvas` already
  starts a new request when `doc` changes. The key also drops the old canvas element, which the
  test `bookView_replacedWhenAnotherBookOpens` relies on.
- **Toolbar Open button `size="sm"`:** 32 px, which meets the minimum click target. It's the
  calmer choice for a 48 px toolbar.
- **The drop message is an error toast:** it fits the spec ("Errors and storage notices:
  toasts") and the skill (`--danger` icon, text, the reason).

### Checked, no finding
- **The allow-list** (`book-access.ts`, `book-files.ts:17-34`):
  - Every read passes the text checks and the allow-list before any disk access.
  - The key and the path that is read come from the same `win32.resolve`, so what is checked is
    what is read.
  - Aliases fail closed: `\\?\C:\…`, 8.3 short names, a different drive spelling and
    `\\.\` device paths all give a different key, so they are refused unless the user chose
    that exact spelling.
  - UNC paths are read only once chosen (learner decision R6). A page can't make main touch an
    unchosen UNC path, so there is no SMB or NTLM probe.
  - Case-insensitive keys only matter in folders with per-directory case sensitivity, which is
    negligible.
  - A file swapped later under an allowed name is read as the user's choice. The plan
    documents this (D4 identity comes in F-007).
- **`book:read`:**
  - The path is capped at 4096 characters, NUL is refused, and it must be absolute and end in
    `.pdf`.
  - Before reading: `stat` must be a file, and the size cap is checked; after reading, the
    length is checked again.
  - `%PDF-` must be at byte 0.
  - Logs carry codes only, never a path or bytes.
  - The sender must be the window's `webContents`, on all three handlers. There are no iframes
    or webviews, so a `senderFrame` check would add nothing today.
- **The trust boundary:** main-world JS can't reach `book:allow-dropped` (context isolation),
  and `getDroppedFilePath` returns `''` for a `File` built in JS. A compromised renderer
  process could still send `book:allow-dropped` itself. That limit comes with the spec's design
  (the drop path is known only in the renderer), and `.pdf` is still enforced.
- **Test-only surface:**
  - `__bookReaderMainTest.setReadDelay`, `pushStorageNotice` and `test:allow-open-path` are
    created only in the `testMode` branch of `index.ts`.
  - The renderer installs `__bookReaderTest` only when the preload exposed `bookReaderE2E`.
  - `testMode_offInNormalRun` covers the hook, the channel and the active allow-list. It fails
    when the gate is removed (mutation above).
- **Open-flow races:**
  - The newest request wins, and a stale request never touches the store or the toasts.
  - A superseded document is destroyed, and the previous one is destroyed only after `setOpen`.
  - Failures keep the open book and its page.
  - The loading timer is shared and cancelled by each new request.
  - Dialog re-entry is blocked.
- **Subscribe once:** `startAppEvents` runs at module level with a `WeakSet` guard, and never
  unsubscribes. The reload test shows a notice sent during a reload appears exactly once.
- **The `PageCanvas` contract:**
  - The size is 0 × 0 until both page 1's size and the area are known, so the page shows its
    loading placeholder and starts no render.
  - `pageNumber` 1 is guarded by `pageCount >= 1`.
  - A render still running on the destroyed previous document resolves `'cancelled'` (F-002),
    and the e2e tests record no `error` state.
- **Architecture:**
  - The logic lives in `lib/` and `main/` as pure functions with unit tests.
  - Only `pdf/` imports PDF.js. `book-opener` imports `pdf/errors` and `pdf/types` only.
  - No new dependency; versions stay exact.
- **UI checklist:**
  - Only token colors (Tailwind's default palette is dropped).
  - All five states appear in the Light, Sepia and Dark screenshots.
  - Shared `Button` and `Toast` in `components/ui/`, a visible focus ring, and text buttons
    (no icon-only buttons).
  - The toast icons pass 3:1 (warning on raised: Light 3.40, Sepia 4.28). Accent on accent-soft
    in the drop zone passes 3:1 for the icon and dashed border.
  - Reduced motion stops the spinner and the fade (global rule).
  - The messages name the file and the reason.

### Learner's decisions (2026-11-21)
- #1: the spec's edge case now reads "the 61 MB alla-prima PDF opens (329 pages, no error); the
  loading indicator shows if opening takes longer than 300 ms". The tester rewrites
  `F001_AC2_largeFileShowsLoadingIndicator` to time the open: over about 400 ms the indicator must
  have appeared, under about 250 ms it must not; always 329 pages and no error
- #2: Sepia `--text-muted` becomes `#705E46` (changed in `tokens.md`; the builder changes
  `styles.css`)
- #3, #4: fixed now (tester adds `\book.pdf` and `/book.pdf` cases; the loading pill must not cover
  the empty state's heading)
- #5: a real Explorer shortcut drag is added to the Gate 2 click-through
- #6: watch only
- #7, #8: backlog (done by the main session)

### Learner's decision (Gate 2, 2026-11-21)
Option (b): F-001 is `done`; round 2's non-blocking findings 1–4 go to `docs/backlog.md`
(finding 5 was fixed by the main session).
