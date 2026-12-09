# Code review: backlog batch-11

## Round 2 — 2026-11-28
Verdict: APPROVED (0 blocking, 0 non-blocking)

Fix round 4675ef8..6f45123: c07799c (failing test first), 6f45123 (fix, backlog, opacity).

### Checks
| Check | Result |
|---|---|
| typecheck / lint | clean (run by the fixer after 6f45123; not re-run) |
| unit (vitest) | 1102/1102 (same) |
| e2e recent, library*, book-state, reopen, highlights-export | 67/67 (same) |
| failing test first | c07799c `F012_AC4_damagedFileNoticeShowsOnOpenAfterRecentLoadAndRestart`, then 6f45123 |
| older tests (`git diff main...HEAD` on tests) | none removed or weakened; only batch-11's own tests changed |

### Item coverage (changed since round 1)
| Item | Done | Test(s) | Notes |
|---|---|---|---|
| Damaged Recent file: untouched while browsing, kept aside and toasted on open (also after a restart) | yes | `B11_recentScanLeavesADamagedFileAndItsToastUntilItsBookOpens`, `F012_AC4_damagedFileNoticeShowsOnOpenAfterRecentLoadAndRestart`, `B11_peekReadsWithoutKeepingAsideNotifyingOrLoading`, e2e `B11_damagedRecentFileAndToastWaitUntilItsBookOpens` | F-012 AC-4 holds: the real `load` is the only place that keeps aside and notifies |

### Review notes
- `storage.peek` (`storage.ts:323-335`) is read-only: `readFile` + `parseStoredFile` (pure), inside the
  name's queue so it never reads half a save; no write, rename, unlink, notice, and it adds no loaded
  state (the unit test proves `save` still throws `StorageNotLoadedError` and the later `load` still
  keeps aside and sends `recovered`).
- `recentOne` (`book-state.ts:296-305`) peeks only when no entry exists and caches nothing, so a
  damaged peek can't stand in for the later load; once an entry exists it reads the loaded file as
  before. The first-time `status` is `'ok'` (`entryOf`), so the peek path matches the old card result.
  A `.tmp` is ignored by both peek and load (`load` removes it), so the card and the opened book agree.
- Newer-version file: peek shows its page; its `read-only` notice now also waits for the open, which is
  the batch's intent. Older version → page 1 on the card (unreachable while `schemaVersion` is 1).
- The removed `B11_held*` tests and the flipped "kept aside while browsing" checks belonged to
  batch-11's in-memory hold, which the fix removed; the no-toast check is kept and the flip follows
  the agreed fix (gap-report option 1).

### Findings
None.

### Fixed since the previous round
- 1 Backlog cover line marked done with shimmer still open: fixed (`docs/backlog.md:69` done half only; `:70` parked line for the shimmer)
- 2 Held notice lost on restart: fixed (peek instead of hold; restart test)
- 3 Backlog export line wording: fixed (`docs/backlog.md:133`)
- 4 Disabled opacity: fixed (`disabled:opacity-50`)

## Round 1 — 2026-11-28
Verdict: CHANGES REQUESTED (2 blocking, 2 non-blocking)

Branch `chore/backlog-batch-11` (57b5b05..353271e). Items: export, library-cover-on-rescan,
missing-open-book-message, recent-damaged-file-quiet-scan. Fable decisions:
`docs/reviews/fable-decisions-batch-11.md`.

### Checks
| Check | Result |
|---|---|
| typecheck / lint | clean (run by the builder after the last change; not re-run) |
| unit (vitest) | 1102/1102 (same) |
| e2e highlights-export, library*, recent, book-state, reopen | 67 pass (same) |
| failing test first | export 57b5b05 (unit TypeError + ADV14 opacity), covers 7b4e2e1, missing book 3c8b5c3, damaged file 3ec4a64; 353271e repairs a regression the existing `F012_backlog_undecodableCachedCoverIsMadeAgain` caught |

