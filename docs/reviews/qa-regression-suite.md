# QA: regression suite (analysis, 2026-12-25)

Goal: a short, trusted list of existing e2e tests, at least one per built feature, under 5 minutes, that
becomes the main check. The full e2e suite runs only when the learner says so, after a command has
confirmed that the suites hold the tests of every new feature.

## Measurements before any change

| What | Number | Source |
|---|---|---|
| Runnable e2e tests (no `@package`, no `@slow`) | 514: 483 parallel, 31 serial | `playwright test --list` at `a7cad34` |
| Older full run, 1 worker | 467 passed, 23.8 min | main session's saved output, before F-038, F-039, F-045 and F-047 |
| Built features | 43 (42 `done`, F-047 `in-review`) | `status:` in `docs/features/` |
| Built features with an AC without a test | 0 | `check-ac` on every spec |
| Built features missing from the draft list | 1 (F-000) | draft list, 64 names |
| Regression cases or a check for them today | none | |

I ran a trial list of 77 (the draft plus 13), then 73 of them, with 2 workers for ordinary tests and then
1 for timing tests. **Team C's processes were running each time**, so these are not quiet timings.

| Pass | Tests | Result | Total |
|---|---|---|---|
| 1 | 77 | all passed | 5.2 min |
| 2 | 77 | 1 failed: `F001_AC6_replaceViaSecondLaunch` | 6.3 min |
| 3 | 77 | 1 failed: `F031_AC3_invalidAndNewerBackupsChangeNothing` | 5.8 min |
| 4 | 73 | all passed | **3.6 min** |

- The final list is these 73 minus `testReadPdf_rejectsOutsidePaths` (0.02 s): it checks a reader that exists only for
  tests, so it protects nothing a reader uses. **Each of the 72 passed in all 4 passes.** No quiet timing exists yet; the Prove stage should take one.
- In the old one-worker run, 67 of the 72 add up to 200 s; the other 5 are newer.
- The same test varied up to about 10 times between passes (`F043_AC2`: 2.8, 27.4 and 6.1 s). The default test
  limit is 30 s, so a heavily loaded laptop can fail a good test.

### The two failures
Both look like test waits that are too short under load, not app faults. I did not reproduce them alone.
- `F001_AC6_replaceViaSecondLaunch`: "the second process did not exit within 10 s", a fixed limit in
  `e2e/helpers/launch.ts:184`. `F000_AC7_secondLaunchHandsPathToRunningWindow` has the same limit
  (`e2e/single-instance.spec.ts:74`) but passed 4 of 4. It is F-000's only e2e test. Watch it.
- `F031_AC3_...`: `titles/titles.json` differed between the "before" and "after" copies
  (`e2e/backup-restore.spec.ts:271`). Likely cause: the app saved book titles after the "before" copy.

Both stay in the full suite, unchanged. For the backlog: wait for the titles file before the "before" copy.

## Proposals (no decision needed)

### 1. The list: `e2e/regression.json`, 72 cases
Take the names from "The list" below. The engineer checks each reason against the test's body.

- Added to the draft (9): F-000's only e2e test, five saved-data cases, a restore case, a two-page
  highlight save and a link question security case.
- Left out: the two failures above; `F039_AC5_savedFileCases` (four starts, up to 24.7 s; `F039_AC1` keeps the
  restart case); `F043_AC5_settingsRowSavedAcrossRestart` (up to 24.9 s; `F005_AC2` and `F022_AC3`
  keep settings over a restart).
- Lost protection: none in the full suite. The short suite does not cover those rules.
- Four cases are in specs Team C is editing (`themes`, `look`, `link-dialog`). Its changes there are colour values
  only, and F-052's spec keeps `F005_AC3_darkPagesAndInterface` as written, so the names stay.

### 2. The runner: `scripts/run-regression.mjs`, `scripts/lib/regression-list.mjs`
Keep the draft's shape. Its `--grep` pattern and the two-step run (parallel, then serial) worked in my passes, and
npm was thought to pass a reason with quotes, `&` and `|` through intact (wrong: see proof round 1). Fix these before use:

