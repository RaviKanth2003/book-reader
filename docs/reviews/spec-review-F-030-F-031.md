# Spec review: F-030 Relocate book and F-031 Backup and restore

## Round 1 — 2026-11-28
One pass, draft specs from commit 760d03f. The "Questions for the learner" in each spec are not repeated here.
Both specs have open questions, so neither can reach `ready` until the learner answers them (Gate 1, last item).

---

## F-030 Relocate book
Verdict: NEEDS CHANGES (1 blocker, 4 should, 2 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | §8.1 "Orphaned data", D4 accepted cost |
| ACs Given/When/Then, observable | pass | AC-1..AC-5 name toasts, files on disk, `session.json` |
| No vague words | pass | exact toasts; `<reason>` in AC-4 is a placeholder (nice 1) |
| Error, empty, loading states | pass | UI "While working", refusals in AC-2..AC-5 |
| Edge cases listed | fail | "Same file reached by another spelling" contradicts the main check (finding 2) |
| Reading directions | n/a | stored data moved as is (D12) |
| Saved data via F-000, §8.1 | pass | `createSavedFile`, `patch`, `keepAside`; no new file; D4 respected (old files kept aside) |
| Input map | pass | "no new key or mouse action" |
| Page numbers | pass | moved as stored (D16) |
| Out of scope | pass | listed |
| Test plan maps ACs | pass | all five ACs; fixtures exist (`highlight-text.pdf` 4 pages, `one-page.pdf`, `two-pages.pdf`) |
| Dependencies ready or done | fail | F-012 is "done (review)"; F-026 (`lastBook`) is used but not in `depends_on` (finding 5) |
| Open questions empty | fail | 4 open (expected at draft) |

### Findings
1. **Retry after a half-finished move is refused forever** (blocker)
   - Where: "The move" steps 4-7 and the paragraph after them; Edge cases "`session.json` read-only"
   - Problem: if step 6 or 7 fails, or `session.json` is read-only, the new key's files already hold
     the old highlights and the toast says it worked. The spec says "the Recent card follows the new
     path on the next scan", but the scan reads `recentBooks`, which still holds the old path. The
     card stays "Missing". Trying again hits step 4 (`has-highlights`, because the new key now has the
     highlights), so the reader can never finish. The same happens after a restart in the read-only
     `session.json` case.
   - Suggested change: in step 4, if the new key's highlights equal the old file's (same ids and
     content), treat it as an interrupted earlier relocate: skip step 5, run 6 and 7, answer `done`.
     Add an AC-4 clause: "Given step 7 failed, when I relocate again, then it ends `done` and the card
     follows the new path". Delete the sentence "follows the new path on the next scan" or make it
     true.
2. **"Same spelling" edge case contradicts the main check** (should)
   - Where: Data and interfaces "Main checks"; Edge cases "Same file reached by another spelling"
   - Problem: main rejects unless the old file "doesn't exist now". If old and new key are equal, the
     file exists, so the call is rejected, not "treated as `done`". No AC covers the case either.
   - Suggested change: drop the edge case and say it is rejected by the check (a file that exists is
     not Missing), or keep it and state the check allows it. Recommend dropping.
3. **Rollback of step 4 has no operation behind it** (should)
   - Where: "A failure in step 5 ... puts back any file step 4 set aside"
   - Problem: F-007's `keepAside` only renames to a new name; there is no "put back". Also
     `keepAside` rejects when the file is absent, which the "only one of the two files exists" edge
     case hits in steps 4 and 6. The builder would invent both.
   - Suggested change: name the operations (rename the kept-aside file back; skip `keepAside` when
     the file doesn't exist) in the move section, and list them in the unit test of AC-4.
4. **Test hook not named** (should)
   - Where: AC-4 "test hook: the second of the two writes fails"; Test plan
   - Problem: CLAUDE.md allows one hook, `window.__bookReaderTest`; a main-side write failure needs a
     named, test-mode-only switch (like F-007's). Without it the e2e can't be written.
   - Suggested change: name it (for example an env value or a `__bookReaderTest` call) and say it is
     absent when `BOOK_READER_E2E` isn't `1`.
5. **depends_on incomplete** (should)
   - Where: front matter
   - Problem: step 7 patches `lastBook` (F-026) and the Recent list (F-012); F-030 also touches
     F-027's `titles.json` indirectly (stale entry for the old key, harmless). F-012 shows
     "done (review)", not `done`.
   - Suggested change: add F-026; confirm F-012 is `done` before approval.
6. **AC-3 bundles two cases** (nice)
   - Where: AC-3
   - Problem: the "target has a book file" success and the "target has highlights" refusal are two
     behaviors. AC-2 also carries the "cancel" behavior. The spec has 5 ACs, so there is room.
   - Suggested change: split into AC-3 and AC-4 (renumber), or keep and name the two tests.
7. **`<reason>` placeholder and fingerprint trust** (nice)
   - Where: AC-4 toast; `book:relocate` arguments
   - Problem: `<reason>` has no fixed wording; the renderer supplies the fingerprint and page count,
     which main can't verify (only `fileSize`). Impact is small because the target path must come from
     main's dialog.
   - Suggested change: one sentence stating the reason text is the storage error message, and one
     sentence accepting the trust limit.

### Fixed since the previous round
- None (first round).

---

## F-031 Backup and restore
Verdict: NEEDS CHANGES (2 blockers, 4 should, 2 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | §8.1, D1 (no remote backup) |
| ACs Given/When/Then, observable | pass | AC-1..AC-6 |
| No vague words | pass | exact messages |
| Error, empty, loading states | pass | AC-3, AC-4, AC-5; UI "Working" |
| Edge cases listed | fail | crash and relaunch gaps (findings 1, 2); newer-version entry inconsistent (finding 4) |
| Reading directions | n/a | values copied as they are |
| Saved data via F-000, §8.1 | fail | backup and `restore-pending.json` have no `schemaVersion` (finding 3) |
| Input map | pass | "no new key or mouse action" |
| Page numbers | pass | copied as is |
| Out of scope | pass | listed |
| Test plan maps ACs | fail | real restart path untested (finding 2) |
| Dependencies ready or done | fail | F-027 is "done (review)" |
| Open questions empty | fail | 5 open (expected at draft) |

### Findings
1. **A crash during restore can split the original data across two folders** (blocker)
   - Where: "Restore at start", last sentence; AC-4
   - Problem: the stamp of `before-restore-<stamp>\` is chosen at start. If the app dies half-way
     through moving the files, the next start moves the remaining original files into a second folder,
     and may also move already-restored files into it. The spec says "the first folder still holds the
     original data", which is only true if the move had finished. A rollback on the rerun restores only
     one folder. Highlights can end up hard to find.
   - Suggested change: choose the folder name when `restore-pending.json` is written (`setAside`
     field), make each step skip what is already done (move only files still in place, write only
     entries not yet equal), and have the rollback use that one folder. Add a unit test: crash after
     each step, then a second start ends with every original in one folder and the full backup
     restored.
2. **The real restart is never tested** (blocker)
   - Where: `data:restore-confirm` ("in test mode it only quits"); AC-2; Test plan
   - Problem: `app.relaunch()` with D11's single-instance lock is a known trap (the new process can
     start while the old one still holds the lock and quit at once, leaving no app). The tests start the
     app by hand, so the shipped path has no check. Edge case "second instance can't start during the
     restore" assumes the relaunched instance waits.
   - Suggested change: state how the relaunch avoids the lock clash (for example `app.releaseSingleInstanceLock()`
     before `relaunch`), and add a written manual check to the spec (Gate 2 allows it): "restore, the
     app comes back on its own with the restored data, packaged build".
3. **Backup and pending files have no `schemaVersion`** (should)
   - Where: Data and interfaces "New files outside the saved-data contract"
   - Problem: CLAUDE.md and §8.1 say every saved file has a `schemaVersion`. `restore-pending.json`
     lives in the storage folder and has `format` only. Question 5 covers whole-file writes, not this.
   - Suggested change: write the exception down with its reason (the backup is a transfer file, not
     saved data; `format` is its version), or use `schemaVersion: 1` in `restore-pending.json`. Also say
     what a damaged `restore-pending.json` does (it already says: kept aside as `.corrupt-`; keep).
4. **A newer-version entry: whole backup refused, or one entry?** (should)
   - Where: Edge cases "A saved file at a newer `schemaVersion`" and "`settings.json` or `session.json`
     read-only"; AC-3
   - Problem: the edge cases say "refused for that entry", AC-3 says the whole backup is refused. After
     a downgrade, Back up then produces a file this same version can never restore, and the reader isn't
     told when saving.
   - Suggested change: see decision A below.
5. **Which files are set aside is not defined** (should)
   - Where: "move the current saved files into `before-restore-<stamp>\`"
   - Problem: it isn't said whether `.corrupt-`, `.bak`, `.changed-`, `.relocated-`, `.tmp` files and the
     `covers\`/`ocr\` caches stay. They are out of the backup, so they should stay in place, but a
     leftover `.tmp` or `.bak` next to a restored file is ambiguous. AC-2's "same names" also needs the
     rule.
   - Suggested change: "the set-aside set is exactly the allowed names of the backup format that exist on
     disk; everything else stays where it is".
6. **Restored content is checked only for `schemaVersion`** (should)
   - Where: AC-3, "each value ... integer `schemaVersion` ≥ 1"
   - Problem: `recentBooks` and `lastBook` paths come back unchecked. F-012 runs `fs.stat` on Recent
     paths on every scan, so a backup edited by hand with a `\\server\share` path would make main contact
     a remote host (hard rule 1, and `book-state.ts` already refuses UNC paths for that reason). Invalid
     fields otherwise fall to defaults through `createSavedFile` at load, which is fine.
   - Suggested change: add to AC-3's list one case: a `recentBooks` entry that isn't a local drive path
     is refused ("isn't a Book Reader backup (path ...)"), or state that F-012's scan already skips such
     paths and add a test for it.
7. **Result and size wording** (nice)
   - Where: AC-1 message; AC-3 "over 100 MB"; `data:restore-pick`
   - Problem: `Backed up 2 books` needs a singular form ("1 book"); AC-2 doesn't say the restore picker is
     stubbed like AC-1; 100 MB is parsed and held in memory twice (pick, then pending file).
   - Suggested change: add the singular wording, "(dialog stubbed)" to AC-2, and one line accepting the
     memory cost.
8. **F-027 status** (nice)
   - Where: front matter
   - Problem: `titles\titles.json` is part of the backup and F-027 is "done (review)".
   - Suggested change: confirm F-027 is `done` before approval.

### Fixed since the previous round
- None (first round).

---

## Decisions for the learner (not in the specs' own questions)

**F-031 A. Backup when a saved file is from a newer version (finding 4).** Options: include it and let
restore refuse the whole backup (as drafted); or leave that file out of the backup and say
"1 file from a newer version was left out" like the damaged-file case. Recommendation: leave it out with
the message; the file stays on disk, and the backup stays restorable. Then the edge cases and AC-3 agree
(a newer entry can only come from a backup made by a newer app, refused whole).
