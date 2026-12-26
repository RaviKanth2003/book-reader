---
id: F-031
title: Backup and restore
release: v0.5
status: done (review)
depends_on: [F-000, F-007, F-012, F-022, F-023, F-026, F-027]
---

## User story
As a reader whose highlights and notes live only on this PC (D1: no remote backup), I want to
save all my Book Reader data into one file I can keep on a USB stick, and put it back later, so
that a dead disk, a new PC or a mistake doesn't cost me years of highlights (product spec §8.1;
gap report 2026-11-20 "Also noticed"; stability triage 2026-11-27: one of the two parked ideas
that protect a reader's highlights).

## Scope
In:
- A "Your data" group in F-022's Settings dialog with "Back up…" and "Restore…" buttons
- Backup: one JSON file (decision 1), written where I choose through main's save dialog, holding
  every saved file of `%APPDATA%\BookReader\` this version can read
- Restore: choose a backup file, check it, confirm, restart; the data is replaced at the next
  start, before anything loads (decision 2); the current data is first set aside in a folder,
  never deleted
- Messages for success, an invalid file, a newer version and a failed write

Out (the backlog line is in `docs/backlog.md`; the rest go there when the spec is `ready`):
- Automatic or scheduled backups (decision 4, backlog)
- Merging a backup with the current data, or restoring one book only (decision 2)
- Caches and leftovers: `covers\`, `ocr\`, `logs\`, kept-aside files (`.corrupt-`, `.changed-`,
  `.relocated-`, `.replaced-`, `.bak`), earlier `before-restore-*` folders (decision 3)
- The PDFs themselves (they stay where they are; only paths are saved)
- Fixing paths on another PC: books on other drives show "Missing" and are reconnected one by one
  with F-030's "Relocate book…"
- Encryption or a password on the backup file
- Backups over 25 MB or over 2,000 files (decision 9; they need a streamed read and a progress
  window at start: a feature of its own)
- Restoring through drag and drop, or from the command line

## Acceptance criteria
- AC-1: Given two books with 5 highlights in all (one with a note), theme Sepia and one library
  folder, when I open Settings, click "Back up…" and choose a folder (dialog stubbed), then the
  file `Book Reader backup <YYYY-MM-DD>.json` (today's date as the suggested name) is written
  there; it holds `format: 1`, `createdAt`, `appVersion` and, under `files`, the parsed content of
  `settings.json`, `session.json`, `titles\titles.json` and every `highlights\<key>.json` and
  `books\<key>.json` (changes not yet on disk are flushed first), and nothing else; the dialog shows
  `Backed up 2 books and 5 highlights to "Book Reader backup <YYYY-MM-DD>.json".` (singular `1
  book`, `1 highlight`); 0 blocked requests.
  (Changed by F-067, 2026-12-26: `Back up…` and `Restore…` are in the Data block of the Settings
  screen (F-064). The restore question is the one dialog left there; its backdrop is the scrim in
  every theme. A backup that holds `look: "classic"` or `"japanese"` is restored whole and shown
  in Margin (F-067 AC-3).)
- AC-2: Given that backup, then a highlight deleted, the theme set to Dark and a third book
  opened, when I click "Restore…", choose the backup (dialog stubbed) and confirm `Restore your
  data from <date, time>? Your current data is set aside first, and Book Reader restarts.` with
  "Restore and restart", then after the restart the theme is Sepia, the deleted highlight is back,
  the third book isn't in Recent, every restored file equals the backup's entry, and the data from
  before the restore is in `before-restore-<YYYYMMDD-HHmmss>\` with the same names and
  byte-identical content.
- AC-3: Given a chosen file that isn't JSON, has another `format`, is over 25 MB, holds over 2,000
  entries, has an entry
  name outside the allowed list (`../x.json`, `highlights/../settings.json`, `covers/a.webp`), an
  entry that isn't an object with an integer `schemaVersion`, or a `session.json` entry whose
  `recentBooks` or `lastBook` path isn't a local drive path (`\\server\share\a.pdf`), then the
  message says `"<file name>" isn't a Book Reader backup (<reason>). Nothing was changed.`, no
  confirm or restart follows, and every saved file is byte-identical. Given an entry whose
  `schemaVersion` is newer than this app knows, then the whole backup is refused and the message
  says `"<file name>" was made by a newer version of Book Reader. Nothing was changed.`