| Draft problem | Fix |
|---|---|
| The fresh-build check looks only at `out/main/index.js`. A failed page build leaves a new main and an old page. | Compare the **oldest** of `out/main/index.js`, `out/preload/index.js`, `out/preload/link-dialog.js`, `out/renderer/index.html` and `out/renderer/link-dialog.html` |
| It looks only at `src/`, and counts unit tests there as app code | Add `electron.vite.config.ts`, `vite-plugins/`, `resources/`, `package.json`; ignore `*.test.ts` |
| A listed test that is skipped would count as passed | Refuse a test whose `expectedStatus` in Playwright's JSON list isn't `passed`; after a run, any skipped test fails the suite |
| A case can sit under the wrong feature, so a feature looks covered when it isn't | A name that starts with `F0xx_` must be listed under that feature |
| No way to say "this feature cannot have a case" | A feature's value may be a reason (text) in place of its cases. `withCase` must then replace the text; the draft's `...list[feature]` would spread it into letters |
| Two tests start the app without test mode and show a window (`testMode_offInNormalRun`, `F023_AC3_testFieldsAbsentInNormalRun`) | Refuse both names, with the reason |
| `BOOK_READER_FULL=1` in the shell would bring in `@slow` tests | Remove it from the environment of the child process |

npm scripts: `test:regression` = build, then the runner; `regression:add` = build, then the runner with `--add`.

- Check names against Playwright's list, not `findTestNames`: that reads source text and misses 3 of the
  72 whose names are built from a template (`..._ltr`, `..._ltr_fitSpread`).
- Unit tests, one per rule: exact-name pattern (a longer name must not match), unknown name, name used twice,
  listed twice, empty reason, wrong feature, skipped test, visible-window test, text in place of cases,
  adding to a feature that has a reason, order of features, build freshness (as a pure function on times).
- Try `regression:add` with a failing test and check that the list is unchanged.

### 3. The check before a full run: `scripts/check-suites.mjs`
- `npm run check-suites` fails and names every built feature with no regression case and no reason, every
  built feature with an AC without a test, and every listing problem of proposal 2.
- "Built" = status starts with `done`, or is `in-review` or `in-progress`. `draft` and `ready` are not built.
  Any other or missing status fails, so a typing mistake can't hide a feature.
- Move check-ac's file search and AC comparison into `scripts/lib/` and let both commands use it. The output
  and exit codes of `check-ac` stay the same.
- `npm run test:full` = `check-suites`, then build, then
  `playwright test --grep-invert @package`; extra options such as `--workers=1` still work.
- Keep `test:e2e` as it is: the pipelines use it for a few specs at a time, often before the feature's
  tests are complete.

**Limit:** the check proves that a test with the right name exists, not that it is strong. The broken-code
check does that.

### 4. For the main session afterwards
- `npm run test:e2e` with no spec list still starts the whole suite without the check. Point the full run in
  `.claude/workflows/feature-pipeline.js:233`, and the full-run text in `CLAUDE.md`, to `test:full`.
- Add "run `regression:add` for the new feature" before the merge step.
- `F018` cases test start options, not the installed app. The `@package` test stays a release check.
- Run only one regression run at a time across teams where possible.

I do not propose a longer test limit or automatic retries: both could hide a real fault.

## Decisions for the learner
None. No test is removed, merged or changed, and no limit is loosened.

## For the Prove stage
1. Three passes in a row of the 72, with a timing on a quiet laptop.
2. Break the app in a copy, one area at a time, and run the **whole** list, not only the matching case:

| Area | Break | Case that should fail |
|---|---|---|
| Saved highlights | the add is never written | `F007_AC1`, `F008_AC1` |
| Damaged file | it is overwritten, not kept aside | `F007_AC6`, `F012_AC4`, `F023_AC4` |
| Last page | no save when the window closes | `F026_AC1` |
| Backup | restore skips the highlights | `F050_AC5` |
| Security | `window.open` allowed; page script can answer the link question | `F025_AC1`, `F028_AC3` |
| Right to left | arrow keys not mirrored | `F004_AC2` |
| Theme | Dark leaves pages light | `F005_AC3` |
| Search | Enter doesn't move to the next match | `F014_AC1` |
| Zoom | highlight drawn at the old size after a zoom | `F032_AC5` |

3. Break the commands too: an old build, a removed case, a new `done` spec without a case, a renamed test,
   a skipped test. Each must stop with a clear message.

