# Plan: F-067 Margin for everyone

2026-12-26, planner (Team C). Read at 953fb58, before F-066 merged. Nothing was run. The move table
(section 5b) needs the product owner's signature before the build. "Rail" = `nav[aria-label="Tools"]`.

## Spec problems (for the product owner; none needs the learner, none stops the build)

1. **F-061 AC-7 loses its only test.** `F061_AC7_classicToolbarBack` is signed as *removed*; then
   `check-suites` fails, because the AC has no test. **Plan:** replace it with a small
   `F061_AC7_noToolbarEveryControlInMargin`, and the PO rewords F-061 AC-7 (now "Classic chosen again") in this branch.
2. **`saved-files.spec.ts` is not "runs as it is"**: lines 31, 37 and 48 assert `look: 'classic'`. *Moved*: the value becomes `'margin'`.
3. **More Classic parts in Margin tests** than the spec's list: `F058_AC3`, `F058_AC4`, `F064_AC4`,
   `F057_AC8`, F-066's changes. They are in the table.
4. **AC-5 and AC-6 need a named test** or `check-ac -- F-067` can't pass. Two small unit tests carry the ids.
5. **Regression names must start with the feature's id.** So F-022's case is *moved* and keeps its name (the
   spec would allow a replacement), and F-058's case is swapped for another F-058 test.
6. **Small-window tests.** The Margin tests that would replace the "one row at 640 x 480" tests run at 860 or
   900 px. The 640 x 480 checks are added to them first (table: ADD), then the old tests go.
7. **Three files outside the spec's code list** stop compiling when `Look` is only `'margin'`:
   `library-screen.tsx`, `settings-screen.tsx`, `settings-dialog.tsx`. Minimal edits; nothing is deleted there.
8. `docs/releases/` has no v0.12 page, so there is no release text to change here.

## 1. Summary

`LOOKS` becomes `['margin']` and `DEFAULT_LOOK` `'margin'`. F-023's field check then turns a stored `classic`
or `japanese` into Margin in memory, keeps every other field and writes nothing at start; a new patch with an
old look is refused. The window colour and link question fall back to Margin; the Look row goes. Most of the
work is tests: helpers learn Margin's controls first, then specs move in four groups. Old CSS, components,
art and palettes stay for F-068.

## 2. Files

| File | Change |
|---|---|
| `src/shared/themes.ts` | `LOOKS`, `DEFAULT_LOOK`; `LOOK_BACKGROUNDS` holds `margin` only (`#d5d7d3`, `#d8cdb4`, `#000000`) |
| `src/main/window.ts` | line 9: `LOOK_BACKGROUNDS.margin.light` |
| `src/main/link-question/link-question.ts` | `readLook()` fallbacks (158, 160) `'margin'`; comment |
| `src/main/saved/app-files.ts`, `src/shared/ipc.ts`, `stores/settings-store.ts` | comments only; the field, the channel and `setLook` stay |
| `features/settings/settings-controls.tsx` | remove the `LOOKS` array and `LookSetting` |
| `features/settings/settings-screen.tsx`, `settings-dialog.tsx` | stop using `LookSetting`; the dialog itself stays |
| `features/library/library-screen.tsx` | line 31: `(look as string) === 'japanese'`, so the art code compiles until F-068 |
| `scripts/lib/ac-tests.mjs` + `.test.mjs` | know `status: retired` |
| Unit tests | `themes`, `app-files`, `link-question`, `saved-ipc`, `apply-theme`, `settings-store`, `note-margins` |
| `e2e/margin-for-everyone.spec.ts` (new), `e2e/helpers/*`, `e2e/*.spec.ts`, `e2e/regression.json` | sections 4 and 5 |

Renderer paths are under `src/renderer/src/`. Unchanged: `styles.css`, preload, IPC channels,
`src/main/data/`, `package.json`, `apply-theme.ts` (it already sets the look before the first render).

## 3. Interfaces

```ts
// src/shared/themes.ts
export const LOOKS = ['margin'] as const
export type Look = (typeof LOOKS)[number]
export const DEFAULT_LOOK: Look = 'margin'
export const LOOK_BACKGROUNDS: Record<Look, Record<Theme, string>>
// isLook and windowBackground keep their signatures and bodies
```

`ac-tests.mjs`, `suiteProblems`, right after the status is read: a status matching `/^retired(?![\w-])/` skips
the spec (no `missing` rule, no "unknown status"). The message that lists the known statuses names it too.

e2e helpers keep their names, so most specs don't change. What changes inside (stage B):

| Helper | In Margin |
|---|---|
| `themes.ts` | `themeButton`/`chooseTheme`/`tabToTheme`: View menu with a book, Settings radios without; `toolbar` = rail; `expectThemeApplied` reads the rail |
| `zoom.ts`, `book-spread.ts` | zoom, fit and direction buttons: opens the View menu, acts, closes it; `toolbarBox` = rail box |
| `settings.ts` | functions act on the screen (`settings-screen.ts`); `settingsClose` = Escape |
| `search.ts` | one `search-results` panel with field, count and note; `openResults` opens it; no list button |
| `scrubber.ts`, `fullscreen.ts` | the bar and its drawn track; `Controls.toolbar` = rail, left-edge zone |
| `library.ts` | cards = spines; new `openBookFromLibrary(window, stem)` (double-click); covers and texts read from the record |
| `notebook.ts`, `relocate.ts` | rail buttons for tabs; `Relocate book…` in the record |

A helper must fail when its control is missing; it never falls back to calling the store.

## 4. Steps

Each step ends with typecheck and lint clean. One Playwright run at a time.

**A. The switch.**
1. `margin-for-everyone.spec.ts` and the new unit tests of 5a (without AC-5 and AC-6), red.
2. `themes.ts`, `window.ts`, `link-question.ts`, `library-screen.tsx`, Look row out; old unit tests updated. (AC-1 to AC-4)
3. Check: typecheck, lint, all unit tests, the new spec alone. Other e2e specs are red until their stage.

**B. Shared helpers and the regression suite.**
4. Helpers as in section 3. From here on they are only added to, so C to F can't break each other.
5. `retired` in `ac-tests.mjs` with its unit test; F-033 set to `status: retired`; F-061 AC-7 reworded (PO).
6. `regression.json` and its cases moved first (list below). `F067_AC5` unit. Check: `npm run test:regression`, `check-suites`. (AC-5)

**C. Reader. D. Highlighter. E. Library. F. Settings, backup, rest.**
7. to 10. One step per group; each spec file is in one group only (table). Check: each file run alone.
11. End of F: `look.spec.ts` goes, the Classic halves of the Margin files go, `CLASSIC`, `JAPANESE` and unused
    look types leave `helpers/look.ts`. `F067_AC6` unit is added now, since it can only pass here. (AC-6)
12. Edited `@slow` tests run once, alone. Then regression, typecheck, lint, unit, `check-suites`, `check-ac -- F-067`.

Rules for C to F: assertions change only as the signed table says. A test that fails for a real reason is
reported, and the PO decides the same day. `test.fixme` only with a backlog id, never for a regression case.
No longer timeout, wider tolerance or added retry.

**Regression suite (stage B).** F-033's entry goes. `F022_AC1_…` keeps its name. `F052_AC1_blackEverywhereBothLooks`
becomes `F052_AC1_blackEverywhere`. `F058_AC1_chooseMarginAndRestart` becomes `F058_AC5_stitchedFocusRing`.
F-067 gets `F067_AC2_…` and `F067_AC4_…`. All other cases keep their names. Per-feature count: not lower, except F-033.
After F-066 (bdc8f3b): 118 cases; F-066 has three (`F066_AC3_typedTextIsSaved`, `F066_AC4_marginsGoFailedSaveReadOnly`,
`F066_AC5_emptyNoteDeleteUndo`), none uses an old look, all keep their names and count in `F067_AC5`'s baseline.

### How to move a test (stages C to F)

Helpers are complete; only add to them. A choice in the View menu is in the page only while the menu is open.

| Old control | Use now |
|---|---|
| `header`, toolbar box | `RAIL`, `rail(window)`, `railButton(window, name)` (`view-menu.ts`); `toolbarBox`, `toolbarLayout` read the rail |
| Theme, zoom, fit, direction button: click | `chooseTheme`, `clickZoom(window, name, times)`, `chooseDirection` / `setDirection`; they open and close the menu and give the focus back |
| The same: pressed, disabled, text | `expectThemeChosen`, `expectFitPressed`, `expectDirectionPressed`, `expectZoomEnabled`, `expectZoomText`; anything else inside `inViewMenu(window, () => …)` |
| Fullscreen button | `clickFullscreen(window, ENTER_LABEL or LEAVE_LABEL)`; in fullscreen `railBack(window)` first. No book: `F11` |
| Settings dialog, its Close | `settingsDialog` is the screen, `closeSettings` / `settingsClose(window).click()` press Escape; `oldSettingsDialog` only to prove it is gone |
| Search box, results list, list button | One panel: `searchBox` = `resultsPanel`; `openResults` opens it. `floatingBox`, `listButton` only to prove they are gone |
| Click on a Library or Recent card | `openBookFromLibrary(window, stem)`, `openRecentBook(window, stem)` (double-click); `selectBook(window, spine)` (one click) returns the record |
| Card text, tooltip, `Page x of y` | `cardText`, `cardFileName`, `expectRecentPage` |
| Card cover, `data-cover` | Covers are made when a record opens: `waitForAllCovers` selects every book; the store never says `shown`, so read `recordCover` (`record.ts`) |
| Relocate or Remove from recent on a card | `selectMissing(window)` returns `Relocate book…`; `removeFromRecentButton(record)` |
| Notebook tabs | `booksTab`, `notebookTab` are rail buttons with `aria-pressed`; `tablist` only to prove it is gone |
| Theme colours | `MARGIN` in `look.ts` |
| Panel at the right edge | At x 56, 320 px wide |

