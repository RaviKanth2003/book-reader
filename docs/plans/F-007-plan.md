# Plan: F-007 Highlight data

Date: 2026-11-21 · Spec: `docs/features/F-007-highlight-data.md` (ready) · Contract:
`docs/releases/v0.2.md` "Saved-data contract (highlights)"

## Spec problems

> **Decided by the learner 2026-11-21:** all four proposals accepted; recorded in the spec's Edge cases.

None of these block steps 1–6. Each has the plan's proposed handling; the main session should get
the learner's yes or no before the tester writes the tests marked with it.

1. **No test hook drives the store's `add` (blocks AC-4 and AC-5 e2e as written).** The spec's
   hooks are `getHighlights()` and `setHighlightsLoadDelay(ms)`. AC-4 expects `getHighlights()` to
   say `ok` / `hiddenCount: 0` after an add on a changed book, and AC-5 expects the limit toast
   "from the UI". The store changes only when *its own* `add` resolves, so an add sent straight
   through the preload never changes `getHighlights()` and never shows the toast. There's no UI to
   click until F-008. **Proposal:** add `__bookReaderTest.addHighlightViaStore(input)`, which
   calls `highlightsStore.add(input)`. Test-mode only, same as the other hooks.
2. **A file that has highlights but a missing or invalid `book` loads as `ok`.** F-023's
   `mergeStored` swaps an invalid `book` for its default `null`, and `compareIdentity` says `ok`
   when there is no stored `book`. A hand-edited or damaged `book` would then show another book's
   highlights, and the next add would overwrite `book`. Data that is already there gets misplaced
   (D4, criterion 13). The app itself never writes such a file, because every add writes `book`.
   **Proposal:** in `loadHighlights`, `book === null` with at least one stored item (valid or not)
   counts as `changed`.
