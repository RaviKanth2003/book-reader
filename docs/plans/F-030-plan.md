# Plan: F-030 Relocate book

Date: 2026-11-28 · Spec: `docs/features/F-030-relocate-book.md` (ready) · Branch:
`feature/F-030-relocate-book` · Release: v0.5 (build order 3)

## Spec problems

1. **AC-4's `<reason>` can't be F-000's save-failed text as written (learner decision D1).** That
   text is a whole sentence naming a key file: `Couldn't save 0f3a….json. Your last change may be
   lost.`, so the toast would read `Couldn't reconnect "book.pdf": Couldn't save 0f3a….json. Your
   last change may be lost.. Its highlights …`. It is also wrong here (nothing is lost), and the
   renderer only gets Electron's wrapped rejection text. **Proposal:** a fixed reason, `a saved
   file couldn't be written`: `Couldn't reconnect "book.pdf": a saved file couldn't be written. Its
   highlights and reading position are still saved under the old place.`
   **D1 decided (Fable for the learner, 2026-11-28):** the fixed reason is accepted; the ending is
   changed, because "under the old place" means nothing to a reader and the toast should say what
   to do next (AC-4: a second try works). Exact text for `relocateFailedMessage` and AC-4's tests:
   `Couldn't reconnect "book.pdf": a saved file couldn't be written. Its highlights and reading
   position are safe. Please try again.` The spec's AC-4 has this text.
2. **The renderer can't "close" a book: the built app has no close action** (`open-book-store` has
   only `setOpen`). The plan adds `close()` (Step 6). F-026's last-book saver drops a pending page
   save when the book becomes null (`cancel()`); for close it must send it instead, or the last
   page turn is lost. Plan's choice (no learner action needed unless they object).
3. **The open book may be the old (missing) file**, not only the chosen one: the reader can move a
   PDF while it is open, and F-012 already shows that case (`missingOpenBookMessage`). If it stays
   open, highlights added after the relocate are written under the old key again. Plan's choice:
   the renderer closes the open book when it is the chosen file **or** the old path (same rule as
   step 1, same reason).
4. **Password edge case:** the spec says "the renderer asks for the password as in F-001", but
   F-001 doesn't ask (entering a password is Out in F-001). Plan: a password-protected chosen file
   shows F-001's message (`"x.pdf" is password-protected. Password-protected PDFs aren't supported
   yet.`) and nothing changes.
5. **"Under the Missing badge":** the card is a `<button>` and can't hold one. The Relocate button
   is a sibling right below the card inside the Recent card wrapper (like "Remove from recent").
6. **No old file has a valid `book`** (spec silent): nothing to compare and nothing to move. Plan:
   only `session.json` follows the new path; answer `done` with page 1 and 0 highlights.

## 1. Summary

A Missing Recent card gets a "Relocate book…" button. It asks main for a file dialog; main
remembers the chosen file as the only allowed target. The renderer closes the open book if it is
the old or the chosen file, reads the chosen file's identity through `book:read` and `pdf/`, then
calls `book:relocate`. Main checks everything, copies `highlights\<old>.json` and
`books\<old>.json` to the new key (target files kept aside as `replaced`), points Recent and
`lastBook` at the new path, then keeps the old files aside as `relocated`. Failures undo or leave
both copies; never none. Toasts for success, refusals and failures.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `src/main/storage/storage.ts` | changed | `discard(name)`, `restoreAside(name, keptAs)` (the undo of step 4/5) |
| `src/main/storage/storage.test.ts` | changed | U4 |
| `src/main/highlights/highlights.ts` | changed | `forget(key)`; export `HIGHLIGHTS_FILE` (`{ currentVersion, fields }`) |
| `src/main/book-state/book-state.ts` | changed | `forget(key)`; export `BOOK_STATE_FILE` (`{ currentVersion, fields }`) |
| `src/main/highlights/index.ts`, `src/main/book-state/index.ts` | changed | The app factories return `{ highlights, storage }` / `{ states, storage }` so relocate writes through the same storage (same per-name queue and state) |
| `src/main/relocate/relocate-rules.ts` | new | Pure: `checkOldPathText`, `sameBook`, `equalApartFromPath`, `relocatedSession` |
| `src/main/relocate/relocate.ts` | new | `createRelocate` (dialog + the 7 steps + undo + log), `createRelocateFailureSwitch` |
| `src/main/relocate/relocate.test.ts` | new | U1, U2, U3, U5 |
| `src/main/ipc/relocate-ipc.ts` | new | The two handlers, main window's page only (`fromPage`) |
| `src/main/index.ts` | changed | Wiring; test hook `setRelocateFailure` |
| `src/shared/ipc.ts` | changed | Channels, `RelocateResult`, two `BookReaderApi` functions |
| `src/shared/e2e.ts` | changed | `RelocateFailStep`, `MainTestHook.setRelocateFailure` |
| `src/preload/index.ts` | changed | `relocateDialog`, `relocateBook` |
| `src/renderer/src/stores/open-book-store.ts` | changed | `close()` |
| `src/renderer/src/features/reopen/last-book-saver.ts` | changed | Book becomes null → send the pending save (was: drop it) |
| `src/renderer/src/lib/relocate-messages.ts` | new | The five toast texts |
| `src/renderer/src/features/library/relocate-book.ts` | new | The renderer flow |
| `src/renderer/src/features/library/recent-card.tsx` | changed | The button, spinner, disabled while working |
| `e2e/relocate.spec.ts`, `e2e/helpers/relocate.ts` | new | E1–E8; set-up helper (copy, write saved files, move, launch) |

## 3. Interfaces

```ts
// src/shared/ipc.ts
IpcChannel.bookRelocateDialog = 'book:relocate-dialog'
IpcChannel.bookRelocate = 'book:relocate'
export type RelocateResult =
  | { status: 'done'; page: number; highlightCount: number }
  | { status: 'different-book' | 'has-highlights' | 'read-only' }