## The list
| Feature | Test | Protects |
|---|---|---|
| C-001 | `C001_smoke_windowTitleAndNoConsoleErrors` | the app starts with its title and no console errors |
| F-000 | `F000_AC7_secondLaunchHandsPathToRunningWindow` | a second start hands its file to the open window |
| F-001 | `F001_AC2_dialogOpensBook` | a book opens from the file dialog |
| F-001 | `F001_AC3_dropOpensBook` | a book opens by drag and drop |
| F-001 | `F001_AC5_damagedKeepsOpenBook` | a damaged PDF leaves the open book in place |
| F-002 | `F002_AC1_quickBookRendersSharp` | pages are drawn sharp |
| F-002 | `F002_AC3_networkBlockReportsAttempts` | network requests are blocked and counted |
| F-002 | `F002_AC4_scriptedPdfRunsNoScript` | a script inside a PDF never runs |
| F-003 | `F003_AC4_sidesAndDirectionToggle` | pages sit on the right side in both reading directions |
| F-004 | `F004_AC1_keysTurnSpreadsLtr` | keys turn pages, left to right |
| F-004 | `F004_AC2_rtlKeysAndButtons` | keys and buttons turn pages, right to left |
| F-004 | `F004_AC5_goToPageByNumber_bothDirections` | go to a page by number |
| F-005 | `F005_AC2_sepiaSurvivesRestart` | the theme is kept over a restart |
| F-005 | `F005_AC3_darkPagesAndInterface` | Dark darkens pages and interface |
| F-006 | `F006_AC1_fitWidthAndFitSpread_bothDirections` | fit width and fit spread |
| F-006 | `F006_AC4_scrollAndPageWhenZoomed_bothDirections` | scrolling and paging while zoomed |
| F-007 | `F007_AC1_addSavedReloadedRemovedRestored` | highlights are saved, reloaded, removed and restored |
| F-007 | `F007_AC6_damagedFileKeptAside` | a damaged highlights file is kept aside |
| F-008 | `F008_AC1_keyHAndRestart` | H highlights text and it survives a restart |
| F-008 | `F008_AC4_selectDeleteUndo` | delete a highlight and undo |
| F-008 | `F008_AC5_visibleAndReadableInEveryTheme` | highlights stay visible and readable in every theme |
| F-008 | `F008_AC6_survivesKill1sAfter` | a highlight survives a forced stop one second later |
| F-009 | `F009_AC1_highlightButtonAddsAndSurvivesRestart` | an area highlight survives a restart |
| F-010 | `F010_AC2_clickRowJumpsAndSelects_ltr` | a click in the highlights panel jumps to the highlight |
| F-010 | `F010_AC3_undoRestoresRowInOrder` | undo puts a panel row back in its place |
| F-011 | `F011_AC3_clickAndEnterOpenABookFromTheLibrary` | a book opens from the library |
| F-011 | `F011_AC4_removeFolderLeavesFilesAndSavedDataUntouched` | removing a folder deletes no files or saved data |
| F-011 | `F011_AC5_badLibraryCallsRejectAndChangeNothing` | bad library calls are refused and change nothing |
| F-012 | `F012_AC1_killAfterTurnReopensAtPageAndOtherBookKeepsItsPage` | each book keeps its page after a forced stop |
| F-012 | `F012_AC2_recentOrderLabelsBarsAndClick` | recent books: order, progress and opening |
| F-012 | `F012_AC4_damagedFileKeptAsideToastPageOne` | a damaged reading-place file is kept aside, with a message |
| F-013 | `F013_AC2_clickAndEnterJumpAndMarkCurrent` | the contents panel jumps and marks the current entry |
| F-014 | `F014_AC1_ctrlFSearchStepWrapEscape` | search: find, step, wrap round, close |
| F-016 | `F016_AC1_swatchHAndDigitPickColorAndSurviveRestart` | highlight colours are picked and survive a restart |
| F-016 | `F016_AC3_noteTypeSaveCloseBadgePanel` | a note is saved and shown in the panel |
| F-017 | `F017_AC1_exportFile` | highlights export to a file (kept; after round 2 the test waits for the second write) |
| F-018 | `F018_AC2_launchPdfOpensInsteadOfLastBook` | starting with a PDF opens it, not the last book |
| F-019 | `F019_AC1_readsShownSpreadFirstAccuratelyAndCaches` | scanned pages are read correctly and kept |
| F-020 | `F020_AC1_highlightCopyRotateRestart_bothDirections` | copy and highlight on scanned pages, over a restart |
| F-021 | `F021_AC1_toggleSavesFileReopenByDialogAndCard` | reading direction is saved for each book |
| F-022 | `F022_AC1_panelOpensClosesAndBlocksKeys` | the settings panel opens, closes and blocks reading keys |
| F-022 | `F022_AC3_defaultDirectionNextBookAndRestart` | the default direction reaches the next book and survives a restart |
| F-023 | `F023_AC1_boundsRestoredAfterRestart` | window size and place survive a restart |
| F-023 | `F023_AC3_twoQuickPatchesSurviveRestart` | two quick settings changes are both saved |
| F-023 | `F023_AC4_damagedFilesKeptAsideDefaultsTwoToasts` | damaged settings and session files are kept aside |
| F-023 | `F023_AC6_firstCrashReloadsWithToast` | the page reloads after a crash |
| F-024 | `F024_AC1_turnsArePrerendered_bothDirections` | the next pages are drawn before the turn |
| F-025 | `F025_AC1_windowOpenAndNewWebContentsBlocked` | no page can open a new window |
| F-025 | `F025_AC2_internalLinksFollowed_ltr_fitSpread` | links inside a book are followed |
| F-026 | `F026_AC1_closeRightAfterPageTurn` | the last page turn is saved when the app closes at once |
| F-027 | `F027_AC1_cardsShowTitlesAndTooltips` | library cards show clean book titles |
| F-028 | `F028_AC2_eachAnswerClosesAndOnlyOpenOpens` | a web link opens only after the answer Open |
| F-028 | `F028_AC3_pageScriptCannotAnswerOrChangeTheQuestion` | page script cannot answer the link question |
| F-029 | `F029_AC1_pairSavedInOneSave_ltr` | a highlight over two pages is saved as one pair |
| F-029 | `F029_AC3_colourNoteDeleteUndoActOnPair` | colour, note, delete and undo act on both parts |
| F-030 | `F030_AC1_reconnectsMovedBook` | a moved book is found again with its data |
| F-030 | `F030_AC4_newerSavedDataIsReadOnly` | data from a newer version is not changed by a move |
| F-031 | `F031_AC1_backsUpEverything` | a backup holds every saved file |
| F-032 | `F032_AC5_textHighlightAndSearchMarkAlignOverDetail` | highlights and search marks stay in place when zoomed |
| F-033 | `F033_AC2_lookRadiosKeyboardAndRestart` | the chosen look survives a restart |
| F-035 | `F035_AC1_searchSelectionButtonAndKeyThenRejectToast` | web search for selected text, and its error message |
| F-036 | `F036_AC1_foundButtonAndKeyThenShowMore` | the meaning of a word is shown |
| F-037 | `F037_AC2_backReturnsAndWalksTrail` | Back returns through earlier places |
| F-038 | `F038_AC4_clickAndShownSpread` | a click on the page bar jumps |
| F-039 | `F039_AC1_addRemoveAndRestart` | bookmarks are added, removed and survive a restart |
| F-039 | `F039_AC2_panelRowsJumpAndBack` | a bookmark row jumps, and Back returns |
| F-040 | `F040_AC3_goToWithOffsetBothDirections` | go to a page with a page number offset |
| F-043 | `F043_AC2_switchesWhileReading` | the evening theme switches while reading |
| F-045 | `F045_AC3_clickAndButtonJumpOnce` | a link preview jumps once |
| F-047 | `F047_AC1_nextWalksTheBook` | J walks through the highlights |
| F-050 | `F050_AC1_notebookListsBooksNewestFirst` | the notebook lists books, newest first |
| F-050 | `F050_AC5_backupThenRestoreShowsFiveAgain` | backup and restore bring the notebook back |
| F-052 | `F052_AC1_blackEverywhereBothLooks` | Black darkens pages and interface in both looks (added after round 2) |

