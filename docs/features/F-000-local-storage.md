---
id: F-000
title: Local storage layer
release: v0.1a
status: done
depends_on: []
---

## User story
As a reader, I want everything the app remembers to be saved safely, so that I never lose my
settings, progress or highlights, even if the app crashes or a file gets damaged.

## Scope
In:
- One storage module in the main process that every feature uses to load and save JSON files in
  `%APPDATA%\BookReader\` (product spec §8.1)
- Atomic saves with retry; handling of missing, damaged, older and newer files and failed
  migrations
- Notices to the user when the storage layer had to recover something, queued until the window
  can show them
- Single app instance: a second launch hands its PDF path to the running window
Out (goes to docs/backlog.md):
- What any particular feature stores (each feature defines its own file and schema)
- Book identity and fingerprints (F-007)
- Writing notices to a log file (F-023 adds logging; until then they go to the console)
- Backup and restore of all data (backlog)

## Acceptance criteria
- AC-1: Given a saved file, when a save is interrupted after the temporary file is written but
  before it replaces the original, then the next load returns the original data unchanged and the
  leftover temporary file is removed.
- AC-2: Given the final rename fails with `EPERM` or `EBUSY`, when saving, then the rename is
  attempted once and retried up to 5 more times (6 attempts in all), waiting 50, 100, 200, 400
  and 800 ms before the retries; if any attempt succeeds the save succeeds; if all 6 fail, the
  save rejects, the original file is unchanged, the temporary file is removed, and a `save-failed`
  notice is sent.
- AC-3: Given a file that is empty, not valid JSON, valid JSON that isn't an object, or an object
  without an integer `schemaVersion` of 1 or more, when it is loaded, then it is renamed to
  `<name>.corrupt-<YYYYMMDD-HHmmss>.json` (local time), the defaults are returned, a `recovered`
  notice is sent, and the damaged content is never overwritten. If the file exists but can't be
  read at all, or a damaged file can't be renamed aside (even after AC-2's retries), the file is
  left unchanged, the defaults are returned marked read-only, and an `unreadable` notice is sent.
- AC-4: Given a file with an older `schemaVersion`, when it is loaded, then a copy is saved as
  `<name>.v<old>.bak.json` first, the migrations run in order (each step from version N to N+1),
  and the file is saved with the current `schemaVersion`. If a step is missing or a migration
  throws, the original file is left unchanged, the defaults are returned marked read-only, and a
  `migration-failed` notice is sent.
- AC-5: Given a file with a `schemaVersion` newer than the app knows, when it is loaded, then the
  data is returned marked read-only, every save to that file rejects with `StorageReadOnlyError`,
  and a `read-only` notice is sent.
- AC-6: Given no file exists yet, when it is loaded, then the defaults are returned, no file is
  created until the first save, and no notice is sent.
- AC-7: Given the app is running, when it is launched again with a PDF path, then the second
  process exits, the running window is restored (if minimized) and focused, and the main process
  sends `book:open-path` with that path to it.

## Data and interfaces
- Main-process module `storage`, created with a base folder: `createStorage({ dir })`. The app
  passes `%APPDATA%\BookReader\`; tests pass a temporary folder:
  - `load<T>(name, { defaults, currentVersion, migrations }) → Promise<{ data: T, readOnly: boolean }>`
  - `save<T>(name, data) → Promise<void>`; rejects after AC-2's attempts fail, and with
    `StorageReadOnlyError` for a read-only file
  - `name` must match `^[a-z0-9-]+$`; storage adds `.json`; any other name is rejected (keeps
    every file inside the app's folder)
  - `migrations`: a map `N → (data at version N) => data at version N+1`; pure functions,
    unit-tested
  - `load` rejects with `TypeError` if `currentVersion` isn't an integer ≥ 1
  - `save` on a name that was never loaded rejects with `StorageNotLoadedError` and creates no
    file (storage needs `load` to know the file's version and read-only state)
  - `save` takes a copy of `data` when it is called, so changes the caller makes afterwards never
    reach a queued write; data that can't be copied (for example a function field) makes `save`
    reject with `DataCloneError` instead of silently dropping the field
- Every stored file: `{ "schemaVersion": <integer ≥ 1>, ...data }`
- Saving: write `<name>.json.tmp`, flush it to disk (`fsync`), then rename it over `<name>.json`
- Saves of the same file run one after another (a per-file queue), never in parallel
- `.corrupt-…` and `.v<old>.bak` names get `-2`, `-3`, … just before `.json` if the name already
  exists (for example `settings.v1.bak-2.json`); an existing backup is never overwritten
- **Migration backups** are flushed to disk before the migrated file replaces the original. While
  a migration keeps failing, only one backup per old version is kept (no new copy on every
  launch). If the migrated data can't be written, it is still returned (`readOnly: false`), a
  `save-failed` notice is sent, and the next save tries again
- `name` also rejects Windows device names (`con`, `prn`, `aux`, `nul`, `com1`–`com9`,
  `lpt1`–`lpt9`)
- **Notices:** IPC channel `storage:notice` with
  `{ kind: 'recovered' | 'unreadable' | 'migration-failed' | 'read-only' | 'save-failed', file,
  message }`. A notice that can't be delivered never changes what `load` returns, and stays
  queued.
  The main process queues notices until the renderer subscribes, then sends them in order.
  Until F-001 shows them, they are also written to the console. `<file>` is the file name with
  `.json` (for example `settings.json`). Messages:

  | Kind | Message |
  |---|---|
  | `recovered` | `Couldn't read <file>. It was kept as <corrupt file name> and defaults are used.` |
  | `unreadable` | `Couldn't read <file>. It was left unchanged; changes to it won't be saved.` |
  | `migration-failed` | `Couldn't update <file> to the new format. It was left unchanged; changes to it won't be saved.` |
  | `read-only` | `<file> was made by a newer version of Book Reader. Update the app; changes to it won't be saved.` |
  | `save-failed` | `Couldn't save <file>. Your last change may be lost.` |