## 5. Tests

### 5a. New tests

`e2e/margin-for-everyone.spec.ts`; user-data folders are seeded; fixtures `outline.pdf`, `two-pages.pdf`.

| Test | Asserts |
|---|---|
| `F067_AC1_marginWithoutChoosing` | No settings.json, then `{broken`: `data-look` is `margin` at the first painted frame, window `#d5d7d3`, rail, no `header`; link question has `margin`; damaged file kept aside |
| `F067_AC2_savedClassicOrJapaneseLosesNothing` | For `japanese` and `classic` with every AC-2 field and `zz: 7`: Margin Sepia, `#d8cdb4` before paint, no message, folder and shelf listed, file byte-identical, no `.bak`. Then Dark saves `look: "margin"`, theme dark, schemaVersion 1, all other fields and `zz` equal |
| `F067_AC3_backupsOldAndNew` | A Classic backup with highlights restores: usual message, Margin, every value and highlight there; the app's own new backup does the same |
| `F067_AC3_newerSettingsFile` | `schemaVersion: 999` with Classic: Margin, read-only message, bytes unchanged after a change in Settings |
| `F067_AC4_noLookInSettings` | Reading rows in AC-4's order, by position and by Tab; no Look group and none of the four texts; `saved:patch` with `classic` and `japanese` rejects, file and look unchanged |

Unit tests:

| Test | File | Asserts |
|---|---|---|
| `F067_AC1_marginIsTheOnlyLook` | `themes.test.ts` | `LOOKS`, `DEFAULT_LOOK`; `isLook` false for `classic`, `japanese`, `MARGIN`, null, 1; `windowBackground` with no look or `japanese`, per theme and at an evening time |
| `F067_AC1_linkQuestionFallsBackToMargin` | `link-question.test.ts` | Saved Classic, or a failed read, gives Margin |
| `F067_AC2_storedOldLookKeepsEveryOtherField` | `app-files.test.ts` | `classic` with every other field and an unknown one: only `look` changes |
| `F067_AC4_oldLookPatchRefused` | `saved-ipc.test.ts` | Both old values reject, nothing is written |
| `F067_AC5_regressionListCounts` | `src/shared/margin-everywhere.test.ts` (new) | No F-033, two F-067 cases, each feature at least its count from before |
| `F067_AC6_noSpecChoosesAnOldLook` | same file | No `classic`/`japanese` seed or Look choice under `e2e/` outside the new spec |
| `ignores a retired feature, even with AC tests left` | `ac-tests.test.mjs` | The `retired` rule |

The F-033, F-043, F-052 and F-058 unit tests that name old looks keep their names and check Margin's values.
`F058_AC1_marginLookValueAndBackgrounds` must stay: it covers F-058 AC-1 from now on. `look-palette`,
`scrubber-palette` and `library-art` tests stay as they are until F-068.

### 5b. The move table (all 92 spec files)

Fates: **as is** / **moved** (same promise, Margin's controls) / **replaced** (another test proves it) / **removed**.
"Controls only" = every test in the file moves through the helpers and **no assertion goes**. If the builder
finds another assertion that must go, it is added here and signed first.

**Runs as is (30 files).**
app, page-canvas, render-errors, render-pages, render-safety, render-ui, links-security, link-dialog-security,
logs, notices, quiet-window, single-instance, test-mode-off, window-state, highlight-kill, highlights-data,
highlights-errors, open-second-launch, renderer-crash, open-errors, packaged, memory-budget, highlight-memory,
meaning-budget. Not in the spec's list, but no Classic control was found: cross-page-highlights, links,
navigation, open-book, smooth-paging, text-highlighter.

**Stage C: reader (19 files)**

| File | Fate and assertions that go |
|---|---|
| book-spread, direction-per-book, web-search, zoom-input, page-offset, link-peek, ocr, ocr-text, detail-drawing, back-after-jump, reopen | moved, controls only (Settings dialog hidden = screen hidden; `Pick a book to start reading` = `Your shelf is empty.`) |
| themes | moved. Header background `rgb(251, 245, 230)` and header = `--surface`: read on the rail. Start colours `#f4ecd8` → `#d8cdb4`, `#f7f5ff` → `#d5d7d3`. `F005_AC1_themeControlNoBook`: button titles go (no View menu without a book; Settings radios have text labels) |
| evening-theme | moved. `F043_AC7_equalTimesAndDaytimeRow`: the loop over looks goes, Margin only |
| black-dark | moved. `F052_AC1_blackEverywhereBothLooks` → `F052_AC1_blackEverywhere`; AC-2, AC-5, AC-6 look loops go. `header` → rail. Light and Sepia are compared with Margin's tokens instead of the two old tables. "a Library card" → the book record |
| zoom | moved. `F006_AC3_electronZoomNeverActs`: the header's Theme group and toolbar box become the rail and its box |
| fullscreen | moved. `F041_AC1`: "right end of the toolbar" and 32 x 32 px button go (button is in the View menu). `AC2`, `AC3`: top-edge zone → left-edge zone (F-061 AC-6). `F041_AC5_otherScreensKeepToolbar`: rail stays; its fullscreen button with no book goes (use F11). `F041_AC8`: look loop → Margin's three themes; the header's bottom line → the rail's right line; "no surface outside fullscreen" goes (Margin's bar always has one) |
| scrubber | moved. `F038_AC2_smallWindowNeverCutsPagePart`: toolbar row → bar controls inside the window; edge strips → the bar's arrows. AC-3: "the track hides after 1.5 s" goes (always drawn, F-059 AC-1); the label still hides. `noBarWithoutUse`, `noBarWhileBookLoads`: no **slider**, as the bar itself stays. `F038_AC7_drawnBarUsesTokens`: six old palettes and the old knob and line sizes go; Margin's tokens in three themes |
| meaning | moved. `F036_AC7_looks_<theme>_<look>`: six cases → three `_light`, `_sepia`, `_dark` |
| link-dialog | moved. Hard-coded Classic Dark colours → Margin Dark's |

**Stage D: highlighter, panels and search (13 files)**

| File | Fate and assertions that go |
|---|---|
| area-highlighter, highlight-colors, highlight-geometry, highlight-keys, highlight-notes, highlight-themes, highlights-export | moved, controls only. `highlight-notes` runs with `marginNotes` off, so the popover stays |
| highlights-chapters | moved. `F048_AC7_lookStatesAndLogs`: `header` background → rail background |
| highlights-panel | moved, except `F010_AC1_toolbarOneRowAt640x480WithPanel`: **replaced** like contents-panel's (below), same ADD with Highlights open. `F010_AC1_readingAreaNarrowsBy320AndRefits`: panel on the left, same 320 px. Empty-start text → `Your shelf is empty.` |
| search | moved, except: `F014_AC1_closingReturnsFocusToSearchButton` **replaced** by `F063_AC4_keysFocusClose` (Margin gives focus to the page). `F014_AC3_boxFitsAt640x480` **replaced** by `F063_AC6_narrowAndFullscreen`, ADD at 640 x 480: field, previous, next and Close inside the window; "not over the arrow strips" goes (no strips) |
| search-list | moved. `F049_AC1`: list button's names and pressed state, and the panel title `Search results (1)`, go; rows, mark, snippet, `dir=auto` stay. `F049_AC3`: list button state after a restart → panel closed. `AC6_oneDockPanelFocusAndKeys`: "box and count stay, list opens again" goes (F-063 AC-4: another panel ends the search); keys, focus, unchanged page and fullscreen Escape stay. `AC7_narrowAndNoTextInLogs`: "box does not cover the panel header" goes (they are one panel) |
| contents-panel | moved, except `F013_AC1_toolbarOneRowAt640x480WithPanel`: **replaced** by `F061_AC1_rail` + `F063_AC6`, ADD at 640 x 480: panel at x 56, 320 px wide, over the page; reading area width unchanged; rail and bar controls inside and clickable. Goes: 32 px toolbar buttons, Theme group leaving below 800 px, one row centre |
| bookmarks | moved. `F039_AC2_oneRowAt640x480`: arrows, ribbon, page numbers and Back in order on one line inside the window stay (on the bar); the toolbar's 32 px button goes |

**Stage E: library (13 files)**

