---
id: F-007
title: Highlight data
release: v0.2
status: done
depends_on: [F-000, F-001, F-023, F-026]
---

## User story
As a reader, I want every highlight saved the moment I make it, tied to the right book, and never
drawn on a different file that happens to sit at the same path, so that a highlight, once made, is
never lost or misplaced (principle 3; product spec §8.1, criteria 10 and 13; D4).

## Scope
In:
- The highlights saved-data contract in `docs/releases/v0.2.md`: one file per book in
  `highlights\`, its fields, the `Highlight` shape, item rules and limits
- Book identity (D4): the normalized path and the book key; the fingerprint check and the
  "changed" state; the old file kept aside when the first new highlight is made on a changed file
- Main-side highlights module on F-023's `createSavedFile`, the `highlights:load` / `add` /
  `remove` / `restore` IPC and preload functions, the renderer's `highlights-store`
- Two small changes to built modules (spec review round 1, findings 1 and 2; learner decision
  2026-11-21): F-023's `patch` gets the option `{ rejectOnSaveFailure: true }`; F-000's storage
  gets `keepAside(name, label)`. Their default behaviour and existing tests don't change
- `restore` for the Undo of a delete (learner decision 2026-11-21; the toast itself is F-008's)
- Loading a book's highlights on every open route (F-001's open flow, F-026's reopen)
- Notices and toasts for highlight files (they name the book, not the key)
- Flushing pending highlight saves on quit
- The shared e2e helper `writeHighlightsFile` (release doc "Shared rules")
Out (goes to docs/backlog.md):
- Any highlight UI: drawing, selecting, deleting, the Undo toast, the panel (F-008, F-009, F-010)
- Colors and notes (F-016), export (F-017)
- "Relocate book…" for moved files (backlog); deleting orphaned files (never: D4)
- Using the new book key for F-001's book-access list or F-026's `lastBook` (they keep their
  own path checks)

## Acceptance criteria
- AC-1: Given `DeepWork.pdf` open and no highlights file for it, when the page calls
  `addHighlight(bookKey, { kind: 'text', page: 12, rects: [[72, 500, 300, 514]], text: "A test
  sentence." })`, then it resolves with a `Highlight` holding a new `id` and an ISO `createdAt`, and
  at that moment `highlights\<key>.json` exists with `schemaVersion` 1, `book` equal to the open
  file's path (as opened), fingerprint, page count and file size, and that one highlight; after a
  restart (F-026 reopens the book) `highlights:load` returns `status: 'ok'` and the same
  highlight; when `removeHighlight(bookKey, id)` resolves, the file holds no highlights, and an
  unknown id resolves and changes nothing; when `restoreHighlight(bookKey, <the removed
  highlight>)` resolves, the file holds it again with the same `id`, `createdAt`, `page`, `rects`
  and `text`. Opening a book with no highlights creates no file.
- AC-2: Given `DeepWork.pdf` with 1,000 saved highlights, when `addHighlight` is called, then it
  resolves within 500 ms; when the main process is killed as soon as it resolves and the app is
  started again, then the new highlight is loaded (criterion 10, storage half).
- AC-3: Given a highlight saved on a copy of `Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf` at
  `<temp>\Books\Rahula.pdf`, when the same file is opened as `<temp>\books\RAHULA.PDF`, as
  `<temp>\Books\sub\..\Rahula.pdf` or with forward slashes, then the same `bookKey` and highlight
  are returned; when the copy is renamed to `Rahula2.pdf` and opened, then no highlights are
  returned and `<key>.json` of the old name is still in `highlights\`, unchanged; another copy of
  the same file in a different folder has no highlights.
- AC-4: Given 3 highlights saved on a copy of `java precisely.pdf`, when that copy is replaced by
  `one-page.pdf` under the same name and opened, then `highlights:load` returns `status:
  'changed'`, `highlights: []`, `hiddenCount: 3`, the toast says `"java precisely.pdf" has changed
  since you highlighted it, so its 3 old highlights are hidden. They stay saved; new highlights
  start a fresh list.`, and the old file is unchanged; when the original copy is put back and
  opened, the 3 highlights return; when instead a highlight is added to the changed file, then the
  old file is renamed `<key>.changed-<YYYYMMDD-HHmmss>.json` with its content unchanged,
  `<key>.json` holds only the new highlight and `one-page.pdf`'s identity, and `getHighlights()`
  returns `status: 'ok'`, `hiddenCount: 0` and only the new highlight (criterion 13).
- AC-5: Given a book open, when `highlights:add` receives a page of 0 or above the page count, 0
  or 101 rects of a text highlight, 2 rects of an area highlight, a rect with `x1 ≥ x2` or a
  non-finite value, a text of 0 or 2,001 characters, an area highlight with text, an unknown
  `bookKey`, a non-object, or a 5,001st highlight; or `highlights:restore` receives an `id` that is
  already in the file or isn't a UUID; or `highlights:load` receives a path the reader didn't
  choose; then the call rejects, nothing changes in memory or on disk, and one log line names the
  field and reason; the 5,001st highlight from the UI shows the toast `"<file name>" already has
  5,000 highlights, the most Book Reader keeps for one book.`
- AC-6: Given a damaged highlights file (`{broken`), when its book opens, then no highlights are
  shown, the file is kept as `<key>.corrupt-<YYYYMMDD-HHmmss>.json`, and the toast says
  `Couldn't read the highlights for "<file name>". They were kept aside and the book opens
  without them.`; given a file with `schemaVersion` 999, then its highlights are returned with
  `readOnly: true`, `add`, `remove` and `restore` reject, and the file is unchanged; given the
  save fails (the test makes `highlights\<key>.json.tmp` a folder, so the write fails), when
  `addHighlight` is called, then it rejects, the toast says `Couldn't save the highlights for
  "<file name>". Your last change wasn't saved.`, the store and main's memory don't hold the
  highlight, and after the next successful add and a restart only that one is loaded.
- AC-7: Given a file with 3 items of which one is invalid (a `page` of `"x"`), when its book opens,
  then 2 highlights are returned, and after an add the file holds the invalid item unchanged plus
  3 valid ones; given the text `zebra-quartz-7` is added, removed, restored, and then sent again
  with 2,001 characters (`zebra-quartz-7` followed by `x`s, refused), then `main.log` contains
  neither `zebra-quartz-7` nor the book's full path (D10, release exit criterion E2).

## Data and interfaces
- **File, fields, item rules, limits, identity, IPC:** exactly as in `docs/releases/v0.2.md`
  ("Saved-data contract (highlights)"). Types in `src/shared/ipc.ts`: `BookIdentity`,
  `Highlight`, `NewHighlight`, `HighlightsLoadResult`
- **F-023 change** (`src/main/saved/saved-file.ts`): `patch(changes, options?: {
  rejectOnSaveFailure?: boolean })`. With the option, when `storage.save` throws, memory goes back
  to the data from before this patch and the promise rejects with the save error (F-000 has sent
  `save-failed`); a read-only file rejects with `StorageReadOnlyError` instead of changing memory.
  Without it, nothing changes from F-023's spec. Unit-tested next to F-023's tests
- **F-000 change** (`src/main/storage/storage.ts`): `keepAside(name, label) → Promise<string>`:
  `label` matches `^[a-z]+$`; in the name's per-file queue, renames `<name>.json` to
  `<name>.<label>-<YYYYMMDD-HHmmss>.json` (local time, `-2`, `-3` on a clash, AC-2's rename
  retry), resets the name's state as if it had never been loaded, and resolves with the new file
  name; rejects if there is no file or the rename fails (the file is then unchanged). Unit-tested
  like F-000's corrupt case
- **Main module** (`src/main/highlights/`, names may change in the plan):
  - `normalizeBookPath(path, realpath = fs.realpathSync.native) → string` and `bookKey(path) →
    string` (32 lowercase hex characters); pure apart from the injected `realpath`, unit-tested,
    exported for the e2e helper
  - A storage instance on `<storage dir>\highlights` (F-000 `createStorage`), its notices passed
    through a wrapper that rewrites them for the book's file name (table below), then F-000's sink
  - One `createSavedFile<HighlightsFile>` per loaded key (fields `book`, `highlights`;
    `rendererFields: []`). `highlights`' `isValid` is `Array.isArray`; items are checked by
    `isHighlight` (pure) when sent to the renderer, so invalid items stay in the file
  - `compareIdentity(stored, opened, key)` (pure): `ok` when there is no stored `book`, or when
    `fingerprint`, `pageCount` and `fileSize` are equal and `bookKey(stored.path)` equals `key`;
    otherwise `changed`. `book.path` is stored as opened (original case)
  - `loadHighlights(identity)`: checks the path against F-001's book access, loads the file, and
    returns the `compareIdentity` result; `changed` comes with `hiddenCount` = the valid items
  - Every change goes through a per-book queue and `patch(..., { rejectOnSaveFailure: true })`:
    - `add(bookKey, input)`: checks input, limit and read-only; on a `changed` book first
      `keepAside(key, 'changed')`, then a fresh `createSavedFile` for the key and `load()` (no
      file → defaults), and the book becomes `ok`; assigns `id` and `createdAt`; `patch({ book,
      highlights: [...all, new] })`; resolves after the save
    - `remove(bookKey, id)`: `patch` without that item; an unknown id resolves without saving.
      Changed by F-029, 2026-11-27: it resolves with the removed items (`Highlight[]`), and for a
      valid linked pair (same `groupId`, `isLinkedPair`) it removes both items in one save
    - `restore(bookKey, highlight)`: the full `isHighlight` check plus "id not present", limit and
      read-only; `patch` with the item appended (F-010 sorts for display). Changed by F-029,
      2026-11-27: it takes an array of 1 or 2 items (what `remove` returned), all or none
  - `flushAll() → Record<string, Promise<void>>` (one entry per loaded file, keyed `highlights\
    <key>.json`), spread into F-026's `quitAfterFlush` in `index.ts`
- **Notice wrapper** (highlight files only):

  | F-000 kind | Toast |
  |---|---|
  | `recovered` | `Couldn't read the highlights for "<file name>". They were kept aside and the book opens without them.` |
  | `unreadable`, `migration-failed` | `Couldn't read the highlights for "<file name>". They were left unchanged and can't be changed now.` |
  | `read-only` | `The highlights for "<file name>" were saved by a newer version of Book Reader. You can see them but not change them.` |
  | `save-failed` | `Couldn't save the highlights for "<file name>". Your last change wasn't saved.` |

- **Preload:** `loadHighlights(book)`, `addHighlight(bookKey, input)`,
  `removeHighlight(bookKey, id)`, `restoreHighlight(bookKey, highlight)` (changed by F-029,
  2026-11-27: `removeHighlight` resolves with the removed items, `restoreHighlight` takes 1 or 2
  items)
- **Renderer store** (`stores/highlights-store.ts`, Zustand vanilla): `{ book: { path, bookKey }
  | null, status: 'none' | 'loading' | 'ok' | 'changed', highlights, hiddenCount, readOnly,
  add(input), remove(id), restore(highlight) }` (changed by F-029, 2026-11-27: `remove` returns the
  removed items and `restore` takes 1 or 2 items). Set to `loading` when a book opens (any route);
  filled when `loadHighlights` resolves, unless another book has opened since (newest wins, F-001
  AC-6). `add`, `remove` and `restore` change the store only after main resolves; a rejection
  keeps the store as it was (AC-5's limit toast; a failed save gets F-000's notice through the
  wrapper; other refusals log only). When `add` resolves on a `changed` book, the store sets
  `status: 'ok'`, `hiddenCount: 0`, `highlights: [the new one]`
- **The "changed" toast** is shown by the renderer when a `highlights:load` result is `changed`
  (it has the file name and `hiddenCount`); one load, one toast. For 1: `so its 1 old highlight is
  hidden.`
- **Test hooks:** `__bookReaderTest.getHighlights() → { status, bookKey, highlights, hiddenCount,
  readOnly }` and `setHighlightsLoadDelay(ms)` (delays the next `loadHighlights` result, like
  F-001's `setReadDelay`; used by F-008 AC-7 and F-010 AC-4); main's test hook gains
  `highlightsDir()`
- **e2e helper** (`e2e/helpers/highlights-file.ts`): `writeHighlightsFile(userDataDir, bookPath,
  highlights, options?: { schemaVersion?, raw?: string })`: computes the book's real identity
  (fingerprint and page count with PDF.js and the app's options through
  `scripts/lib/pdfjs-node.mjs`; file size from disk), names the file with `bookKey`, and writes
  `{ schemaVersion: 1, book, highlights }` (or `raw` for a damaged file). Used by F-007, F-008,
  F-009 and F-010
- **Logging:** `[highlights] <key first 8>: <event> (page <n>)`, counts and reasons; never text,
  page text or a path (D10)

## UI
- No new screens. Toasts use F-001's stack (bottom-right, stay until dismissed); AC-4's toast
  appears once per load of a changed book
- Follows the `ui-design` skill

## Edge cases
- (changed by F-050, 2026-12-21) `highlights\` has one more reader: the Notebook
  (`src/main/notebook/`) lists the folder (exact `<32 hex>.json` names only) and reads each file
  with `storage.peek`, read-only: it never writes, migrates, makes a `.bak` or keeps a file aside,
  so a damaged file is handled only when its own book is opened, exactly as before. For the open
  book it takes the loaded entry (a read-only `snapshot` after the book's save queue), so a
  highlight added a moment ago is listed. Items are checked with this spec's `splitValid` and
  pair rule
- **Learner decisions 2026-11-21 (F-007 plan spec problems 1–4):**
  1. Test mode only: `__bookReaderTest.addHighlightViaStore(input)` adds a highlight through the
     renderer store (as F-008's UI will), so AC-4 and AC-5 can be tested before F-008
  2. A file with at least one stored highlight and a missing or invalid `book` counts as
     `changed` (never `ok`), so one book's highlights are never shown on another (D4)
  3. If `highlights:load` fails, the store logs one line (error name only) and its status is
     `none`
  4. On a `changed` book, `remove` treats every id as unknown and saves nothing, and `restore`
     is refused
- A book whose PDF.js fingerprint is `''`: page count and file size still decide; two different
  files with equal page count, equal size and empty fingerprints are taken as the same (accepted)
- Two spellings via a mapped drive and its UNC path: two keys (accepted, release doc)
- `realpath` fails (file gone between open and load, permission): the `win32.resolve` form is used
- The same book opened again during a save: F-000's per-file queue keeps the order; the second
  load returns the in-memory data
- Another book opened while `highlights:load` is pending: the result is dropped (newest wins)
- A stored `book.path` whose key differs from the file's name (a copied-in file, a hash clash):
  `changed` (`compareIdentity`)
- `keepAside` fails on a changed book (file locked past the retries): the add rejects, nothing
  changes, the book stays `changed`
- `highlights\` can't be created or written (disk full, permissions): AC-6's failed save
- The 5,000 limit counts valid items only; invalid kept items don't count
- A read-only highlights file on a book whose fingerprint changed: `changed` and read-only; adds
  are refused, nothing is renamed
- Restore after the book was closed or another book opened: F-008 closes the Undo toast on a book
  change, so it can't happen from the UI; main refuses an unknown `bookKey` anyway
- Both reading directions: nothing here depends on the direction (pages are stored, D16)

## Test plan
Books are copied into the test's temp folder first, so tests can rename, replace or delete them
(as in F-026). Highlights files for AC-2, AC-6 and AC-7 are written before launch with
`writeHighlightsFile`.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (add, remove, restore on a fake storage; `createdAt` and `id` assigned; no file before the first add) + e2e (add through the preload, read the file, relaunch, remove, restore) | DeepWork.pdf |
| AC-2 | e2e (1,000 highlights written first; time the add; kill main right after it resolves; relaunch) | DeepWork.pdf |
| AC-3 | unit (`normalizeBookPath`: case, `..`, slashes, 8.3 name and junction through an injected `realpath`, `realpath` failing) + e2e (case and `..` spellings through the test hook; rename) | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf copy |
| AC-4 | unit (`compareIdentity` table incl. a path whose key differs; `keepAside`: name format, `-2` clash, state reset, rename failure; store after the first add on `changed`) + e2e (replace, open, toast; put back; add after replace; files on disk; `getHighlights()`) | java precisely.pdf copy, one-page.pdf |
| AC-5 | unit (input and restore check table, limit, unknown key, path not chosen) + e2e (the 5,001st add from the page → toast; nothing on disk changed) | DeepWork.pdf |
| AC-6 | unit (`rejectOnSaveFailure`: memory restored, rejects, default behaviour unchanged; notice wrapper texts) + e2e (damaged and `schemaVersion` 999 files written before launch; failed save via a `.tmp` folder, then a good add and a relaunch) | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf |
| AC-7 | unit (`isHighlight`; invalid items kept on save) + e2e (one-invalid-item file written before launch; the `zebra-quartz-7` sequence; search `main.log` for it and the path) | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf |

## Open questions
(none)
