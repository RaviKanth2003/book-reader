# Code review: F-050 Notebook, step 1 - every book's highlights and notes in one list

## Round 2 — 2026-12-21
Verdict: APPROVED (0 blocking, 1 non-blocking)

The builder's commit `73ed41d` changed only `src/main/notebook/place.ts` (no test file; checked with
`git show --stat`). Test changes came from the tester's commit `4a7f21b`. Broken-code spot-check skipped
(brief: not a hard feature). Full checks ran after the last change (pipeline): not reported to me as failing.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint / unit / check-pins / check-ac / e2e | ran by the pipeline after the last change, no failure reported |
| unit `notebook-rules.test.ts` + `place.test.ts` (my confirm run) | 20 passed, 0 failed |

### AC coverage
Unchanged from round 1, except: AC-1, AC-3 relocate and AC-4 e2e tests now wait until `titles.json` holds
the grid's titles and expect the Library's titles; AC-3 gains `F050_AC3_forwardSlashSharePathNeverTouched`;
AC-7's caps test now places the empty row after the cut.

### Findings
1. **AC-1's wording still says "no title is cached, so the names are the file names"** (non-blocking; product-owner)
   - Where: `docs/features/F-050-notebook.md:118-119`; test `e2e/notebook.spec.ts` AC-1 expects `Outline`, `Highlight text`
   - Problem: the test now follows the spec's "Book title" rule (line 91, cached F-027 title wins), which is
     what really happens to books in the library folder; the AC-1 parenthetical is wrong about the test world.
     The ordering AC itself is still asserted in full.
   - Suggested fix: product-owner rewords AC-1's parenthetical at Gate 2 (round 1's Advice needed, answered by
     the tests' choice of Library titles).

### Fixed since the previous round
- 1 caps test expected the wrong count: fixed (tester). Book A holds 1,923 big rows; book B's first big row
  is the cut, and an empty row after it stays out (`total` 2,000 = 1,923 + 1 + 1 + 75). Passes.
- 2 e2e title race: fixed (tester). `settleTitles` polls `titles.json` for one entry per grid book before the
  Notebook loads and before AC-4's snapshots, so titles and the byte check are deterministic; relocate polls for
  the new path's cached title. Expectations follow the spec's Book title rule; no assertion was dropped.
- 3 forward-slash share path: fixed. `isShare` (`place.ts:63`) treats any path whose first two characters are
  each `\` or `/` as network, matching `isAbsoluteBookPath`'s UNC form; `isKnownPath` still exempts exact
  known paths. Covered by `F050_AC3_forwardSlashSharePathNeverTouched` (three slash mixes, no `exists` call).
- 4-6 (non-blocking, backlog / product-owner): unchanged, still open as noted.

## Round 1 — 2026-12-21
Verdict: CHANGES REQUESTED (3 blocking, 3 non-blocking)

The builder's commit `9dac4a3` changed no test file (checked with `git show --stat`). Broken-code
spot-check skipped (brief: not a hard feature).

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint / check-pins | pass (reported by the pipeline after the last change) |
| check-ac F-050 | pass (7/7 ACs have a test) |
| unit | 1327 passed, 1 failed: `F050_AC7_capsTextAndNotesAt5000000CharactersInDisplayOrder` (re-run by me: the test's expectation is wrong, finding 1) |
| e2e `notebook.spec.ts` | reported 18/20; my re-run: **17/20**. Failing: `F050_AC1_notebookListsBooksNewestFirst`, `F050_AC3_relocatedBookListedOnceUnderItsNewPath`, and this time also `F050_AC4_lookingChangesNoFile` (finding 2: same cause, and timing-dependent) |
| e2e covering specs (library, recent, library-open, highlights-data, page-offset, backup-restore) | 54 passed, 0 failed (reported) |
| e2e `notebook-many.spec.ts` (AC-7, `@slow`) | not run |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F050_AC1_notebookListsBooksNewestFirst`, unit `compareBooks` | e2e fails on titles (finding 2) |
| AC-2 | yes | `F050_AC2_rowShowsColourPageTextNote`, `F050_AC2_pageTextWithSavedOffset`, `notebook-rows.test.ts` | ok |
| AC-3 | yes, except the forward-slash share path (finding 3) | `place.test.ts`, `F050_AC3_missingNetworkAndKeptAsideFiles`, `F050_AC3_relocatedBookListedOnceUnderItsNewPath` | relocate e2e fails on title (finding 2) |
| AC-4 | yes | `notebook.test.ts`, `notebook-ipc.test.ts`, `F050_AC4_lookingChangesNoFile`, `F050_AC4_answerHoldsOnlyTheListedFieldsAndCappedText` | reader uses only `peek`; handler checks sender and arguments; `lookingChangesNoFile` is flaky on titles (finding 2) |
| AC-5 | yes | `F050_AC5_listIsFreshEveryTime`, `F050_AC5_backupThenRestoreShowsFiveAgain` | loaded entry via `highlights.snapshot` after the key's queue; `add` awaits the save, so a first highlight's file exists too |
| AC-6 | yes | six `F050_AC6_*` tests | tablist, sticky header, shimmer after 300 ms (reduced motion stops `animate-pulse` globally), log counts only |
| AC-7 | yes | `notebook-rules.test.ts` caps, `notebook-many.spec.ts` | one caps test wrong (finding 1); slow e2e not run in this round |