| File | Fate and assertions that go |
|---|---|
| book-state, launch-args, relocate, notebook-many | moved, controls only (a card click = double-click on the spine) |
| library | moved. Empty text → `Your shelf is empty.`; "no Library heading" goes (F-061 AC-5 shows one). `F011_UI_libraryInThreeThemesWithStates`: folder pills and `--surface-raised` cards go (F-060 AC-1: no pills); folder message, Rescan, Damaged sheet and icon stay |
| library-open | moved. One click opens → one click selects, double-click, Enter twice or `Continue` opens. `F011_AC3_libraryHidesBookToolsAndTitle`: toolbar → rail and bar title. `ADV12_…`: first focus on `Continue`, Enter opens the saved page. `F011_AC3_toolbarOneRowAt640x480` **replaced** by `F061_AC1_rail` + `F061_AC5_libraryAndNotebook`, ADD: rail buttons inside at 640 x 480 with the Library shown |
| library-covers | moved. Margin makes a cover only when a book's record opens (F-062), so each test selects the book; "every card in the grid goes loading → shown" goes. One at a time, cache, no second read, replaced file, Rescan keeps the image: stay. `ADV05_cardWithoutCover…` **replaced** by `F060_AC6_blanksEmptyAndDrop` + `F062_AC2_recordShowsTheBook` (tinted card placeholder goes: no cards). `F011_AC2_workingSetBelow1GB… @slow`: opens every record instead of scrolling; release gate only |
| library-security | moved. `F011_AC5_errorCoversNameTheReason…`: error cards → Damaged and Password sheets, message on opening stays; `data-cover="shown"` → cover in the record |
| book-titles | moved, all with their ids. `F027_AC3_longTitlesClampTwoLines`: two-line clamp, 140 px width and equal card height go; record clamps at three lines, a lying book shows one line with an ellipsis, `dir=auto`, full name in the tip. `F027_AC4`: "size never changes" goes (a spine's size comes from its title). `AC5`: `data-cover` words → the sheet's words. `AC9`: toolbar title → bar title |
| recent | moved, except three. `F012_AC2_recentOrder…`: progress bar roles and values go (Margin draws a line, `F069_AC3`; percent by unit `F012_AC2_progressPercentAndPageLabel`); order, `Page 120 of 190`, opening stay. `B11_…`: message comes on double-click. `F012_backlog_goneShareBook…_<look>` → one test; `data-cover="plain"` goes, no shimmer in the record stays. **Replaced:** `ADV06_missingRecentCard…` by `F060_AC5_missingAndDamaged` + `F062_AC4`; `ADV20_recentProgressTrack…` by `F069_AC3_lyingBooks` + `F069_AC4_readingNowContinues` (4 px smallest fill and equal card bottoms go: no cards); `F012_backlog_recentCardsNeverOverlap` by `F069_AC1` + `F069_AC3`. |
| notebook | moved. `F050_AC6_emptyStateTabsAndRescan`: tab list, tab arrow keys and Add folder on the Notebook go (F-061 AC-5: rail buttons); empty text, no count, no Rescan stay. `switchStaysInView…`: tabs → rail buttons. `groupHeaderOnOneLine_<look>_<theme>`: six → three |
| open-ui | moved. Heading → `Your shelf is empty.`, `Open a book` → `Open a file`. `F001_ui_sepiaMutedTextContrast`: `#705e46` → Margin's Sepia value, with contrast of at least 4.5 computed |
| open-drop | moved. `Drop a PDF to open it` → `Drop to open` |

**Stage F: settings, backup, rest (4 files) and the Margin files (12)**

| File | Fate and assertions that go |
|---|---|
| settings | moved, except `batch16_settingsBackdropIsTheScrimInEveryTheme`: **replaced** by `batch16_restoreConfirmBackdropIsTheScrimInEveryTheme` (Settings is a screen without a backdrop). `F022_AC1`: the dialog's Close button → Escape and the rail; blocked keys, wheel, Ctrl+O, first focus and focus return stay. `F022_AC2`: toolbar → View menu |
| backup-restore, open-with | moved, controls only |
| saved-files | moved. `look: 'classic'` → `'margin'` three times |
| **look** | file goes. `F033_AC1` **replaced** by `F067_AC1` + `F067_AC2`; `F033_AC2_lookRadiosKeyboardAndRestart` by `F067_AC4`; `F033_AC2_newerSchemaLookIsSessionOnly` by `F067_AC3_newerSettingsFile` + `F022_AC6`. **Removed**, as the palette and art are gone for readers: `F033_AC3_japanesePalette…`, `F033_AC3_linkQuestionViewIsJapanese`, `F033_AC5_pagesAndHighlightsIdentical…`, `F033_AC6_libraryArt…`, `F033_AC7_artIsLocal…`. Margin's colours: F-058 token unit test; link question: `F058_AC6_slipMessageAndLinkQuestion` |
| margin-look | `F058_AC1_chooseMarginAndRestart` **replaced** by `F067_AC1` + `F067_AC2` (the 200 ms switch time goes: nothing to switch). Moved: `F058_AC3` loses "Classic brings Nunito back"; `F058_AC4` loses the Look row; `F058_AC7_nothingMoves` loses the comparison with Classic, and the panel's width is checked as 320 |
| margin-rail | `F061_AC7_classicToolbarBack` **replaced** by `F061_AC7_noToolbarEveryControlInMargin`: no `header`; every former toolbar control is on the rail, in the View menu or on the bar, and the book stays on its page. Goes: the toolbar coming back. Takes the ADDs above |
| margin-panels | moved. `F063_AC7_classicBackAndPictures`: "search ends with the look, panel at the right, box and list button back" go; four pictures and "on the left" stay. `F063_AC6` takes the 640 x 480 ADDs |
| margin-screens | moved. `F064_AC4_blocks`: Look row, its help text and place in the order go; the 16 px gap is measured after another row with help. `F064_AC5_everythingStillWorks`: three Look radios, the change to Classic and back go. `F064_AC7_classicAndPictures`: the Classic launch goes, pictures stay |
| margin-notes | moved (row checked at bdc8f3b, after F-066). `F065_AC7_directionPairClassic` (line 743): the loop over `classic` and `japanese` from line 786 goes, to the end of that loop; the direction pair and the pictures stay. `F066_AC6_tabDirectionLooksPictures` (line 1333): the Classic launch, lines 1409 to 1417, goes (popover and `Close note` in Classic, no slips there); Tab order, mirrored sides, the one editor across two pages and both pictures stay. Today's popover in Margin stays proved by `F066_AC4_marginsGoFailedSaveReadOnly` (lines 1164 to 1191) and by `highlight-notes`. The other eleven tests: as is, no old look in them |
| margin-shelves | moved. `F057_AC8_backupAndRestore`: the wiped start shows the Settings screen, not the dialog |
| margin-bar, margin-library, margin-notebook-filter, margin-open-book, margin-piles, margin-record | as is |

### 5c. Signature (product owner)

**Signed 2026-12-26, with conditions.** No row is sent back. Checked against the test files at a5a9480:
all 92 files have a row; every test of `look.spec.ts`, `saved-files`, `settings`, `library-security`,
`F058_AC1`, `F061_AC7`, `F064_AC5`, `F057_AC8` read in full; the other rows that lose an assertion read at the
named tests; the "controls only" and "as is" rows by sample and by a search for old-look words. Nothing was run.

The four questions (reasons: `docs/reviews/po-decisions-margin.md`; spec: decisions 9 to 12):
1. F-061 AC-7: the replacement test is approved; the AC is reworded in this branch. Note: **Open is not on the
   rail**; the test finds it as `Open a file` on the Library and by `Ctrl+O`.
2. `saved-files`: moved; the three values only, nothing else in the file.
3. 640 x 480: approved, see condition 1.
4. What the builder may settle alone: the spec's new section "What the builder may settle alone". Short form:
   a Classic-only drawing from the spec's list, logged below under "Added in the build"; anything about saved
   data, backups, security, a regression case, a whole test, a number or a real difference comes back first.

Conditions (each is part of the signed table):
1. **ADDs first.** The 640 x 480 checks go into `F061_AC1_rail`, `F061_AC5_libraryAndNotebook` and
   `F063_AC6_narrowAndFullscreen` in **stage B** and pass there (these files are otherwise stage F). An old
   640 x 480 test goes only in a later commit. Same tolerance as the old test.
2. **`F067_AC1`**, no-file case: also asserts that the start writes no `look` (from `F033_AC1`).
   `F067_AC2_storedOldLookKeepsEveryOtherField` (unit) also takes `look: 5` and a missing `look`.
3. **`F067_AC3_newerSettingsFile`**: `readOnly` is true, and the bytes are compared again after the app has
   closed (from `F033_AC2_newerSchemaLookIsSessionOnly`).
4. **`library-security`, `F011_AC5_errorCovers…`**: all three reason words stay (`Damaged`,
   `Password-protected`, `Not a PDF`), with the shown cover of `two-pages`, exactly one cover file on disk,
   the message for each file and `expectBlocked(app, 0)`. If Margin shows no word for one of them: back to me.
5. **`themes`, `F005_AC1_themeControlNoBook`**: only the `title` attributes go. Exactly three theme choices,
   named Light, Sepia and Dark, chosen by mouse, `Enter` and `Space`, stay.
6. **`fullscreen`, `F041_AC5`**: on the Library the two button clicks become `F11` (leave, enter again), still
   asserted; with a book open, `Leave fullscreen` is found in the View menu.
7. **`settings`, `F022_AC1`** stays a regression case under its name. If the Settings screen lets `Ctrl+O`, a key
   or the wheel through, that is a real difference: back to me, no edit.
8. `expectBlocked` is never removed. A regression case whose meaning changed gets a new description
   (`F058_AC7`, `F052_AC1`, `F022_AC1`).
9. `F067_AC6_noSpecChoosesAnOldLook` looks for a seed or a choice of a look (`look: 'classic'`, a `Classic`
   radio), not for the bare words: `margin-piles` has a folder named `Classics`.
10. **After F-066 merges**, the list in section 7 is checked, plus: every `e2e/` file in
    `git diff --stat a8fd64d..main -- e2e/`; every `classic` or `japanese` seed in F-066's tests (today also
    `F066_AC6`'s launch with `look: 'classic', marginNotes: true`: that part goes, the popover with
    `marginNotes` off stays proved by `highlight-notes`); that F-066 added no settings field. Rows that change
    are signed by me before stage B starts.

**Added in the build** (builder; rule 4):

