# Code review: backlog batch-21 (Team C fast lane)

## Round 2 — 2026-12-26
Verdict: APPROVED (0 blocking, 1 non-blocking)

Reviewed: the fix commits 8e18a3e and ab4faaf, read against the round 1 findings and the whole `git diff main..HEAD`.

### Checks
From the pipeline, after the last change; not re-run.

| Check | Result |
|---|---|
| build / typecheck / lint / check-pins | pass |
| unit | pass (1533 tests, 219 files) |
| e2e (11 specs) | pass (114 of 114) |

### Fixed since the previous round
- Finding 1, a moved share book can never be relocated: fixed. `library:open` records the path once the allow-list
  accepted it (`library.ts`, `onOpen`), a refused path is not recorded, and `load` still records it. After a failed open
  of a share book the page scans again (`openFromLibrary`), so Missing and `Relocate book…` appear at once. Drawing
  alone still touches no unopened share.
- Finding 2, a good share book shown as "Can't be read": fixed. Main's guard on `library:read` stays and its answer now
  carries `notOpened`; the cover queue turns that into a plain cover, a real failed read is still an error. The open
  book's pictures (F-070) are released, not marked failed, so they are made after the book is opened. A saved cover
  still shows, and a new scan asks for the cover again.
- Tests: the failing tests came first (8e18a3e records the failures), as unit tests and as one e2e test in both looks. In
  `library.test.ts` the changed lines are stricter than before; no assertion was weakened.
- Finding 3, the slow highlight-limit test: still open, see below.

### Findings
1. **The slow highlight-limit test is still open** (non-blocking, carried over)
   - Where: `docs/backlog.md`, the `F029_AC6_pairOverLimitRefusedWhole` line
   - Problem: not done in this batch and rightly not marked done, but the line doesn't say that `main` gave the test a
     30 s limit (d33b96c), which it asked not to do.
   - Suggested fix: keep the line open and add that note.

The fixer's new backlog line (share paths can still be contacted when `session.json` is loaded at start, and by the
Notebook) is outside this item, which is about the Library's drawing. Keeping it as its own line is right.

## Round 1 — 2026-12-26
Verdict: CHANGES REQUESTED (2 blocking, 1 non-blocking)

Diff reviewed: `git diff main..HEAD` (up to 8ae0d3f). The requirements are the backlog items; there is no spec or plan.

### Checks
From the pipeline, after the last change; not re-run.

| Check | Result |
|---|---|
| build / typecheck / lint / check-pins | pass |
| unit | pass (1530 of 1530, 219 files) |
| e2e (11 specs) | pass (112 of 112) |

### Items
The failing-test commits were read (each records its failure message), not replayed.

| Item | Done | Evidence |
|---|---|---|
| Recent share paths not checked while the Library draws | partly | Failing unit tests first (f06a520). No stat, realpath or read of an unopened share on the drawing path. Two side effects break normal use of a share book: findings 1 and 2 |
| `hasFile` through the real wiring | yes | `book-state/index.test.ts` uses the real module on a folder, both answers tested, the damaged file compared byte for byte |
| Focus after removing the open book | yes | Failing e2e first (491b8be). The neighbour is found again by `data-key`; the heading stays the fallback |
| Text layer appended in a loop | yes | Unit test with 200,000 nodes; the loop runs over a copy, so no node is skipped |
| `inputRef` in the filter box | yes | Removed; nothing read it |
| F011_AC3, F030_AC2, F039_AC6 waits | yes | They wait for the state itself; no assertion changed |
| Relocate in the shelves' queue | yes | e2e sends both calls before either answers, and checks both shelf ids in the new file |
| F029_AC6 / F031_AC5 slow unit tests | no | Not touched and not marked done: finding 3 |

### Findings
1. **A moved share book can never be relocated after a restart** (blocking, share-paths-and-book-state)
   - Where: `src/main/book-state/book-state.ts:298` (`openedPaths.add` in `load`), `:565` (`recentOne`)
   - Problem: a path counts as opened only in `load`, which runs after the PDF was read. When a share book was moved,
     renamed or deleted, clicking it fails before `load`, so `recent()` answers `exists: true` for the whole
     session, and again in every later one. The "Missing" mark (F-012 AC-3) and `Relocate book…` (F-030), which the page
     shows only when `exists` is false, never appear. Its highlights can't be reconnected from the app. On `main` they could.
   - Suggested fix: count the reader's own request to open as opening: record the path when `library:open` accepts it
     (and in `load`, as now), so the next `recent()` checks it. Drawing alone must still touch nothing. Start with
     a failing test: a share book that is gone, `open` without `load`, then `recent()` gives `exists: false`.
     Check that the Library draws again after the failed open, or that the mark comes at the next drawing.
2. **A good share book is shown as "Can't be read"** (blocking, share-paths-and-book-state)
   - Where: `src/main/library/library.ts:345` (`read` answers `unreadable`), `src/renderer/src/features/library/cover-queue.ts:115`
   - Problem: with no saved cover, `getCover` gives null, so the page asks for one (`book-record.tsx:101`; Classic cards
     do the same through the cover queue). `library:read` then answers `unreadable` and the queue stores that as an error.
     After a restart, one click on such a book turns it into the thin "Can't be read" sheet, takes it out of Reading now
     (`shelves.tsx:117`) and hides its shelves in the record. Nobody looked at the file, and it opens fine. Covers are made
     only when a record is opened, so a share book opened from the file dialog normally has none.
   - Suggested fix: let the page tell "not looked at" from "failed": for such a book no cover is asked for, or the answer has
     its own meaning that the queue ignores, and the plain cover stays. Main's guard on `library:read` stays. Test
     that an unopened share book with no saved cover gets no error state.
3. **The slow highlight-limit test is still open** (non-blocking)
   - Where: `docs/backlog.md:80`, `src/main/highlights/highlights.test.ts` (`F029_AC6_pairOverLimitRefusedWhole`)
   - Problem: the batch lists this item, but nothing changed for it and it is rightly not marked done. `main` has since given
     the test a 30 s limit (d33b96c), which the item asked not to do. Alone it took 0.4 s here.
   - Suggested fix: keep the backlog line open and note the longer limit in it.
