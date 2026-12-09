# Plan: F-021 Reading direction per book

Date: 2026-11-21. Spec: `docs/features/F-021-direction-per-book.md` (ready). Tier: simple.

## Spec problems

None that block. Notes for the builder and tester (no learner decision needed):
1. **Tooltip wording.** The spec says the toggle's tooltip becomes "Reading direction (remembered for
   this book)". Today each button has its own `title` ("Left to right" / "Right to left"). Plan: both
   buttons get that one text as `title`. Their accessible names still come from the visible/sr-only
   label, so `directionButton()` in `e2e/helpers/book-spread.ts` keeps working.
2. **Release doc vs. built code on the `applyDirection` seam.** `BookOpenerDeps.applyDirection(hint)`
   exists and `book-opener.test.ts` / `start-reopen.test.ts` build fakes for it. Plan widens it with two
   extra parameters (`saved`, `bookKey`); a one-parameter fake still type-checks, so those tests need
   no weakening.
3. **F-022 AC-4 test.** `F022_AC4_bookHintBeatsDefaultAndToggleIsPerOpen` (`e2e/settings.spec.ts`)
   toggles `rtl.pdf` to LTR and expects it to open RTL again only in the "hinted book again gives its
   own direction" step. With F-021 that step is wrong by design (release doc "Earlier specs these
   features change"). The tester changes that clause deliberately (see Tests), and the F-022 /
   F-003 spec wording is updated at Gate 2, not by the planner or builder.
4. **Backlog items tagged `-> F-021`** are not in this spec's scope or ACs; they are small, so they
   are handled as step 8 (see "Backlog").

## 1. Summary

After this feature, the toolbar's direction toggle saves its choice for the open book in
`books\<key>.json` (`direction: 'ltr' | 'rtl' | null`) through a new IPC `book-state:set-direction`.
`book-state:load` returns the saved direction (`null` when the book is `changed` or never toggled).
The open flow, on every route, picks the direction as `saved ?? hint ?? defaultDirection` using the
three-argument `directionForBook`. No new UI; only the tooltip text changes. The library header
button "Open a book" becomes "Open a file", and the Recent row shows with no library folders (backlog).

## 2. Files

| File | Change |
|---|---|
| `src/shared/ipc.ts` | `IpcChannel.bookStateSetDirection = 'book-state:set-direction'`; `BookState` gains `direction`; `BookStateLoadResult.direction` comment updated; new `BookDirectionResult`; `BookReaderApi.setBookDirection` |
| `src/preload/index.ts` | `setBookDirection: (bookKey, direction) => ipcRenderer.invoke(IpcChannel.bookStateSetDirection, bookKey, direction)` |
| `src/main/book-state/book-state.ts` | `BookStateFile.direction`; `FIELDS.direction` (default `null`, valid `'ltr' \| 'rtl' \| null`); `load` returns the saved direction when `ok`; new `setDirection(bookKey, direction)` in the per-book queue |
| `src/main/book-state/index.ts` | re-export check only (no change expected) |
| `src/main/ipc/book-state-ipc.ts` | register/remove the third handler, same `fromPage` check |
| `src/renderer/src/lib/direction.ts` | `directionForBook(saved, hint, defaultDirection)` |
| `src/renderer/src/stores/reading-direction-store.ts` | add `bookKey: string \| null` and `setBook(direction, bookKey)`; `setDirection` unchanged (the toggle uses it) |
| `src/renderer/src/features/open-book/book-opener.ts` | `applyDirection(hint, saved, bookKey)`; pass `bookState?.direction ?? null` (null when `loadBookState` failed) and `bookState?.bookKey ?? null` |
| `src/renderer/src/features/open-book/index.ts` | wire it: store `setBook(directionForBook(saved, hint, default), bookKey)` |
| `src/renderer/src/features/book-spread/set-book-direction.ts` (new) | pure-ish `createDirectionSetter(deps)`: store first, then save, one log line on rejection |
| `src/renderer/src/features/book-spread/direction-toggle.tsx` | click calls the setter; new tooltip; header comment updated |
| `src/renderer/src/features/library/library-view.tsx` | button text "Open a file" |
| `src/renderer/src/features/library/library-screen.tsx` | show `LibraryView` when `folders.length === 0` but `recent.length > 0` |
| `src/renderer/src/lib/direction.test.ts`, `src/main/book-state/book-state.test.ts`, `src/renderer/src/features/open-book/book-opener.test.ts`, `src/renderer/src/features/book-spread/set-book-direction.test.ts` (new) | unit tests |
| `e2e/direction-per-book.spec.ts` (new), `e2e/settings.spec.ts` (changed clause), `e2e/library.spec.ts` or `e2e/recent.spec.ts` (backlog rows) | e2e |
| `docs/click-through.md` | F-021 items (builder) |

## 3. Interfaces