## Proof round 1 (2026-12-25): changes requested

### Timing, the final 72 cases in the worktree
| Pass | Result | Total | Laptop |
|---|---|---|---|
| 1 | all passed | 4.2 min | Team C may have run tests: a Team C test run was seen just before |
| 2 | all passed | 3.8 min | not checked during the pass |
| 3 | all passed | 3.8 min | not checked during the pass |
| 4 | all passed | **3.1 min** | no other tests; the learner's own Book Reader window was open |

Before: no regression suite; an older one-worker full run took 23.8 min. The build is not in these times.

### Blockers
1. `package.json`, `regression:add`: the text of every case it adds is saved with carets
   (`plain words here` became `^plain^ words^ here^`, from PowerShell and from Git Bash). Seen on
   npm 12.2.0. The likely cause: npm escapes twice when the script's first command is a `.cmd` file, but
   the text goes to `node`. Starting the script with
   `node node_modules/electron-vite/bin/electron-vite.js build` saved the same text correctly in my copy.
2. `e2e/regression.json`, F-031: the reason is already damaged this way. It should read
   "a backup holds every saved file".

### Broken app, whole list each time
All breaks were made in a copy, in three groups. Every expected case failed, for the right reason.

| Break | Cases that failed because of it |
|---|---|
| No save of the last page when the window closes | `F026_AC1` |
| Arrow keys not mirrored, right to left | `F004_AC2`, `F021_AC1`, `F022_AC3`, `F024_AC1` |
| `window.open` allowed | `F025_AC1` |
| Enter doesn't move to the next match | `F014_AC1` |
| Restore skips the highlights | `F050_AC5` |
| A damaged file is deleted, not kept aside | `F007_AC6`, `F012_AC4`, `F023_AC4` |
| Dark leaves text pages light | `F005_AC3`, `F008_AC5`, `F043_AC2` |
| Highlights keep their first size | `F032_AC5`, `F020_AC1`, `F008_AC6` |
| Page script can change the link question's address | `F028_AC3` |
| Highlights never written | `F007_AC1`, `F008_AC1`, `F008_AC4`, `F008_AC6`, `F009_AC1`, `F016_AC1`, `F016_AC3`, `F020_AC1`, `F029_AC1`, `F029_AC3`, `F030_AC1` |
| Cancel opens the link | `F028_AC2`, `F028_AC3` |

