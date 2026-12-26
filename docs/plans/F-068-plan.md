# Plan: F-068 Old looks removed

Date: 2026-12-26. Spec: `docs/features/F-068-*.md` (ready). Release v0.12. After F-067 (merged, 5c4ee56).
Paths: `R/` means `src/renderer/src/`.

## 1. Summary

Margin is the only look since F-067, so the Classic and Japanese code cannot be reached. This feature
deletes it in four stages, one commit each, and changes nothing a reader sees or saves.

```
stage 1  components nobody mounts + always-true look branches
stage 2  Japanese art, Nunito font, package
stage 3  styles.css: Japanese blocks, rules of deleted elements; compare pictures
stage 4  leftover wording -> then the regression suite ONCE, right before the merge
```

Kept on purpose: `<html data-look="margin">`, every `html[data-look='margin']` selector, the `look`
setting, the base `html[data-theme=...]` blocks (Margin inherits tokens from them).

Rule for the builder: before deleting a name, Grep for it again (all of `src/` and `e2e/`, including
`import(`, `index.ts` re-exports and CSS). An importer not listed here means: keep it, add one line to
`docs/backlog.md`.

## 2. Files

### Stage 1: whole files to delete

Proof: `Grep` for the module name in imports over `src/` and `e2e/`; the only importer is the one shown,
and that importer branch is deleted in the same stage. None of these has a unit test file.

| File (under `R/`) | Only importer |
|---|---|
| `features/open-book/toolbar.tsx` | `app.tsx` |
| `features/fullscreen/fullscreen-button.tsx` | `app.tsx` |
| `features/library/library-button.tsx` (`libraryButtonRef` lives in `library/index`) | `app.tsx` |
| `features/settings/settings-button.tsx` (`settingsButtonRef` lives in `settings/index`) | `app.tsx` |
| `features/settings/settings-dialog.tsx` | `app.tsx` |
| `features/search/search-box.tsx` | `app.tsx` |
| `features/navigation/page-indicator.tsx` (test id `page-indicator` also exists on the bar) | `navigation.tsx`, non-Margin branch |
| `features/library/recent-card.tsx` | `recent-section.tsx` |
| `components/ui/card-button.tsx` | `library-card.tsx` (`LibraryCard`) |
| `features/open-book/empty-state.tsx` | `library-screen.tsx`, `look !== 'margin'` branch |
| `features/open-book/open-book-illustration.tsx` | `empty-state.tsx` |

Stay (used by the Margin settings screen or elsewhere): `settings-controls`, `data-section`,
`windows-section`, `components/ui/dialog`, `use-search-status`.

### Stage 1: exports to delete from files that stay

Proof: `Grep` for the export name; importers are only deleted files or the branch being deleted.

| File (under `R/features/`) | Delete | Keep |
|---|---|---|
| `bookmarks/bookmarks-button.tsx` | `BookmarksButton` | panel id, button ref, label if still imported |
| `contents-panel/contents-button.tsx` | `ContentsButton` | `toggleContents`, `CONTENTS_PANEL_ID` |
| `highlights-panel/highlights-button.tsx` | `HighlightsButton`, its label | panel id |
| `search/search-button.tsx` | `SearchButton` | `SEARCH_BOX_ID` |
| `themes/theme-control.tsx` | `ThemeControl` | `THEME_OPTIONS`, `useThemeChoice` |
| `zoom/zoom-control.tsx` | `ZoomControl`, `ZoomButton`, parts only they use | `percentTitle` (View menu), `useZoomState`, `FIT_LABEL` |
| `book-spread/direction-toggle.tsx` | `DirectionToggle`, `OPTIONS` | `setBookDirection` |
| `navigation/page-arrows.tsx` | strip (non-bar) branch, `ARROW_CLASSES`, `bar` prop, narrow check; update `margin-bar.tsx` | the bar arrows |
| `library/library-card.tsx` | `LibraryCard` | `bookTitleOf` |
| `library/folder-pills.tsx` | `FolderPills`, `middleTruncate` | `UNREACHABLE_MESSAGE` |
| `library/recent-section.tsx` | `RecentSection`, `GRID`, `removeAndRefocus`, `RECENT_HEADING_ID` | `LIBRARY_HEADING_ID`, `focusFirstRecentCard`, `useFocusFirstRecent` |
| `notebook/notebook-tabs.tsx` (+ `notebook/index.ts`) | `NotebookTabs` | type `LibraryTab` |
| `notebook/notebook-view.tsx` | `NotebookList`, `GroupHeader`, `NotebookRowView`, `!margin` branch, `margin` variable | `PlaceBadge`, `MarginList`; `lib/panel-window` |
| `library/library-view.tsx` | non-Margin header and body, `GRID`, `SHIMMER_CARDS`, `covers`, `transparent` prop | the shelves; `ownShelves = !notebook` |
| `library/library-screen.tsx` | Japanese art branch, `EmptyState` branch, `look` | |
| `search/results-panel.tsx` | `PanelContent`, non-Margin row, `margin` prop (update `search-panel`) | `ResultsList`; box always focused, `id=SEARCH_BOX_ID`, label `Search` |