// BookReaderApi
relocateDialog(oldPath: string): Promise<string | null>
relocateBook(oldPath: string, identity: BookIdentity): Promise<RelocateResult>

// src/shared/e2e.ts
export type RelocateFailStep = 'new-books' | 'session'
setRelocateFailure(step: RelocateFailStep | null): void   // MainTestHook, test mode only

// src/main/storage/storage.ts (Storage)
/** Deletes `<name>.json` in the name's queue and forgets its state; resolves when there is no file. */
discard(name: string): Promise<void>
/** Renames `keptAs` (a name keepAside returned for `name`) back to `<name>.json` in the name's
 *  queue and forgets its state. Rejects, changing nothing, when `<name>.json` exists or `keptAs`
 *  isn't `<name>.<label>-<YYYYMMDD-HHmmss>[-n].json`. */
restoreAside(name: string, keptAs: string): Promise<void>

// Highlights and BookStates (main)
/** Waits for the key's queue, flushes its file and drops the loaded entry (next call loads again). */
forget(key: string): Promise<void>

// src/main/relocate/relocate-rules.ts (pure)
export function checkOldPathText(value: unknown): RuleCheck<string> // string, 1–32,767, no NUL, absolute, .pdf
export function sameBook(stored: BookIdentity, chosen: BookIdentity): boolean // fingerprint, pageCount, fileSize
export function equalApartFromPath<D extends { book: BookIdentity | null }>(target: D, old: D): boolean
export function relocatedSession(
  session: Pick<Session, 'recentBooks' | 'lastBook'>, oldPath: string, newPath: string,
  keyOf: (path: string) => string
): Pick<Session, 'recentBooks' | 'lastBook'>

// src/main/relocate/relocate.ts
type RelocateStorage = Pick<Storage, 'load' | 'save' | 'keepAside' | 'discard' | 'restoreAside'>
export interface RelocateDeps {
  highlightsStorage: RelocateStorage
  booksStorage: RelocateStorage
  highlights: Pick<Highlights, 'forget'>
  bookStates: Pick<BookStates, 'forget'>
  session: Pick<SavedFile<Session>, 'get' | 'patch'>
  access: Pick<BookAccess, 'allow'>
  showOpenDialog(options: { title: string; properties: ['openFile']; filters: FileFilter[] }):
    Promise<{ canceled: boolean; filePaths: string[] }>
  exists(path: string): Promise<boolean>
  fileSize(path: string): Promise<number | null>
  log: Pick<Log, 'info' | 'warn'>
  failure?: { take(step: RelocateFailStep): boolean }
  keyOf?: (path: string) => string
}
export interface Relocate {
  dialog(oldPath: unknown): Promise<string | null>
  relocate(oldPath: unknown, identity: unknown): Promise<RelocateResult>
}
export function createRelocate(deps: RelocateDeps): Relocate
export function createRelocateFailureSwitch(): { set(step: RelocateFailStep | null): void; take(step: RelocateFailStep): boolean }