| Test | Assertion that went | Reason |
|---|---|---|
| `F039_AC2` (regression, bookmarks), `F010_AC2` (regression, highlights-panel), `F049_AC7` | Panel at the right edge → left edge at x 56; `F049_AC7`: it covers the page area of 584 px instead of 640 | Same check, on the side Margin's panels are (F-063 AC-1); 640 less the 56 px rail |
| `F027_AC1` (book-titles) | `title` attribute → second line of the spine's label, still the exact file name | Words in another place; same value |
| `F050_AC1` (notebook) | `aria-selected` on a tab → `aria-pressed` on the rail's Library, plus Notebook not pressed | F-061 AC-5: rail buttons, no tab list |
| `F012_AC2`, `F030_AC1` | Visible `Page x of y` under a Recent card → the spine's accessible name with the same numbers; `F012_AC2` also reads it in Reading now | A spine writes its page only for screen readers |
| `F041_AC1` | After the reload the book is opened again before `Leave fullscreen` is looked for | The View menu needs a book |
| `F041_AC2` (fullscreen, stage C) | The two side-strip zones and "a click in the strip reaches the page"; `book-view` x 80 → 56; the hidden `Open` button → the rail's first button (still takes no click) | The arrows are on the bar and come with it (F-059); the rail is 56 px (F-061 AC-6); no Open button in the toolbar's place |
| `F041_AC3` | The arrow clicked with the mouse is reached through the bar's zone, not a side strip; the `search-box` → the Search panel | F-059 AC-2; F-063 AC-1 |
| `F041_AC5` | `Leave fullscreen` with a book open is looked for after going back from the Library to the book, not on the Library | The rail has no View button on the Library (5c condition 6 is kept) |
| `F003_AC5` (book-spread) | Reading area numbers → x 56, y 0, 1544 x 852; the narrow window 1000 → 896 wide so the area is 840 as before | Margin's rail and bar (F-061, F-059) |
| `F043_AC5`, `F037_AC7`, `F052_AC5` (black-dark) | Focus ring `solid` → `dashed` | F-058 AC-5 |
| `F043_AC3` | No assertion went: a book is opened before the evening pick, which is made in the View menu | With no book, Settings shows the daytime theme under `Theme (daytime)` |
| `F052_AC3`, `F052_AC7` (black-dark) | The page ring's colour → `#5E5E5E` | Margin's page edge in Dark (F-058) |
| `F052_AC5` | `--surface-raised` is not black; the floating search box's edge → the Search panel's line; the contents panel's line is on its other side | Margin's raised surface is black in Dark; panels are docked on the left (F-063) |
| `F038_AC7` (scrubber) | The dot's ring | Margin draws the dot without one |
| `F036_AC2`, `F036_AC7_tabOrder…` | No assertion went: the drag waits for the pages to be laid out again after a resize; the double-click lands on a word of the gloss, not the middle of its box | Margin's layout settles after the window does, and the middle of the box is a space |
| `F022_AC2`, `F022_AC6` (settings) | No assertion went: a book is opened (again after the restart in `F022_AC2`), because the View menu, where the toolbar's theme control is, needs one | As `F043_AC3` |
| `F011_UI_libraryInThreeThemesWithStates` (library, stage E) | `No PDF files here yet.` nowhere → not on the second folder's shelf, and exactly once on the page | Every folder has its own shelf with its own message (F-060) |
| `F011_AC…` second start (library-covers, stage E) | All library reads 3 → covers made 3 (`coverStats.made`) | Margin's title reads count as library reads too (plan section 7) |
| `F027_AC3` (book-titles, stage E) | "Nothing overflows" for the two long titles | A lying book's long title runs past its line under the ellipsis; `short` and `rtl` are still checked |
| `F012_AC3_missingBadge…` (recent, stage E) | `Page 50 of 119` under the card → the spine's accessible name; `Remove from recent` is reached with Tab from the selected spine | A spine writes its page for screen readers; the button is in the book record (F-062) |
| `F021_Backlog_noFoldersAndNoRecentBooks…` (recent, stage E) | No `Library` heading; the old heading and button → `Your shelf is empty.` and `Open a file` | Margin's empty screen is the Library (same wording move as open-ui) |
| `ADV12_startFocusesFirstRecentCard…` (recent, stage E) | First focus on the first Recent card → on `Continue` | F-069; as signed for library-open's `ADV12` |
| `F050_AC2_pageTextWithSavedOffset`, `F050_AC3_missingNetwork…` (notebook, stage E) | No assertion went: the test waits for the cached titles, then expects the PDF's title in place of the file name | Margin caches titles early enough to race the Notebook's first load |
| `F001_AC6_replaceViaDrop` (open-drop, stage E) | No assertion went: the drag starts after the pages are drawn | A drag begun while they render leaves the drop zone up |
| `F064_AC4_blocks` | No check lost beyond the signed Look row: "16 px after a row with help" after the evening row was already there; the gap above Evening theme is now measured from the Theme row's control | Look no longer stands between them |
| `F049_AC1` (search-list, stage D) | After the list closes, "the box stays open"; the list button's label after a query with no match | The floating box and its list button are gone; closing is checked by panel count 0 and no rows |
| `F049_AC6` (search-list, stage D) | Box and count stay when another panel opens; the current row in view and `aria-current` when the list is opened again | The signed "list opens again" line: another panel ends the search (F-063 AC-4). The query is typed again before the arrow keys; rail button `Bookmarks` |
| `F049_AC3` @slow (search-list, stage D) | No assertion went: the title count is read from the count line, the spinner inside the Search panel | One panel (F-063 AC-3) |
| `ADV07_smallWindow…` (contents-panel, stage D) | The big arrows are hidden under the panel | Edge strips are gone; the arrows are on the bar. The reading area width check stays |
| `F039_AC1_rtlSinglePageAndScanned` (bookmarks, stage D) | Ribbon side of the page pill → the other side of the bar's page numbers, mirrored right to left | F-059's bar order (ribbon, then page numbers) |
| `F039_AC2_oneRowAt640x480` (bookmarks, stage D) | Ribbon 32 px → 36 px; order Back, ribbon, page numbers | F-059: everything on the bar but the arrows is 36 px |
| `F048_AC3_colourFilter` (highlights-chapters, stage D) | Swatch colour: highlight token → the mark colour of F-059's table | F-063 AC (the panel's swatches are the bar's mark colours) |
| `F010_AC4_noBook…` (highlights-panel, stage D) | Button `Open` → `Open a file` | Margin's empty Library (same wording move as open-ui) |

Rows for regression cases are logged so the product owner can read them; nothing in them checks less.

**Left as it was, for the product owner** (stage B). All are regression cases that stay red until decided. Nothing
else in `F009_AC1`, `F021_AC1`, `F029_AC3`, `F032_AC5` and `F041_AC1` fails (checked with a throw-away copy).

| Test | What differs in Margin |
|---|---|
| `C001_smoke…` (app) | Expects the heading `Book Reader`; Margin's empty Library says `Your shelf is empty.` The row says "as is" |
| `F001_AC2_dialogOpensBook` (open-book) | `Open a book` is `Open a file`; with a book open there is no Open button (only Ctrl+O). The row says "as is" |
| `F004_AC1_keysTurnSpreadsLtr`, `F004_AC2_rtlKeysAndButtons` (navigation) | Arrows are expected in 56 px edge strips; they are on the bar. The row says "as is" |
| `F049_AC3_listFollowsQueryBoxAndBook` | Panel title with a count, closing only the list, Escape in the list closing it: one panel in Margin. Only the list button after a restart is signed |
| `F041_AC1_keyButtonEscapeToggle` | The menu button has no `title`, `aria-pressed` or icon. Signed parts are moved |
| `F021_AC1_toggleSaves…` | The direction buttons have no tooltip "Reading direction (remembered for this book)" |
| `F029_AC3_colourNoteDelete…` | At 800 x 700 the pill overlaps page 3 but its last button, Delete, ends beside it (x 646, page ends at 629). The test's comment speaks of the pill, its code measures Delete |
| `F009_AC1_highlightButton…` | **Margin bug:** the pill stands 2 px above the selection, not 8. `PILL_HEIGHT_PX` is 32 in `floating-buttons.tsx`; Margin's buttons are 36 px and the pill 38 px |
| `F032_AC5_textHighlight…` | At 400% the highlight is 1.77 px from the text (limit 1.5, F-032 AC-5). Made at fit, that is 0.44 px, so probably rounding at Margin's other fit size; the cause isn't proved |

### 5e. Stage B: rows signed and the red cases decided (product owner, 2026-12-26, at 5629a62)

Read: `git diff 827dcb4 5629a62 -- e2e` (every spec file but the new one, and the helpers that hold checks).
Nothing run. **No assertion was found dropped or loosened that no row names.** Two helpers check more than
before (`expectFitPressed`, `expectDirectionPressed`: the other choice is not pressed).

**The five rows of "Added in the build" dated stage B: all signed, none sent back.**

| Row | Signed | Note |
|---|---|---|
| `F039_AC2`, `F010_AC2`, `F049_AC7`: panel at x 56 | Yes | The two "box does not cover the panel header" checks of `F049_AC7` went by the signed table |
| `F027_AC1`: file name in the label | Yes | Same exact value |
| `F050_AC1`: `aria-pressed` on the rail | Yes | Stronger: Notebook is checked as not pressed |
| `F012_AC2`, `F030_AC1`: page in the accessible name | Yes | Covers `relocate`'s three `Page 3 of 4` lines too. The visible words are checked in Reading now |
| `F041_AC1`: book opened again after the reload | Yes | With the decision below |

**The red cases. Each keeps its name and its place in the regression suite; every line not named here stays.**