### Stage 1: always-true look branches become plain code

`R/app.tsx` (remove the Toolbar branch, search box, settings dialog; row layout with panels on the
left), `features/book-spread/book-view.tsx` (~396, classes only; keep passing `look` to
`noteMarginsState`), `bookmarks/bookmarks-panel.tsx`, `colour-filter-row.tsx`, `drop-overlay.tsx`,
`navigation/navigation.tsx` (always `MarginBar`; drop `rowHovered` state, pass
`rowHovered={bottomEdge}`), `settings/screen.ts`, `fullscreen/use-controls.ts` (~103),
`library/index.ts` (~105), `R/main.tsx` (~84), `search/index.ts` (`isMargin()` and the settings-store
look subscription go). Find each with `Grep "look" R/`.

### Stage 2

| Delete / change | Proof |
|---|---|
| `R/components/art/library-art.tsx` and `library-art.test.ts` (2 tests); the folder | only `library-screen.tsx` imports it (branch gone in stage 1) |
| `import '@fontsource-variable/nunito'` in `R/main.tsx` and `R/link-dialog/main.tsx` | `Grep -i nunito` over `src/`, `scripts/`, config files |
| `styles.css` `--font-sans: 'Nunito Variable', ...` becomes `'Atkinson Hyperlegible Next Variable', system-ui, sans-serif` | same value as the Margin block, which overrides it |
| `package.json` and `package-lock.json` entry `@fontsource-variable/nunito` 5.3.0: run `npm uninstall --package-lock-only --save-dev @fontsource-variable/nunito` | `--package-lock-only` because `node_modules` is shared with the main folder |

After the build, `find out -iname '*nunito*'` must print nothing.

### Stage 3: `R/styles.css` blocks

| Block (about these lines) | Proof |
|---|---|
| Japanese comment and three `html[data-look='japanese']` theme blocks (121-197) | `look` is always `margin` |
| Art layer rules `[data-art-layer]`, with forced colours (556-578) | `data-art-layer` only in `library-art.tsx` |
| `[data-reading] [data-overlay^='arrow'],` selector line and the `... button` rule; reword the comment (579-596) | only the deleted strip branch sets `data-overlay="arrow..."`; Grep before deleting |
| `[data-reading] [data-testid='search-box']` (603) and its Margin override (~1130) | test id only in `search-box.tsx` |

For classes used only by deleted components there is normally nothing to delete (Tailwind classes live
in the files). Any other rule in doubt stays.

Unit tests in this stage (edits, the tests of live features stay):

- `R/lib/look-palette.test.ts`: remove the `Japanese token blocks (F-033)` describe, `TABLE`,
  `japaneseBlock`, `CLASSIC`; keep `F033_AC4_contrastHelpersAreWcag` and the F-052 tests (the dark
  contrast loop reads the base block only); rename `classicBlock` to `baseBlock`.
- `R/lib/scrubber-palette.test.ts`: `F038_AC7_...` drops `'japanese'` from its loop.

Then compare pictures (section 5).

### Stage 4

- Reword comments that name the old looks (`notebook-view.tsx`, `settings-controls.tsx`, and whatever
  the AC-2 test finds). `src/main` and `src/shared` need no change: their two comments about stored old
  values are the allowed ones.
- Unused e2e helpers stay (the task forbids editing e2e files); one `docs/backlog.md` line, `→ fast lane`:
  `BOOKMARKS_BUTTON_LABEL`, `contentsList`, `pageNow`, `addPairViaPreload`, `coverLog`,
  `expectOneRowToolbar`, `notebookHeading`, `packagedExists`, `bookFolders`, `hideDelay`, `searchCount`,
  `titledPdfInTemp`, `pressedIn`, `stepBelow`.
- `docs/backlog.md`: remove the `→ QA team` line about the toast place in Classic and Japanese (done);
  add one line for what stays in doubt: `bar` props of `scrubber.tsx` and `ribbon-button.tsx`, `look` /
  `margin` parameters of `lib/search-dock.ts`, `noteMarginsState` and `titleFailureShows`, the
  apply-theme look subscription, `setLook`, `look` in `rendererFields`, unused store exports,
  `--spacing-toolbar` and the `[data-reading] aside` rules; and that `scrubber-palette.test.ts` reads
  base tokens which Margin overrides.