- **Single instance:** Electron `app.requestSingleInstanceLock()` and the `second-instance` event.
  Only an argument ending in `.pdf` (any case) is passed on; a relative path is first resolved
  against the second process's working directory (the `workingDirectory` argument of
  `second-instance`). A launch with no PDF argument only
  restores and focuses the window. If the renderer isn't ready yet, the path is held and sent
  once it is. When several `.pdf` arguments are given, the last one wins.
- **Test isolation:** under `BOOK_READER_E2E=1`, storage uses a folder inside the test's
  user-data directory, never the real `%APPDATA%\BookReader\`.

## UI
No screens of its own. F-001 shows the notices. Follows the `ui-design` skill.

## Edge cases
- `%APPDATA%\BookReader\` doesn't exist yet: created on the first save
- Disk full or folder not writable: treated like AC-2's final failure
- A leftover `.tmp` file is never read as data
- Clock or timezone changes: names still unique thanks to the `-2`, `-3` rule

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (fake file system, crash between write and rename; `.tmp` never read) | none |
| AC-2 | unit: rename fails 5 times then succeeds → saved; fails 6 times → rejects, `.tmp` removed, notice; disk full; two saves queued in order; missing folder created | none |
| AC-3 | unit: empty, `{broken`, `[]`, `null`, `42`, `{}` (no version), `{"schemaVersion": 0}`, `"1.5"`; `-2` suffix; message text; name check rejects `..\x` | files created by the test |
| AC-4 | unit: v1→v2 migration; `.bak` written first; `.bak` name taken → `-2`; missing step; throwing step | files created by the test |
| AC-5 | unit: `schemaVersion: 999`; save rejects with `StorageReadOnlyError`; message text | file created by the test |
| AC-6 | unit | empty temp folder |
| AC-7 | unit (`second-instance` handler with a stub window: restore, focus, send; no-path launch; non-PDF argument; relative path resolved against `workingDirectory`; renderer not ready) + e2e (two launches sharing one `--user-data-dir`) | `Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf` |

## Open questions
(none)