| Test | Goes | Exact replacement | A Margin fault? |
|---|---|---|---|
| `C001_smoke_windowTitleAndNoConsoleErrors` | The heading `Book Reader` | `window.getByText('Your shelf is empty.', { exact: true })` is visible **and** `nav[aria-label="Tools"]` is visible. Page title, native title and `errors` equal `[]`: unchanged | No. The app's name is the window's title, still asserted |
| `F001_AC2_dialogOpensBook` | `Open a book` as the big button's name; the toolbar's Open button after the book opened | Before: the button named `Open a file` on the empty Library is visible and is the one clicked. After the book has opened: that button has count 0, **and** `Ctrl+O` pressed with the page focused makes exactly one more call to the stubbed file dialog. Open book, both titles, no blocked request, no toast, no error: unchanged | No. F-061 put Open on the Library and on `Ctrl+O` (accepted 2026-12-25) |
| `F004_AC1_keysTurnSpreadsLtr` | "in the right / left strip beside the reading area" and 56 x 56 px | Both arrows are inside the bar's box (within 1 px); `Previous spread` is the bar's first control at the left end and `Next spread` its last at the right end (`right(previous) <= next.x`, nothing of the bar left of previous or right of next but its padding); each arrow is 44 x 44 px within 1 px (F-059 UI); the loop "the arrow covers no page" stays as it is, for both arrows | No. F-059 AC-1 |
| `F004_AC2_rtlKeysAndButtons` | The strips | In `rtl.pdf`: `Next spread` at the bar's left end, `Previous spread` at its right end (`right(next) <= previous.x`), both inside the bar; the click on `Next spread` showing 8, 9 stays | No. F-059 AC-2 |
| `F049_AC3_listFollowsQueryBoxAndBook` | The title `Search results (8)` and `Search results`; "Escape in the list closes the list"; the list closed alone by its own close button or the list button, and remembered as closed | (a) Title: the heading is `Search`; the count line reads `1 of 8` after the query `Page` and is empty after the query is cleared. (b) `Escape` on a focused row: the panel stays open with its rows and the field has the focus; a second `Escape` closes the panel. (c) After each way out (`Escape` in the field, `Close search`): panel count 0, then `Ctrl+F` shows the panel again with the field focused and the rows of the kept query. (d) `listButton` has count 0 throughout. (e) Another book: panel count 0, `searchRows` empty, `Ctrl+F` shows the no-query sentence and no row: unchanged. (f) After the restart: no panel before `Ctrl+F`, and after it the no-query sentence and no row. New query refills, `No matches`, no page errors: unchanged | No. One panel is F-063 AC-3 and AC-4 |
| `F041_AC1_keyButtonEscapeToggle` | `title`, `aria-pressed` and the icon on the menu's button | With the View menu open in the window: exactly one `button[data-menu-action]` whose text is `Fullscreen` followed by `F11`, `aria-keyshortcuts="F11"`, and none reading `Leave fullscreen`. In fullscreen (rail back, menu open): exactly one reading `Leave fullscreen` followed by `F11`, and none reading only `Fullscreen`. Toast, bounds, held key, modifiers, both clicks, reload: unchanged | No. The button says its name, its key and its state in words (F-061 AC-3); a tooltip or a pressed state would say them twice |
| `F021_AC1_toggleSaves…` | Nothing | **The test stays as stage B left it** (the `title` read inside the open menu). Fix the app: both direction buttons of the View menu get `title="Reading direction (remembered for this book)"` (one optional `title` on `Choices`' options in `rail/view-menu.tsx`; nothing drawn changes) | **Yes, fixed here.** F-021 promised the reader this sentence; Margin lost it and no spec said it should |
| `F009_AC1_highlightButton…` | Nothing | **The test stays.** Fix the app in `features/highlights/floating-buttons.tsx`: the pill's height in the placing sum is the pill's real height (38 px: 36 px buttons and a 1 px border each side), measured or as one named value; if the placing sum has a unit test, it gets the 38 px case | **Yes, fixed here.** 2 px in place of F-009's 8 px on every selection is normal use, and a red regression case proves it |
| `F029_AC3_colourNoteDelete…` (decided 2026-12-26, after the measurement) | The two place checks read the Delete button's box | They read the pill's own box (the element that holds the floating buttons): its vertical centre is inside page 3 and `pill.x < page3.x + page3.width && pill.x + pill.width > page3.x`. Added: `deleteButton` is visible and its box ends inside the window (`x + width <= 800`). Everything else unchanged | No. The AC says the controls stand "on the first visible part"; the test's own comment and message speak of the pill, and a 486 px pill cannot keep its last button over a 402 px page. A correction, not a loosening: the pill is what was meant, and Delete's reach is now asserted |
| `F032_AC5_textHighlightAndSearchMarkAlignOverDetail` (decided 2026-12-26) | For the text highlight made at fit only: the fixed 1.5 px between overlay and text span at 200% and 400% | (1) Made at fit, then zoomed (the reader's usual way, kept): overlay and span within `Math.max(1.5, 0.5 * k)` CSS px, `k = shown.width / fitPage.width`, so 1.5 at 200% and about 2 at 400%. The second check (scaled fit place, `1 + 0.5 * k`) is unchanged. (2) New: at 400% a second highlight is made on S2 and must lie within 1.5 px of its span there. Search mark, area and OCR checks: unchanged, 1.5 px. If (1) still fails at the measured 1.77 px, it comes back to me; no other number moves | Not F-067's and not Margin's: a highlight's height is rounded to whole pixels when it is made and zoom multiplies that, in every look (F-032 AC-5 already allows this half pixel times k for places read at fit). F-032 AC-5 is reworded in this branch. The real cure (height from the text span) changes what is saved for new highlights and is a backlog line, not this feature |
| `F008_AC1_dragAndHighlightButton_ltr` | Nothing | Red for the pill's height too; passes with the 38 px fix. The test stays | Same fault as `F009_AC1` |
| Link preview, 6 px above a link in place of 8 (`PEEK_CARD.extraHeight` 56, really 58) | Nothing here | Not fixed in F-067: no test is red, 2 px, and nothing covers the link. Backlog, fast lane batch-23, with F-045's spec line then | A small Margin fault, later |

For the builder: the two fixes are app code inside F-067 (spec decision 13); each is its own commit with the
red case named in the message. Anything else these seven tests turn out to need comes back to me.

### 5f. Stage C: rows signed and the red tests decided (product owner, 2026-12-26, at 890fe5f)

Read: `git show` of `b284be4`, `82215da`, `890fe5f` under `e2e/`, the red tests, their specs and the Margin
code. **Nothing run**: the 158 / 15 count is the builder's. Where a decision rests on a size I could only
estimate, it says so and says what to measure.

**The ten stage C rows of "Added in the build": all signed, none sent back.** `F041_AC2`, `F041_AC3`,
`F041_AC5`, `F003_AC5` (1544 x 852 is 1600 x 900 less the rail and the bar; 896 keeps the 840 px area),
the dashed ring (three tests), `F043_AC3`, the `#5E5E5E` page edge (F-058's token table: stronger than
`--border`), `F052_AC5`'s panel lines, `F038_AC7`'s dot (its colour is 3:1 on the bar, F-059 AC-3),
`F036_AC2` and `F036_AC7_tabOrder…`.

**Changes no row names, read and accepted** (all follow the signed table in 5b; listed so they are seen):
`F038_AC3`'s "shown within 200 ms" goes with "hides after 1.5 s" (the track is always drawn); `F038_AC7`'s
track is `--text-muted` and its marks `--mark-ink` and `--mark-sunny` (F-059 AC-3, AC-5); `F038_AC1` reads the
chapter line and the page text apart; `F036_AC7_looks` is three tests, one a theme; `themes`' two colours
are Margin Sepia's `--surface` and Margin Light's `--bg`. **No other dropped or loosened check found.**

**The 15 red tests.** "Fix the app" means: the test stays as stage C left it, the fix is its own commit
naming the test. Every line of a test not named here stays.

| Test | Decision | Exact assertion or fix | Why |
|---|---|---|---|
| `F038_AC2_smallWindowNeverCutsPagePart` | **Fix the app** | At 640 px with `Back to page N` shown the bar's fixed parts are wider than the bar (my sum from the classes: about 650 px for 584), so the page button and the next arrow leave the window. Order of giving way: the title, the chapter line, then the track; never an arrow, Back, the ribbon or the page numbers. Fix in `scrubber.tsx` (bar variant): the track's `min-w-40` becomes `min-w-[clamp(64px,calc(64px+(100vw-640px)*0.37),160px)]`: 64 px in a 640 px window, 160 px from 900 px on, so `F059_AC7`'s "track at least 160 px at 900" holds. If it is still red: report the width of each bar item at 640 with Back; it stays red and comes back | A reader on a small screen loses the page button (F-038 AC-2, F-059 AC-7) |
| `F040_AC7_readOnlyFileChangesSessionOnly`, `F040_AC7_changedBookIgnoresStoredOffsetAndKeepsAside` | **Fix the app** | While go-to-page is open in Margin, a staying message may not cover it: a click on `Set printed page number…` reaches it, and the message's `Dismiss` still takes a click. Fix: the go-to panel is drawn above the message stack (in `navigation.tsx`, the Margin `className` of `GoToPage` gains `z-[60]`; the stack is `z-50`). If the panel then hides `Dismiss`, lift the stack instead (its lower edge 8 px above the panel's top) and say which was done in a row | An important button is covered exactly when the reader is told the book is read-only or changed |
| `F006_AC2_zoomStepsIndicatorAndCanvasPixels`, `ADV08_darkThemeScrollbarsAndPageDownWhenZoomed` | **Fix the app** | `rail/view-menu.tsx`: `title="Zoom out (Ctrl+-)"`, `title="Zoom in (Ctrl+=)"`, `Fit spread` option `title: 'Fit spread (Ctrl+0)'`, `Fit width` option `title: 'Fit width'`, and the percent `span` gets the toolbar's `percentTitle` unchanged (`Fit spread · 87%`; `Zoom · 90% · PageUp/PageDown turn pages`; `Fit width · N% · PageUp/PageDown turn pages`), moved to one shared function. Nothing drawn changes | The three zoom keys and "which keys still turn pages when zoomed" (ADV-08) are said nowhere else in Margin. Same ruling as `F021_AC1` |
| `F005_AC1_themeControlNoBook` | New assertion; **5c condition 5 is changed by me** | Mouse part: unchanged. Keyboard part with no book: `Ctrl+,` opens Settings; `Tab` (at most 15) until the focus is on a radio of the group `Theme`, which is the checked one (`Light`); `ArrowRight` → `expectThemeApplied('Sepia')` and the Sepia radio checked; `ArrowRight` → Dark; `ArrowLeft` → Sepia; `ArrowLeft` → Light. `expectBlocked(app, 0)` stays. `Enter` and `Space` stay asserted on the View menu's theme buttons in `F005_AC1_themeControlWithBookOpen`, unchanged | Not a fault. With no book the theme is a Settings radio group (F-020, F-064); a radio group is one Tab stop, chosen with the arrow keys, as every other Settings row since F-020. Nothing is out of the keyboard's reach |
| `F041_AC4_escapeOrder` | New assertion | With Settings open in fullscreen, after the 2 s wait: `controls()` equals `{ toolbar: true, indicator: true, arrowStart: true, arrowEnd: true }` and `expectSeen(rail(window))`. After `Escape`: Settings hidden, still fullscreen, focus on no control, pointer to the middle, `expectControls(NOTHING)`: unchanged | Not a fault. Settings is a screen, not a dialog over the pages (F-064: "the reading area is measured for hiding the controls only while a book is being read"); it behaves as the Library in F-041 AC-5 |
| `F038_AC5_tabSliderAndPreview` | New assertion | `indicator(window).focus()`; `Shift+Tab` → the focus is on the bookmark ribbon button; `Shift+Tab` → `slider` is focused. Added: from the slider, `Tab` twice → the page button is focused again. Everything after (ring, aria values, previews) unchanged | Not a fault. F-059 AC-1 fixes the bar's order: track, ribbon, page numbers; DOM order is Tab order (F-059 plan). The slider is one stop away, in the other direction |
| `F003_ui_spreadInThemes` | New assertion | In each theme, with the View menu open: the pressed button of the group `Reading direction` has `box-shadow` equal to `<--focus-ring as rgb> 0px 0px 0px 2px inset`; the other button's `box-shadow` is `none`. The screenshot stays | Not a fault. F-061 AC-3: "the choice in force in each group has the ink frame" |
| `F052_AC5_floatingThingsHaveEdges` | New assertion for the toast; a rule for what follows it | The toast: background equals `--surface` and is `rgb(0, 0, 0)`; all four borders `1px solid rgb(255, 255, 255)` (`--focus-ring`); `box-shadow: none`. The things after it in the test (Meaning card, go-to, link preview) were not reached: where one has Margin's ink edge in place of `--border`, the builder writes its exact edge the same way if it is a solid line of 1 or 2 px on all four sides in `--focus-ring` or `--control-border`, with a row. A thing with a side without a line, or another colour: back to me | Not a fault. F-058 AC-6: a message is a slip with a 1 px ink edge and no shadow. White on black is a stronger edge than the one F-052 asked for |
| `F052_AC6_highlightsSearchSelection` | New assertion for the search part | In Dark: another match has `background-color: rgba(0, 0, 0, 0)` and `outline: 1px solid` in `--text` (`rgb(217, 217, 217)`); the current match the same with `2px`; `contrastRatio(--text, paperOf(page 2)) >= 3`; inside both matches the text against its ground stays `>= 4.5` (the second check of `measure`). In Light and Sepia: a match has no background and a `1px solid --text` outline, in place of the two `--search-hit` values. Highlights (five colours, bands) and the selection (42 % in Dark, 35 % in Light and Sepia): unchanged; if a selection line is red after this, it stays red with the measured value | Not a fault. F-063 AC-5: a match is an ink outline, never a tint, in all three themes |
| `F028_AC1_themedDialogFocusOrderAndLongAddress` | New values, signed | The table holds Margin's tokens (`styles.css`, F-058's table). Light: dialog and address ground `#FFFFFF`, edge `#14171A`, text `#14171A`, Open `#14171A` with `#FFFFFF` words, ring `#14171A`, scrim `#14171A66`. Sepia: ground `#F3EAD3`, edge, text, Open and ring `#2B2416`, Open's words `#F3EAD3`, scrim `#2B241666`. Dark: ground `#000000`, **edge `#FFFFFF`** (a slip's edge is `--focus-ring`; stage C wrote `#D9D9D9`), text and Open `#D9D9D9`, Open's words `#000000`, ring `#FFFFFF`, scrim `#00000099`. Radius `20px` → `4px`; the focus ring `2px dashed`. If the app shows another value anywhere: red, back to me with it | Not a fault. F-058 AC-6 (already asserted for Light in `F058_AC6`) and AC-5 |
| `F004_AC3_noBookOrLoadingDoesNothing` | New assertion | `window.getByRole('button', { name: 'Open a file', exact: true })` is visible | Same ruling as `F001_AC2` (5e) |
| `F004_AC7_indicatorFollowsEveryRoute_bothDirections` | New number | "Resize into single-page mode": `setContentSize(app, 896, 800)` and `expectInnerSize(window, 896, 800)`, so the reading area is 840 px as in Classic (1000 less 160); a 1000 px window now has a 944 px area and shows two pages. If the red line is another one: it stays red and comes back with the line | Not a fault; the row signed for `F003_AC5` |
| `F004_AC7_keyboardOnlyAndFocus_bothDirections` | New assertion | The outline of each focused arrow equals `dashed 2px` (was `/^(solid|auto) [1-9]/`) | F-058 AC-5; stricter than before |