### Unit-test edits forced by stage 1 and AC-2

- `R/features/search/results-panel.test.ts`: `F049_AC5_pageTextIsNeverDrawnAsHtml` (security) renders
  the non-Margin branch of `ResultsPanel`. Render the exported `ResultsList`
  (`createElement(ResultsList, { rowHeight: 80 })`) with the same assertions. It then covers the row
  that really ships.
- Words only, no assertion change: `cover-queue.test.ts` (variable `classic`), `lib/fullscreen.test.ts`,
  `lib/margin-palette.test.ts`, `lib/note-margins.test.ts` (loop over `['other']`),
  `lib/panel-window.test.ts`, `lib/search-dock.test.ts`.

## 3. Interfaces

No new module, IPC, type or dependency. Prop removals only: `PageArrows` loses `bar`; `ResultRow` and
`ResultsList` lose `margin`; `LibraryView` loses `transparent`.

## 4. Steps

| Step | Work | Check before the commit |
|---|---|---|
| 1 | Stage 1 | typecheck, lint, `npm test`, e2e list 1 |
| 2 | Stage 2 | the same, list 2, `npm run check-pins`, `out/` has no Nunito |
| 3 | Stage 3 | the same, list 3, picture compare |
| 4 | Stage 4 and the new tests (section 5) | typecheck, lint, `npm test`, `check-ac -- F-068`, `check-pins`; then the regression suite once, right before the merge |

Regression does **not** run after each stage (learner's rule of 26 Dec, overrides the spec).

The builder writes the new tests and deletes the old ones; no tester stage runs.

## 5. Tests

### Four new tests

| Test | Where | Proves |
|---|---|---|
| `F068_AC1_pictureTestsAndSuiteStillThere` | new `src/shared/old-looks-removed.test.ts` | the five picture tests the proof relies on still exist. AC-1 itself is proven by the runs, the pictures and an empty `git diff` of `e2e/*.ts` |
| `F068_AC2_oldLooksAreGone` | same file | `components/art`, `toolbar.tsx`, `settings-dialog.tsx` absent; no `Nunito`, `data-look='japanese'`, `data-look='classic'` under `src/`; the words only in the allowed files (below); `package.json` and lock do not name Nunito |
| `F068_AC3_savedFieldsUnchanged` | `src/main/saved/app-files.test.ts` | defaults of the settings file are exactly today's 13 fields and values (use `settingsWith({}, false)` and `toStrictEqual`). Version 1 and empty migrations: `app-files.ts` is not changed |
| `F068_AC4_noTestWithoutItsFile` | new file above | every file in the stage 1 and 2 tables, and its `.test.ts`, is absent |

Allowed to hold the words: `main/saved/app-files.ts`, `shared/themes.ts`, `app-files.test.ts`,
`saved-ipc.test.ts`, `link-question.test.ts`, `themes.test.ts`, `margin-everywhere.test.ts`, the new
file. The test leaves itself out of its own search.

AC-3 is also covered by `F067_AC2_savedClassicOrJapaneseLosesNothing` and `F067_AC3_backupsOldAndNew`,
passing unedited. AC-4's review list: every deleted file with its unit-test count (only
`library-art.test.ts`, 2 tests).

### check-suites

A built feature needs a regression entry. `scripts/lib/ac-tests.mjs` already accepts a written reason
instead of cases, so add to `e2e/regression.json`:

```json
"F-068": "Deletes only. The whole suite, with the F067_AC2 and F067_AC3 cases, is its check."
```

This is the one edit under `e2e/`: a data list, not a test or an assertion. No script is changed. While
the spec still says `ready`, `check-suites` objects to AC tests; it passes once the status moves on.

### e2e per stage

Each is one call, `npm run test:e2e -- -g "<pattern>" --reporter=dot`.

- **List 1:**
  `F061_AC1_rail|F061_AC3_viewMenu|F061_AC5_libraryAndNotebook|F061_AC7_noToolbarEveryControlInMargin|F059_AC1_barAlwaysThere|F059_AC2_rightToLeft|F059_AC7_messagesAboveAndNarrow|F004_AC5_goToPageByNumber|F041_AC3_keyboardAndOpenThings|F060_AC1_recentThenFolderRows|F060_AC6_blanksEmptyAndDrop|F001_AC1_emptyStateAndTitle|F001_AC3_dropOpensBook|F062_AC1_selectThenOpen|F050_AC1_notebookListsBooksNewestFirst|F064_AC2_groupsAndRows|F064_AC3_settingsIsAScreen|F063_AC3_oneSearchPanel|F039_AC2_panelRowsJumpAndBack|F048_AC1_chapterHeadersAndJump`