### Item coverage
| Item | Done | Test(s) | Notes |
|---|---|---|---|
| Export disabled look (ADV-14, Fable 2: tooltip, no label) | yes | `ADV14_disabledExportLooksDisabledInEveryTheme` | opacity 1 vs < 0.6 in every theme; name stays "Export" |
| Export heading and file name use the F-027 title; F-017 text | yes | `ADV_exportUsesTheBookTitle`, highlights-export byte-for-byte checks | `exportNames` = `displayTitle` + `exportFileName` |
| Rescan keeps an unchanged book's cover | partly | `F011_backlog_rescanKeepsTheCoverImageOfAnUnchangedBook`, `F012_backlog_undecodableCachedCoverIsMadeAgain` | the line's second half (shimmer forever) is not fixed: finding 1 |
| Missing open book: stay in Library, toast | yes | `B11_clickingTheMissingOpenBookStaysInTheLibraryWithAMessage`, `B11_messageNamesTheBookAndSaysItIsStillOpen` | |
| Damaged Recent file: kept aside, notice held until open | yes, as built | `B11_recentScanHoldsADamagedFileToastUntilItsBookOpens`, `B11_held*`, `B11_damagedRecentFileToastWaitsUntilItsBookOpens` | no double notice, kept-aside name still from `firstFreeName`, saved data untouched; but the notice can be lost: finding 2 |

### Findings
1. **Backlog line marked done, but "a cover being remade during a scan can shimmer forever" is still open** (blocking)
   - Where: `docs/backlog.md:69` (marked "done in batch-11"); `src/renderer/src/features/library/library-card.tsx:56`, `:87`, `:160`
   - Problem: the line (code-review-F-012.md round 1, finding 4) has two parts. Only the first (no image drop on rescan) is fixed. `remaking` is set by `onImageError` (now also reached from the new probe after every rescan) and never reset. If a scan arrives while the remake runs (Rescan, or the library shown again), `features/library/index.ts:262-263` drops the queue and the made covers and `setScan` clears the cover states; the card then returns at `:87` (`remaking && made === null`) forever and nothing enqueues it again: endless shimmer for that card until it unmounts.
   - Suggested fix: reset `remaking` when the card's `scan` changes (the suggestion in the F-012 review), with a failing test first (an undecodable cached cover, Rescan while it is being made, then the cover shows). Or, if left for later, keep the shimmer half open as its own backlog line instead of marking the whole line done.

2. **A held "kept aside" notice is lost when the app closes before that book opens** (blocking)
   - Where: `src/main/book-state/book-state.ts:305` (hold on a Recent-list load), `book-state-notices.ts` (`kept` lives only in memory), `src/main/storage/storage.ts:228`
   - Problem: the Recent-list load still renames the damaged file aside, but the only notice is kept in memory. Common flow: start the app (library shown, scan runs), read another book, close the app. Next session the book's file is gone (ENOENT → defaults, no notice), so opening the book shows page 1 with no message at all. F-012 AC-4 promises the toast when the book opens; before this batch the reader at least saw it (at the wrong moment), now it never shows. The kept-aside file is safe, but the reader is never told the position was reset.
   - Suggested fix: the gap report's first option: on a Recent-list load, don't run the recovering load for a file not yet loaded; peek read-only (unparsable: page 1 for the card) and leave the keep-aside and its toast to the real load when the book opens (then no hold is needed). Or persist the pending notice. Add the test first: scan with a damaged file, new app instance (or new `createBookStates` on the same folder), open the book, expect the toast.

3. **Backlog export line keeps the words Fable decided to drop** (non-blocking)
   - Where: `docs/backlog.md:132`
   - Problem: marked done but still says "the raw file name stays in the export as the source line", which Fable decision 3 rejected; a reader of the backlog thinks the export has a source line.
   - Suggested fix: drop those words (Fable's note for the main session).

4. **Disabled opacity differs from the other buttons** (non-blocking)
   - Where: `src/renderer/src/features/highlights-panel/highlights-panel.tsx:157`
   - Problem: `disabled:opacity-40`; the toolbar buttons and `Button` use `disabled:opacity-50` (`highlights-button.tsx:23`, `search-button.tsx:23`, `button.tsx:65`).
   - Suggested fix: use 50 like the rest (the test's < 0.6 still holds).

### Fixed since the previous round
- (first round)