### Findings
1. **Unit test `F050_AC7_capsTextAndNotesAt5000000CharactersInDisplayOrder` expects the wrong count** (blocking, failing check; test file)
   - Where: `src/main/notebook/notebook-rules.test.ts:182-189`
   - Problem: after 1,923 rows of 2,600 characters (4,999,800) book A has a row with no text and no note
     (0 characters). That row does not pass the 5,000,000 cap, so by the spec ("the first row that would pass
     a cap and every later row are left out") it is kept, and the cut comes at book B's first row. `capRows`
     returns `{ shown: 1924 }`, which is right; the test expects 1,923 and that the empty row is dropped.
   - Suggested fix (tester): either expect 1,924 rows in book A (the empty row kept), or move the empty row
     after the cut (e.g. first row of book B, after a 2,600-character row) so it really tests "a later small
     row isn't let in after the cut". No code change. No new failing test needed: this is the test.

2. **Three e2e tests assume no title is cached, but the Library grid caches the PDF titles (F-027)** (blocking, failing check; test file)
   - Where: `e2e/notebook.spec.ts:109` and `:141` (AC-1), `:255` (AC-3 relocate), `:278` (AC-4)
   - Problem: the test worlds put the fixture PDFs in a library folder, so the grid shows them and F-027
     caches their titles (`Outline`, `Highlight text`). The Notebook then shows the cached title, exactly as
     the spec's "Book title" rule says. Received `["Outline", "Highlight text"]` instead of
     `["outline", "highlight-text"]`; relocate gets `Highlight text` instead of `renamed book`.
     `F050_AC4_lookingChangesNoFile` passed in the builder's runs and failed in mine: whether the titles are
     cached before the Notebook loads is a race, so the test is flaky as written. In AC-4 the same race can
     also change `titles.json` between the before/after snapshots (the Library's write, not the Notebook's).
   - Suggested fix (tester): make the expected titles deterministic: wait until the grid's titles are cached
     and expect the Library's titles, or keep the books that only need to be listed out of the library folder
     (the spec allows "a book that only needs to be listed needs no PDF on disk"), and in AC-4 take the
     snapshot after the titles have settled (or leave `titles.json` out of the byte check with a comment).
     The code is right; no code change. See Advice needed for AC-1's wording.

3. **A forward-slash share path (`//nas/books/far.pdf`) is checked, so the Notebook can contact a network share** (blocking, bug against Decision 9 / D1)
   - Where: `src/main/notebook/place.ts:51` (`path.startsWith('\\\\')`)
   - Problem: `checkBookIdentity` accepts any path that `isAbsoluteBookPath` accepts
     (`src/main/saved/last-book.ts:20`: `[\\/]{2}[^\\/]`), so `//nas/books/far.pdf` or `\/nas\books\far.pdf`
     is a valid saved `book.path`. Windows treats it as the same UNC share, but `place.ts` only treats a
     leading `\\` as network, so it is `stat`-ed: an SMB contact because the reader looked at the Notebook,
     which Decision 9 forbids. (Low likelihood, a path given from the command line or a hand edit, but it is
     the rule's whole purpose.)
   - Suggested fix: treat any path whose first two characters are each `\` or `/` as a network path (unless
     `isKnownPath` holds the exact string). Write a failing unit test first in `place.test.ts`
     (`F050_AC3_forwardSlashSharePathNeverTouched`: fake `exists` records no call, place is `network`).

4. **`NotebookBook.pageCount` is not in the spec's interface** (non-blocking; product-owner)
   - Where: `src/shared/ipc.ts` `NotebookBook`; plan "Spec problems" 1
   - The field is needed for F-040's `applyPageOffset` and the AC-4 shape test lists it; the spec's
     "Data and interfaces" should gain it at Gate 2.

5. **Main imports renderer `lib/` modules** (non-blocking)
   - Where: `src/main/notebook/notebook.ts:13`, `notebook-rules.ts:10-11`
   - First `main` file to import from `src/renderer/src/lib/` (planned, builds and typechecks). Backlog: move
     `highlight-groups`, `highlight-order`, `highlight-color`, `book-title` to `src/shared/` when Team A's
     F-048 is merged, so the process boundary stays visible.

6. **A cut-off check keeps running** (non-blocking)
   - Where: `src/main/notebook/place.ts:16-37`
   - After the 1 s cut-off the worker starts the next path while the hung `stat` is still pending, so on a
     dead drive more than 8 real file-system calls can be outstanding. Answer time is right (AC-3); only the
     "8 at a time" holds for answers, not for calls. Acceptable for now.

### Advice needed
- product-owner: AC-1 says "no title is cached for either, so the names are the file names", but any book
  shown in the Library grid gets its PDF title cached by F-027. Should AC-1 expect the Library's titles
  (`Outline`, `Highlight text`), or keep file names by making the tests list books that the grid does not show?
- product-owner: plan "Spec problems" 2 (a parsed file with no valid `book` and no valid item is skipped
  silently, not counted unreadable): confirm, and add it to the spec's Edge cases.

### Fixed since the previous round
- (first round)