3. **The store has no state for a `highlights:load` that rejects.** This can only happen on an IPC
   failure or a path main refuses, neither of which the UI can cause. **Proposal:** one warn line
   (the error's name), then `status: 'none'`, `book: null`. Adds can't happen without a `bookKey`.
4. **`remove` / `restore` on a `changed` book aren't defined.** Main's file still holds the hidden
   old highlights, so `remove` with an old id would delete a hidden one (principle 3).
   **Proposal:** on a `changed` book, `remove` treats every id as unknown (it resolves and saves
   nothing), and `restore` is refused (`changed-book`, one log line).

Backlog items tagged `→ F-007`: none.

## 1. Summary

Main gets `src/main/highlights/`. It holds book identity (normalized path → 32-hex `bookKey`), the
item and identity rules, and one `createSavedFile` per loaded book on a second F-000 storage at
`<storage dir>\highlights`. Its notices are rewritten to name the book. The four
`highlights:load/add/remove/restore` channels run through a per-book queue with
`patch(..., { rejectOnSaveFailure: true })`, and every loaded file is flushed on quit. Two small
changes go into built modules: F-000 gets `storage.keepAside` and F-023 gets the `patch` option.
On the renderer side, a vanilla Zustand `highlights-store` loads on every new document (all open
routes) and shows the "changed" and limit toasts. The shared e2e helper `writeHighlightsFile` is
added for F-007 through F-010.

## 2. Files

| File | New / change | Purpose |
|---|---|---|
| `src/main/storage/stored-file.ts` | change | `keptAsideFileName(name, label, date, n)`; `corruptFileName` calls it with `'corrupt'` (names unchanged) |
| `src/main/storage/storage.ts` | change | `keepAside(name, label)` in the name's queue; `Storage` interface gains it |
| `src/main/storage/storage.test.ts` | change | keepAside tests |
| `src/main/saved/saved-file.ts` | change | `patch(changes, options?)` with `rejectOnSaveFailure` |
| `src/main/saved/saved-file.test.ts` | change | option tests (existing F-023 tests stay untouched and must pass) |
| `src/main/saved/last-book.ts` | change | export `isAbsoluteBookPath` (reused for `book.path`) |
| `src/main/highlights/book-key.ts` | new | `normalizeBookPath`, `bookKey`. Only `node:` imports, no Electron, because the e2e helper imports it |
| `src/main/highlights/highlight-rules.ts` | new | Limits, `checkBookIdentity`, `checkNewHighlight`, `checkHighlight`, `isHighlight`, `splitValid`, `compareIdentity` (pure) |
| `src/main/highlights/highlight-notices.ts` | new | `wrapHighlightNotices`: F-000 notice → book-named text |
| `src/main/highlights/highlights.ts` | new | `createHighlights`: load / add / remove / restore / flushAll, per-book queue, logging |
| `src/main/highlights/index.ts` | new | `createAppHighlights`: names map + wrapper + `createStorage` + `createHighlights` |
| `src/main/highlights/*.test.ts` | new | unit tests (one per module above, except `index.ts`) |
| `src/main/ipc/highlights-ipc.ts` | new | `registerHighlightsIpc(win, highlights)`: app page only, removed on close (like saved-ipc) |
| `src/main/index.ts` | change | create highlights after the saved files load, register IPC, spread `flushAll()` into `quitAfterFlush`, main hook `highlightsDir()` |
| `src/shared/ipc.ts` | change | channels, `BookIdentity`, `HighlightRect`, `NewHighlight`, `Highlight`, `HighlightsLoadResult`, 4 API functions |
| `src/shared/e2e.ts` | change | `MainTestHook.highlightsDir`, `BookReaderTestHook.getHighlights / setHighlightsLoadDelay / addHighlightViaStore` |
| `src/preload/index.ts` | change | `loadHighlights`, `addHighlight`, `removeHighlight`, `restoreHighlight` (invoke) |
| `src/renderer/src/lib/highlight-messages.ts` (+ test) | new | changed-toast and limit-toast texts |
| `src/renderer/src/stores/highlights-store.ts` (+ test) | new | the store |
| `src/renderer/src/features/highlights/load-on-open.ts` (+ test) | new | `watchOpenBook`: a new `document` in the open-book store → `store.load(book)` |
| `src/renderer/src/features/highlights/index.ts` | new | app instance of the store wired to `window.bookReader`, the notices store, `warn`, the one-shot load delay |
| `src/renderer/src/main.tsx` | change | start `watchOpenBook` before `startLastBook()`; pass the store to the test hook |
| `src/renderer/src/features/open-book/test-hook.ts` | change | the three highlight hooks |
| `e2e/helpers/highlights-file.ts` | new | `bookIdentity`, `writeHighlightsFile`, `highlightsFolder`, `readHighlightsFile` |
| `e2e/highlights-data.spec.ts` | new | AC-1 to AC-4 |
| `e2e/highlights-errors.spec.ts` | new | AC-5 to AC-7 |

## 3. Interfaces

```ts
// src/shared/ipc.ts
IpcChannel.highlightsLoad = 'highlights:load'      // also Add 'highlights:add', Remove, Restore
export interface BookIdentity { path: string; fingerprint: string; pageCount: number; fileSize: number }
export type HighlightRect = [x1: number, y1: number, x2: number, y2: number]
export type NewHighlight =
  | { kind: 'text'; page: number; rects: HighlightRect[]; text: string }
  | { kind: 'area'; page: number; rects: HighlightRect[] }
export type Highlight = NewHighlight & { id: string; createdAt: string }
export interface HighlightsLoadResult {
  bookKey: string; status: 'ok' | 'changed'; highlights: Highlight[]; hiddenCount: number; readOnly: boolean
}
// BookReaderApi gains:
loadHighlights(book: BookIdentity): Promise<HighlightsLoadResult>
addHighlight(bookKey: string, input: NewHighlight): Promise<Highlight>
removeHighlight(bookKey: string, id: string): Promise<void>
restoreHighlight(bookKey: string, highlight: Highlight): Promise<Highlight>

// src/shared/e2e.ts
MainTestHook.highlightsDir(): string                         // <storage dir>\highlights
BookReaderTestHook.getHighlights(): { status: HighlightsStatus; bookKey: string | null;
  highlights: Highlight[]; hiddenCount: number; readOnly: boolean }
BookReaderTestHook.setHighlightsLoadDelay(ms: number): void  // the NEXT load result only
BookReaderTestHook.addHighlightViaStore(input: NewHighlight): Promise<Highlight> // spec problem 1
```

```ts
// src/main/storage/stored-file.ts / storage.ts
export function keptAsideFileName(name: string, label: string, date: Date, n: number): string
//   ('k', 'changed', d, 1) → 'k.changed-20261120-143005.json'; n = 2 → '…-143005-2.json'
Storage.keepAside(name: string, label: string): Promise<string>
//   validateName; label must match /^[a-z]+$/ (else TypeError); queued with load/save of `name`;
//   no <name>.json → rejects (ENOENT); one `now()`, firstFreeName, renameWithRetry; on success
//   states.delete(name) and resolves with the new file name; on failure state and file unchanged.

// src/main/saved/saved-file.ts
export interface PatchOptions { rejectOnSaveFailure?: boolean }
patch(changes: Partial<D>, options?: PatchOptions): Promise<SavedResult<D>>
//   With the option: (after checkPatch, after the "empty" early return) readOnly →
//   throw new StorageReadOnlyError(`${name}.json`) before memory changes; else keep `before`,
//   change memory, await storage.save directly (not the swallowing save()); added to `saves` so
//   flush() still waits; on throw: memory.data = before, one `[saved] couldn't save` warn line,
//   rethrow the save error.

// src/main/highlights/book-key.ts
export type Realpath = (path: string) => string
export function normalizeBookPath(path: string, realpath: Realpath = realpathSync.native): string
//   try realpath(win32.resolve(path)), catch → win32.resolve(path); then .normalize('NFC').toLowerCase()
export function bookKey(path: string, realpath?: Realpath): string  // sha256(normalized) hex, first 32

// src/main/highlights/highlight-rules.ts
export const MAX_HIGHLIGHTS_PER_BOOK = 5000, MAX_TEXT_RECTS = 100, MAX_TEXT_LENGTH = 2000,
  MAX_COORDINATE = 100_000
export type RuleCheck<T> = { ok: true; value: T } | { ok: false; field: string | null; reason: string }
export function checkBookIdentity(value: unknown): RuleCheck<BookIdentity>   // exactly 4 keys, lastBook rules minus page
export function checkNewHighlight(value: unknown, pageCount: number): RuleCheck<NewHighlight>
//   plain object; exactly the kind's keys (area has no `text`); page integer 1…pageCount; rects
//   1–100 (text) / exactly 1 (area); each rect 4 finite numbers, |v| ≤ 100,000, x1<x2, y1<y2;
//   text 1–2,000 (String length)
export function checkHighlight(value: unknown, pageCount: number): RuleCheck<Highlight>
//   the new-highlight rules + id (lowercase UUID v4) + createdAt (ISO UTC, round-trips through
//   toISOString); unknown extra keys allowed and kept (stored-item rule)
export const isHighlight = (value: unknown, pageCount: number): value is Highlight
export function splitValid(items: unknown[], pageCount: number): { valid: Highlight[]; invalidCount: number }
export function compareIdentity(stored: BookIdentity | null, opened: BookIdentity, key: string,
  keyOf: (path: string) => string = bookKey): 'ok' | 'changed'

// src/main/highlights/highlight-notices.ts
export function wrapHighlightNotices(sink: (n: StorageNotice) => void,
  fileNameOf: (key: string) => string | undefined): (n: StorageNotice) => void
//   key = notice.file without '.json'; message replaced by the spec's table text; `kind` and
//   `file` kept; an unknown key uses the book name 'this book'.

// src/main/highlights/highlights.ts
export interface HighlightsFile { book: BookIdentity | null; highlights: unknown[] }
export interface HighlightsDeps {
  storage: Pick<Storage, 'load' | 'save' | 'keepAside'>
  access: Pick<BookAccess, 'isAllowed'>
  log: Pick<Log, 'info' | 'warn'>
  bookNames: Map<string, string>          // key → file name, set before each load (for the wrapper)
  now?: () => Date; randomUUID?: () => string; realpath?: Realpath
}
export interface Highlights {
  load(book: unknown): Promise<HighlightsLoadResult>
  add(bookKey: unknown, input: unknown): Promise<Highlight>
  remove(bookKey: unknown, id: unknown): Promise<void>
  restore(bookKey: unknown, highlight: unknown): Promise<Highlight>
  flushAll(): Record<string, Promise<void>>   // 'highlights\\<key>.json' → queue tail, then file.flush()
}
export function createHighlights(deps: HighlightsDeps): Highlights
// src/main/highlights/index.ts
export function createAppHighlights(deps: { dir: string; notify: (n: StorageNotice) => void;
  access: BookAccess; log: Log }): Highlights
```

Main behaviour (`highlights.ts`). Per key, the module keeps `{ file: SavedFile<HighlightsFile>,
opened: BookIdentity, status }`. Each call runs in that key's queue (load too, so a load never
sees an add's memory before its save has settled):
- `load`: `checkBookIdentity`, then `access.isAllowed(path)` (refusal `"book.path" (not-chosen)`).
  The key is computed and `bookNames.set(key, basename)` runs. The file is created on the key's
  first load (fields: `book` → `{ default: null, isValid: null or checkBookIdentity ok }`,
  `highlights` → `{ default: [], isValid: Array.isArray }`, `rendererFields: []`, v1, no
  migrations) and loaded once; later loads reuse memory. Then the status: `compareIdentity`, plus
  spec problem 2. `ok` → `splitValid(…, opened.pageCount)`; one info line if `invalidCount > 0`.
  `changed` → `highlights: []`, `hiddenCount` = valid items against the stored `pageCount`.
- `add`: `bookKey` must match `/^[0-9a-f]{32}$/` and be loaded (`unknown-book`). Then, in order:
  `checkNewHighlight(input, opened.pageCount)`, `readOnly` → `read-only`, the limit (valid items
  ≥ 5,000 → `limit`; 0 on a changed book), and on a `changed` book `keepAside(key, 'changed')`,
  a fresh file and `load()`, status `ok`. Then `{ ...input, id: randomUUID(), createdAt:
  now().toISOString() }` and `patch({ book: opened, highlights: [...all, item] }, {
  rejectOnSaveFailure: true })`.
- `remove`: `id` must be a string. On a valid item with that id, `patch` runs without that item.
  Otherwise (or on a changed book, spec problem 4) it resolves with no save.
- `restore`: `checkHighlight(h, pageCount)`, no item in the file with that `id`
  (`duplicate-id`), read-only, limit, not `changed` (spec problem 4). Then `patch` with the item
  appended.
- A refusal throws `Error('highlights:<op> was refused: "<field>" (<reason>).')` after one warn
  line `[highlights] <key8 | 'unknown book'>: refused <op>: "<field>" (<reason>)`. Success lines
  are `[highlights] <key8>: added (page n)` / `removed (page n)` / `restored (page n)` /
  `changed book, old file kept aside`. Neither kind of line ever holds text, a path or an
  unchecked `bookKey` value.

Renderer store (`stores/highlights-store.ts`):
```ts
export type HighlightsStatus = 'none' | 'loading' | 'ok' | 'changed'
export interface OpenedBookRef { path: string; fileName: string; fingerprint: string; pageCount: number; fileSize: number }
export interface HighlightsState {
  book: { path: string; bookKey: string } | null; status: HighlightsStatus
  highlights: Highlight[]; hiddenCount: number; readOnly: boolean
  load(book: OpenedBookRef): Promise<void>
  add(input: NewHighlight): Promise<Highlight>; remove(id: string): Promise<void>; restore(h: Highlight): Promise<Highlight>
}
export function createHighlightsStore(deps: {
  api: Pick<BookReaderApi, 'loadHighlights' | 'addHighlight' | 'removeHighlight' | 'restoreHighlight'>
  notices: NoticesStore; warn(message: string): void; beforeLoadResult?: () => Promise<void>
}): StoreApi<HighlightsState>
```
- `load` takes a new token and sets `loading` (`book: null`, empty). When the result arrives it
  awaits `beforeLoadResult` (the test delay) and drops the result if the token is stale. Otherwise
  it fills the store, and on `changed` pushes one `'storage'` toast.
- Actions reject (rethrow) after handling, so F-008 can react, and change the store only after
  main resolves. The result is also dropped if `book.bookKey` changed while waiting.
- `add` / `restore` with ≥ 5,000 highlights in the store push the limit toast and reject without
  calling main. The store holds only valid items, which matches main's count. Other rejections
  write one warn line with the error's name only.
- `add` on `changed` → `{ status: 'ok', hiddenCount: 0, highlights: [new] }`.

## 4. Steps

1. **F-000 `keepAside`** (AC-4). `keptAsideFileName` and `storage.keepAside` as above. Check: the
   keepAside unit tests and all existing `storage*.test.ts` pass.
2. **F-023 `rejectOnSaveFailure`** (AC-6). Check: the new tests, and the existing F023 tests pass
   unchanged.
3. **Shared types and preload** (all). Add the `ipc.ts` additions and the 4 preload invokes. Main
   has no handlers yet, which still compiles. Check: `typecheck`.
4. **Pure main modules** (AC-3, 4, 5, 7). `book-key.ts`, `highlight-rules.ts`,
   `highlight-notices.ts`; export `isAbsoluteBookPath`. Check: their unit tests.
5. **Highlights module** (AC-1, 4, 5, 6, 7). `highlights.ts` and `index.ts`. Check: the
   `highlights.test.ts` tests, which use real F-000 storage on a temp folder
   (`test-utils/storage-harness`, fs overrides for failures, fixed `now` and `randomUUID`).
6. **Main wiring** (AC-1, 2). In `index.ts`, create `createAppHighlights({ dir:
   join(appStorageDir(), 'highlights'), notify: storageNoticeSink, access: bookAccess, log })`
   in a module-level variable, call `registerHighlightsIpc`, spread `...highlights.flushAll()`
   into `flushes`, and add `highlightsDir` to the main hook. Check: `typecheck`, `npm run build`.
7. **Renderer** (AC-1, 4, 5). Add the messages lib, the store, `watchOpenBook`, the
   `features/highlights` wiring, the `main.tsx` call before `startLastBook()`, the test-hook
   additions and their `e2e.ts` types. Check: the unit tests, `typecheck`, `lint`.
8. **e2e helper and specs** (all). First prove the helper works (risk R1): one AC-1 run whose
   helper identity equals what the app saved. Then write the rest of the specs.
9. **Finish.** Run `typecheck`, `lint`, `test`, `npm run check-ac -- F-007`, and the e2e specs
   listed below.

## 5. Tests

Unit fixtures: temp folders and in-memory identities. Main-side tests never need a real PDF.
e2e: books are copied to a temp folder first (`copyToTemp`). Pre-launch files come from
`writeHighlightsFile`. Every e2e test ends with `expectBlocked(app, 0)`.

| Test | File | Type | Asserts |
|---|---|---|---|
| `F007_AC4_keepAsideRenamesWithLabelAndTimestamp` | storage.test.ts | unit | `k.changed-20261120-143005.json` (FIXED_NOW), same bytes, resolves with that name, no `k.json` |
| `F007_AC4_keepAsideClashAddsSuffix` | storage.test.ts | unit | an existing name → `…-2.json` |
| `F007_AC4_keepAsideResetsState` | storage.test.ts | unit | after it, `save` → `StorageNotLoadedError`; `load` → defaults, not read-only |
| `F007_AC4_keepAsideRenameFailureLeavesFile` | storage.test.ts | unit | non-retryable rename error → rejects; file and state unchanged (`save` still works) |
| `F007_AC4_keepAsideRejectsWithoutFileOrBadLabel` | storage.test.ts | unit | no file → rejects; label `'Changed'` / `'a-b'` → TypeError; nothing renamed |
| `F007_AC6_rejectOnSaveFailureRestoresMemoryAndRejects` | saved-file.test.ts | unit | save fails → rejects with the save error, `get()` equals the data before the patch, one warn line; the next patch saves without the failed change |
| `F007_AC6_rejectOnSaveFailureReadOnlyRejectsWithoutChange` | saved-file.test.ts | unit | read-only → `StorageReadOnlyError`, memory unchanged, no save. Default behaviour: the existing `F023_AC3_failedSaveKeepsMemoryAndNextPatchSavesAll` and `F023_AC3_readOnlyPatchChangesMemoryOnly` must pass unchanged |
| `F007_AC3_sameKeyForCaseSlashesAndDotDot` | book-key.test.ts | unit | `D:\Books\x.pdf`, `d:/books/X.PDF`, `D:\Books\sub\..\x.pdf` → one key (realpath throws → resolve form) |
| `F007_AC3_realpathExpands83AndJunction` | book-key.test.ts | unit | injected realpath maps `D:\BOOKS~1\x.pdf` and a junction path to the long path → same key |
| `F007_AC3_realpathFailureFallsBackToResolve` | book-key.test.ts | unit | realpath throws → `win32.resolve(...).normalize('NFC').toLowerCase()` |
| `F007_AC3_keyIs32HexOfNfcLowercase` | book-key.test.ts | unit | `/^[0-9a-f]{32}$/`; decomposed `é` and composed `é` → same key |
| `F007_AC3_differentFolderDifferentKey` | book-key.test.ts | unit | `D:\A\x.pdf` ≠ `D:\B\x.pdf` |
| `F007_AC5_newHighlightRejectsTable` | highlight-rules.test.ts | unit | each AC-5 input (page 0 and > count, 0 and 101 text rects, 2 area rects, x1 ≥ x2, y1 ≥ y2, NaN, Infinity, 100,001, text '' and 2,001, area with text, non-object, unknown kind, extra key) → `ok: false` with the expected field and reason |
| `F007_AC5_newHighlightAcceptsBoundaries` | highlight-rules.test.ts | unit | 1 and 100 rects, 2,000 chars, page = count, ±100,000 → ok |
| `F007_AC5_restoreCheckRejectsBadIdOrCreatedAt` | highlight-rules.test.ts | unit | upper-case or non-v4 id, a non-ISO `createdAt` → refused |
| `F007_AC5_bookIdentityCheck` | highlight-rules.test.ts | unit | relative path, no `.pdf`, 32,768 chars, fingerprint 257 chars, pageCount 0, fileSize −1, extra key → refused; a valid one → ok |
| `F007_AC7_isHighlightStoredItemRules` | highlight-rules.test.ts | unit | `page: "x"` invalid; unknown extra key valid; `splitValid` counts |
| `F007_AC4_compareIdentityTable` | highlight-rules.test.ts | unit | null → ok; equal → ok; fingerprint / pageCount / fileSize differ → changed; stored path with a different key → changed; other spelling, same key → ok; both fingerprints '' with equal count and size → ok |
| `F007_AC6_noticeWrapperTexts` | highlight-notices.test.ts | unit | each of the 5 kinds → the spec's exact text with `"Rahula.pdf"`; `kind`, `file` kept |
| `F007_AC1_loadWithoutFileCreatesNothing` | highlights.test.ts | unit | ok, [], hiddenCount 0; the folder has no file |
| `F007_AC1_addSavesIdentityAndHighlight` | highlights.test.ts | unit | the resolved item has the fixed uuid and ISO `createdAt`; at resolve, the file holds `schemaVersion` 1, `book` = opened identity (path as given), the one item |
| `F007_AC1_twoQuickAddsBothSaved` | highlights.test.ts | unit | two adds without awaiting between → both in the file (per-book queue) |
| `F007_AC1_removeAndUnknownId` | highlights.test.ts | unit | remove → empty list on disk; an unknown id resolves with no save (save spy count unchanged) |
| `F007_AC1_restorePutsBackSameItem` | highlights.test.ts | unit | same id, createdAt, page, rects, text on disk |
| `F007_AC4_changedLoadHidesAndKeepsFile` | highlights.test.ts | unit | other fileSize → changed, [], hiddenCount 3, file bytes unchanged |
| `F007_AC4_firstAddOnChangedKeepsAsideAndStartsFresh` | highlights.test.ts | unit | `.changed-…json` has the old bytes; `<key>.json` holds only the new item and the new identity; the next load → ok, hiddenCount 0 |
| `F007_AC4_keepAsideFailureRejectsNothingChanges` | highlights.test.ts | unit | rename fails → add rejects; still changed; file unchanged |
| `F007_AC4_readOnlyChangedRefusesAddNoRename` | highlights.test.ts | unit | v999 file with another identity → changed + readOnly; add rejects; nothing renamed |
| `F007_AC5_refusalsChangeNothingAndLogFieldReason` | highlights.test.ts | unit | bad input, unknown/garbage bookKey, page > count, restore with an existing or non-UUID id, load of a path not allowed → each rejects; file bytes unchanged; exactly one warn line naming field and reason, without text or path |
| `F007_AC5_limitCountsValidItemsOnly` | highlights.test.ts | unit | 5,000 valid + 1 invalid → add and restore refused (`limit`); 4,999 valid + 3 invalid → add ok |
| `F007_AC6_failedSaveRejectsAndMemoryClean` | highlights.test.ts | unit | first write fails → add rejects, `save-failed` notice; a second add ok; a new module instance loads only the second |
| `F007_AC6_newerVersionReadOnlyRefusesChanges` | highlights.test.ts | unit | v999 → items returned, readOnly; add, remove, restore reject; file bytes unchanged |
| `F007_AC7_invalidItemsKeptOnSave` | highlights.test.ts | unit | 3 items, one `page: "x"` → 2 returned; after an add the file holds the invalid item unchanged plus 3 valid; one info line with the count |
| `F007_AC7_logsNeverTextOrPath` | highlights.test.ts | unit | add, remove, restore `zebra-quartz-7`, then a 2,001-char add; no log line has the text or the path |
| `F007_flushAllWaitsForPendingSaves` | highlights.test.ts | unit | keys `highlights\<key>.json`; resolves only after a slow pending save |
| `F007_AC4_changedMessageSingularAndPlural` | highlight-messages.test.ts | unit | exact AC-4 text for 3; `its 1 old highlight is hidden.` for 1 |
| `F007_AC5_limitMessage` | highlight-messages.test.ts | unit | exact AC-5 text |
| `F007_AC1_loadFillsStoreNewestWins` | highlights-store.test.ts | unit | `loading` at once; two loads, the older resolves last → dropped |
| `F007_AC1_removeAndRestoreUpdateAfterMain` | highlights-store.test.ts | unit | store unchanged until the api resolves, then updated |
| `F007_AC4_changedLoadShowsOneToast` | highlights-store.test.ts | unit | one `'storage'` toast with the text |
| `F007_AC4_addOnChangedSetsOkAndOnlyNew` | highlights-store.test.ts | unit | ok, hiddenCount 0, [new] |
| `F007_AC5_limitShowsToastWithoutCallingMain` | highlights-store.test.ts | unit | 5,000 in store → rejects, limit toast, api not called |
| `F007_AC6_rejectedAddKeepsStore` | highlights-store.test.ts | unit | api rejects → store unchanged, rethrows, one warn line with the error name only |
| `F007_AC1_everyNewDocumentLoadsHighlights` | load-on-open.test.ts | unit | `setOpen` with a new document → `load` with path, fileName, fingerprint, pageCount, fileSize; a page change → no call |
| `F007_AC1_addSavedReloadedRemovedRestored` | e2e/highlights-data.spec.ts | e2e | DeepWork copy. No file after opening. `addHighlight` via the preload resolves (uuid, ISO). The file right after holds v1, `book` equal to `bookIdentity(path)`, one item (the Node/app fingerprint check). After a relaunch (F-026 reopens) `getHighlights()` → ok, same item. remove → empty; unknown id → file bytes unchanged; restore → same fields |
| `F007_AC2_addUnder500msSurvivesKill` | e2e/highlights-data.spec.ts | e2e | DeepWork copy with 1,000 written first (loads `ok`). `addHighlight` timed in the page < 500 ms; `killApp` at once; relaunch, `openPath` → 1,001 including the new id |
| `F007_AC3_spellingsShareKeyRenameAndCopyDoNot` | e2e/highlights-data.spec.ts | e2e | Rahula copy at `<tmp>\Books\Rahula.pdf`, 1 highlight added. Opening `books\RAHULA.PDF`, `Books\sub\..\Rahula.pdf` and the forward-slash form (each after opening `one-page.pdf`, because F-001 ignores reopening the open book) gives the same `bookKey` and the highlight. Renamed to `Rahula2.pdf` → none, and the old `<key>.json` bytes are unchanged. A copy in another folder → none |
| `F007_AC4_replacedFileWarnsPutBackReturnsAddStartsFresh` | e2e/highlights-data.spec.ts | e2e | java precisely copy, 3 written, replaced by `one-page.pdf` → changed, [], 3, the exact toast, old file unchanged. Original back + relaunch → 3 return. Replaced again + relaunch → `addHighlightViaStore` → `.changed-<ts>.json` with old bytes, `<key>.json` = new item and one-page identity, `getHighlights()` ok / 0 / [new] |
| `F007_AC5_limitToastAndMainRefuses` | e2e/highlights-errors.spec.ts | e2e | DeepWork copy with 5,000 written. `addHighlightViaStore` → rejects, the exact limit toast. A preload `addHighlight` (5,001st) → rejects. File bytes unchanged |
| `F007_AC6_damagedFileKeptAside` | e2e/highlights-errors.spec.ts | e2e | Rahula copy, raw `{broken` → no highlights, `<key>.corrupt-<ts>.json` holds `{broken`, the exact toast |
| `F007_AC6_newerVersionReadOnly` | e2e/highlights-errors.spec.ts | e2e | schemaVersion 999 → highlights returned, readOnly true; preload add / remove / restore reject; file bytes unchanged |
| `F007_AC6_failedSaveRejectsThenOnlyGoodAddAfterRestart` | e2e/highlights-errors.spec.ts | e2e | `<key>.json.tmp` made a folder; `addHighlightViaStore` rejects; the exact save toast; `getHighlights()` unchanged. Folder removed, a good add, relaunch → only that one |
| `F007_AC7_invalidItemKeptAndLogClean` | e2e/highlights-errors.spec.ts | e2e | 3 items, one `page: "x"` → 2 returned. After an add the file has the invalid item unchanged plus 3 valid. The `zebra-quartz-7` add / remove / restore / 2,001-char refusal leaves `main.log` without the text, the path as opened, or its `win32.resolve` form |

Totals: **44 unit, 9 e2e (53).**

e2e spec files F-007 owns: `e2e/highlights-data.spec.ts`, `e2e/highlights-errors.spec.ts`.
Existing specs covering changed code, to run with them: `e2e/saved-files.spec.ts` (F-023
module), `e2e/reopen.spec.ts` (quit flush, `index.ts`, the open route), `e2e/open-book.spec.ts`
(`main.tsx`, test hook), `e2e/notices.spec.ts` (notice sink), `e2e/logs.spec.ts` (D10),
`e2e/test-mode-off.spec.ts` (hooks absent in a normal run).

## 6. Dependencies

None. The work uses `node:crypto` (`createHash`, `randomUUID`), `node:fs` (`realpathSync.native`),
and the existing `scripts/lib/pdfjs-node.mjs` in the e2e helper.

## 7. Risks and unknowns

- **R1: the e2e helper imports `scripts/lib/pdfjs-node.mjs` (ESM, pdfjs legacy, `@napi-rs/canvas`)
  from Playwright's TypeScript.** No e2e file imports a `.mjs` today, and a CJS transform plus
  `require(esm)` fails on top-level await. Check this first in step 8 with a dynamic
  `await import()`. Fallback: run `node scripts/lib/…` as a child process that prints the identity
  as JSON. The helper also imports `bookKey` from `src/main/highlights/book-key.ts`, which must
  stay free of Electron imports.
- **R2: Node and app fingerprints** (spec review round 2, finding 1). The helper uses
  `pdf.fingerprints[0] ?? ''`, `numPages`, the `stat` size and the `win32.resolve` path, the same
  values the app uses. AC-1 compares them directly. Every helper-written test asserts `ok` first,
  so a mismatch fails loudly instead of loading as `changed`.
- **R3: D10 and IPC errors.** Electron prints a handler's error to the main console, and the
  renderer receives its message. Refusal messages therefore hold only the operation, field and
  reason, and the store logs only the error's name. AC-7 checks `main.log`.
- **R4: log lines name the full key.** F-000's and F-023's existing lines name `<key>.json`, which
  has the full 32-character key, while the release doc's logging rule says "first 8 characters".
  It's a hash, not a path, and F-007's own lines use 8. Accepted, not changed here.
- **R5: same-path reopen.** F-001 returns `'unchanged'` when the open book is opened again, so no
  highlights load runs. AC-3 opens another book in between, and AC-4 uses relaunches. The
  `test:allow-open-path` check (`validateTestPdfPath`) must accept the `RAHULA.PDF` spelling;
  confirm early in step 8.
- **R6: two toasts on F-026's reopen of a replaced file**: F-026's "has changed" toast and
  F-007's. Both are specified; tests look for the F-007 text among the toasts.
- **R7: a save failing after `keepAside` succeeded.** The old file has already been kept aside
  (nothing is lost) and the add rejects. Main's book is then `ok` and empty while the store still
  says `changed` until the next successful add. Accepted.
- **R8: text length** counts UTF-16 units (`String.length`), so characters outside the BMP count
  twice toward 2,000. Accepted.
- **R9: the AC-6 `.tmp` folder.** F-000's load-time unlink of `.tmp` and the cleanup unlink after
  a failed write both fail silently on a folder, which is fine. The test must remove the folder
  itself before the good add.
- **R10: F-024 is being built in parallel.** Expect small merge conflicts in `src/main/index.ts`,
  `src/renderer/src/main.tsx`, `src/shared/e2e.ts` and `test-hook.ts`. F-007 uses none of F-024's
  code.