```ts
// src/shared/ipc.ts
export type BookDirection = 'ltr' | 'rtl'
export interface BookDirectionResult { direction: BookDirection; readOnly: boolean }
// BookStateLoadResult.direction: BookDirection | null  (type already there)
// BookReaderApi:
setBookDirection(bookKey: string, direction: BookDirection): Promise<BookDirectionResult>

// src/main/book-state/book-state.ts
export interface BookStateFile { book: BookIdentity | null; page: number; direction: BookDirection | null }
interface BookStates {
  /** Rejects (one log line naming the field and the reason) unless `bookKey` is a string that names a
   *  book loaded in this session (an Entry with `opened !== null`) and `direction` is 'ltr' or 'rtl'.
   *  Reasons: 'not-a-string', 'not-loaded', 'not-ltr-or-rtl'. A `changed` book first runs F-007 AC-4's
   *  steps (keepAside(key,'changed'), fresh file, status 'ok'), as setPage does. Then
   *  `file.patch({ book: opened, direction })`. Returns { direction, readOnly }. */
  setDirection(bookKey: unknown, direction: unknown): Promise<BookDirectionResult>
}
// load(): `direction: entry.status === 'ok' ? data.direction : null`

// src/renderer/src/lib/direction.ts
export function directionForBook(saved: ReadingDirection | null, hint: ReadingDirection | null,
  defaultDirection: ReadingDirection): ReadingDirection   // saved ?? hint ?? defaultDirection

// stores/reading-direction-store.ts
interface ReadingDirectionState { direction; bookKey: string | null;
  setDirection(d): void; setBook(d: ReadingDirection, bookKey: string | null): void }

// features/book-spread/set-book-direction.ts
export interface DirectionSetterDeps {
  store: Pick<StoreApi<ReadingDirectionState>, 'getState'>
  save(bookKey: string, direction: ReadingDirection): Promise<unknown>
  warn(message: string): void   // never a path or text; names the field and the error name
}
export function createDirectionSetter(deps): (direction: ReadingDirection) => void
// A click that changes nothing does nothing. Otherwise: store.setDirection(d) at once; if bookKey is
// not null, save(bookKey, d); a rejection keeps the store as it is and calls warn once.

// book-opener.ts
applyDirection(hint: 'ltr' | 'rtl' | null, saved?: 'ltr' | 'rtl' | null, bookKey?: string | null): void
```

`saved` in `book-state:load` already means "only when ok", so the renderer needs no status check.

## 4. Steps

1. **Rule.** Change `directionForBook` to three arguments; update its one caller (`open-book/index.ts`)
   passing `null` for now. Check: `npm run typecheck`, unit table. (AC-1, AC-2)
2. **Data field.** `direction` in `BookStateFile`/`FIELDS`; `load` returns it when `ok`. No
   `schemaVersion` bump (new field with a default, CLAUDE.md Conventions). Check: book-state unit tests;
   existing `direction: null` expectations still hold. (AC-1, AC-3)
3. **IPC.** `setDirection` in the module, the channel constant, handler with the `fromPage` check,
   preload, `BookReaderApi`. Check: unit table for the module; typecheck. (AC-3)
4. **Open flow.** Store gets `bookKey`/`setBook`; opener passes `saved` and `bookKey`; `index.ts` wires
   the rule on every route (reopen included: it already calls `loadBookState`). (AC-1, AC-2)
5. **Toggle.** `createDirectionSetter` and the toggle's click and tooltip. (AC-1, AC-3)
6. **Tests and fixtures check** by the tester (step 0 of their stage); builder makes them pass.
7. **Run:** typecheck, lint, `npm test`, the e2e specs below.
8. **Backlog polish** (two small edits, own commit-sized step): rename the library header button text;
   `LibraryScreen` shows `LibraryView` when `scan.folders.length === 0 && recent.length > 0` (the
   body then keeps "No library folders yet..."). F-001 AC-1 / F-011 AC-1 unchanged: no folders and no
   recent books still shows the empty state.

## 5. Tests

Unit (Vitest, next to the code) and e2e. Fixtures: `DeepWork.pdf`, `java precisely.pdf` (real books,
tests only), generated `rtl.pdf` (hint `/R2L`), `one-page.pdf`.

