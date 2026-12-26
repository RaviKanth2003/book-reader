# Code review: F-068 Old looks removed

## Round 1 — 2026-12-26
Verdict: APPROVED (0 blocking, 1 non-blocking), on condition that the runs marked "open" below pass.
Reviewed by reading `git diff main...HEAD` at `b0c4a68`; the later `d8c887e` changes documents only.

### Checks
| Check | Result |
|---|---|
| check-suites, check-ac (4 of 4), check-pins | pass, run here |
| `results-panel.test.ts` (the changed security test) | pass, 1 of 1, run here |
| No Nunito file in `out/` | pass, searched here in the build of 20:11, made after the last commit |
| Built CSS, `main` against the branch | compared here: no class still written in `src/renderer` lost its rule; no new class appeared; the only new value is the base `--font-sans`, equal to the Margin one |
| typecheck, lint, full `npm test` | open: not run here, no results in the brief |
| Regression suite, picture tests and the pixel comparison | open: running elsewhere, results not seen |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes, by reading | regression suite, pictures | Open until the pictures are compared. No e2e test or assertion is edited; `e2e/regression.json` gains one reason line. `F068_AC1` only proves the picture tests still exist |
| AC-2 | yes | `F068_AC2_oldLooksAreGone` | The words remain only in the 8 files the plan allows. The lock file changed by Nunito's two entries only |
| AC-3 | yes | `F068_AC3_savedFieldsUnchanged`, F-067's two tests | `app-files.ts`, all of `src/main` outside tests, the preload and `ipc.ts` are unchanged |
| AC-4 | yes, except the open checks | `F068_AC4_noTestWithoutItsFile` | List below |

### Looked at closely, no problem found
- **Focus:** the six button refs (Library, Search, Contents, Highlights, Bookmarks, Settings) are all
  set by `features/rail/rail.tsx`, so Escape and closing still give the focus back.
- **Effects in deleted components:** the search box's focus effects and the settings dialog's
  `modalOpen` have their own Margin versions in the Search panel and `settings-screen.tsx`. The removed
  look subscription in `features/search/index.ts` could only fire on a look change, which cannot happen.
- **Branches:** each kept side is the Margin one. `rowHovered` was never set by the Margin bar, so
  passing `bottomEdge` alone is the same.
- **`pb-3` gone from the Library header** (`library-view.tsx:87`): looks like a visible change, but is
  not. In `main` the class was glued to `${`, Tailwind never made a rule for it, and the built CSS of
  `main` has none. Keeping it as plain text would have added 12 px, so removing it is right.
- **CSS:** the base theme blocks Margin inherits from, the reduced-motion rules and the Margin
  forced-colour rules are untouched; the one forced-colour rule removed was for the art.
- **Security:** the F-049 "page text is never HTML" test now draws `ResultsList`, the list the Search
  panel really shows, with the same four assertions. That is stronger than before.
- **Other changed unit tests:** only checks of deleted Japanese values and the pinned Classic values
  went. Margin's own values stay pinned by `margin-palette.test.ts`. That `scrubber-palette.test.ts`
  reads base values which Margin overrides was already so and is in the backlog.

### Findings
1. **Leftovers of the old search box and stale comments** (non-blocking)
   - Where: `features/search/index.ts` (`closeResultsList`, `toggleResultsList`),
     `lib/search-labels.ts` (`listButtonLabel`); comments in `lib/note-margins.test.ts:52` ("stays
     until F-068"), `features/bookmarks/bookmarks-panel.tsx:2` and `features/search/index.ts:35`
     ("toolbar button"), `features/notebook/notebook-view.tsx` ("network drive .").
   - Problem: code nothing calls, and comments that name things that are gone. The reader notices nothing.
   - Suggested fix: remove or reword with the leftovers already listed in `docs/backlog.md`.

### Deleted files and their unit tests (AC-4)
All under `src/renderer/src/`.

| File | Unit tests that went with it |
|---|---|
| `components/art/library-art.tsx` | 2 (`library-art.test.ts`, also deleted) |
| `components/ui/card-button.tsx` | 0 |
| `features/fullscreen/fullscreen-button.tsx` | 0 |
| `features/library/library-button.tsx` | 0 |
| `features/library/recent-card.tsx` | 0 |
| `features/navigation/page-indicator.tsx` | 0 |
| `features/open-book/empty-state.tsx` | 0 |
| `features/open-book/open-book-illustration.tsx` | 0 |
| `features/open-book/toolbar.tsx` | 0 |
| `features/search/search-box.tsx` | 0 |
| `features/settings/settings-button.tsx` | 0 |
| `features/settings/settings-dialog.tsx` | 0 |

12 source files and 1 test file. Two more tests went from a file that stays, `lib/look-palette.test.ts`
(`F033_AC3_japaneseBlocksHaveTableValues`, `F033_AC4_contrastAndArtInkAndTokenSet`): they checked only
the deleted Japanese values and the old Classic ones.
