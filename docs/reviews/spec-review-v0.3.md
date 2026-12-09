# Spec review: v0.3 Library (release doc, F-011, F-012, F-013, F-014, F-021)

## Round 1 — 2026-11-21 (one pass, Build-first rules)
Verdict: READY FOR APPROVAL after the 7 fixes below (1 blocker, 6 should). No decision is needed beyond the drafter's 5 questions and E1–E6.

Checked: release doc against product spec §7 (criteria 1, 2, 5, 12), D4, D7, D12, D16, D20, CLAUDE.md security baseline and saved-file conventions, F-001, F-003, F-004, F-007, F-022, F-023, F-024, F-026, F-008, F-010, F-025 and `FIXTURES.md`. Fixture facts match (`outline.pdf` labels and pages line up, Spring has 69 outline entries, DeepWork 190 pages, `mixed-scanned.pdf` text pages 1, 2, 5, `rtl.pdf` 12 pages). Saved-data design is sound: no bump, `createSavedFile` only, `libraryFolders` main-only, covers outside the saved-data contract with D4 explained.

## Fixes (no decision needed)

1. **Open-time patch can overwrite the saved page** (blocker)
   - Where: release doc "Shared rules → Opening a book" and "Page saving rides on F-026"; F-012 "Renderer"; F-026 patches `lastBook` on every open.
   - Problem: the open flow sets `currentPage` from `book-state:load` only after `loadDocument`. If F-026's open patch fires with `currentPage` 1 before that, main copies page 1 into the book's file and the saved position (page 120) is lost. Neither spec gives the order.
   - Change: add to the release doc rule and F-012 Renderer: "F-026's patch on open is sent only after `currentPage` has been set from `book-state:load`; the first patch carries that page." Add to F-012 AC-1 test plan: a unit or e2e step that opens `DeepWork.pdf` (saved page 120) by file dialog and checks `books\<key>.json` still says 120 after the open patch.

2. **A page turn right before opening another book is lost** (should)
   - Where: F-012 AC-1 / "Page saving rides on F-026".
   - Problem: F-026 saves 300 ms after the last change and flushes only on window close. Turn a page, open another book within 300 ms: the new open's `lastBook` patch replaces the pending one, so the first book's last page is never copied.
   - Change: F-012 Data/Renderer: "Starting any open first flushes the pending `lastBook` patch of the book being left." Add one clause to AC-1: "page turned, another book opened within 100 ms, first book reopened: the turned page is shown".

3. **The scan replaces the allow-list and drops Recent paths** (should)
   - Where: F-011 Data "Scan" ("The result replaces the allow-list") vs release doc allow-list ("F-012 adds the paths in `recentBooks`") and F-012 "Startup".
   - Problem: after any `library:scan`, a Recent card from outside every folder (AC-2's `one-page.pdf`) fails `library:open`.
   - Change: F-011 Scan: "The result replaces the *scan part* of the allow-list; the allow-list is that set plus the `recentBooks` paths (F-012)." Release doc allow-list paragraph: same wording.

4. **Panel and search keys work behind the library** (should)
   - Where: release doc "The library over a book sets `modalOpen`" and F-011 AC-3.
   - Problem: `modalOpen` blocks page keys, wheel and zoom, but F-010's panel is "not modal" and `Ctrl+Shift+H`, `Ctrl+Shift+C`, `Ctrl+F`, `F3`, `Ctrl+G` would still act on the hidden book (a search box or panel opening behind the library).
   - Change: release doc bullet: "With the library shown over a book, `Ctrl+G`, `Ctrl+Shift+H`, `Ctrl+Shift+C`, `Ctrl+F` and `F3` do nothing; only `Ctrl+O`, `Ctrl+L`, `Ctrl+,` and `Escape` work." Add to F-011 AC-3 after "the wheel don't change the page": "and `Ctrl+F` and `Ctrl+Shift+C` open nothing".

5. **F-013 AC-2 contradicts spread navigation** (should)
   - Where: F-013 AC-2: "'Section 2.1' after moving to page 7 with `→`".
   - Problem: after the jump to page 6 the spread is [6, 7]; `→` goes to [8] (current page 8), never to 7. The test can't pass in two-page mode.
   - Change: "…'Section 2.1' after going to page 7 with go-to-page (`Ctrl+G`, then `7`)"; keep the `→` check in single-page mode only ("in single-page mode `→` from page 6 marks 'Section 2.1'").

6. **IPC validation gaps** (should)
   - Where: release doc IPC table; F-011 AC-5 and test plan.
   - Problem: `library:remove-folder(path: unknown)` has no rule for what it accepts, and AC-5's bad-call list names four channels but not this one.
   - Change: release doc, under the allow-list paragraph: "`library:remove-folder` accepts only a path equal (normalized) to an entry of `libraryFolders`; anything else rejects, changes nothing, logs one line." F-011 AC-5: add `library:remove-folder` to the rejecting channels and "an unlisted folder or a non-string".

7. **Cover making can break the memory limit on a huge book** (should)
   - Where: F-011 Edge cases ("reading it whole is within `readBook`'s 512 MiB limit"); release "Memory and smoothness".
   - Problem: `library:read` sends the whole file over IPC. A 400 MB PDF means about 400 MB in main, the same in the renderer and PDF.js's copy, on top of an open book: nothing keeps this under 1 GB; AC-2's memory test only covers the current fixtures (largest 61 MB).
   - Change: F-011 `library:read`: "refuses files over 128 MiB (rejects; the card gets the `unreadable` error cover; opening the book by click still works through F-001)". Add the 128 MiB case to AC-5's unit table (injected `stat`, no big fixture).

(Not raised, per Pace: AC-2 and AC-5 of F-011 each bundle several behaviors; `fs.stat` on a disconnected drive for Recent cards; "69" in F-013 AC-1 means the total entry count, nested included.)

## Learner decisions

The drafter's five questions and the exit criteria. No new decision needed.

1. **Subfolders and rescan** (open question 1): agree. 5 levels, links and junctions skipped, 5,000 PDFs, rescan on show plus a button, no live watching. Topic-sorted folders are the normal case and the limits protect memory and the scan.
2. **Recent count 12**: agree. It only limits the row; positions are kept for every book.
3. **Direction toggle saves per book**: agree. It is the lean option and matches F-021's tests. The cost is that a book can't go back to "follow the hint or default" once toggled; the drafter put a "forget" control in the backlog, which is enough. It also changes F-022 AC-4's last clause deliberately (already recorded).
4. **Contents panel in the right dock, one panel at a time**: agree. It reuses F-010's tested layout and the 640 px rule. A left dock can come later.
5. **Per-book zoom deferred**: agree. It is one more field later with no bump.
6. **Exit criteria E1–E6**: agree. They map to real ACs and both memory checks are release-gate runs. One note: E2's and E1's tests depend on fix 1 being in place (a saved page must survive the open patch).