- AC-4: Given a restore whose writing fails at the next start (test hook: the third write fails),
  then the files written so far are removed, the set-aside data is moved back, the app starts with
  the data from before the restore (byte-identical), and the toast says `Couldn't restore from
  "<file name>": <reason>. Your data is as it was before.` Given the rollback itself fails too (a
  file can't be removed or moved back), then `restore-pending.json` stays, the app starts with
  what is on disk, and the toast says `Couldn't restore from "<file name>": <reason>. Book Reader
  will try again at the next start.` Given that happens at three starts, then at the third
  `restore-pending.json` is kept aside as `restore-pending.failed-<YYYYMMDD-HHmmss>.json`, no
  later start tries again, nothing is deleted, and the toast says `Couldn't restore from "<file
  name>": <reason>. Book Reader has stopped trying. Some of your earlier data is in the folder
  "<setAside>".`
- AC-5: Given the save dialog is canceled, nothing is written and no message appears. Given the
  chosen folder can't be written (read-only), then the message says `Couldn't save the backup to
  "<file name>": <reason>.` and no file or temporary file is left there. Given one saved file on
  disk is damaged (not JSON), then the backup is written without it and the message adds `1
  damaged file was left out.` Given one saved file on disk has `schemaVersion` 999, then the
  backup is written without it, the file stays on disk unchanged, and the message adds `1 file
  from a newer version was left out.` (plural: `2 damaged files were left out.`, `2 files from a
  newer version were left out.`) Given my saved data is more than a backup can hold (over 2,000
  files, or over 25 MB as backup text), then no file or temporary file is written and the message
  says `Your data is too big for one backup file (over 2,000 files or 25 MB). No backup was
  written.` (decision 9: Book Reader never writes a backup that "Restore…" would refuse.)
- AC-6: Given a page-side call of `data:restore-confirm` with no checked backup waiting, or any
  `data:*` call with an argument, then it rejects, writes nothing and logs one line (channel,
  reason; never a path or content); restore never writes outside the storage folder.

## Data and interfaces
- **Saved data: no `schemaVersion` bump, no saved file changes shape.** New files:
  - The backup file, wherever I save it:
    `{ format: 1, createdAt: string (ISO 8601 UTC), appVersion: string, files: { [name]: object } }`.
    Allowed names (forward slashes): `settings.json`, `session.json`, `titles/titles.json`,
    `highlights/<32 lowercase hex>.json`, `books/<32 lowercase hex>.json`; at most 2,000
    entries (`MAX_BACKUP_ENTRIES`) and 25 MB of text (`MAX_BACKUP_BYTES` = 25 × 1024 × 1024
    bytes, checked on the file's size before it is read; decision 9); each value is the file's parsed JSON with an integer `schemaVersion` ≥ 1. Written
    atomically (temporary file in the same folder, then rename). Plain text, not encrypted: it
    holds highlight text, notes and book paths. **Exception to "every saved file has a
    `schemaVersion`":** it is a transfer file the reader keeps, not saved data, so `format` is its
    version; it is never written through `createSavedFile`
  - `restore-pending.json` in the storage folder, saved data with `schemaVersion: 1`:
    `{ schemaVersion: 1, fileName: string, setAside: 'before-restore-<YYYYMMDD-HHmmss>',
    originals: string[], failedStarts?: number, backup: <the checked backup> }`. `setAside` is
    chosen when the file is written; `originals` lists the allowed names that exist on disk then;
    `failedStarts` (missing = 0) counts the starts whose rollback failed (LD1). Written atomically
    on confirm; removed after a restore finishes or is rolled back. Damaged, a `schemaVersion`
    other than 1, or failing AC-3's rules → nothing else is moved or written, it is kept aside as
    `restore-pending.corrupt-<YYYYMMDD-HHmmss>.json` (removed if it can't be renamed, so no later
    start meets it again), normal start, log `[data] restore: pending unreadable (0 files)`,
    toast `A restore that was waiting couldn't be read, so it didn't run. Your data is as it
    was.` (LD1)
  - `before-restore-<YYYYMMDD-HHmmss>\`: the saved files present before a restore, moved there
    (rename, same volume); never deleted automatically
- **Set-aside set:** exactly the backup format's allowed names that exist on disk (`originals`).
  Everything else stays where it is: `covers\`, `ocr\`, `logs\`, `.corrupt-`, `.bak`, `.changed-`,
  `.relocated-`, `.replaced-`, `.tmp` files and earlier `before-restore-*` folders.
- **Confirm (`data:restore-confirm`):** main flushes every saved file (F-026's quit flush), from
  then on drops further page saves (the data is about to be replaced), lists `originals`, writes
  `restore-pending.json`, releases D11's lock (`app.releaseSingleInstanceLock()`), then calls
  `app.relaunch()` and quits. The new instance takes the lock at its start as usual; if it still
  can't, it quits as a second instance does today and the restore runs at the next start by hand
  (`restore-pending.json` waits). In test mode it only quits, and the test starts the app again
  with the same user-data folder.
- **Restore at start** (main, after the lock is taken, before F-023 creates any saved file and
  before the window loads). Each step skips what is already done, so a crash at any point is
  finished by the next start:
  1. Check `restore-pending.json` (above).
  2. Set aside: move each name in `originals` that is in place and not yet in `<setAside>\` into
     it. (A name in place that is already in `<setAside>\` was written by step 3.)
  3. Write each backup entry whose file in place isn't already equal to it, with F-000's atomic
     write (with retry).
  4. Remove `restore-pending.json`.

  **Time with no window** (spike S1, decision 9): each entry is one durable write, about 4 ms on
  the learner's laptop, and the window opens only after step 4. 10,000 entries took about 42 s;
  the limit of 2,000 entries keeps it to about 8 s (worked out from that measure, not measured
  itself), and a usual backup of under 200 entries stays under 1 s. Accepted without a start-up
  notice. A reader who starts the app again during the wait is covered by D11's lock; one who
  ends it is covered by the steps above (the next start finishes the restore).

  **Rollback** (a failure in step 2 or 3): remove each allowed-name file in place that isn't in
  `originals`; for each name still in `<setAside>\`, remove the file in place of that name and
  move the set-aside one back; remove the then-empty `<setAside>\`; remove `restore-pending.json`;
  AC-4's toast. Both directions use only `originals` and `<setAside>\`, so a crash during a
  rollback is finished by the next start's restore.

  **The rollback itself fails** (LD1; a remove or a move back fails, not a crash): go on with the
  other names, then write `failedStarts + 1` into `restore-pending.json`.
  - Below 3 and the count was written: `restore-pending.json` and `<setAside>\` stay, the app
    starts with what is on disk, log `[data] restore: rollback failed (<n> files)` (n = names not
    put back), AC-4's "try again" toast. The next start runs the restore forward again (each
    step skips what is done).
  - 3, or the count couldn't be written: stop. Rename `restore-pending.json` to
    `restore-pending.failed-<YYYYMMDD-HHmmss>.json` (remove it if the rename fails); `<setAside>\`
    and every file stay where they are; log `[data] restore: gave up (<n> files)`; AC-4's
    "stopped trying" toast. No later start tries again: the backup file the reader chose is
    untouched, so "Restore…" can be used again once the cause is gone.

  This is what ends the retries: a count kept in the pending file, and a stop at once when even
  that count can't be saved. A crash doesn't count; only a failed rollback does.

  Writing whole files here is an exception to the `patch` rule (decision 5) for this
  restore-at-start step only: no `createSavedFile` exists yet, and `patch` could merge stale data
  into restored files. Every other write keeps to `createSavedFile` and `patch`.
- **Memory and time at the pick** (spike S1, Electron 45.4.1, the learner's 15.3 GB laptop;
  decision 9): a backup is parsed in main and held in memory twice (after the pick, and while
  `restore-pending.json` is written). Measured at 100 MiB with realistic data (10,000 entries,
  131,000 highlights): peak 571 MiB at the pick and 615 MiB at confirm, each step under 1 s. A
  hand-made 100 MiB file that passes every check (35 million empty objects in one entry) froze
  the app for 19 s at 2.4 GiB. So the limit is 25 MB: over 30,000 highlights still fit, and the
  spike puts the same hand-made case at about 600 MiB and a freeze of about 5 s, with no crash.
  Accepted: only a file made by hand gets there, the reader chose it, and nothing is changed
  before the confirm.
- **IPC (`src/shared/ipc.ts`), no arguments; every path comes from main's own dialogs:**

  | Channel | Result |
  |---|---|
  | `data:backup` | `{ status: 'saved', fileName, bookCount, highlightCount, damaged, newer } \| { status: 'too-big' } \| { status: 'canceled' }`; rejects on a failed write |
  | `data:restore-pick` | `{ status: 'ok', fileName, createdAt, bookCount, highlightCount } \| { status: 'invalid' \| 'newer', fileName, reason } \| { status: 'canceled' }`; main keeps the one checked backup in memory |
  | `data:restore-confirm` | `void`: as in "Confirm" above |

- **Counting:** books = `books\` files; highlights = items in `highlights\` files (files left out
  aren't counted).
- **Test hook (test mode only):** the environment value `BOOK_READER_E2E_RESTORE_FAIL=<n>` makes
  the n-th write of step 3 fail; it is read only when `BOOK_READER_E2E=1`.
- **Logging (D10):** `[data] backup: <n> files, <damaged> damaged, <newer> newer left out`;
  `[data] restore: <result> (<n> files)`; never a path, a title, highlight text or a note.
- **Release doc:** `docs/releases/v0.5.md` has this feature's build-order row, the new files and
  the IPC lines.

## UI
- **Settings dialog (F-022):** a fourth group "Your data" below the others: help text in
  `--text-muted` "Save all your highlights, notes, reading positions and settings into one file,
  or put them back from one." and two secondary Buttons "Back up…" and "Restore…"
- **Working:** the pressed button shows a spinner and both are disabled until the call ends
- **Result line:** under the buttons, success text with a `--success` check icon, or an error with
  the `--danger` icon (AC-3, AC-5); it clears when the dialog closes
- **Confirm:** a native `<dialog>` (the `ui-design` Dialog) with AC-2's text, the backup's book and
  highlight counts, a primary "Restore and restart" button and "Cancel" (focused first; `Escape`
  cancels)
- **After a restore:** the app starts normally on the Library (D20); no extra message on success
  (the data itself is the feedback); AC-4's toast on failure
- No new key or mouse action (input map unchanged). Follows the `ui-design` skill (three themes,
  keyboard, focus ring, reduced motion)

## Edge cases
- (checked for F-050, 2026-12-21) The Notebook saves nothing, so a backup holds nothing for it and
  the allowed-names list is unchanged. It uses this spec's exact-name rule to list `highlights\`;
  after a restore and restart it shows the restored highlights (F-050 AC-5)
- A saved file at a newer `schemaVersion` on disk (after a downgrade, including a read-only
  `settings.json` or `session.json`): left out of the backup with AC-5's message; it stays on disk
  (D9). A restore sets it aside like any other original. A newer entry inside a backup can only
  come from a newer app, so the whole backup is refused (AC-3)
- Backing up while a highlight is being saved: F-000's per-file queue finishes first (flush)
- The backup saved into `%APPDATA%\BookReader\` itself: allowed; it is never read as saved data
- A backup from another PC: book paths and library folders come back as they were; books not
  found show "Missing" (F-012) and folders "unreachable" (F-011)
- A second launch during the restore: the restore runs only after this instance holds D11's lock,
  so the second launch hands over its file and quits as usual
- Disk full while setting the current data aside: the moves are renames and nothing has been
  written yet; on any failure the rollback runs and AC-4's toast appears
- Reading direction and page numbers: stored values are copied as they are (D12, D16)
- More saved data than a backup can hold (over 2,000 files, about 1,000 books with highlights, or
  over 25 MB): "Back up…" writes nothing and says so (AC-5). Files left out as damaged or newer
  don't count towards the limits

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (save dialog stubbed like F-017's; backup file read from disk) + unit (file list, counts, singular and plural wording, allowed names) | `two-pages.pdf`, `highlight-text.pdf` |
| AC-2 | e2e (pick, confirm, quit, start again with the same user-data folder) + unit (apply at start with an injected file system; a crash after each step and in the middle of steps 2 and 3, then a second start ends with every original in the one `<setAside>\` folder and the full backup restored) | `two-pages.pdf`, `highlight-text.pdf`, `one-page.pdf` |
| AC-2 | manual, packaged build (visible window: warn the learner first): restore, and the app comes back on its own with the restored data | `two-pages.pdf` |
| AC-3 | unit (check table: each bad case, 2,001 entries, a UNC book path, newer version; a file one byte over 25 MB is refused from its size, without being read) + e2e (one invalid file, one newer) | backup files written by the test |
| AC-4 | unit (failure at each step: rollback byte-identical; a crash during the rollback, then a second start; a rollback that fails once, then a clean second start ends restored; a rollback that fails three times, and one whose count can't be written: `restore-pending.failed-…json`, no fourth try, both toasts) + e2e (`BOOK_READER_E2E_RESTORE_FAIL=3`) | `two-pages.pdf` |
| AC-5 | e2e (cancel, read-only folder, damaged file, `schemaVersion` 999 file) + unit (2,001 files on disk, and one file that makes the text over 25 MB: `too-big`, nothing written; the wording) | `two-pages.pdf` |
| AC-6 | unit (argument and state checks) + e2e (one refused call; log line has no path) | none |

## Decisions (Fable for the learner, 2026-11-28)
1. Backup format: one JSON file (no new package; the reader can open it to check it).
2. Restore replaces; the current data is set aside in `before-restore-…\`. Merging is a feature of
   its own.
3. Leftover files (`.corrupt-`, `.changed-`, `.relocated-` and the like) stay out of the backup and
   untouched on disk.
4. Automatic backups: backlog; the manual buttons come first.
5. Whole-file writes at restore: accepted as an exception written in this spec only, for the
   restore-at-start step; `CLAUDE.md` stays as it is.
6. A saved file from a newer version at backup time is left out with a message (review
   decision A).
7. Still with the learner at Gate 1: F-027 (`titles.json`, part of the backup) shows `done
   (review)`; Gate 1 waits until it is `done` or the learner says that is enough. The manual
   restart check opens a visible packaged window: warn the learner before it runs.
8. LD1: Fable for the learner, 2026-11-28. (a) A rollback that itself fails keeps
   `restore-pending.json` and tries again at the next start, at most three starts (`failedStarts`
   in the pending file; a stop at once if the count can't be saved); then the pending file is kept
   aside as `restore-pending.failed-…json` and the reader is told where the earlier data is.
   Why: one failed rollback is usually a file another program holds for a moment, so a second
   try often works; without a limit a permanent fault would show the same toast at every start
   for ever. Nothing is deleted at the stop, because by then the data is split between the
   storage folder and `<setAside>\`. (b) A damaged or failing `restore-pending.json` never runs:
   it is kept aside as `.corrupt-`, the start is normal, and the toast says so (texts in AC-4 and
   "Data and interfaces").
9. S1: Fable for the learner, 2026-11-28 (after spike S1; numbers in "Data and interfaces").
   (a) `MAX_BACKUP_BYTES` goes from 100 MB to 25 MB (25 × 1024 × 1024 bytes). Why: the limit is
   what bounds a file made by hand, and at 100 MB such a file froze the app for 19 s at 2.4 GiB;
   at 25 MB it is about 5 s and 600 MiB, and over 30,000 highlights still fit. A budget for the
   number of JSON values was not taken: it can only run after `JSON.parse`, so it wouldn't remove
   the freeze. (b) `MAX_BACKUP_ENTRIES` goes from 10,000 to 2,000 (about 1,000 books with
   highlights). Why: a restore of 10,000 entries left the reader about 42 s with no window; 2,000
   is about 8 s. No start-up notice: a window before the data is in place is new start-up code
   for a rare case. (c) Because lower limits are easier to reach, "Back up…" checks the same two
   limits and writes nothing when the data is over them (AC-5). Without this the app could write
   a backup that it later refuses to restore, and the reader would learn it on the day the data
   is needed. Larger backups: Out list.

## Gate 1
Gate 1: ready (Fable for the learner, 2026-11-28). F-012 and F-027 show `done (review)` and become
`done` when the v0.4 gate closes; that does not block Gate 1. Build after v0.4 closes.

## Changed by F-057 (2026-12-26)
A backup carries my shelves with no new code: their names are in `settings.json` (`shelves`) and what
stands on them in each book's file (`shelfIds`). A backup made before F-057 restores with no shelves and
no error. Every shelved book has a book file, also a never-opened one, so a large library reaches the
2,000-file limit sooner (backlog, "needs a decision").

## Changed by F-064 (2026-12-26)
In the Margin look `Back up…`, `Restore…` and the result line stand in the `Your data` block of the Settings screen. The restore question is still a dialog; while it is open `Escape` closes only the question, and `Ctrl+,` and the rail's `Settings` do nothing until it is answered.