- **List 2:**
  `F058_AC3_fontsCornersNoShadow|F058_AC6_slipMessageAndLinkQuestion|F002_AC3_networkBlockReportsAttempts|F061_AC5_libraryAndNotebook|F060_AC6_blanksEmptyAndDrop`
- **List 3:**
  `F063_AC7|F064_AC7|F069_AC8|F057_AC10_looksLikeTheDesign|F058_AC3|F052_AC|F041_AC2|F041_AC8_fitAndLook|F038_AC7|F058_AC5`
- **Stage 4:** none. Then `npm run test:regression` once.

### Picture comparison (no new dependency)

The main session makes the "before" pictures. After stage 3, list 3 (one run, because Playwright empties
`test-results/` each time) writes the "after" ones: `margin-panel-*.png`, the three piles pictures,
`margin-notebook.png`, `margin-settings*.png`, `margin-shelves*.png`. Copy them aside, then from the
worktree, with `@napi-rs/canvas` (already a devDependency):

```bash
node -e "
const fs=require('fs'),path=require('path'),{createCanvas,loadImage}=require('@napi-rs/canvas');
const [a,b]=process.argv.slice(1);
(async()=>{for(const n of fs.readdirSync(a).filter(f=>f.endsWith('.png'))){
 const q=path.join(b,n); if(!fs.existsSync(q)){console.log(n,'MISSING');continue}
 const x=await loadImage(path.join(a,n)),y=await loadImage(q);
 if(x.width!==y.width||x.height!==y.height){console.log(n,'SIZE');continue}
 const px=i=>{const c=createCanvas(i.width,i.height).getContext('2d');c.drawImage(i,0,0);return c.getImageData(0,0,i.width,i.height).data};
 const p=px(x),r=px(y);let d=0,l=1e9,t=1e9,m=-1,o=-1;
 for(let i=0;i<p.length;i+=4) if(p[i]!==r[i]||p[i+1]!==r[i+1]||p[i+2]!==r[i+2]||p[i+3]!==r[i+3]){
  d++;const u=(i/4)%x.width,v=Math.floor(i/4/x.width);l=Math.min(l,u);m=Math.max(m,u);t=Math.min(t,v);o=Math.max(o,v)}
 console.log(n,d?d+' px differ in '+[l,t,m,o].join(','):'same')}})();
" <beforeDir> <afterDir>
```

A difference: run that test a second time to see whether it is noise; if not, show the area to the
product owner.

## 6. Dependencies

None added. One removed: `@fontsource-variable/nunito` 5.3.0 (dev). The main folder needs `npm install`
after the merge to drop it from `node_modules`.

## 7. Risks and unknowns

### Spec problems (none needs the learner)

1. Spec: regression after every stage. Overridden by the learner's rule of 26 Dec (section 4).
2. Spec: `npm install` in stage 2. Shared `node_modules` must not change here: `--package-lock-only`.
3. Spec stage 4 removes unused e2e helpers, but no e2e file is edited here: kept, backlog line.
4. AC-2's word rule forces rewording in other unit tests (section 2).
5. Not only "delete tests of deleted files": three live tests of F-038, F-049 and F-052 read deleted
   things and must be edited as described. Their checks are not weakened.
6. `docs/releases/` has no v0.12 file; `v1.0-closing.md` only says v0.12 closes with F-067 and F-068.

Spec updates at Gate 2 (F-034, `docs/stack.md` Nunito row, ROADMAP) are not builder work.

### Risks

- A deleted name is used somewhere Grep was not run: typecheck and the unit tests catch imports; the
  per-stage e2e lists and the final regression catch test ids and CSS.
- A CSS rule that looks Japanese-only is inherited by Margin: only selectors listed above are deleted,
  and the pictures are compared.

## 8. Shared surfaces

No change to `window.__bookReaderTest`, e2e helpers, start-up, session or the input map. The fullscreen
store still publishes its control list (`e2e/fullscreen.spec.ts` reads it).

## 9. Accepted gaps

- Hover, focus and full-screen states not in any picture: worst case a small styling difference.
- Kept dead code (the doubt list): no effect for the reader.
- Nunito in `out/` is checked by one command, not by a unit test.

No backlog item is tagged `→ F-068`.
