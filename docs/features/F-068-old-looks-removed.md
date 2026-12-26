---
id: F-068
title: Old looks removed
release: v0.12
status: done (review)
depends_on: [F-067]
---

Written 2026-12-26 by the product-owner agent from `docs/design/margin/plan.md` (F-068), against
`main` at `a8fd64d`. Read, not run. Gate 1: `ready` the same day, no spec-review round (learner:
"pushing this version as quickly as possible"). **F-067 must merge first: "Check again before the
build" at the end.**

## User story
As a reader, I want the app to carry only what I can see and use, so that it stays small and the
looks I no longer have cannot come back as bugs.

Learner, 2026-12-25: "one look is fine for me" (question 1 of `po-decisions-margin.md`: Classic and
Japanese are removed at F-067 and F-068). Last step of the Margin plan. **The reader sees no
change at all**: this feature only deletes what F-067 made unreachable.

## Build order and shared files
- **Alone, right after F-067 has merged.** It deletes shared files (`styles.css`, `app.tsx`,
  `package.json`); no feature and no backlog lane beside it.
- **Tier: ordinary.** No new behaviour, no IPC change, no saved-data change. The one real risk is
  `styles.css`: a rule that looks Classic but that Margin still leans on.
- **A deletion needs proof, not a guess.** The plan lists every file and CSS block to delete with
  the reason it cannot be reached while `<html data-look="margin">` is set. Anything in doubt
  stays and gets a line in `docs/backlog.md`: a kept dead line harms nobody.
- Candidates (from the plan and from reading `app.tsx`; the planner confirms each):
  - `features/open-book/toolbar.tsx` and the toolbar's own buttons, where the rail and the View
    menu do not use them: `search-button`, `contents-button`, `highlights-button`,
    `bookmarks-button`, `settings-button`, `library-button`, `back-to-book-button`,
    `fullscreen-button`, `themes/theme-control`, `zoom/zoom-control`,
    `book-spread/direction-toggle`
  - the page pill and the side arrows (`features/navigation/`), where the bottom bar does not use them
  - the card grid: `library-card`, `recent-card`, `recent-section`, `folder-pills`, `library-view`,
    `components/ui/card-button`, where piles, spines and the record do not use them
  - the floating search box (`search-box.tsx`, `lib/search-dock.ts`) and the separate results panel
  - `features/settings/settings-dialog.tsx`; the Notebook's tab form
  - `components/art/` (the Japanese art and seal)
  - in `styles.css`: every `[data-look='japanese']` block, and the classes only the deleted
    components use
  - `@fontsource-variable/nunito` (`package.json`, the lock file, the import in `main.tsx`, the
    `--font-sans` line that names it, a licence list if one names it)
  - the `look === 'margin'` branches, which become plain code; `e2e/helpers/` functions nothing calls
  - the unit tests of each deleted file
- **Not changed:** `settings.json` and its fields (below), `src/shared/ipc.ts` channels, the
  preload, the security baseline, any assertion in `e2e/`.

### Stages (each one is committed and checked before the next)
| Stage | Work | Checked by |
|---|---|---|
| 0 | The "before" pictures: run the picture tests named in AC-1 and keep their files | the files exist |
| 1 | Components nobody mounts, their unit tests, the always-true look branches | typecheck, lint, unit, `npm run test:regression` |
| 2 | The art, Nunito, the package and its import | the same, after `npm install` and a build |
| 3 | `styles.css`: the Japanese blocks, then the classes of deleted components | the same, plus the "after" pictures compared with stage 0 |
| 4 | Leftovers in `src/shared` and `src/main` (names, comments), unused e2e helpers | the same |

**Not a condition of the build or the merge** (learner, 2026-12-25): the full e2e run, the slow
run and the release gate. They come after the merge, when the learner says so; if they follow
F-067 and F-068 together, one run serves both.

