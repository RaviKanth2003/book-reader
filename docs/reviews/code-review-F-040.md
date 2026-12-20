# Code review: F-040 Page number offset

## Round 1 — 2026-12-20
Verdict: APPROVED (0 blocking, 2 non-blocking)

### Checks
Taken from the pipeline run after the builder's last change (not run again: nothing in the diff
gave a reason to doubt them).

| Check | Result |
|---|---|
| build | pass |
| typecheck | pass |
| lint | pass |
| unit | pass (169 files, 1257 tests) |
| e2e | pass (10 specs, 102 tests) |
| check-ac F-040 | pass (all 8 ACs have a test) |
| check-pins | pass |
| Builder commits changed no test file | yes (`257994d`, `1f8ef59` touch only `src/` and the spec's status) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `go-to-page.tsx` row, `set-page-offset.ts`, `Math.min(...spread.pages)` for "PDF page" | e2e `page-offset.spec.ts` (both directions) | Lower page of the spread in LTR and RTL |
| AC-2 | yes: `applyPageOffset`, `toRoman` in `lib/page-labels.ts` | unit `page-labels.test.ts` | Real labels returned unchanged; bad offsets give `null` |
| AC-3 | yes: no change to `resolveGoTo`; it reads the offset labels | unit + e2e both directions | |
| AC-4 | yes: the four `useLabels` copies replaced by `usePageLabels`; export calls `loadLabelsWithOffset` | e2e + unit `highlight-order.test.ts` | Only `usePdfLabels` and `loadLabelsWithOffset` call `loadPageLabels` now |
| AC-5 | yes: `hasPdfLabels` hides the control; `load` doesn't write | e2e (`outline.pdf`, file byte-identical) | |
| AC-6 | yes for the module refusals (one `refusal(...)` line each); handler checks sender and argument count | unit `book-state.test.ts`, `book-state-ipc.test.ts`; e2e restart and page calls | See non-blocking 1 about log lines for sender and argument-count refusals |
| AC-7 | yes: `startFreshIfChanged` before `patch`; `pageOffset: 0` for a `changed` load; `readOnly` from the file | e2e (schema 999, changed, backup/restore, relocate) | |
| AC-8 | yes: `checkPrintedPage` / `printedPageRange` before any IPC call; `Couldn't set the page numbers.` on reject | unit `set-page-offset.test.ts`, `page-labels.test.ts`; e2e | |

Security baseline: the new channel takes only the main window's page as sender, checks exactly two
arguments, and `book-state.ts` checks the key format, that the book is loaded, the integer 0..999 and
below the page count. The preload exposes one named function. No network, no new dependency. Logs
hold a short key only (D10). Saved field added with a default through `createSavedFile`/`patch`,
no `schemaVersion` bump (correct by CLAUDE.md). Architecture: the rules are pure functions in
`lib/page-labels.ts`; `usePageLabels` lives in a new `use-page-labels.ts` next to
`load-page-labels.ts`, which the plan allowed (keeps the Node-tested file free of React).

### Findings
1. **AC-6 asks for a log line on sender and argument-count refusals; the handler logs none** (non-blocking; Advice needed)
   - Where: `src/main/ipc/book-state-ipc.ts:29-35`
   - Problem: AC-6 lists "an extra argument, or any sender other than the main window" among the
     calls that "reject, write nothing and log one line". The handler rejects both without a log
     line. Every other handler in `src/main/ipc/` also rejects a wrong sender silently, and the
     spec's Data section says "the same handler pattern ... as `setDirection`", which doesn't log
     either. So the spec contradicts itself; the code follows the existing pattern and the plan
     (rows for `F040_AC6_handlerRefusesSenderAndExtraArgument` check rejection only).
   - Suggested fix: product-owner decides. Either add one `[book-state] refused <channel>:
     "sender"/"arguments" (...)` line in the handler (with a test), or reword AC-6 so the log line
     covers only the module's value refusals.
2. **The offset control can show for a moment on a book with real labels** (non-blocking)
   - Where: `src/renderer/src/features/navigation/navigation.tsx:98`
   - Problem: `hasPdfLabels` is `false` while `usePdfLabels` is still `undefined`, so `Ctrl+G`
     pressed in the first moment after opening `outline.pdf` shows `Set printed page number…`
     until the labels arrive. Setting it then saves an offset that is ignored (harmless).
   - Suggested fix: hide the control while the PDF labels are still loading (treat `undefined` as
     "not known yet"). Backlog.

### Advice needed
- product-owner: AC-6 lists "any other sender" and "an extra argument" as refusals that log one
  line, but the Data section asks for `setDirection`'s handler pattern, which logs nothing for
  those. Which one holds (finding 1)?
