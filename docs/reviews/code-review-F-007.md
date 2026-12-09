# Code review: F-007 Highlight data

## Round 2 — 2026-11-21
Verdict: APPROVED (0 blocking, 0 new non-blocking)

Reviewed the fix commit 9705f91 (`src/main/index.ts`, `src/main/ipc/highlights-ipc.ts`,
`docs/backlog.md`).

### Checks
| Check | Result |
|---|---|
| build | pass |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass: 60 files, 511 tests |
| e2e (highlights-data, highlights-errors, saved-files, notices, logs, test-mode-off, open-book, reopen, book-spread) | pass: 48 passed, 0 failed, 0 flaky; no `MaxListenersExceededWarning` in the output |
| check-ac F-007 | pass: all 7 ACs have a test |
| check-pins | pass |
| Fix commit changed no test file (`git show --stat 9705f91`) | pass: only the 2 source files and the backlog |

### Findings
None.

### Fixed since the previous round
- 1. Extra `closed` listener and 10 failing e2e tests: **fixed**. `registerHighlightsIpc` now
  returns a function that removes the 4 handlers. `index.ts` keeps it in `removeHighlightsIpc` and
  calls it from the window's existing `closed` listener. No `setMaxListeners`. The window is back to
  10 `closed` listeners in test mode, and the 7 book-spread and 3 open-book tests pass.
- 2. Restore keeps unknown keys with no size limit: open, in `docs/backlog.md` (decide with F-016).
- 3. `text?: never` and an area input with `text: undefined`: open, in `docs/backlog.md` (for F-009).
- Collecting every IPC module's cleanup into one listener: in `docs/backlog.md` (→ F-025).

## Round 1 — 2026-11-21
Verdict: CHANGES REQUESTED (1 blocking, 2 non-blocking)

Reviewed `git diff main..HEAD` on `feature/F-007-highlight-data`: 533d88f (tester), 37c613d
(builder), 41ea66b (merge of `main`: F-024 + C-004).

### Checks
| Check | Result |
|---|---|
| build | pass |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass: 60 files, 511 tests |
| e2e (highlights-data, highlights-errors, saved-files, notices, logs, test-mode-off, open-book, reopen, book-spread) | **fail: 38 passed, 10 failed**. All 9 F-007 tests pass. The 10 failures (7 in `book-spread.spec.ts`, 3 in `open-book.spec.ts`) all come from one stderr warning F-007 causes (finding 1). Reran `F001_AC2_dialogOpensBook` alone: same failure. Not a timing problem |
| check-ac F-007 | pass: all 7 ACs have a test |
| check-pins | pass |
| Builder changed no test file (`git show --stat 37c613d`) | pass: only `src/` files and the spec's `status` line |
| Merge 41ea66b (`main.tsx`, `shared/e2e.ts`, `test-hook.ts`) | correct: F-024's `renderedPages` / `getPageKind` and F-007's three highlight hooks are both kept. Types and lint pass |

Mutation spot-check, run on a temporary copy under `%TEMP%` (deleted afterwards). Every mutant was
caught by the test named for it:
- Learner decision 2 removed (`book: null` with items → `ok`): `F007_AC4_missingBookWithItemsIsChanged` fails
- `remove` on a changed book deletes a hidden item: `F007_AC4_changedBookRemoveIsNoopRestoreRefused` fails
- `keepAside` skipped on the first add to a changed book: `F007_AC4_firstAddOnChangedKeepsAsideAndStartsFresh` and `…keepAsideFailureRejectsNothingChanges` fail
- restore's duplicate-id check removed: `F007_AC5_refusalsChangeNothingAndLogFieldReason` fails
- limit off by one (`>` instead of `>=`): `F007_AC5_limitCountsValidItemsOnly` fails
- `rejectOnSaveFailure` doesn't restore memory: `F007_AC6_rejectOnSaveFailureRestoresMemoryAndRejects` and `F007_AC6_failedSaveRejectsAndMemoryClean` fail
- store `add` on `changed` appends instead of starting fresh: `F007_AC4_addOnChangedSetsOkAndOnlyNew` fails
- store ignores the newest-wins token: `F007_AC1_loadFillsStoreNewestWins` fails
- `compareIdentity` ignores the stored path's key: `F007_AC4_compareIdentityTable` plus 5 others fail

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | unit `F007_AC1_*` (highlights, store, load-on-open); e2e `F007_AC1_addSavedReloadedRemovedRestored` | File checked at the moment add resolves; relaunch through F-026; unknown id leaves the bytes unchanged |
| AC-2 | yes | e2e `F007_AC2_addUnder500msSurvivesKill` | Add timed in the page, then the process is killed |
| AC-3 | yes | unit `F007_AC3_*` (book-key); e2e `F007_AC3_spellingsShareKeyRenameAndCopyDoNot` | |
| AC-4 | yes | unit `F007_AC4_*` (storage keepAside, rules, highlights, store, messages); e2e `F007_AC4_replacedFileWarnsPutBackReturnsAddStartsFresh` | Exact toast text; old file's bytes compared |
| AC-5 | yes | unit `F007_AC5_*` (rule table, refusals, limit); e2e `F007_AC5_limitToastAndMainRefuses` | |
| AC-6 | yes | unit `F007_AC6_*` (saved-file option, notice texts, highlights, store); e2e damaged / v999 / failed save | |
| AC-7 | yes | unit `F007_AC7_*`; e2e `F007_AC7_invalidItemKeptAndLogClean` | `main.log` checked for the text, the path as opened and its resolved form |