**`F038_AC2` again (2026-12-26, measured after the 64 px track, at 774f076).** Still red at 640 x 480 with `Back` shown: `Next spread` ends at x 654 (rail 56, padding 8, items 44 + 165 + 32 + 0 + 64 + 36 + 121 + 44, seven 12 px gaps), limit 640.

**Fix, app code in F-067:** in `features/navigation/margin-bar.tsx` the bar's gap is 8 px while the window is under 900 px wide and 12 px from 900 px on (`gap-2 min-[900px]:gap-3` in place of `gap-3`). By arithmetic `Next spread` then ends at 626 and the padding at 634. No control shrinks, loses words or leaves; the arrows stay 44 px. **The test stays unchanged.** The builder measures it. If it is still over, or over with a longer `Back` label or page label, the next step is already decided: under 900 px the 32 px title (three letters there, and the window's own title says it) is not drawn while `Back` is shown; the builder says in its report if it took that step. A shorter `Back` label is refused: its words tell the reader where it goes. Gate 2 adds the gap to F-059's UI lines.

For the builder: three app fixes (bar, go-to over a message, zoom tooltips), each its own commit. The
test edits above are exact; anything else these tests turn out to need comes back to me.

### 5g. Stage E: rows signed and the red tests decided (product owner, 2026-12-26, at 24a765c)

