# Code review: batch-13 (backlog fast lane, Team B)

## Round 2 — 2026-11-28
Verdict: APPROVED (0 blocking, 0 new non-blocking)

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (run by the lane after the last change) |
| unit | pass (146 files, 1169 tests); reviewer re-ran `titles-file.test.ts`: 3/3 pass |
| e2e (6 specs) | pass (42) |
| check-pins | pass |
| check-ac | n/a (backlog batch, no spec) |

### Items
| Group | Done | Test (failing first?) | Notes |
|---|---|---|---|
| title-limit-once | yes: one `exceeds` in `titles-file.ts:27-33`, now with the `limit * 2` shortcut; `library.ts:309` uses it | `F027_exceedsRefusesAHugeTextAtOnce` (10 million `x` refused in under 50 ms, plus 4,000/4,001 emoji edge rows) | same commit as the fix, but it would fail without it: the old spread path takes about 94 ms here for 10 million units |
| all other groups | unchanged since round 1 | as in round 1 | |

### Findings
None new. Round 1 non-blocking findings 2-4 stay for the backlog / learner approval at merge.

### Fixed since the previous round
- 1. `library:save-title` lost its cheap size guard: fixed (e0bb784).
- 2. `not-missing` refusal leaves the card Missing: still open (non-blocking, backlog).
- 3. Deleted chosen file shows "not the same book": still open (non-blocking, backlog).
- 4. Learner-owned SKILL.md edit: still open (learner approves at merge).

## Round 1 — 2026-11-28
Verdict: CHANGES REQUESTED (1 blocking, 3 non-blocking)

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (run by the lane after the last change) |
| unit | pass (146 files, 1168 tests) |
| e2e (6 specs, incl. `highlights-export`, `library-covers`) | pass (42) |
| check-pins | pass |
| check-ac | n/a (backlog batch, no spec) |

Not re-run by the reviewer: no doubt needed a test run.

### Items
| Group | Done | Test (failing first?) | Notes |
|---|---|---|---|
| relocate-cancel | yes: `relocate.ts:124-127` deletes the remembered target on cancel | `relocate.test.ts` "after a cancelled second dialog" (yes, 848dcbb: resolved `done` instead of rejecting) | |
| relocate-reasons | yes: `relocateRejectionMessage` maps `size-differs`, `not-missing`, `not-recent`; others keep the write-failure text | `relocate-messages.test.ts` (yes, dd27aa0) | "has highlights" and "different book" were already result statuses with their own toasts |
| cover-remake-shimmer | yes: `library-card.tsx:57-62` resets `remaking` when `scan` changes | `library-covers.spec.ts` `F012_backlog_coverBeingRemadeWhenAScanRunsStillGetsItsCover` (yes, 1411f52: stayed `loading`) | |
| show-in-folder | yes: main keeps `fileId → path` for files it wrote this session (max 20), sender checked, page never sends a path; preload exposes one named function | `export-ipc.test.ts` ADV13 x2, `highlights-export.spec.ts` `ADV13_toastShowsTheSavedFileInFolder` (yes, 3a87aa1) | security looks right: made-up path, old path as text, unknown/negative/fractional id, object, foreign sender all refused |
| title-limit-once | done, with a regression (finding 1) | existing `F027_AC6_*` | |
| set-outer-bounds-test | yes | `window.test.ts`: exact, 1 px correction, gives up after 4 | |
| backup-count-tests | yes | `F031_collectBackup_countsDamagedAndNewerSeparately` (2 damaged, 1 newer, only the good file backed up) | |
| skill-doc | yes: points to the 2026-11-21 decision and `tokens.md`; `--page-filter-scanned` already named below | n/a | learner-owned file (finding 4) |

### Findings
1. **`library:save-title` lost its cheap size guard: a huge title is spread into an array in main** (blocking)
   - Where: `src/main/saved/titles-file.ts:27-31`, used at `src/main/library/library.ts:309`
   - Problem: the removed `tooLong` returned `true` at once when `title.length > 4000 * 2`
     (a code point is at most two UTF-16 units, so the answer is already known). `exceeds` has no
     such shortcut: any title over 4,000 units runs `[...text]`. A page (compromised, as the
     baseline assumes) that sends a 100-million-character title makes main build a 100-million-entry
     array before refusing it: seconds of CPU and gigabytes of memory, possibly a crash. Main must
     check IPC argument size cheaply (security baseline), and the old code did. No test caught it.
   - Suggested fix: put the shortcut into `exceeds` itself (`text.length > limit * 2` → true before
     spreading); this keeps one check for both limits, as the item asked. Add a unit row for a very
     long title (e.g. 10 million `x`) that is refused as `bad-title` quickly; a time bound such as
     `test-read-pdf.test.ts:98` uses makes it fail without the shortcut (failing test first).

2. **A `not-missing` refusal says the file is back, but the card stays Missing** (non-blocking)
   - Where: `src/renderer/src/features/library/relocate-book.ts:103-106`
   - Problem: the dialog's refusal path calls `refreshLibrary()`; the move's refusal path doesn't, so
     after "is back where it was" the card still shows Missing until the library is shown again.
   - Suggested fix: refresh the library after a `not-missing` or `not-recent` rejection. Backlog.

3. **A chosen file deleted before the move shows "not the same book"** (non-blocking)
   - Where: `src/main/index.ts:363-370` (`fileSize` → null) and `relocate.ts:224-225`
   - Problem: a missing chosen file is refused as `size-differs`, so the new message names it a
     different book. Rare; main-side wording, older than this batch.
   - Suggested fix: refuse a null size with its own reason (`not-found`) and give it a message. Backlog.

4. **`.claude/skills/ui-design/SKILL.md` is a learner-owned file** (non-blocking)
   - Where: `.claude/skills/ui-design/SKILL.md:67`
   - Problem: CLAUDE.md says the learner writes or approves skills; the backlog item is tagged
     "(learner)". The edit is correct and small.
   - Suggested fix: point the learner to this one-line change at merge for approval.

### Fixed since the previous round
- First round.