## Scope
In:
- Deleting the code, CSS, art, font package and unit tests of the Classic and Japanese looks
- Turning the always-true look checks into plain code
Out:
- Any change the reader can see or feel: a size, a colour, a key, a message, an order of focus
- **Any change to saved data.** `look` stays a known field of `settings.json` exactly as F-067
  left it (F-067's decision 1); no `schemaVersion` bump, no migration
- Rewriting the `html[data-look='margin']` selectors into plain ones, renaming tokens, or tidying
  `styles.css` beyond deleting: `data-look="margin"` stays on `<html>` (backlog, if ever wanted)
- Removing the `look` field (backlog: with the next real schema step of `settings.json`)
- Editing an e2e test. If a deletion makes a test fail, the deletion is wrong

## Acceptance criteria
- AC-1: **Nothing visible changes.** Given the branch before the first deletion and after the last,
  when `npm run test:regression` runs and the picture tests `F063_AC7`, `F064_AC7`, `F069_AC8`,
  `F057_AC10_looksLikeTheDesign` and `F058_AC3_fontsCornersNoShadow` run, then every case passes
  with no edit to any assertion under `e2e/`, and each picture the tests save is, pixel for pixel,
  the same before and after; a picture that differs is either put right or shown in the review
  with the differing area, for the product owner to judge at Gate 2.
- AC-2: **The old looks are gone.** Given the built branch, when its files are searched, then
  `src/renderer/src/components/art/`, `features/open-book/toolbar.tsx` and
  `features/settings/settings-dialog.tsx` do not exist; no file under `src/` holds `Nunito`,
  `data-look='japanese'` or `data-look='classic'`; the words `classic` and `japanese` remain only in the comment and the
  unit test that say what a stored old value becomes; `package.json` and the lock file do not name
  `@fontsource-variable/nunito`; and the built app (`out/`) holds no Nunito font file.
- AC-3: **Saved data untouched.** Given the branch, when its diff is read, then
  `createAppSavedFiles` lists the same fields with the same defaults and validators as after
  F-067, `currentVersion` is 1 and `migrations` is empty; and F-067's tests
  `F067_AC2_savedClassicOrJapaneseLosesNothing` and `F067_AC3_backupsOldAndNew` pass unedited.
- AC-4: **Nothing dangling.** Given the branch, when `npm run typecheck`, `npm run lint`,
  `npm test` and `npm run check-pins` run, then all pass; no unit test file remains for a deleted
  file; and the review lists each deleted file with the count of unit tests that went with it.

## Data and interfaces
None change. `Look` is `'margin'`; `settings.look` may stay in `rendererFields` and in `Settings`
as F-067 left it. If the renderer no longer reads it, the planner may take it out of
`rendererFields` (the page then cannot see or write it), never out of the file's `fields`.

## UI
No change. The pictures of AC-1 are the proof.

## Edge cases
- A stored `look: "japanese"`: Margin, as since F-067 (AC-3).
- Forced colours, reduced motion, 640 x 480, right-to-left, Dark: nothing in this feature may
  touch them; the regression suite and the picture tests cover Light, the three-theme tests the rest.
- The link question's own page (`link-dialog/`) loads its own CSS and font: it must still find
  the Atkinson files after Nunito's import is gone (`F058_AC6_slipMessageAndLinkQuestion`).
- The render harness page (`#render-harness`) uses none of the deleted parts: its tests pass unedited.
- Offline: the fonts left are bundled (D14); no request leaves the app (`F002_AC3`).

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | the regression suite; the named picture tests before and after, compared by a pixel count | the suite's own |
| AC-2 | code review with a search of `src/`, `package.json`, the lock file and `out/` | none |
| AC-3 | code review of the diff; F-067's two e2e tests and `app-files.test.ts` | `two-pages.pdf` |
| AC-4 | `typecheck`, `lint`, `npm test`, `check-pins`; the review's list | none |

No new e2e test and no regression case of its own: `check-suites` is told so the way the planner
of F-067 chose for a feature without a case, or F-068 lists `F067_AC2…` as its case.

## Specs updated at Gate 2
F-033 and F-034 get `status: retired` and one line saying why; the files stay as history (old
decision files point at them). F-058, F-061, F-063, F-064, F-065: the last "in Classic and
Japanese" sentences go. ROADMAP D14, D18, D20: the "until then" halves go. `docs/stack.md`: Nunito
leaves the table. The `ui-design` skill's Classic part is the main session's to remove.

## Check again before the build (F-067 merged)
- Added at F-067's Gate 2 (2026-12-26). The spec still fits what F-067 became; four things to know:
  - **F-067 repaired Margin code** in `rail/view-menu.tsx` (tooltips), `features/navigation/`
    (`margin-bar.tsx` gaps, the track's 64 px, go-to-page above messages),
    `features/highlights/floating-buttons.tsx` (the pill's height), `features/library/`
    (`book-record.tsx` cover, the Library's first focus) and the Highlights panel's row label.
    The zoom tooltip text is now one shared function used by the View menu: it is not deleted
    with `zoom/zoom-control`.
  - **AC-2's search:** besides the comment and the unit test in `app-files`, the words
    `classic` and `japanese` may stay in `src/shared/margin-everywhere.test.ts` (F-067 AC-6's
    test, which searches for them) and in the unit tests of F-067 AC-1, AC-2 and AC-4.
    `e2e/margin-for-everyone.spec.ts` holds them on purpose and is not edited; three e2e test
    names still end in `classic…` and stay (no e2e edit here).
  - **Already done by F-067:** F-033 is `retired`; `e2e/helpers/look.ts` has lost its Classic
    and Japanese tables; `look.spec.ts` is gone. F-034 is still to retire here.
  - **AC-3:** `F067_AC3_backupsOldAndNew` is a regression case since `aa9164a`, so stage 1 to 4's
    regression run covers it. The plan's "Added in the build" rows (`docs/plans/F-067-plan.md`
    section 5c) and sections 5e to 5i say which Margin control each moved test now uses.
- The signed move table of F-067: a component whose test was *moved*, not replaced, is still in use.
- Which toolbar buttons the rail or the View menu import after all.

## Decisions (Gate 1, 2026-12-26)
1. **Separate from F-067** (F-067's decision 3): one cause for one failure, and a short run.
2. **No saved-data change at all.** F-067's decision 1; the plan's "a schema step if it is
   removed" does not happen in v0.12.
3. **Delete only what is proven unreachable; in doubt, keep it.** Speed first, and a dead CSS line
   costs nothing, while a missing one changes a screen.
4. **No tidy-up of `styles.css` selectors.** It would touch 245 places for no visible gain.
5. **F-033 and F-034 are retired, not deleted.**
6. **Pictures compared pixel for pixel,** with the product owner judging a difference: "nothing
   visible changes" needs a proof a reader would accept, and the tests already save the pictures.
7. **Tier ordinary; the full e2e, slow run and release gate after the merge, on the learner's word.**

## Open questions
None.

## As built (Gate 2, 2026-12-26)
**Accepted; merged as 38a9784** (record: `docs/reviews/po-decisions-margin.md`,
"F-068 Gate 2").
- 2,411 lines left `src/` and 292 came (tests included): the toolbar and its buttons, the page pill
  and side arrows, the cards and folder pills, the floating search box, the Settings dialog, the
  Notebook's tab form, `components/art/`, Nunito, the Japanese and dead-element CSS, and the
  always-true look branches.
- **Different from this spec, accepted:** no e2e helper was removed (no file under `e2e/` is
  edited here; the unused ones are a backlog line); `npm install` did not run (the lock file was
  changed with `--package-lock-only`, the shared `node_modules` stays); the regression suite ran
  once before the merge, not after every stage (learner's rule of 2026-12-26); three live unit
  tests (F-038, F-049, F-052) and several others were reworded because they read deleted things
  or the old words, their checks kept (code review); one padding class left the Library header.
- **Kept in doubt** (decision 3): the list in `docs/backlog.md`, `→ watch`.
- Saved data: `createAppSavedFiles` is unchanged; `look` stays as F-067 left it.
