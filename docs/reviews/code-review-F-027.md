# Code review: F-027 Book titles

## Round 1 — 2026-11-27
Verdict: APPROVED (0 blocking, 3 non-blocking)

### Checks
| Check | Result |
|---|---|
| build | pass (only lucide-react "use client" warnings) — from the workflow's run after the last change |
| typecheck | pass |
| lint | pass |
| unit | pass (132 files, 1061 tests) |
| e2e (9 specs, incl. `book-titles`, `library-security`, `open-book`, `library-open`, `recent`, `book-state`) | pass (73 tests, 2.8 min) |
| check-pins | pass |
| check-ac F-027 | pass (all 9 ACs have a test) |
| verify-fixtures (re-run by the reviewer: the builder changed the generator) | pass (189 checks, 0 failed) |

Builder commits (`5f7b1bc`, `5d72fb4`) change no test file: tests, helpers, fakes and `src/shared/e2e.ts`
came only from the tester's commits (`56d0870`, `045ae3b`, `cbd45c6`). The tester's two fixes are
corrections, not weakenings: U+1F4DA is not a letter (`\p{L}`), so the old astral row tested the wrong
rule; `recent.spec.ts` now expects the cleaned file name for a book whose stamp changed (no entry for
the new stamp → unread, as the spec says).

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `getMetadataTitle` (XMP `dc:title`, then Info `Title`), `renderCover` → `{ blob, title }`, `cardTitle` on library and Recent cards, `title` = file name | `F027_AC1_cardsShowTitlesAndTooltips` (e2e), `F027_AC1_readTitlePrefersXmpThenInfo`, `F027_AC1_realPdfjsReadsRtlAndCjkTitles`, `F027_AC1_storeKeepsTitles` | Checks hook row, DOM text and tooltip per card, and the Recent card |
| AC-2 | yes: `lib/book-title.ts` `displayTitle` (clean, 1–120 code points, letter/digit, generic list, producer prefixes, file endings; file-name fallback) | `F027_AC2_displayTitleTable` | Matches the spec list exactly; tab/CR/LF become spaces (plan item 5) |
| AC-3 | yes: `line-clamp-2 min-h-[2lh] break-words`, `dir="auto"`, `title={book.fileName}` | `F027_AC3_longTitlesClampTwoLines` | 140 px column, height, overflow, tooltip, `dir` |
| AC-4 | yes: unread → cleaned file name; `BookTitle` union keeps a title "unread" apart from the state | `F027_AC4_unreadThenTitleInSameBox`, `F027_AC4_coverQueueReadsTitleWithCover` | Box sampled every frame |
| AC-5 | yes: failures set and save no title; only error names logged | `F027_AC5_errorCardsUseFileNameAndLogHasNoTitles`, `F027_AC5_failuresSaveNoTitle` | |
| AC-6 | yes: `library:save-title` validates path (allow-list), title (string ≤ 4,000 code points or null), cuts to 400, main computes key and stamp, new stamp replaces the entry | `F027_AC6_replacedFileShowsNewTitle`, `F027_AC6_saveTitleChecksAndCuts`, `F027_AC6_titlesFieldRejectsBadEntries`, `F027_AC6_saveBookTitleRefusesBadCalls` | |
| AC-7 | yes: scan returns cached `read` states by stamp; no title-only item when all are read | `F027_AC7_titlesShownAfterRestart`, `F027_AC7_scanReturnsTitleStates` | `library:read` count 0 |
| AC-8 | yes: opener reads the title before `setOpen`, saves after it (not awaited, failure warns with error name); Recent entries get their title by key | `F027_AC8_bookOutsideFoldersSavesTitle` | |
| AC-9 | yes: `windowTitle(displayTitle(...))`, toolbar and "Back to" use the display title; loading and errors keep `fileName` | `F027_AC9_windowToolbarLoadingAndError`, `F027_AC9_openFlowKeepsAndSavesTitle` | |

Rules checked: titles never logged (pdf, queue, opener, main all log error names only); IPC handler
page-only, input validated, preload adds one named function; `titles.json` through `createSavedFile`
with `schemaVersion: 1`, written only by `patch`, own storage folder (no toast), flushed on quit; only
`pdf/` touches PDF.js (`read-title.ts` is DOM-free and inside `pdf/`); rule is a pure function in
`lib/`; no new dependency; page numbers untouched. `saveTitle` reads the map and patches with no
`await` in between, and `patch` updates memory synchronously, so parallel saves don't lose entries.

### Findings
1. **A failed `titles.json` save writes two log lines** (non-blocking)
   - Where: `src/main/index.ts:199` (the `notify` that logs `[titles] save-failed`) together with
     `src/main/saved/saved-file.ts:84` (`[saved] couldn't save titles.json: …`)
   - Problem: the spec's edge case says "one log line, no toast". Each failed save logs once from the
     storage notice and once from the saved file. No toast and no title, so no user impact.
   - Suggested fix: let the `notify` skip `save-failed` (the saved file already logs it) and keep
     logging the other notice kinds.
2. **Literal tab character in a comment** (non-blocking)
   - Where: `src/main/index.ts:194` (`` `<storage dir>	itles` ``)
   - Problem: `\titles` was written as an escape, so the comment holds a tab and reads "<storage dir>
     itles".
   - Suggested fix: write `<storage dir>\titles` (or `/titles`) as plain text.
3. **Code-point length check written twice** (non-blocking)
   - Where: `src/main/library/library.ts:88` (`tooLong`) and `src/main/saved/titles-file.ts:27` (`exceeds`)
   - Problem: two copies of the same limit check; a later change to one can miss the other.
   - Suggested fix: export `exceeds` from `titles-file.ts` and use it for the 4,000 limit.

### Fixed since the previous round
- First round.
