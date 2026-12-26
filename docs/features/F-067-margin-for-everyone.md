---
id: F-067
title: Margin for everyone
release: v0.12
status: done
depends_on: [F-000, F-023, F-031, F-033, F-058, F-059, F-060, F-061, F-062, F-063, F-064, F-065, F-066, F-069, F-070, F-057, F-051]
---

Written 2026-12-26 by the product-owner agent from `docs/design/margin/plan.md` (F-067), against
`main` at `a8fd64d`. Read, not run: no test and no build was started for this spec. Gate 1: `ready`
the same day, no spec-review round (learner: "pushing this version as quickly as possible").
F-066 merged on 2026-12-26 (`46528a5`); "Check again before the build" at the end is done.

## User story
As a reader, I want the app to simply be the Margin book-on-a-desk, without a look to choose, so
that there is one calm app and nothing in Settings I never need.

Learner, 2026-12-25: "Yes I'm good with the UI design", "one look is fine for me" (question 1 of
`docs/reviews/po-decisions-margin.md`: Classic and Japanese are removed at F-067 and F-068). Step 10
of the Margin plan. **The reader's settings are saved data: nobody loses a theme, a library
folder, a shelf or any other setting because they once chose Classic or Japanese.**

## Build order and shared files
- **Alone.** After F-066 has merged. No other feature, and no backlog lane, runs beside it: it
  edits most files under `e2e/` (plan, "Never side by side").
- **F-068 stays a feature of its own** and follows at once (decision 3). F-067 deletes no old
  component, no CSS, no art and no package: after it the old looks are code nobody can reach.
- **Tier: hard** (Opus plan and review). The code change is small, but it touches how a saved
  field is read, and the bulk of the work is moving tests without making one weaker.
- **Plan first, then one signature.** The pipeline runs with `planOnly`. The plan holds the *move
  table* (below, "How the tests move"). The product owner signs it; then the build runs through.
- Files (the planner confirms):
  - App, small: `src/shared/themes.ts` (`LOOKS`, `DEFAULT_LOOK`, `LOOK_BACKGROUNDS`),
    `src/main/window.ts` (the start colour), `src/main/link-question/link-question.ts` (its
    fallback), `src/main/saved/app-files.ts` (comment only; the field stays),
    `src/renderer/src/features/settings/settings-controls.tsx` (the Look group goes),
    `features/themes/apply-theme.ts` only if the first paint needs it; their unit tests.
  - Tests: `e2e/helpers/*.ts`, most `e2e/*.spec.ts`, `e2e/regression.json`, one new file
    `e2e/margin-for-everyone.spec.ts`.
- **Not changed:** `src/shared/ipc.ts` channels, the preload, `settings.json`'s `schemaVersion`
  and its list of fields, `styles.css`, any component the old looks used (F-068), `package.json`.

### Stages (each one is committed and checked before the next)
| Stage | Work | Checked by |
|---|---|---|
| A | The switch: Margin is the default and the only valid look; the Look group leaves Settings; the new spec file for AC-1 to AC-4; the unit tests | typecheck, lint, unit tests, `e2e/margin-for-everyone.spec.ts` alone |
| B | The regression suite: the shared helpers work in Margin; every listed case passes; `regression.json` follows the rules below | `npm run test:regression` |
| C | Reader: navigation, scrubber, zoom, themes, evening theme, direction, fullscreen, back, page offset, paging, links, link peek, link question, meaning, web search, detail, OCR | each file of the stage run alone |
| D | Highlights, panels, search: the highlighter files, notes, colours, keys, export, chapters, Contents, Highlights, Bookmarks, search and its list | each file alone |
| E | Library and opening: library, covers, opening from the Library, Recent, titles, relocate, reopen, launch arguments, open, drop, book state, Notebook | each file alone |
| F | Settings and data: settings, backup and restore, Open with, saved files; then the old looks' own tests: `look.spec.ts` goes, the Classic halves of the Margin files go, `helpers/look.ts` loses its Classic and Japanese tables | each file alone; then `npm run test:regression` once more, typecheck, lint, unit |

Stages C to F share no spec file. After stage B a shared helper is only added to, never changed,
so the main session may give C to F to more than one builder if it wants the time back.

**Not a condition of the build or the merge** (learner, 2026-12-25): the full e2e run, the slow
run and the release gate. They come **after the merge, when the learner says so**. The packaged
smoke test opens visible windows: warn first. What they find goes to the fast lane.

## Scope
In:
- Margin is what every start shows: a first start, a damaged or missing `settings.json`, and a
  saved `look` of `classic`, `japanese` or `margin`
