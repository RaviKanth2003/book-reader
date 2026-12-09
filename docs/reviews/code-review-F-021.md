# Code review: F-021 Reading direction per book

## Round 1 — 2026-11-22
Verdict: APPROVED (0 blocking, 1 non-blocking)

### Checks
| Check | Result |
|---|---|
| build (`electron-vite build`, part of `test:e2e`) | pass |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass (99 files, 786 tests) |
| e2e (direction-per-book, settings, book-state, book-spread, recent, reopen, library) | pass (54 tests, 2.7 min) |
| check-pins | pass |
| check-ac F-021 | pass (all 3 ACs have a test) |
| Builder commit `7b2b4fc` changed no test file | yes: only `src/**` (no `*.test.ts`), `docs/click-through.md`, spec status |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `directionForBook(saved, hint, default)` (`lib/direction.ts:4`); opener passes `bookState.direction` and `bookKey` on every route incl. F-026 reopen (`book-opener.ts:188`); toggle saves through `createDirectionSetter` (`set-book-direction.ts`); `load` returns the saved direction when `ok` (`book-state.ts:189`) | `F021_AC1_directionForBookTable`, `F021_AC1_loadReturnsSavedDirection`, `F021_AC1_openFlowPassesSavedAndKey`, `F021_AC1_toggleSetsStoreThenSaves`, e2e `F021_AC1_toggleSavesFileReopenByDialogAndCard`, `F021_AC1_relaunchReopensRtl` | e2e checks file content, java unaffected, dialog and card reopen, `←` forward, tooltip on both buttons, relaunch |
| AC-2 | yes (same rule: saved beats hint and default) | e2e `F021_AC2_savedBeatsHintAndDefault`; F-022 AC-4 clause changed in `settings.spec.ts` as the spec's Scope allows | covers untoggled book (hint, then default), default RTL with saved `ltr` |
| AC-3 | yes: `changed` → `direction: null`; read-only file patched in memory only; `setDirection` refuses non-string key, unloaded key, bad direction with one `refusal` log line each (`book-state.ts:235-251`); renderer keeps the store and warns once on rejection | `F021_AC3_*` unit (check table, changed/kept aside, read-only, rapid last-wins, toggle rejection) + e2e replaced copy, `schemaVersion` 999 bytes unchanged, bad bridge calls (6 rejections, 6 log lines, no path) | |

Security baseline: the new handler uses the same `fromPage` check and is removed with the others (`book-state-ipc.ts:24-31`); preload adds one named function; main validates both arguments before touching the queue. No new dependency, no network. The two backlog items tagged `→ F-021` by the learner ("Open a file", Recent row with no folders) are planned (plan step 8) and tested.

### Findings
1. **Recent row hidden when every recent book is missing** (non-blocking)
   - Where: `src/renderer/src/features/library/library-screen.tsx:27`
   - Problem: the plan says show the library when `recent.length > 0`; the code requires at least one recent book with `exists`. With no folders and only deleted/moved recent books, the empty state shows and the reader can't see the "Missing" cards or use "Remove from recent" to clear them. Not covered by a test either way.
   - Suggested fix: show the library when Recent has any entry (as planned), or record the choice in the backlog if hiding missing-only lists is wanted.

Reminder for the main session (not a code finding): F-022's and F-003's spec wording about the per-open toggle is to be updated at this feature's Gate 2 (spec Scope).