// src/renderer/src/lib/relocate-messages.ts
relocatedMessage(newName) · differentBookMessage(newName, oldName) · hasHighlightsMessage(newName)
newerDataMessage(oldName) · relocateFailedMessage(oldName)   // exact texts from the ACs (+ D1)

// src/renderer/src/stores/open-book-store.ts
close(): void // book, document, bookKey, metaTitle → null; the caller destroys the document
```

**Main checks (both calls, in this order):** `checkOldPathText`; then match the page's string
against `recentBooks` **without the disk** (same string, or the same once resolved, NFC, lower
case: `spellingOf`, as `recent:remove` does), so a page string never reaches the file system (a UNC
path would contact a remote host); then `exists(listed path)` must be false. `relocate` also:
`checkBookIdentity(identity)`; `keyOf(identity.path) === keyOf(remembered target for oldKey)`;
`fileSize(identity.path) === identity.fileSize`. A refusal rejects and logs one line
`[relocate] refused <channel>: "<field>" (<reason>)` (fields `oldPath`, `identity`,
`identity.<key>`; reasons `not-a-string`, `too-long`, `invalid-value`, `not-recent`,
`not-missing`, `not-chosen`, `size-differs`).

**The move** (one relocate at a time: one promise chain): 1. `forget` both keys in both modules.
2. Load the old files through `createSavedFile` (`HIGHLIGHTS_FILE`, `BOOK_STATE_FILE`); `readOnly`
→ `read-only`. A file is "moved" when its `book` is not null. 3. `sameBook` for each moved file,
else `different-book`. 4. Load the new key's files: moved file `equalApartFromPath` → keep, don't
write; else highlights with ≥ 1 item → `has-highlights`; else `keepAside(newKey, 'replaced')`
(ENOENT: no file, skip). 5. New `createSavedFile` per file (after step 4, so it loads empty), then
`patch({ ...old data, book: { ...old.book, path: identity.path } }, { rejectOnSaveFailure: true })`,
highlights first; `failure.take('new-books')` throws a `StorageSaveError` before the books write.
On a failure in 4/5: `discard` what step 5 wrote, `restoreAside` each `replaced`, reject.
6. `relocatedSession`; session read-only → plain `patch` (memory) and skip 7; else
`failure.take('session')` throws, or `patch(…, { rejectOnSaveFailure: true })`; failure → reject
(copies stay). 7. `keepAside(oldKey, 'relocated')` in both storages; ENOENT skipped, other errors
logged. Log `[relocate] <old8> -> <new8>: <result> (<n> highlights)`; forget the remembered target;
`done` with the old books file's page (else 1) and the old highlights count.

## 4. Steps

1. **Storage undo functions.** Add `discard` and `restoreAside` (name validation as `keepAside`).
   Serves AC-4. Check: U4 green, `typecheck`.
2. **`forget` and shared storages.** `forget(key)` in highlights and book-state (enqueue on the
   key's chain, `file.flush()`, delete the entry); export the two file specs; factories return
   the storage too; update `index.ts` call sites. Serves AC-1, AC-3. Check: all unit tests green.
3. **Pure rules** in `relocate-rules.ts`. Serves AC-1, AC-3, AC-5. Check: `typecheck`.
4. **`createRelocate`** with the checks, the 7 steps, the undo, the failure switch and the log.
   Serves AC-1, AC-3, AC-4, AC-5. Check: U1, U2, U3, U5 green.
5. **IPC and wiring.** Channels and types, `relocate-ipc.ts`, preload, `index.ts`
   (`showOpenDialog` looked up on `dialog` at call time so `stubOpenDialog` works; `fileSize`/
   `exists` from `fs.stat`; the hook `setRelocateFailure` → the switch). Serves AC-5. Check:
   `typecheck`, `lint`.
6. **Renderer.** `open-book-store.close()`; the saver sends the pending page when the book becomes
   null. `relocateBook(recent)`: `relocateDialog` → null: stop, no toast; close the open book if it
   is the old or the chosen file (`isSameBookPath`; destroy its document); `readBook` → failure:
   F-001's `openErrorMessage`; `loadDocument` → failure: F-001's message (password included);
   read fingerprint and page count, destroy the document; `relocateBook` → toast (`done`: `info`;
   refusals: `storage`, the warning icon; rejection: `error`, the danger icon) and on `done`
   `refreshLibrary()`. Recent card: secondary Button `size="sm"`, lucide `FolderSearch`,
   `--text-xs`, only when `!recent.exists`, after the card in DOM order, spinner
   (`motion-safe:animate-spin`) and `disabled` while working. Serves AC-1–AC-3. Check: E1–E3 green.
7. **e2e** E1–E8 pass; then the Section 5 spec list.

## 5. Tests

Unit (`npm test`), temp folders through `test-utils/storage-harness.ts` (`makeTempFolder`, real
`createStorage` for `highlights\` and `books\`, a fake session `{ get, patch }`):

| Id | Test name | File | Asserts |
|---|---|---|---|
| U1 | `F030_AC1_movesBothFilesAndFollowsSession` | `src/main/relocate/relocate.test.ts` | New key files = old content with new `book.path`; old files renamed `.relocated-<stamp>.json`, bytes equal; session patch: entry has new path and old `openedAt`, other entry of new key gone, `lastBook.path` new; result `done`, page 3, count 2; one log line with no path |
| U2 | `F030_AC4_failedWriteIsUndone` | same | `it.each`: highlights write fails; books write fails (`new-books`) with an earlier new-key books file. After each: no file this attempt wrote under the new key, the `replaced` file back under its own name with equal bytes, old files untouched, call rejects |
| U3 | `F030_AC4_stopAfterEachStepThenRetryEndsDone` | same | `it.each` over stops after step 4, 5 (highlights only) and 6 (session patch fails), plus step 7's `keepAside` failing and an absent old file: never zero copies; a second relocate ends `done` with the AC-1 end state; step 7 failure still answers `done` and logs |
| U4 | `F030_AC4_restoreAsideNeverReplacesAFile` | `src/main/storage/storage.test.ts` | `restoreAside` with `<name>.json` present rejects and both files keep their bytes; a non-kept-aside name rejects |
| U5 | `F030_AC5_refusesBadArguments` | `relocate.test.ts` | Table: oldPath not a string, over 32,767, not in Recent, in Recent but exists; identity wrong type, path not the dialog's choice, `fileSize` ≠ stat. Each rejects, writes nothing, logs one line with channel, field and reason and no path |

e2e (`e2e/relocate.spec.ts`; set-up: copy `highlight-text.pdf` to `<tmp>\a\book.pdf`, write its
highlights file (2 highlights, one with a note), books file (page 3) and `session.json`
`recentBooks` before launch, move it to `<tmp>\b\renamed book.pdf`; dialog via `stubOpenDialog`):

| Id | Test name | Asserts |
|---|---|---|
| E1 | `F030_AC1_reconnectsMovedBook` | Reach the button with `Tab` from the Missing card, `Enter`; dialog title `Find "book.pdf"`, PDF filter; success toast text; card not Missing, "Page 3 of 4"; opening shows page 3, both highlights and the note; files on disk as AC-1 (names by regex, bytes equal); `recentBooks` new path only; `expectBlocked(app, 0)` |
| E2 | `F030_AC2_refusesOtherBookAndCancel` | Choose `one-page.pdf`: exact toast; `snapshotTree` of `highlights\`, `books\` and `session.json` equal; still Missing. Then dialog answers null: no toast, trees equal |
| E3 | `F030_AC3_replacesEarlierTargetFile` | Open the moved file from its own card (books file at page 1, two cards), back to the library, relocate: book closes, old data moved, earlier file kept as `<new key>.replaced-<stamp>.json` with its bytes; one card, new path, "Page 3 of 4" |
| E4 | `F030_AC3_refusesTargetWithHighlights` | New key has a highlights file with 1 highlight: exact toast; trees equal |
| E5 | `F030_AC4_failedBooksWriteLeavesOldPlace` | `setRelocateFailure('new-books')`: failure toast (D1 text); old files equal and in place; no new-key file left (an earlier one back, equal); still Missing; second try ends as AC-1 |
| E6 | `F030_AC4_failedSessionPatchThenRetry` | `setRelocateFailure('session')`: same toast, old files in place, still Missing; second try ends as AC-1, card follows the new path |
| E7 | `F030_AC4_newerSavedDataIsReadOnly` | Old highlights file written with `schemaVersion` 999: exact toast; trees equal |
| E8 | `F030_AC5_refusedCallLogsNoPath` | `callBridge` (`two-pages.pdf` in Recent, file present) `relocateBook` rejects; nothing written; the log has one `[relocate] refused` line without the path or file name |

Specs the feature owns: `e2e/relocate.spec.ts`. Run with it (release doc: F-012, F-026, F-011, and
F-007 for the storage/highlights change): `e2e/recent.spec.ts e2e/book-state.spec.ts
e2e/reopen.spec.ts e2e/library.spec.ts e2e/library-open.spec.ts e2e/library-security.spec.ts
e2e/library-covers.spec.ts e2e/highlights-data.spec.ts`.

## 6. Dependencies

None. `lucide-react` already has `FolderSearch`.

## 7. Risks and unknowns

- **IPC order on close.** The pending `lastBook` patch must reach main before `book:relocate`, so
  F-012's `afterPatch → setPage` is queued on the key's chain before `forget` waits on it. Both go
  over one IPC pipe and `afterPatch` runs synchronously in the handler; the builder confirms in
  Step 6 (E3 opens and closes a book first).
- **Close while a note is being edited:** the builder checks that the note editor's draft is saved
  when the book view unmounts (as on Library over the book); if not, flush it in `close()`'s caller.
- **Real save failures** also show F-000's own `save-failed` toast (books wording says "Book Reader
  will keep trying"); a second toast, rare, accepted. The hook path doesn't show it.
- **Unknown fields** of the old files aren't copied (`createSavedFile` writes known fields only);
  the old file is kept aside whole, so nothing is lost (D4).
- **An unreadable (not newer) old file** loads read-only and answers `read-only` with the "newer
  version" text; rare, accepted.
- **Two storages per folder must not exist:** relocate must use the module's own storage
  instance (Step 2), or the per-name queues and loaded state diverge.

## 8. Shared surfaces

| Surface | Change | Existing tests that rely on it |
|---|---|---|
| `Storage` (F-000) | Two new functions; nothing else changes | `storage.test.ts`, `storage-safety.test.ts` (unchanged) |
| `Highlights`, `BookStates`, their app factories | New `forget`; factories return `{ module, storage }` (only `index.ts` calls them) | `highlights.test.ts`, `book-state.test.ts` use `createHighlights`/`createBookStates` directly: unchanged |
| `open-book-store` | New `close()` (first time the book can become null after an open) | `open-book-store` users; `startLibrary` shows the library on null (wanted) |
| F-026 last-book saver | Book → null sends the pending page instead of dropping it | `last-book-saver.test.ts` (no test sets the book to null today); `e2e/reopen.spec.ts` |
| Main test hook | `setRelocateFailure` added | none |
| `BookReaderApi` / preload | Two functions added | `e2e/helpers/library.ts` `callBridge` gets `relocateBook` in `CallName` |
| Recent card | A button after the card on Missing cards only | `e2e/recent.spec.ts` `F012_AC3_…` Tab loop to "Remove from recent" (up to 8 presses: still reached); `B11_clickingTheMissingOpenBookStaysInTheLibraryWithAMessage`; `e2e/reopen.spec.ts` Missing card click; `e2e/library.spec.ts` `ADV04_removeFolderRightAfterClickingAMissingBook` |
| `session.json` | Main patches `recentBooks`/`lastBook` (existing fields, no new field) | none change |