| Test name | File | Type | What it asserts |
|---|---|---|---|
| `F021_AC1_directionForBookTable` | `src/renderer/src/lib/direction.test.ts` | unit | all 3x2x2 combinations of saved/hint/default; saved beats hint beats default; includes `/L2R` hint with saved `rtl` -> rtl |
| `F022_AC3_directionForBookTable` (changed) | same file | unit | same expectations as today with a leading `null` argument. Deliberate signature change, not a weakened assertion |
| `F021_AC1_loadReturnsSavedDirection` | `src/main/book-state/book-state.test.ts` | unit | after `setDirection`, a new `load` of the same book returns it; never-set -> `null` |
| `F021_AC3_changedBookDirectionNullAndKeptAside` | same | unit | `changed` load returns `direction: null`; first `setDirection` calls `keepAside(key,'changed')` then writes a fresh file holding the new identity and direction |
| `F021_AC3_setDirectionCheckTable` | same | unit | not a string / unknown key (never loaded) / `'up'` / `null` / number direction: each rejects, nothing saved, exactly one log line naming `bookKey` or `direction` and the reason, no path in it |
| `F021_AC3_readOnlyFileKeepsFileUnchanged` | same | unit | file with a newer `schemaVersion`: `setDirection` resolves `{ direction, readOnly: true }`, nothing written |
| `F021_AC3_rapidSetDirectionLastWins` | same | unit | three calls in a row: last one is stored, order kept (edge case) |
| `F021_AC1_openFlowPassesSavedAndKey` | `book-opener.test.ts` | unit | `applyDirection` receives hint, `saved` from `loadBookState`, and `bookKey`; reopen route too; `loadBookState` rejecting gives `(hint, null, null)` |
| `F021_AC1_toggleSetsStoreThenSaves` | `set-book-direction.test.ts` | unit | store changes before `save` resolves; `save` gets `(bookKey, direction)`; same direction twice saves nothing |
| `F021_AC3_toggleRejectionKeepsStoreAndLogsOnce` | same | unit | `save` rejects: store keeps the new direction for the session, one `warn`; `bookKey === null` -> no save call |
| `F021_AC1_toggleSavesFileReopenByDialogAndCard` | `e2e/direction-per-book.spec.ts` | e2e | default LTR, `DeepWork.pdf` toggled to RTL: `books\<key>.json` has `"direction": "rtl"`; `java precisely.pdf` opens LTR; DeepWork by file dialog and by library card opens RTL and `ArrowLeft` goes forward; tooltip text is the new one |
| `F021_AC1_relaunchReopensRtl` | same | e2e | after relaunch, F-026's reopen of DeepWork is RTL |
| `F021_AC2_savedBeatsHintAndDefault` | same | e2e | `rtl.pdf` toggled to LTR then reopened: LTR; default RTL + DeepWork saved `ltr`: LTR; an untoggled book follows hint, then default |
| `F021_AC2_changedClauseOfF022Ac4` | `e2e/settings.spec.ts` (edit of `F022_AC4_...`, same test) | e2e | in the "hinted book again" step, `rtl.pdf` opens LTR (saved choice), while the untoggled path still follows the hint. Test keeps its F022 name; its comment cites F-021 |
| `F021_AC3_replacedCopyIgnoresSavedDirection` | `e2e/direction-per-book.spec.ts` | e2e | temp copy of DeepWork saved `rtl`, file replaced by `one-page.pdf` under the same name: opens with the default, toast per F-012 |
| `F021_AC3_newerSchemaFileUnchangedSessionChanges` | same | e2e | `books\` file with `schemaVersion: 999` written before launch; toggle changes the direction for the session; file bytes identical afterwards |
| `F021_AC3_badBridgeCallsReject` | same | e2e | `setBookDirection` with an unloaded key, `'up'`, and non-strings rejects; file and direction unchanged; one log line each, none holds a path |
| `F021_Backlog_openAFileButtonAndRecentWithoutFolders` | `e2e/recent.spec.ts` (or `library.spec.ts`) | e2e | with no folders but one recent book the Recent row shows and the header has "Open a file" (not "Open a book"); with no folders and no recent books the empty state still shows |

`npm run check-ac -- F-021` must pass (AC-1, AC-2, AC-3 each have named tests above). The toggle and
IPC checks use `callBridge`, `readBookState`, `writeBookState`, `bookStatePath` from the existing
e2e helpers; no new fixtures.

**e2e specs this feature owns:** `e2e/direction-per-book.spec.ts`. **Also run (code it changes):**
`e2e/settings.spec.ts`, `e2e/book-state.spec.ts`, `e2e/book-spread.spec.ts`, `e2e/recent.spec.ts`,
`e2e/reopen.spec.ts`, `e2e/library.spec.ts`.

## Backlog (items tagged `-> F-021`)

- "Open a book" -> "Open a file" on the library header: **handled** (step 8). The empty state and the
  toolbar keep "Open a book" (F-001 AC-1; every existing test names the empty-state button, so no
  existing test changes).
- Recent row with no library folders: **handled** (step 8), the learner's single-file case.
- Spec's "Out" items (forget control, per-book zoom, library direction setting): stay in the backlog.

## 6. Dependencies

None.

## 7. Risks and unknowns

- **Toggle before the store knows the key.** The toggle is only shown with a book open, and
  `setBook` runs before `setOpen`, so the key is always there. If `loadBookState` failed, `bookKey` is
  null: the toggle still works for the session, nothing is saved, and one log line is written at open
  by the existing warn.
- **First write of a never-saved book.** `setDirection` patches `{ book: opened, direction }`; `page`
  keeps its default 1 if F-026's `lastBook` patch hasn't landed. F-026 patches on every open, and both
  go through the same per-book queue, so the page is never overwritten by this call.
- **Save failure toast.** Comes from F-023's default patch + F-012's notice wrapper (once per book per
  session); the renderer adds no toast of its own.
- No measurable pre-test risk (no memory/timing/pixel question): spike checks are empty.