Read: the e2e diffs of `5452864`, `5649f57`, `b41f644`, `0900316`, `584c1d9`, `3c626ed`, `36ccbee`, `ef05bda`,
and the app code named below. Nothing run (110 of 118 is the builder's count). **No assertion was found
dropped or loosened that the signed table or a row does not name.** Checked against 5b: the three replaced
Recent tests, `ADV05`, `F011_AC3_toolbarOneRowAt640x480` (its ADD is in `margin-rail`, lines 185 and 640),
`library`'s card and pill colour checks, the Notebook's tab list, and six → three header tests. "No book file
is read a second time" (`readsAfterMaking + 1`, `0` after the restart) is still asserted.

**The eight stage E rows of "Added in the build": all signed, none sent back.**

| Row | Signed | Note |
|---|---|---|
| `F011_UI_libraryInThreeThemesWithStates` | Yes | "Exactly once on the page" is stricter than before |
| `F011_AC2_secondShow…`: covers made 3 | Yes | The two "no second read" numbers stay |
| `F027_AC3`: overflow of the two long titles | Yes | One line, `nowrap`, `ellipsis` and "longer than the line" are asserted in its place |
| `F012_AC3_missingBadge…` | Yes | |
| `F021_Backlog_noFoldersAndNoRecentBooks…` | Yes | |
| `ADV12_startFocuses…` (recent) | Yes | |
| `F050_AC2`, `F050_AC3`: wait for titles | Yes | **The same check.** Page text, order and badges are compared exactly as before; only the book's name in the expected rows changed, to the stricter F-027 value. `settleTitles` was already used by `F050_AC1` and `AC4`. The Notebook showing a file name until a title is cached is as before, in every look |
| `F001_AC6_replaceViaDrop`: wait for the pages | Yes, with the backlog line below | The wait may stay: this test proves a drop replaces the book, and a drop always clears the zone (`reset()` in `use-file-drop.ts`) |

**The drop zone that sticks.** By reading, a reader can get stuck: `use-file-drop.ts` counts `dragenter`
against `dragleave`; when the element under the pointer is replaced while pages render, its `dragleave` never
comes, the count stays above 0 after the pointer leaves, and only a drop clears it (`dragend` does not fire for
a file from outside). The zone takes no clicks but covers the page. Not proved by a run. **Not fixed in
F-067:** the hook is F-001's, unchanged here, the same in every look; it needs a drag begun in the moment pages
render and then given up; nothing saved is touched. **Backlog, fast lane batch-23, a failing test first:**
`dropZone_goesWhenTheDragLeavesWhilePagesRender` (open a book, `dragFiles` at once with no wait for the
canvases, `cancelDrag`, the zone is hidden within 2 s). The wait in `F001_AC6_replaceViaDrop` gets a comment
naming that test.

**`launch-args F018_AC2_launchPdfOpensInsteadOfLastBook` (failed once, then passed).** Nothing explains it
by reading: stage E did not touch this test (the one changed line is in `…nonPdfArgument…`), and F-067 changed
nothing in the launch path. The test starts the app twice, kills the first, and has two 10 s waits on
`session.json`; three teams were running tests on a PC short of memory. It stays as it is, no retry, no longer
wait (a regression case). If it fails again, the failing line comes to me.

**The red tests.** None is a regression case. Every line not named stays.

| Test | Decision | Exact assertion or fix | A fault? |
|---|---|---|---|
| `F001_AC1_emptyStateAndTitle` (open-book) | Test edit | `bigOpenButton` is the button named `Open a file` (exact), count 1 and visible; the toolbar's `Open` → `getByRole('button', { name: 'Open', exact: true })` has count 0. `or drop a PDF here`, both titles, no open book: unchanged | No. As `F001_AC2` in 5e (F-061) |
| `F001_AC1_buttonsAndCtrlOUsePdfFilter` | Test edit | `Open a file` clicked: 1 call. `Ctrl+O`: 2 calls. The third click (toolbar) goes from this test; both calls have `PDF_FILTER`. Cancel changes nothing, no toast, title, button still visible: unchanged. The other button's filter is asserted in the next test | No |
| `F001_AC6_replaceViaButton` | Test edit | After the book is at page 5: `Control+l`, the Library is shown, the header's `Open a file` (exact, count 1) is clicked. Added: the dialog was called once with `filters` equal to `PDF_FILTER`. Then `expectOpenBook` (Spring, 106 pages, page 1) and the native title: unchanged | No. With a book open the button is on the Library (F-061 AC-5, AC-7) |
| `F001_AC6_sameBookChangesNothing` | Test edit | The same route for the dialog step: `Control+l`, then the header's `Open a file`. One dialog call, the 1 s wait, page 7, the file name, no toast, and the control with another book: unchanged | No |
| `ADV12_ctrlLFocusesFirstRecentCardAndEnterOpensIt` (library-open) | **App fix; the test stays** | Cause, by reading: the first `Ctrl+L` draws the Library from the list read before the book was opened, so there is no `Continue` yet; `focusFirstRecentCard` puts the focus on the first spine; the rescan then brings `Continue`, but `useFocusFirstRecent` sees the focus "moved" and leaves it. Fix in `features/library/recent-section.tsx` and `shelves.tsx`: `focusFirstRecentCard` remembers the element it focused itself; when `Continue` appears while the Library is shown and the focus is still on that element, on `body` or on the Library heading, the focus goes to `Continue`. A focus the reader moved (any other element) is never taken. If the cause turns out different, it comes back to me | **Yes, fixed here.** F-069: the first focus is `Continue`; `Enter` on a spine selects, it does not go on reading |
| `F012_backlog_undecodableCachedCoverIsMadeAgain` (recent) | **App fix and test move** | Fix in `features/library/book-record.tsx`: the record's cover `<img>` gets `onError`: the picture is dropped (shimmer back) and `requestCover(path)` is called, once for each time the record's cover effect runs (the fresh bytes are then shown from `madeCoversStore`, as today). A second failure leaves the plain block with no shimmer, never a loop. Test: after `Rescan`, `selectBook(window, bookCard(window, 'two-pages'))`; the record's cover has `naturalWidth > 0` within 15 s; `isWebp` polls true within 15 s; `expectBlocked(app, 0)`. The `data-cover="shown"` line goes (no cards) | **Yes, fixed here.** A bad cache file left a broken picture in the record for good; Classic made it again (F-012's backlog) |
| `F012_backlog_coverBeingRemadeWhenAScanRunsStillGetsItsCover` (library-covers) | Same fix, test move | After the bad file is written and the six books are added: `Rescan`; `selectBook` on `book`; `Rescan` clicked again at once (the queue is dropped while the cover is asked for); then the record's cover has `naturalWidth > 0` within 30 s and `[data-record-shimmer="cover"]` has count 0; `expectBlocked(app, 0)`. The `data-cover="loading"` line goes: Margin's queue is not kept busy by other books, so that moment can't be held still; if the builder can hold it with a hook the tests already have, it asserts the shimmer there too | Yes, same fault |
| `F021_Backlog_openAFileButtonAndRecentWithoutFolders` (recent) | Test edit | The `No library folders yet…` line → the button `Add folder` (exact) is visible in the Library's header, and `Your shelf is empty.` has count 0. Heading, one Recent book, `Open a file` count 1, `Open a book` 0, `Pick a book…` 0, the dialog opening the book, nothing blocked: unchanged | No. F-060 drew no such sentence; the way to add a folder stands in the same header by its name |

For the builder: two app fixes (first focus, cover remake), each its own commit with the red test named.
The fix for the cover is also checked by a unit or component test if `book-record` has one.

**For Gate 2 (noted, not decided here):** `notebook.spec.ts` asserts loading, empty and failed in Margin; "too
many" only in `notebook-many`, which runs with `BOOK_READER_FULL=1` (2 of 2 passed, the coordinator's count).
The covers `@slow` test was not run: it belongs to the release gate.

### 5h. Stage D: rows signed and the red tests decided (product owner, 2026-12-26, at 5e3545c)

Read: the e2e diffs of `1624c57`, `872d599`, `baa15ab`, `f12d004`, `72bca5e`, `7a01d24`, `8fc766c`, `bf0e9d9`
(`1b17b35` is the pill fix of 5e), F-063's and F-049's words, and Margin's panel styles. Nothing run (124 of
128 is the builder's count). **No assertion was found dropped or loosened that the signed table or a row does
not name.** The four whole tests that went (`F010_AC1_toolbarOneRow…`, `F013_AC1_toolbarOneRow…`,
`F014_AC1_closingReturnsFocus…`, `F014_AC3_boxFitsAt640x480`) are the signed replacements of 5b. The 4 px "one
line" allowance in `F039_AC2` was there before.

**The eight stage D rows of "Added in the build": all signed, none sent back.** `F048_AC3`'s swatch colours
are now exact values, which is stricter.

**Looked at closely.**
- `highlight-geometry`, the pill hidden for the screenshot: **the same check.** The picture measures the
  text's ink against the drawn highlight; the pill's outline is neither. Hiding it uncovers more of the
  region, never less, and the rule is removed after the picture.
- `F032_AC5`: **as I meant it.** 0.89 px against 1.5 at 200%, 1.86 against 2.15 at 400%, and the highlight made
  at 400% 0.003 px off against 1.5. The short line of S2 and the search closed first are fine: the search
  mark's checks have run by then, and the AC asks only that a highlight made at 400% lies on its text.

**The red tests.** Every line not named stays.

| Test | Decision | Exact assertion or fix | A fault? |
|---|---|---|---|
| `F049_AC3_listFollowsQueryBoxAndBook` (regression) | Test edit; **my 5e row was wrong twice** and this replaces its parts (a) and (c) | (a) The count line reads `6 of 8` after the query `Page` (the first search, `Page 6`, left the book on page 6, and a new query starts at the shown page). (c) After each way out (`Escape` in the field, `Close search`): panel count 0; then `Ctrl+F` shows the panel with the field focused, **the field empty, the no-query sentence and no row**. The query is typed again where a later step needs rows. Parts (b), (d), (e), (f) of 5e: unchanged | No. Closing ended the search in Classic too (F-014: marks and query go; "remembering the last query" is out of scope). F-049 remembered only that the list was open, and F-063 says that memory has no use with one panel (its decision 3 and the note under AC-7). The reader loses nothing |
| `F048_AC7_lookStatesAndLogs` | Test edits, all from F-063 AC-2 | (1) Gap between colour buttons: `toBeCloseTo(4, 0)`; each button 36 x 36 px within 0.5 (was at least 24). (2) Header lines: `above: '1px'` goes; `own: '0px'` and `dirAuto` stay; the title's left and the count's right are each 18 px within 1 (were at most 17). (3) Pressed: the `box-shadow` pair → the button's border is `2px solid`, its colour `rgba(0, 0, 0, 0)` when not pressed and the value of `--text` when pressed, in each theme. (4) Focus ring: unchanged (outline shown, colour `--focus-ring`). (5) Keys line: text `J / K to move`; colour `--text-muted`, size 13 px; its box starts at or right of the fifth button's right edge, its vertical centre is inside the buttons' line, and it ends inside the panel (was: under the buttons). (6) Headers: colour `--text`, size 13 px, weight 600 (was muted, extra small); heading role, no button inside, `title="Preface"`: unchanged. (7) Long title, the 33 px height, 320 px, no colour row when empty, loading, failed or changed, the log, the read-only file: unchanged. If any of these unchanged lines is red: it stays red and comes back with the value | No. F-063 AC-2: 36 px buttons 4 px apart, a chosen one framed, the hint `J / K to move` at the right of that line, headers at 13/600. Rows have no hairline in Margin (the selected row has the ink ring) |
| `ADV15_colourDotIsBigAndCentredOnFirstLine` | **App fix; the test stays** | In `styles.css`, Margin's `[data-testid='panel-row-label']` gets `align-self: start`, so its box is its one line and not the row's two. Nothing drawn moves (the words already stand on the first line). If the dot is then more than 2 px off the line's centre: red, back to me with both numbers | A measuring fault, not a seen one; fixed here because the test must stay |
| `F014_AC2_marksMatchTextRangeAndScrollAndThemes` | Test edit, the ruling of `F052_AC6` (5f) | In each theme: the two "`--search-hit` is defined" lines and the two fill comparisons go. In their place: another match has `background-color: rgba(0, 0, 0, 0)`, `outline-style: solid`, `outline-width: 1px` and `outline-color` equal to the value of `--text`; the current match the same with `2px`. "No filter between the mark and the page box": unchanged | No. F-063 AC-5 |