### Builder's deviations
- **`text?: never` on the area variant of `Highlight` / `NewHighlight`** (`src/shared/ipc.ts`): accepted.
  It only changes types, matches the contract (an area highlight has no text), and lets
  `e2e/highlights-errors.spec.ts:160` compile without touching a test. See non-blocking finding 3.
- **Refusal field names the plan didn't fix** (`"input"` when the whole value is wrong;
  `"highlights"` for read-only and limit; `"bookKey"` for changed-book; `"book.path"` for
  not-chosen): accepted. Each names a field and a reason, never a value (D10).
- **`remove` on a read-only file is refused before the id is looked up**: accepted. AC-6 says
  remove rejects on a `schemaVersion` 999 file, and the release doc says deleting is refused for that book.
- **The limit toast uses the `'error'` tone**: accepted. The add was refused, and it is the same toast stack.
- **The test load delay is used up when the load result arrives**: accepted. It delays "the next
  result", as the spec says, and the newest-wins case still works.
- **`hiddenCount` with a missing or invalid `book` counts every valid stored item** (any page
  number): accepted. Only a hand-edited file gets here, and counting more hides nothing extra.

### Findings
1. **F-007's extra `closed` listener makes `BrowserWindow` warn about a memory leak, and 10 existing e2e tests fail** (blocking)
   - Where: `src/main/ipc/highlights-ipc.ts:29` (`win.on('closed', …)`)
   - Problem: In test mode the window already has 10 `closed` listeners: `index.ts:123`, 3 ×
     `subscriptions.ts`, and one each from `book-ipc`, `saved-ipc`, `log-ipc`, `test-read-pdf`,
     `test-allow-open-path`, plus Electron's own. F-007 adds the 11th, so Node prints
     `MaxListenersExceededWarning: Possible EventEmitter memory leak detected. 11 closed listeners
     added to [BrowserWindow]` to stderr. Tests that check stderr is empty (`errorMessages(launched)`
     → `[]`) now fail: `book-spread.spec.ts` F003_AC3, AC4, AC5, AC6, AC7_ltr, AC7_rtl and
     ui_spreadInThemes, and `open-book.spec.ts` F001_AC2_dialogOpensBook,
     bookView_showsPage1AfterOpen and bookView_replacedWhenAnotherBookOpens. This is a failing check,
     not a timing problem: it fails the same way when run alone. The builder's note that open-book
     failed only because of the junction is wrong. A normal run has 2 fewer listeners, so it is
     quiet today, but the next feature that adds an IPC module would print the warning there too.
   - Suggested fix: don't add another `closed` listener for each IPC module. For example, let
     `registerHighlightsIpc` return its cleanup and call it from the `closed` listener that
     `index.ts` already has. Better still, gather every module's handler cleanup into that one
     listener. Raising `setMaxListeners` would only hide a real leak later.
   - Needs a failing test first: **no**. The 10 existing e2e tests above already reproduce it.
     After the fix, rerun `open-book.spec.ts` and `book-spread.spec.ts` with the F-007 specs.

2. **`highlights:restore` keeps unknown keys with no size limit** (non-blocking, backlog / spec question)
   - Where: `src/main/highlights/highlight-rules.ts:134-141` (`checkHighlight` copies the whole item), used by `highlights.ts:247`
   - Problem: `add` refuses unknown keys, but `restore` stores any extra keys, of any size, as the
     stored-item rule allows (so F-016's `color` and `note` survive an Undo). A compromised page
     could make a highlights file very large through restore. The security baseline asks main to
     check the size of IPC arguments. The spec allows this, so it is a spec gap, not a builder error.
   - Suggested fix: limit the restored item, for example by the size of its serialized form, or by
     allowing only known keys plus F-016's. Decide when F-016 is specified.

3. **`text?: never` lets `{ kind: 'area', text: undefined }` compile, but main refuses it** (non-blocking, note for F-009)
   - Where: `src/shared/ipc.ts` (`NewHighlight` area variant); `highlight-rules.ts:89` (`has(value, 'text')`)
   - Problem: IPC's structured clone keeps a key whose value is `undefined`, so an area input
     built as `{ kind, page, rects, text: maybeText }` passes the type check and is then refused
     as `"text" (not-allowed)`.
   - Suggested fix: note it in F-009's plan (build area inputs without a `text` key).

### Fixed since the previous round
(first round)