- The Look group leaves Settings
- A saved `look` of `classic` or `japanese`, in `settings.json` and inside a backup file, old or
  new: read as Margin, nothing else lost
- The window's colour before the first paint and the link question follow Margin
- The e2e suite and the regression suite run in Margin (the move table)
Out:
- Deleting the toolbar, the page pill, the card grid, the floating search box, the Settings
  dialog, the Japanese art, the Classic and Japanese CSS, Nunito (F-068)
- Removing the `look` field from `settings.json` (not in v0.12 at all: decision 1)
- Any change to what Margin looks like or does; a Margin bug found while moving a test is
  reported, not quietly fixed (see "A test that fails for a real reason"). Two were reported and
  are fixed here by decision 13: the selection pill's place and the reading direction's tooltip
- A message telling the reader the look changed (plan: "without a message or an error")
- The full e2e run, the slow run, the release gate (after the merge, on the learner's word)

## Acceptance criteria
- AC-1 (Margin without choosing): Given a user-data folder with no `settings.json`, and one whose
  `settings.json` is damaged (`{broken`), when the app starts, then `<html>` has
  `data-look="margin"` from the first painted frame, the window's colour before the first paint is
  Margin Light `#d5d7d3`, the rail (`nav[aria-label="Tools"]`) is shown and no toolbar (`header`)
  exists; and when I follow a web link in `outline.pdf`, the link question's view has
  `data-look="margin"`. The damaged file is kept aside exactly as F-023 AC-4 says.
- AC-2 (A saved Classic or Japanese): Given `settings.json` holding `look: "japanese"` (and, in a
  second run, `"classic"`) beside `theme: "sepia"`, `defaultZoom: "fit-width"`,
  `defaultDirection: "rtl"`, `highlightColor: "mint"`, `ocr: "off"`, `searchSite` not the default,
  `eveningTheme: "dark"` with two times, `marginNotes: true`, one library folder, one shelf and an
  unknown field `zz: 7`, when the app starts, then Margin is shown in Sepia with the window
  coloured Margin Sepia `#d8cdb4` before the first paint; no toast, no dialog and no `error` line
  in `main.log`; the library folder and the shelf are listed and every other setting above is in
  force; the file on disk is byte for byte unchanged and no `settings*.bak*` or kept-aside copy
  exists. When I then choose Dark in Settings, the saved file holds `look: "margin"`,
  `theme: "dark"`, `schemaVersion: 1` and every other field, `zz` included, as before.
- AC-3 (Backups, old and new): Given a backup file whose `settings.json` entry holds
  `look: "classic"` beside the settings of AC-2, and highlights for `two-pages.pdf`, when I restore
  it and the app restarts, then the restore is accepted with F-031's usual message, Margin is
  shown, and every other setting and every highlight is as in the backup. Given a backup I make
  with this app, when I restore it, then the same holds. Given a `settings.json` at
  `schemaVersion: 999` holding `look: "classic"`, when the app starts, then Margin is shown, the
  file is not written, and F-000's read-only message appears as today.
- AC-4 (No look to choose): Given the app, when I open Settings, then the Reading block holds
  Theme, Evening theme (with `From` and `To`), Default zoom and Default reading direction, in that
  order by `Tab` too; no group is named `Look`, and none of the texts `Classic`, `Japanese`,
  `Margin (preview)` or `Japanese changes the colours` is on the screen. When the page calls
  `saved:patch` for settings with `look: "classic"` or `look: "japanese"`, the call rejects and
  nothing changes in memory or on disk (F-023 AC-3's rule for an invalid value).
- AC-5 (The regression suite runs in Margin): Given the built branch, when
  `npm run test:regression` runs, then every case passes with no user-data folder seeded to
  Classic or Japanese; every feature that had cases in `e2e/regression.json` before has at least
  as many now, except F-033, whose entry is gone; F-067 has three (AC-2, AC-3's `F067_AC3_backupsOldAndNew` and AC-4; three since Gate 2, 2026-12-26: backups are saved data); each case that
  was replaced names a test that proves the same thing for the reader, and passed 3 times when
  added (`npm run regression:add`). `npm run check-suites` passes: F-033 counts as retired there
  (it is a built feature whose only case goes; the planner says how the script learns that), and
  `npm run check-ac -- F-067` passes.
- AC-6 (Every other test moved, none weakened): Given the move table signed by the product
  owner, when the branch is reviewed, then each `e2e/*.spec.ts` file has the fate the table gives
  it and passed when run alone; outside `e2e/margin-for-everyone.spec.ts` (AC-2, AC-3 and AC-4's
  refused patch) no file under `e2e/` writes or chooses `classic` or `japanese` as a look; and the diff of `e2e/` holds no new `test.skip` or
  `test.fixme` without a signed backlog line, no longer timeout, no wider tolerance, no added
  retry, and no removed assertion that the table does not name.

## Data and interfaces
- **`settings.json` keeps its shape: `schemaVersion` 1, the same fields, no migration** (decision
  1). `look` stays a known field with a default; only its valid values change: `LOOKS =
  ['margin']`, `DEFAULT_LOOK = 'margin'`. A stored `classic` or `japanese` is then an invalid
  value, and F-023 AC-3's rule, built and tested since v0.1b, does the rest: that one field reads
  as its default, every other field and every unknown field is kept, nothing is written at start,
  and the next ordinary save writes `look: "margin"`.
  - The log gets F-023's one `warn` line for the field at each start until that save
    (`"look" isn't valid; the default is used.`). It names no value and no path (D10). No toast.
  - CLAUDE.md: "renaming or removing a field, or changing its type" needs a bump. Nothing is
    renamed or removed, and the field is still one string; fewer strings are valid, which is the
    case the per-field rule was built for (as when a stored theme name is not known).
- **A backup** (F-031) carries `settings.json` as it is on disk, and a restore puts it back as it
  is in the file: no code in `src/main/data/` reads `look`. An old backup with `classic` and a new
  one with `margin` or with a not yet rewritten `classic` are all restored whole and read by the
  rule above. No change to the backup's `format`.
- `LOOK_BACKGROUNDS` keeps the Margin row. `windowBackground` and `DEFAULT_BACKGROUND_COLOR`
  (`src/main/window.ts`) use Margin; the link question's fallback (`link-question.ts`, today
  `'classic'`) is `'margin'`.
- `look` stays in `rendererFields` and in `Settings` (`src/shared/ipc.ts`): the renderer's
  `look === 'margin'` branches stay, always true, until F-068. No new IPC channel, no new store.

## UI
- Settings screen (F-064), Reading block: the Look group and its help line are gone; the rows
  below move up with the block's usual 0 px extra gap. Nothing else on any screen changes.
- States: none new. First start, loading, empty and error screens are Margin's own, as built.

## How the tests move
There are 92 spec files under `e2e/`: 12 `margin-*.spec.ts` that seed Margin themselves and 80
that started in Classic, the default. From F-067 a fresh start is Margin, so all 92 run in Margin.

**Four fates.** Every test gets exactly one; the default is *moved*.
| Fate | Meaning | Rule |
|---|---|---|
| Runs as it is | It never touches a control whose place or look differs | No edit. A failure is looked into, never edited away |
| Moved | It proves a behaviour that Margin still has, through a control that now sits elsewhere (rail, View menu, bottom bar, left panel, Search panel, pile and record, Settings and Notebook screens) | Same steps, same assertions, the Margin control. A number changes only where a Margin spec fixes another size (rail 56 px, bar 48 px, the larger fit page, panel on the left); the tolerance stays |
| Replaced | It proves something about a Classic-only thing (the toolbar row, the floating box, the dialog, a card) | Each of its assertions that is still true in Margin is found in a named Margin test, or is added to that test, **before** the old test goes. The table names the test and says so assertion by assertion |
| Removed | What it proves no longer exists and has no Margin counterpart | The table gives the reason. Nothing to replace |

**The move table** (in the plan): one row for every test that does not "run as it is": test name,
fate, the Margin control or the replacing test, reason. Nothing is replaced or removed without a
row. The product owner signs the table before the build (signed 2026-12-26, with conditions:
`docs/plans/F-067-plan.md` §5b). A row added later follows "What the builder may settle alone".

**Signed now.** These need no further decision:
| Test | Fate | Reason |
|---|---|---|
| `look.spec.ts`: `F033_AC1_startsClassicOrJapaneseFromTheSavedFile` | Replaced by this spec's AC-1 and AC-2 tests | A saved look still decides nothing wrong at start: now it must give Margin |
| `F033_AC2_lookRadiosKeyboardAndRestart` | Replaced by AC-4 | There is no look to choose; what remains to prove is that the choice is gone |
| `F033_AC2_newerSchemaLookIsSessionOnly` | Replaced by AC-3's `999` case and `F022_AC6_newerSettingsFileIsReadOnly` | The read-only rule lives on; the look part is gone |
| `F033_AC3_japanesePaletteEveryThemeAndLinkQuestion`, `F033_AC3_linkQuestionViewIsJapanese` | Removed | The Japanese palette is gone. Margin's colours are proved by F-058's token test, the link question by `F058_AC6_slipMessageAndLinkQuestion` |
| `F033_AC5_pagesAndHighlightsIdenticalInBothLooks` | Removed | One look: nothing to compare |
| `F033_AC6_libraryArtPerThemeAndEmptyState`, `F033_AC7_artIsLocalStaticAndHiddenUnderForcedColors` | Removed | The art can no longer be reached |
| `F058_AC1_chooseMarginAndRestart` | Replaced by AC-1 and AC-2 | Nothing to choose. Its 200 ms line in `docs/backlog.md` (QA team) closes with it |
| `F058_AC7_nothingMoves` | Moved: the Margin half stays whole (no toolbar, the panel at 56 px from the top, every rail button inside the window at 1280, 900 and 640 px). The switch to Classic and back goes | No Classic to switch to |
| `F061_AC7_classicToolbarBack` | Replaced by `F061_AC7_noToolbarEveryControlInMargin` in the same file (changed 2026-12-26, decision 9): no `header`; every control the toolbar held is on the rail, in the View menu, on the bar or (Open) on the Library; the book stays on its page. Only "the toolbar comes back" goes | F-061 AC-7 must keep a test, and "no control was lost with the toolbar" is worth proving. F-061 AC-7 is reworded in this branch |
| `F063_AC7_classicBackAndPictures` | Moved: the four pictures and "on the left" stay; the Classic half goes | As above |
| `F064_AC7_classicAndPictures` | Moved: the Margin half and its pictures stay | As above |
| `F064_AC5_everythingStillWorks` | Moved: its lines that choose Classic and look for `Japanese` go; every other line stays | As above |
| `F065_AC7_directionPairClassic` | Moved: the direction pair stays; the Classic and Japanese loop goes | Margin notes cannot leak into a look that is gone |
| `recent.spec.ts`: the test run once per look | Moved: Margin only | As above |
| `F052_AC1_blackEverywhereBothLooks` | Moved: Margin only, every assertion kept; renamed without `BothLooks`, in `regression.json` too | One look |

**Candidates.** The planner reads each and gives it a row; none goes without one:
- The toolbar's one row at 640 x 480: `F011_AC3_toolbarOneRowAt640x480`,
  `F013_AC1_toolbarOneRowAt640x480WithPanel`, `F010_AC1_toolbarOneRowAt640x480WithPanel`,
  `F039_AC2_oneRowAt640x480`. Likely *replaced* by `F061_AC1_rail` and `F063_AC6_narrowAndFullscreen`:
  what must survive is "every control is inside a 640 x 480 window". **Decided 2026-12-26
  (decision 11):** the Margin tests run at 860 or 900 px today, so the 640 x 480 checks are
  *added* to `F061_AC1_rail`, `F061_AC5_libraryAndNotebook` and `F063_AC6_narrowAndFullscreen`
  in stage B and pass there, before any of the old tests goes in stage D or E.
- The floating search box: `F014_AC3_boxFitsAt640x480`, `F049_AC6_oneDockPanelFocusAndKeys`,
  `F014_AC1_closingReturnsFocusToSearchButton`. Likely *replaced* by `F063_AC3_oneSearchPanel`,
  `F063_AC4_keysFocusClose`, `F063_AC6_narrowAndFullscreen`.
- The Settings dialog: `F022_AC1_panelOpensClosesAndBlocksKeys` (a regression case),
  `batch16_settingsBackdropIsTheScrimInEveryTheme`. The first: *replaced* by
  `F064_AC3_settingsIsAScreen` if that proves keys and wheel do nothing behind it. The second: the
  scrim still exists behind the restore question and the shelf name dialog, so the test *moves* to
  one of them unless a test already proves it there.
- Cards: `ADV05_cardWithoutCover…`, `ADV06_missingRecentCard…`, `ADV20_recentProgressTrack…`,
  `F012_backlog_recentCardsNeverOverlap`, `F027_AC3_longTitlesClampTwoLines`,
  `F027_AC4_unreadThenTitleInSameBox`, `F011_UI_libraryInThreeThemesWithStates`,
  `ADV12_ctrlLFocusesFirstRecentCardAndEnterOpensIt`, `ADV12_startFocusesFirstRecentCard…`. A
  card's own shape is gone; what a card *told the reader* (title, missing, unreadable, progress,
  where the focus starts) is Margin's piles, spines and record: F-060, F-062, F-069, F-070.
- Covers in the Library grid (`library-covers.spec.ts`): Margin shows a cover in the record and
  the pages on the open book. The making, caching and replacing of a cover and the memory limit
  are behaviour and *move* to where a cover shows; "one at a time while the grid scrolls" goes only
  if the record makes no queue.
- The scrubber's "no bar" states: `F038_AC3_noBarWithoutUse`, `F038_AC3_noBarWhileBookLoads`
  against `F059_AC1_barAlwaysThere` and `F059_AC5_trackAtRestAndInUse`.
- The title in the toolbar: `F027_AC9_windowToolbarLoadingAndError` moves to the title on the bar
  (`F061_AC4_titleOnBar`); `F011_AC3_libraryHidesBookToolsAndTitle` and
  `F041_AC5_otherScreensKeepToolbar` move to the rail (D20's Margin sentence).

**The 80 files by expected work** (an estimate from reading; the run decides):
- *Expected to run as they are, about 24:* `app`, `page-canvas`, `render-errors`, `render-pages`,
  `render-safety`, `render-ui`, `links-security`, `link-dialog-security`, `logs`, `notices`,
  `quiet-window`, `single-instance`, `test-mode-off`, `window-state`,
  `highlight-kill`, `highlights-data`, `highlights-errors`, `open-second-launch`,
  `renderer-crash`, `open-errors`, `packaged`, and the measuring files `memory-budget`,
  `highlight-memory`, `meaning-budget`.
- *Moved, about 55:* every other file. Most pass once the shared helpers know Margin's controls:
  only `navigation`, `settings`, `search`, `bookmarks`, `contents-panel` and `highlights-panel`
  helpers do today; `themes`, `zoom`, `library`, `scrubber`, `fullscreen`, `notebook`,
  `open-book` and `highlight-notes` helpers do not.
- *`saved-files` is moved, not "as it is"* (decision 10): three lines expect the default
  settings object and so hold `look: 'classic'`; the value becomes `'margin'`. Nothing else in
  that file changes.
- *Gone, 1:* `look.spec.ts` (8 tests). Five Margin files lose their Classic half (table above).

**Rules that keep the suite as strong as it is**
- A helper is changed to do the same thing in Margin; a test keeps every assertion it had.
- A test that ran in three themes or both reading directions still does.
- `@slow` tests: one that needs an edit is edited and run once, alone. The measuring files
  (memory and time budgets) are not run in the build: Margin's pages are larger, so their numbers
  are read in the slow run after the merge, alone (never beside another run).
- `@package` tests are not run in the build (visible windows).
- Test names keep their feature and AC id. A renamed test is renamed in `regression.json`.
- `e2e/helpers/look.ts` keeps `htmlLook`, `rootTokens`, `normToken`, `tokensExpression`; its
  `CLASSIC` and `JAPANESE` tables go when nothing reads them.
- Old-look **unit** tests go with their code: in F-068, or here only where this feature changes
  that code (`themes.test.ts`, `app-files.test.ts`, the link question's test).

**A test that fails for a real reason.** If a moved test fails because Margin does something
else than the rule the test states, that is a finding, not an edit. The builder reports it; the
product owner decides the same day: a rule about saved data, security or normal use is fixed here
with the test unchanged; a rare and harmless one keeps its test, marked `test.fixme` with the id
of a fast-lane line in `docs/backlog.md`. Never for a regression-suite case.

**What the builder may settle alone** (decision 12; the lists came from reading, so the build
will find more).
- *Alone, with a row added to the plan's table under "Added in the build" in the same commit
  (test, assertion, reason; read at code review and Gate 2):* an assertion that goes because it
  names a thing Margin does not draw, and only from this list: the `header` toolbar and its row,
  its 32 px buttons and its Theme group; the page pill; the edge strips; a Library or Recent
  card, its `data-cover` word, a folder pill; the floating search box and its list button; the
  Settings dialog element, its backdrop and its Close button; the Look row; a Classic or
  Japanese palette value. And only when the same test still proves the behaviour through the
  Margin control, the test is not a regression case, and the file is not in the list below. A
  text that only has other words in Margin (as fixed in a Margin spec) counts as moved.
- *Back to the product owner before the edit, the same day:* any assertion about a saved file
  (bytes, fields, `.bak`, kept-aside copies), a backup or restore, a refused IPC call, the
  network block (`expectBlocked` never goes), the log (D10), a path, the link question or
  `openExternal`; anything in `saved-files`, `settings`, `backup-restore`, `open-with`,
  `library-security`, `links-security`, `link-dialog`, `link-dialog-security`, `highlights-data`,
  `highlights-errors`, `highlights-export`, `margin-for-everyone`, `F057_AC8` or `F064_AC5`
  beyond what the signed table says; any regression case; a whole test that would be removed
  or replaced; a number, tolerance or timeout no Margin spec fixes; a lost keyboard path or
  focus rule; every `test.fixme`; and every case where Margin simply behaves differently ("A
  test that fails for a real reason"). In doubt it comes back.

## Edge cases
- `look` missing, `null`, a number, `"MARGIN"`, `"Classic"`: Margin, by the same field rule.
- `settings.json` read-only on disk or from a newer version: Margin is shown; nothing is written.
- A restore that is rolled back (F-031 AC-4): the files set aside come back as they were, with
  whatever `look` they held.
- Evening theme in force at start with a saved Classic: Margin in the evening theme, window
  colour from Margin's row before the first paint (F-043 AC-4's rule, Margin's colours).
- Dark with either old look saved: black before the first paint, as F-052 AC-2.
- Both reading directions: nothing in this feature touches layout; the moved tests keep their
  direction pairs.
- A second start while the first runs, a PDF on the command line, a renderer crash: unchanged;
  their tests are in the "run as they are" group.

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e `F067_AC1_marginWithoutChoosing` (no file; damaged file; link question) + unit (`DEFAULT_LOOK`, `windowBackground` with no look, the start colour) | `outline.pdf` |
| AC-2 | e2e `F067_AC2_savedClassicOrJapaneseLosesNothing` (both strings; bytes unchanged before the change; fields after it) + unit (`app-files`: a stored `classic` with every other field and an unknown one; `windowBackground` for a stored `japanese` in each theme) | `two-pages.pdf`; a folder made by the test |
| AC-3 | e2e `F067_AC3_backupsOldAndNew` + `F067_AC3_newerSettingsFile` | backup files written by the test; `two-pages.pdf` |
| AC-4 | e2e `F067_AC4_noLookInSettings` (screen, `Tab` order, refused patch) + unit (`isLook`) | none |
| AC-5 | `npm run test:regression`; code review reads the diff of `regression.json` against the count rule | the suite's own |
| AC-6 | each spec file run alone by the builder, stage by stage; code review against the signed move table and the "no weaker" list | the suite's own |

Strict part (saved data): AC-2 and AC-3. No accepted gap there. Regression cases: AC-2, AC-3 (`F067_AC3_backupsOldAndNew`) and AC-4.

## Specs updated at Gate 2
F-033 (`status: retired`, set in the feature branch before the merge so that `check-suites` no
longer counts it as built: one look; its saved-field rule is now this spec's), F-058 (AC-1 and AC-7: no
preview, nothing to switch), F-061 (AC-7: reworded in this branch on 2026-12-26, before the build,
so its new test has an AC to carry), F-063 (AC-7), F-064 (decision 6, AC-5, AC-7), F-065
(AC-7), F-066 (its "in Classic and Japanese" lines), F-041 (AC-5: with no book, fullscreen is
left and entered with `F11`; the button is in the View menu; AC-1: the button's words), F-001 (AC-2: `Open a
file`, `Ctrl+O`), F-004 (the arrows on the bar), F-049 (AC-3: one panel), F-021 (the tooltip is in the View
menu), F-009 (the pill's 8 px hold in Margin), C-001 (the smoke test's first screen), F-022 and F-031 (Settings is the screen), and one pass over the UI part of every spec whose
test was *replaced*: it then names the Margin control. `docs/accepted-gaps.md`: the lines that
end "leaves at F-067" are closed. `docs/backlog.md`: the F-058 200 ms line and the Classic toolbar
"known limit" are closed. D14, D18 and D20 already say "from F-067": the product owner removes the
"until then" halves when F-068 has merged.

## Check again before the build (F-066 merged)
**Done 2026-12-26 at `bdc8f3b`** (plan §5d): 92 files, 118 regression cases (F-066 has three), one more
Classic part to go (`F066_AC6`), no new settings field, no helper changed. The list as it was:
- `e2e/margin-notes.spec.ts` and `helpers/highlight-notes.ts` as F-066 left them: its tests of
  the popover "where the margins do not show, and in Classic and Japanese" join the move table.
- `e2e/regression.json` as it stands then (115 cases on 2026-12-26, before F-066's).
- The count of spec files (92 on 2026-12-26).
- Added 2026-12-26 with the signature (the plan's §7 list holds the rest): every file under
  `e2e/` that F-066's merge changed (`git diff --stat a8fd64d..main -- e2e/`) is read against
  its row; every seed or choice of `classic` or `japanese` in F-066's tests, not only
  `F066_AC6`; that F-066 added no settings field (else `saved-files`' three lines, AC-2's field
  list and AC-4's row order change with it). Rows that change are signed before stage B.

## Decisions (Gate 1, 2026-12-26)
1. **The `look` field stays in `settings.json`; only its valid values shrink to `margin`.** No
   `schemaVersion` bump, no migration, no new storage code. Why: the reader gains nothing from the
   field being gone, and the first migration `settings.json` ever had would carry a risk for the
   file that also holds the library folders and the shelves, make a `.bak` copy in the reader's
   folder, and make every backup written afterwards "from a newer version" for an older build.
   The per-field fallback has been proven since v0.1b. Removing the field waits for the day
   `settings.json` needs a schema step for a real reason (backlog line).
2. **No message about the change of look.** The plan's words; the learner chose it; a toast about
   something the reader cannot undo is noise.
3. **F-068 is not built inside F-067.** F-067 turned out large (80 files start in a new look), not
   small, which is the plan's own condition. And kept apart, a failing test after F-067 means "a
   test was moved wrongly" and after F-068 "something was deleted that is still used": one cause
   each. F-068 then needs no test edits and is a short run.
4. **Tests: four fates, the default is "moved", and a signed table for everything else.** A list
   of 560 tests decided from reading alone would be wrong in places; the rule plus the signature
   is exact where it matters: nothing leaves unseen.
5. **The regression suite moves first (stage B).** It is the check of every later stage and of
   the merge, and four minutes long.
6. **Tier hard, alone, plan first.** See "Build order".
7. **The full e2e, the slow run and the release gate are not a condition of the build or the
   merge.** Learner: only when they say so.
8. **A real difference found while moving a test** is decided by the product owner the same day
   (rule above), so the build does not wait for the learner.

## Decisions (move table signed, 2026-12-26)
9. **`F061_AC7_classicToolbarBack` is replaced, not removed.** An AC of a built feature may not
   be left without a test (`check-suites`), and the reader's question "did I lose a control
   with the toolbar?" deserves the answer. F-061 AC-7 is reworded here.
10. **`saved-files.spec.ts` is moved.** Its three lines state the default settings object; the
    default look changed on purpose (AC-1), so the expected value changes with it. Same test,
    same strength.
11. **640 x 480 checks are added to the Margin tests first.** A replacement that runs at 860 px
    proves less than the test it replaces; "every control inside a 640 x 480 window" is normal
    use on a small screen.
12. **The builder settles Classic-only drawings alone and logs them; everything about data,
    security, regression cases, whole tests and numbers comes back.** Speed where a missing
    toolbar pixel is the only loss; a signature where the reader could lose something.

13. **Two Margin faults found in stage B are fixed inside F-067** (2026-12-26), with their tests
    unchanged. (a) The selection pill stands 2 px above a selection, not F-009's 8 px: the placing
    sum assumed a 32 px pill and Margin's is 38 px. (b) The View menu's reading-direction buttons
    lost F-021's tooltip `Reading direction (remembered for this book)`; they get it back as a
    `title`. Why here: both are normal use, both are one small value, each has a red regression
    case that proves it, and a regression case may not be marked `fixme`.
14. **Six regression cases get new assertions for things Margin says in another place**
    (`C001_smoke`, `F001_AC2`, `F004_AC1`, `F004_AC2`, `F049_AC3`, `F041_AC1`; plan §5e): the
    empty shelf's sentence for the `Book Reader` heading, `Open a file` and `Ctrl+O` for the
    toolbar's Open, the bar's ends for the arrow strips, one Search panel for box and list, the
    menu button's words for its tooltip and pressed state. None is a Margin fault: F-059, F-061
    and F-063 built them so and were accepted.

15. **The last two red cases (2026-12-26, measured; neither comes from F-067).** `F029_AC3`
    measures the pill, as its AC and its own comment mean, and now also asserts that Delete
    stays inside the window. `F032_AC5`: a text highlight made at fit may differ from its line
    by half a pixel times the zoom factor; one made at the shown zoom keeps 1.5 px. F-032 AC-5
    says so now. Making the highlight only at 400% in the test was refused: readers highlight
    at fit and zoom in, and that path must stay tested. Changing the saved height was refused
    here: it alters new saved highlights and turned text is untested (backlog).
16. **The link preview's 2 px (6 for 8 above a link) is not fixed here.** No red test, nothing
    covered; fast lane.

17. **Stage C (2026-12-26, plan §5f): three more Margin faults are fixed inside F-067**, tests
    unchanged. (a) In a 640 px window with `Back to page N` shown, the bar pushes the page
    button out of the window: the track gives way down to 64 px. (b) A staying message covers
    `Set printed page number…` in go-to-page: the panel is drawn above messages. (c) The View
    menu lost the zoom tooltips with their keys and "PageUp/PageDown turn pages": they come
    back as `title`s. Why here: in each the reader loses a control or a hint they had.
18. **Twelve stage C tests get new assertions, none a fault** (plan §5f): Settings' Theme radios
    are chosen with the arrow keys when no book is open (`Enter` and `Space` stay tested on the
    View menu); the track is one `Shift+Tab` stop before the page numbers; Settings in fullscreen
    behaves as a screen; ink frame, slip edge, outlined search matches, the link question's
    colours and the dashed ring are Margin's accepted drawings (F-058, F-061, F-063, F-064).
    Gate 2 adds F-005 (AC-1), F-038 (AC-2, AC-5), F-006 (tooltips in the View menu), F-040,
    F-052 (AC-5, AC-6), F-028 (AC-1) and F-003 to the list of specs to update.
19. **Stage E (2026-12-26, plan §5g): two more Margin faults are fixed inside F-067.** (a) The
    first `Ctrl+L` after opening a book left the focus on a spine: when `Continue` appears and
    the reader has not moved the focus, it goes to `Continue` (F-069). (b) The book record never
    made a cover again when its cached file could not be drawn: it now does, once (F-012's
    backlog, as the cards did). Six tests get new assertions, none a fault: with a book open the
    Open button is the Library's `Open a file`; with a Recent book and no folder the Library
    shows `Add folder`, not a sentence about folders.
20. **Not fixed here, backlog batch-23:** the drop zone can stay up when a file is dragged in
    while pages render and the drag is given up (F-001's hook, every look). A failing test first.

21. **Stage D (2026-12-26, plan §5h): no Margin fault.** Closing the Search panel ends the
    search and the field is empty when it opens again, as closing the box always did (F-014,
    F-063 decision 3); my §5e line that expected the query kept was wrong. The Highlights
    panel's colour buttons, headers and hint, and the outlined matches, are F-063's drawing
    (AC-2, AC-5). One style line is added so a row's page label is measured as one line.
    Gate 2 adds F-049 (AC-3), F-048 (AC-7) and F-014 (AC-2) to the specs to update.

22. **Stage F (2026-12-26, plan §5i): nothing lost with the removed tests**; both added rows
    signed. `F067_AC6_noSpecChoosesAnOldLook` proves one clause of AC-6; the rest is the
    per-file runs, the plan's signed sections and the code review, as the Test plan says.
23. **Gate 2 (2026-12-26): accepted, merged as 5c4ee56.** Record:
    `docs/reviews/po-decisions-margin.md`, "F-067 Gate 2". Three of the plan's four accepted
    gaps are in `docs/accepted-gaps.md`; the fourth (`@package` and the measuring files are
    not run in the build) is the release gate's work, not a gap.
24. **Two failures found at the end.** (a) `F011_AC2` working set: 1127 MB against 1024, the
    same in Classic before F-067 (1132 MB), no leak; not this feature's and no condition of
    this merge; the limit and the test stay; whether it becomes a known limit is the learner's
    decision at the v0.12 release gate (backlog line, with a recommendation). (b)
    `F011_backlog_rescanKeepsTheCoverImageOfAnUnchangedBook`: every scan cleared the record's
    cover and read it again, a short shimmer on a slow disk; an older Margin fault, fixed here
    in `book-record.tsx` with the test unchanged. A replaced book may show its old cover until
    the new one is read: accepted, it corrects itself within the same scan.

## As built (Gate 2, 2026-12-26)
- The app change is as specified: `LOOKS = ['margin']`, no schema step, the Look group gone.
- **Ten small Margin repairs came with the test move** (decisions 13, 17, 19, 21, 24): the
  selection pill's 8 px; the reading-direction and zoom tooltips in the View menu; the bar in a
  640 px window (track down to 64 px, 8 px gaps under 900 px); go-to-page above a staying
  message; the focus on `Continue` after `Ctrl+L`; the record's cover made again when it cannot
  be drawn, and kept during a scan; a panel row's page label one line high.
- 92 spec files moved by the signed table (plan §5b, §5c, §5e to §5i); `look.spec.ts` gone;
  120 regression cases (F-067 has three: AC-2, AC-3's backups, AC-4).
- "Specs updated at Gate 2" above is done: each named spec carries "(Changed by F-067,
  2026-12-26: …)" on the AC it changes. D14, D18 and D20 wait for F-068, as written.

## Open questions
None for this merge. For the learner at the v0.12 release gate: decision 24 (a).