For the builder: one app fix (the label's `align-self`), its own commit. `F049_AC3` keeps its place in the
regression suite. Gate 2 adds F-049 (AC-3), F-048 (AC-7) and F-014 (AC-2) to the specs to update.

### 5i. Stage F: removed tests checked, rows signed (product owner, 2026-12-26, at a65b715)

Read: `a383889`, `66e782c`, the deleted `look.spec.ts`, `e2e/margin-for-everyone.spec.ts`, the unit
tests named below, `src/main/ipc/data-ipc.ts` and the restart code in `src/main/index.ts`. Nothing
run: "no red tests", 1541 unit tests, 119 cases and 6/6 are the builder's counts.

**1. What was removed, the row that names it, and where its checks live now. Nothing is lost.**

| Removed | Signed row (5b) | Checks that still apply in Margin, and their home |
|---|---|---|
| `look.spec.ts`, `F033_AC1_startsClassicOrJapaneseFromTheSavedFile` | look | Start from a saved old look, window colour before the first paint (`#d8cdb4`), no file write, every other field kept: `F067_AC2_savedClassicOrJapaneseLosesNothing`; no file: `F067_AC1_marginWithoutChoosing` (writes no `look`: condition 2 met; unit `F067_AC2_storedOldLookKeepsEveryOtherField` takes `classic`, `japanese`, `5` and no field) |
| `F033_AC2_lookRadiosKeyboardAndRestart` | look | No Look group, none of its words, Tab order, old look not saved again: `F067_AC4_noLookInSettings`, unit `F067_AC4_oldLookPatchRefused` |
| `F033_AC2_newerSchemaLookIsSessionOnly` | look | `F067_AC3_newerSettingsFile`: `readOnly` true, the note, bytes equal after the start, after a change and after the app closed (condition 3 met); `F022_AC6_newerSettingsFileIsReadOnly` |
| `F033_AC3` (two), `F033_AC5`, `F033_AC6`, `F033_AC7` | look, removed | Nothing applies: Japanese palette, two-look comparison and Library art are gone. The link question's Margin colours stay in `F058_AC6_slipMessageAndLinkQuestion`; `expectBlocked` is in every `F067` e2e test (condition 8) |
| Helper tables `JAPANESE`, `CLASSIC`, `UNTOUCHED_TOKENS`, the Look names | look | Used only by the tests above |
| `batch16_settingsBackdropIsTheScrimInEveryTheme` | settings | `batch16_restoreConfirmBackdropIsTheScrimInEveryTheme` (`backup-restore.spec.ts`): the same comparison with `--scrim`, in Light, Sepia and Dark |
| `F058_AC1_chooseMarginAndRestart` | margin-look | Window colour after a restart and the kept settings: `F067_AC2` (Sepia), `F067_AC1` (Light, `#d5d7d3`); all three colours: unit `F058_AC1_marginLookValueAndBackgrounds`. The 200 ms and the three radios go with the choice |
| `F058_AC3` Nunito lines, `F058_AC4` Look row, `F058_AC7` Classic comparison | margin-look | None apply |
| `F061_AC7_classicToolbarBack` | margin-rail | `F061_AC7_noToolbarEveryControlInMargin`: no `header`, every control of the old toolbar on the rail, in the View menu or on the bar, the page kept, `Ctrl+O` |
| Classic tail of `F063_AC7`; Classic launch of `F064_AC7`, `F066_AC6`; loop of `F065_AC7` | margin-panels, -screens, -notes | None apply. The three test names still say `classic`: harmless, not renamed |
| `F064_AC4_blocks`: Look entries and the label check `13px / 16px` ("decision 10") | margin-screens | F-064 decision 10 was about the words `Margin (preview)` only |

**2. Added rows.** Both signed.

- `F022_AC2`, `F022_AC6`: opening a book is setup the View menu needs; every assertion is still made.
- `F064_AC4_blocks`: the new line is **not** the same check as the old one (the old measured 16 px
  after Look, a row with help; the new measures 16 px after Theme, a row without help). Signed all
  the same, because "16 px after a row with help" is still asserted, unchanged, two lines below
  (`16 px after the evening row`, measured from the lower of the help line and the error line). The
  test now holds both cases, as its comment says.

**3. `F067_AC6_noSpecChoosesAnOldLook` proves one clause of AC-6**: no file under `e2e/` but
`margin-for-everyone.spec.ts` holds a quoted `classic` or `japanese`. It would not see a look built
from parts or a template, which no file has reason to do. It does not prove "each file has the
table's fate and passed alone" nor "no new skip, longer timeout, wider tolerance, added retry or
unnamed removed assertion": by the spec's Tests table those are the builders' runs, sections 5c to
5i, and the code review. **For the code reviewer:** search `git diff main -- e2e` for `test.skip`,
`test.fixme`, `retries`, `setTimeout(` and `timeout:` and compare each hit with these sections. No
new test is asked for.

**4. `F067_AC3_backupsOldAndNew`: nothing in the app's data path waits on a clock.** Back up and
restore both call `flushAll()` first; restore then freezes saves and quits; the test polls files
and never sleeps a fixed time before an assertion. What depends on the PC's load: the app is
started four times from `out/` in one test (more than any other, so a build rewriting `out/` hits
it first), `waitQuit` allows 20 s, the highlight polls 15 s, the settings poll 10 s. One assertion
would show a real fault: `checkRestored` expects `settings.json` to hold the backup's
`look: 'classic'` after the restart, so it fails if the app saves settings by itself (it must
not: `F067_AC2` checks the same at a plain start). **For the three runs alone: note the failing
line.** A failed `waitQuit`, launch or poll under load is the PC; a failed `toEqual` on a file or
a wrong count in the confirm text is a fault and comes to me. No longer timeout and no retry is
allowed either way.

### 5d. Checked again after F-066 (product owner, 2026-12-26, at bdc8f3b)

**Signed: the `margin-notes` row and the regression lines above, as rewritten here. No contradiction found; the
conditions of 5c stand.** Read, nothing run.
- `git diff --stat a8fd64d..HEAD -- e2e/`: only `margin-notes.spec.ts` and `regression.json`. No helper changed
  (`helpers/highlight-notes.ts` is as the plan read it), so section 3 stands. Still 92 spec files.
- Old-look seeds in F-066's tests: one, the Classic launch in `F066_AC6` (row above). `F065_AC4` and `F065_AC5`
  as edited hold none.
- No settings field was added (nothing changed under `src/shared`, `src/main` or `features/settings`):
  `saved-files` lines 31, 37 and 48, AC-2's field list and AC-4's row order stand, and so do the line numbers
  of section 2.
- F-066 AC-5 and AC-6 name Classic and Japanese in their words only; the spec is updated at Gate 2 (F-067 spec list).
- Backlog (review ec22ce7): the `F058_AC1` 200 ms line, the look switch with Settings open and the `F033_AC6`
  line already stand under "Holds once F-067 has merged"; nothing for the builder to edit there. New for Gate 2:
  the line "Margin Notebook's loading, empty, failed and too-many states" closes if the moved `notebook` tests
  assert them in Margin, so **the builder lists in its report which of those four states `notebook.spec.ts`
  asserts after the move**. F-066's own accepted gaps and QA lines need nothing from this build.

**Counts.** As is 30 + 6, look 1, moved 55: 92 files.
Before signing, the builder of stage B compares this list with `ls e2e/*.spec.ts` once more (F-066 adds no file).

## 6. Dependencies

None.

## 7. Risks and unknowns

- **Check again after F-066 merges** (done 2026-12-26, see 5d): `margin-notes.spec.ts` with its new line numbers;
  `helpers/highlight-notes.ts`; wording of `F066_AC5` about Classic; new regression case
  `F066_AC3_typedTextIsSaved` and the 115 cases; the 92 files; its accepted-gaps and backlog lines;
  `F065_AC4` and `F065_AC5` as edited; that the popover still opens with `marginNotes` off.
- **View menu while a book loads** (`F006_AC3`): the zoom button must be seen disabled. If the menu can't open then,
  the assertion becomes "zoom state unchanged", reported to the PO first.
- **Focus.** Opening the View menu moves focus; helpers must close it and return focus to the page, or key tests
  fail for a test reason.
- **Title reads count as library reads.** Cover tests must count cover reads (`coverStats`), not all reads.
- **Size.** About 55 files change. The groups keep each run small, and only one worktree runs tests at a time.
- **Data.** The only write is the learner's next settings change. AC-2 compares bytes before and all fields after.

## 8. Shared surfaces

- Saved files: `look` keeps its place in settings.json and backups; no schema step. Asserted by saved-files,
  settings, backup-restore and the unit tests above.
- Start-up: window colour in `main/window.ts` and `main/index.ts`; asserted by themes, black-dark, evening-theme.
- Every e2e helper in section 3; `regression.json`; `ac-tests.mjs` (used by `check-suites` and `check-ac`).
- Input map, preload, test hook and fakes: no change.
- Docs in the same branch (PO, Gate 2): F-033 retired; F-022, F-031, F-058, F-061, F-063, F-064, F-065 specs;
  accepted-gaps lines "leaves at F-067" (F-063, F-064); backlog: close the F058_AC1 200 ms line, the Classic
  toolbar cut-off and Notebook-in-Classic lines. "Remove `look` later" stays for F-068 or after.
- No backlog item is tagged `→ F-067`, so none was handled or retagged.

## 9. Accepted gaps

- Going back to an older app version after a change in Settings: it shows Margin, not the old look. Nothing is lost.
- Old look values in a hand-edited file (`"Classic"`, a number): unit-tested only; worst case is a log line.
- Smallest 4 px progress fill at page 2 of a long book: no longer tested; the line may be hard to see.
- `@package` and measuring files are not run in this build; a missed control there shows at the release gate.