- For the arrow-key group I read the error lines, not each full trace; `F021`, `F022` and `F024` are matched to it by
  what they test.
- One failure had no matching break: `F024_AC1_turnsArePrerendered_bothDirections`, in the third group ("page 2
  before pressing ArrowRight": loading). It then passed 12 of 12 alone and in all 4 passes. It turns a page every
  500 ms, so a slow moment can fail it. Watch it; `F024_AC7` could be a replacement, but I did not try it.
- The first round of breaks was thrown away: the test reader refuses real books behind a junction, so those
  tests failed for the wrong reason. A copy needs a real copy of `test-fixtures/books`, not a junction.

### Broken commands
| Break | Result |
|---|---|
| Source newer than the build; a built page missing | the runner stops, exit 2, and names the file |
| The build fails | `test:regression` stops, no test starts |
| A case removed | `check-suites` fails and names F-047 |
| A new `done` spec with no case and no tests | `check-suites` and `test:full` fail and name it, before any build |
| Status typed wrong; test renamed; test marked `test.skip` | `check-suites` fails and names it |
| A skip inside the test body | the runner fails: "was skipped" |
| `regression:add` with a failing test | not added, list unchanged |
| A text reason in place of cases | accepted, as planned |

### Other checks
- Build, typecheck, lint, unit tests, check-pins and check-suites pass.
- The branch changes no spec file or other existing test. `check-ac` keeps its rules; its code moved to `scripts/lib/ac-tests.mjs`.

## Proof round 2 (2026-12-25): changes requested

Both blockers of round 1 are fixed. One new blocker: a listed test fails at random.

### Blocker
`e2e/regression.json`, F-017: `F017_AC1_exportFile` failed **4 of 15** repeats in the worktree, 1 of 10 in my copy, and
once in a whole-list run. At `e2e/highlights-export.spec.ts:161` the test sees
`Effective Java - highlights.md.tmp`: after the second export it waits only for the save dialog, not for the
write to finish. A fault in the test, not in the app. Its earlier passes were luck.

Replace it with `F017_AC4_badArgsAndLog` (15 of 15 passed, up to 8.5 s): it exports with the button and reads the
file, and it failed when I made the app write an empty file. The short suite then no longer checks the export's exact
content or notes; the full suite still does. For the backlog: wait for the "saved" message before line 160.

### Timing
| Run | Result | Total | Laptop |
|---|---|---|---|
| 72 cases, `npm run test:regression` | all passed | **3.5 min** | no other tests; the learner's own Book Reader window was open |
| The branch merged with today's `main`, plus one F-052 case, in a copy | 1 failed: `F017_AC1` | 3.4 min | the same |

Round 1: 3.1 to 4.2 min. Before: no suite; an older one-worker full run took 23.8 min. Times leave out the build.

### Each case repeated
The other 71 cases ran 5 times each in the worktree: 70 passed 5 of 5. `F039_AC1_addRemoveAndRestart` passed 4 of 5
(the bookmark was not on disk within 1 s), then 20 of 20. That 1 s is F-039's own rule (AC-1), so the
limit is right; watch it. `F024_AC1`, watched since round 1, passed 5 of 5.

### Broken app, whole list each time (new areas)
Every break was noticed, for the right reason, and no other case failed.

| Break | Cases that failed |
|---|---|
| Saved bookmarks not loaded | `F039_AC1`, `F039_AC2` |
| Saved reading direction not loaded | `F021_AC1` |
| No reload after a crash | `F023_AC6` |
| Backup leaves out the titles file | `F031_AC1` |
| Window size not restored | `F023_AC1` |
| Back finds no earlier place | `F037_AC2`, `F045_AC3` |
| Library reads any path | `F011_AC5` |
| No word meanings | `F036_AC1` |
| Export drops notes | `F017_AC1` |
| Moving a book loses its highlights | `F030_AC1` |
| J stays on the same highlight | `F047_AC1` |
| Page bar click does nothing | `F038_AC4` |
| Page number offset wrong by 1 | `F040_AC3` |
| Web search sends 3 characters | `F035_AC1` |
| Left and right pages swapped | `F003_AC4` |
| Default direction ignored | `F022_AC3` |
| Notes not stored | `F016_AC3`, `F029_AC3` |
| Every number key picks the first colour | `F016_AC1`, `F029_AC3` |
| Contents marks the wrong entry | `F013_AC2` |
| Recent books in the wrong order | `F012_AC2` |
| Notebook oldest first | `F050_AC1` |
| Book's own title ignored | `F027_AC1` |
| Two-page highlights not paired | `F029_AC1`, `F029_AC3` |
| Read text of scanned pages not kept | `F019_AC1` |
| Fit width too narrow | `F006_AC1` |
| Theme and look not saved | `F005_AC2`, `F033_AC2` |
| A removed folder stays | `F011_AC4` |

`F029_AC3` stopped at its first error (the colour), so its note and pair checks were not reached.

### Commands
- `regression:add` from Git Bash and PowerShell saved a reason with a comma, `&`, `|`, brackets, `'` and `%` unchanged.
- `test:regression -- --feature F-010` ran only that feature's cases.
- The branch merges with `main` without conflicts. After the merge `check-suites` fails and names F-052, as it should.
  `F052_AC1_blackEverywhereBothLooks` was added in the copy (3 of 3) and the check then passed. Do the same after the merge.
- `test:full` was not run past `check-suites`.

### Other checks
Build, typecheck, lint, unit tests, check-pins and check-suites pass. No spec file or other existing test changed.
The copy used a real copy of `test-fixtures/books` (see round 1) and a junction for `node_modules`; both are removed and
the shared folders are intact.

## After round 2 (2026-12-25)

73 cases now. The changes below are not yet re-proved by the qa-analyst.

### The listed test that failed at random
`F017_AC1_exportFile` now waits for main's second `[export] saved` line, which is logged only after the file is
written and renamed. No assertion changed, no app code changed. It passed 30 of 30 (2 workers, 2.5 min). With the app
made to leave the `.tmp` file behind on the second save, it failed 3 of 3 on that file; the app was then restored and rebuilt.

### Code review blockers
| Blocker | Fix |
|---|---|
| The runner could report "all passed" for tests it never ran | it fails on an empty list, a case in neither project, and a total other than the number listed |
| A test that calls `test.fail()` counted as passed | a result must also be expected to pass; tried with a real run, which now fails |
| `mayRunFullE2E` let every QA agent run the full e2e | only Prove round 1, only through `npm run test:full` |

Also: `regression:add` reads the list again before writing and refuses extra arguments; `check-suites` names a
`draft` or `ready` spec that already has AC tests (none today); the QA lane copies the test books instead of linking
them; both QA briefs say that dropping or loosening a regression case needs the learner's yes. The new unit tests
for the first two blockers fail on the old code. The lane's number of rounds is unchanged: it waits for the learner.

### Results
| Check | Result |
|---|---|
| typecheck, lint, check-pins, build | pass |
| Unit tests | 1411 of 1411 |
| check-suites | 73 cases, every built feature covered |
| `test:regression`, pass 1 | 73 of 73, 3.4 min |
| `test:regression`, pass 2 | 73 of 73, 3.2 min |
| `F039_AC1_addRemoveAndRestart`, 20 repeats | 20 of 20 (1.3 min) |

Other programs running on the laptop were not checked, so the times are not quiet timings. The full e2e suite and
`@package` tests were not run.
