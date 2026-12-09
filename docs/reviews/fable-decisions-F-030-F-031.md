# Fable decisions: F-030 Relocate book and F-031 Backup and restore

2026-11-28. Decided in the learner's place (learner, 2026-11-28: "if I need to review something, let
Fable handle it"; `docs/orchestration.md`). Sources: the two draft specs (commit 760d03f), the spec
review `docs/reviews/spec-review-F-030-F-031.md` (82de240), `docs/product-spec.md` (principles, §8.1),
ROADMAP D1-D20. Guide: stable product first, local only, the smallest version that protects the data,
no new packages, plain wording.

No ROADMAP decision is changed and no scope is added. The specs are not edited here; the main session
applies these decisions.

## F-030 Relocate book: questions

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | Where the action lives | **Accept:** a button on the Missing card only | One place and one test; the toast can be added later without changing data |
| 2 | A different file (other edition, re-download) | **Accept:** refuse; "Reconnect anyway" goes to the backlog | D4: old highlights are never drawn on another file; "anyway" would weaken D4, which is the learner's to change |
| 3 | Automatic match on open | **Accept:** backlog; build the manual button first | New scope the learner didn't ask for, and it reads every per-book file on such opens |
| 4 | The chosen file already has its own highlights | **Accept:** refuse, no merge | A merge needs duplicate rules and can damage two lists; refusing loses nothing (both stay on disk) |

## F-031 Backup and restore: questions

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | Backup format | **Accept:** one JSON file | No new package (D3, hard rule 3), and the reader can open it to check it |
| 2 | Restore replaces or merges | **Accept:** replace; the current data is set aside in `before-restore-…\` | Nothing is lost (principle 3) and there are no merge rules to get wrong; merge is a feature of its own |
| 3 | Leftover files (`.corrupt-`, `.changed-`, `.relocated-`) | **Accept:** leave them out of the backup | They are recovery leftovers, not the reader's current data; they stay on disk untouched |
| 4 | Automatic backups | **Accept:** backlog | New scope; the manual buttons already protect the data |
| 5 | Whole-file writes at restore | **Accept**, as an exception written in this spec only; `CLAUDE.md` stays as it is | At start no `createSavedFile` exists yet, and `patch` could merge stale data into restored files; the write still goes through F-000's atomic write (§8.1) |

Condition on 5: the exception covers only the restore-at-start step of F-031. Every other write in
F-031 and all later features keep to `createSavedFile` and `patch`.

## Review decision A (F-031, finding 4)

| Item | Decision | Reason |
|---|---|---|
| A saved file from a newer app version at backup time | **Accept:** leave it out of the backup and say "1 file from a newer version was left out" | The file stays on disk (D9: a newer file is never rewritten), the backup stays restorable by this version, and the reader is told. Edge cases and AC-3 then agree: a newer entry inside a backup means the whole backup is refused |

Wording: use the plural form too ("2 files from a newer version were left out").

## The review's no-decision fixes

All blockers and shoulds are **accepted as written**; none is rejected. Where a finding offers two
ways, the choice is below.

| Spec | Finding | Level | Decision | Note |
|---|---|---|---|---|
| F-030 | 1 Retry after a half-finished move | blocker | Accept | Equal highlights at the new key mean an interrupted relocate: finish steps 6 and 7; add the AC-4 clause; delete the "next scan" sentence |
| F-030 | 2 "Same spelling" edge case | should | Accept: **drop the edge case** | A file that exists isn't Missing, so the check rejects it; nothing to build |
| F-030 | 3 Rollback has no operation | should | Accept | Name "rename back" and "skip `keepAside` when the file doesn't exist"; list both in AC-4's unit test |
| F-030 | 4 Test hook not named | should | Accept | Name it; absent unless `BOOK_READER_E2E=1` |
| F-030 | 5 `depends_on` incomplete | should | Accept: add F-026 | F-012's status: see "Left for the learner" |
| F-031 | 1 Crash during restore splits the data | blocker | Accept | `setAside` name stored in `restore-pending.json`; every step skips what is done; crash-after-each-step unit test |
| F-031 | 2 Real restart never tested | blocker | Accept | State how relaunch avoids the D11 lock clash; add the written manual check on the packaged build |
| F-031 | 3 No `schemaVersion` | should | Accept: **`schemaVersion: 1` in `restore-pending.json`**; the backup file keeps `format`, with the exception and reason written down | The pending file lives in the storage folder, so §8.1 applies; the backup is a transfer file |
| F-031 | 4 Newer-version entry | should | Accept | Settled by decision A |
| F-031 | 5 Which files are set aside | should | Accept | Exactly the backup format's allowed names that exist on disk; everything else stays |
| F-031 | 6 Restored paths unchecked | should | Accept: **refuse at restore** a `recentBooks` or `lastBook` path that isn't a local drive path | Hard rule 1 (no network): stopping it at the door is safer than relying on a later scan to skip it |

The nice findings (F-030 6, 7; F-031 7, 8) are small wording fixes with no decision in them; the
spec-writer may apply them in the same pass. For F-030 finding 6, keep the ACs as they are and name
the two tests (no renumbering).

## Left for the learner

1. **Status of F-012 and F-027.** Both show `done (review)`. F-030 depends on F-012 and F-031 backs up
   F-027's `titles.json`. Only the learner sets `done` (`CLAUDE.md`); Gate 1 for these two specs waits
   on it, or on the learner saying "done (review)" is enough for a dependency.
2. **The manual restart check** (F-031 finding 2) opens a visible packaged window. It is accepted as a
   written check; warn the learner before it is run.

Nothing else is left open. After the spec-writer applies the above and a second review round passes,
the specs' question sections can be emptied.
