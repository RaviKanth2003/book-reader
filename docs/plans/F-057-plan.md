# Plan: F-057 Shelves of my own

2026-12-26. Spec: `docs/features/F-057-shelves.md` (`ready`). F-060, F-061, F-062, F-069 and F-070 are in
this branch. `docs/releases/` has no v0.12 file, so the release facts come from
`docs/design/margin/plan.md`. No backlog item is tagged `→ F-057` (its two mentions are "unassigned" and
"needs a decision"), so nothing is retagged.

## 0. Spec problems (none blocks; for the product-owner)

The plan builds the "Built as" column unless the product-owner says otherwise.

| # | Problem | Built as |
|---|---|---|
| 1 | AC-9 says the channels "reject"; the Data part says replies carry a `reason`. Electron drops an error's extra fields on the way to the page | Refusals resolve with `{ ok: false, reason }`. Only a wrong sender rejects |
| 2 | A strict `shelfIds` (each a UUID) would empty the whole list for one bad item, and the next saved page would write that | Lenient like `shelves`: any array is valid, items are checked when read, bad items stay in the file |
| 3 | A book dragged from one of my shelves to `Drop here for a new shelf`: moved or added? AC-3 moves between shelves, AC-5 only says "with that book on it" | Added; it also stays on the old shelf (one call, nothing taken away) |
| 4 | A drag with `Ctrl` onto a folder's shelf; a drag from `Java` to `Reference` when the book is on both | Both change nothing (`Ctrl` never takes off; the edge case "already on it: nothing changes") |
| 5 | The folder label `not on a shelf` when I have no shelf: AC-2 and "the Library is as F-069 left it" differ | The new words appear only once I have a shelf |
| 6 | Relocate onto a file that was already put on a shelf at its new place: F-030 keeps that file aside and writes the old book's data, so the newer shelf mark is replaced | As F-030 works today; the replaced file stays on disk as `.replaced-…` |
| 7 | With no folder and no Recent book the Library is `ShelfEmpty`, without a header: my shelves are not shown there | Unchanged; they are back with the first folder or book |
| 8 | A damaged book file: F-000's `load` would rename it aside, but the spec says "refused, never replaced" | Checked before loading; refused as `read-only`. Opening the book still recovers it (F-012), then it can be shelved |

## 1. Summary

The reader makes, renames and deletes (with Undo) shelves in the Margin Library, and puts books on them by
dragging or from the book's record. Names are in `settings.json`, what is on a shelf in each book's file.
Main owns every rule and refusal; the page only sends a path and ids. Folder shelves show the books not yet
sorted. Backup, restore and relocate carry it all without changes to their code. Classic and Japanese are
unchanged.

```
page: drop / tick ─► shelves:set-book(path,{on,off}) ─► one queue in main/shelves
                                                         │ path listed? file there? ids live?
        store.bookShelves ◄── { ok, shelfIds } ◄─────────┴─► book's own queue ─► one patch
```

## 2. Files

| File | Change |
|---|---|
| `src/shared/shelf-names.ts` | new, pure: `cleanShelfName`, `checkShelfName`, limits (page and main use the same rules) |
| `src/shared/ipc.ts`, `src/preload/index.ts` | own block: 5 channels, types, 5 functions; `shelfIds?`, `shelves?` on the scan types |
| `src/main/shelves/shelf-rules.ts` (+ test) | new, pure: reading and changing the two stored lists; re-exports the name rules |
| `src/main/shelves/shelves.ts` (+ test) | new: the service (queue, checks, session's deleted shelves) |
| `src/main/ipc/shelves-ipc.ts` (+ test) | new: sender check, five handlers, cleanup |
| `src/main/saved/app-files.ts`, `saved-fields.ts` | `shelves: unknown[]`, default `[]`, main-only, in both the test and the normal list. `saved-fields.ts` only if a shared "array" spec helps |
| `src/main/saved/saved-file.ts` (+ test) | a failed `rejectOnSaveFailure` patch rolls back only its own fields (step 2) |
| `src/main/book-state/book-state.ts`, `index.ts` (+ tests) | field `shelfIds`, `canSetShelves`, `setShelves`, `positions` and `recent` hand on ids |
| `src/main/library/library.ts`, `index.ts` (+ tests) | scan result; `shelfBook(path)` |
| `src/main/index.ts` | wiring only |
| `src/renderer/src/lib/shelf-rows.ts` (+ test) | new, pure: rows, places, `dropResult`, drop place |
| `src/renderer/src/lib/shelf-messages.ts` | new: the texts |
| `src/renderer/src/stores/library-store.ts` (+ test) | `shelves`, `bookShelves`, selection by place |
| `features/library/shelf-actions.ts` | new: calls, messages, Undo, focus after a drop |
| `features/library/shelf-drag.ts`, `drag-copy.tsx` | new: pointer drag, its small store, the hanging copy |
| `features/library/shelf-name-dialog.tsx`, `record-shelves.tsx` | new: name box; the record's `Shelves` block |
| `features/library/shelves.tsx`, `shelf.tsx`, `spine.tsx`, `reading-now.tsx`, `book-record.tsx`, `library-view.tsx`, `index.ts` | use the above |
| `src/renderer/src/styles.css` | one block at the end, scoped to `html[data-look='margin']` |
| `e2e/margin-shelves.spec.ts`, `e2e/helpers/shelves.ts` | new (tester) |

Not touched: `main.tsx` (the hook `libraryShelves()` already gives names and stems in order), the rail, the
reading panels, search, Notebook, Settings, `lib/spine.ts`, `use-file-drop.ts`, `src/main/data/`,
`src/main/relocate/`, `library-card.tsx`, `recent-*.tsx`.

## 3. Interfaces

```ts
// src/shared/shelf-names.ts
export const MAX_SHELVES = 30
export const MAX_SHELF_NAME = 40                       // code points
export type ShelfNameProblem = 'empty' | 'too-long' | 'taken'
export function cleanShelfName(name: string): string   // idempotent
export function checkShelfName(name: string, others: readonly string[]): ShelfNameProblem | null

// src/shared/ipc.ts
export interface Shelf { id: string; name: string }
export type ShelfRefusal = 'not-listed' | 'missing' | 'read-only' | 'save-failed' | 'limit' | 'name-taken' | 'invalid'
type Refused = { ok: false; reason: ShelfRefusal }
export type ShelvesReply = { ok: true; shelves: Shelf[] } | Refused
/** `shelfIds` is absent when a path was given but its book file couldn't be saved: the shelf exists. */
export type CreateShelfReply = { ok: true; id: string; shelves: Shelf[]; shelfIds?: string[] } | Refused
export type SetBookShelfReply = { ok: true; shelfIds: string[] } | Refused
// LibraryBook, RecentBook: shelfIds?: string[]      LibraryScan: shelves?: Shelf[]
// BookReaderApi: shelvesCreate(name, path?), shelvesRename(id, name), shelvesDelete(id),
//                shelvesRestore(id), shelvesSetBook(path, { on?, off? })

// src/main/shelves/shelf-rules.ts
export function isShelf(value: unknown): value is Shelf   // UUID id; name equal to its cleaned form and allowed
export function liveShelves(stored: unknown): Shelf[]     // first 30 valid items, an id counts once
export function shelvesOf(stored: unknown, shelves: readonly Shelf[]): string[]  // live ids of a book, once each
export function changeShelfIds(stored: readonly unknown[], change: ShelfChange, known: ReadonlySet<string>): unknown[] | null // null: no change
export interface ShelfChange { on?: string; off?: string }

// src/main/shelves/shelves.ts
export interface Shelves {
  create(name: unknown, path?: unknown): Promise<CreateShelfReply>
  rename(id: unknown, name: unknown): Promise<ShelvesReply>
  remove(id: unknown): Promise<ShelvesReply>
  restore(id: unknown): Promise<ShelvesReply>
  setBook(path: unknown, change: unknown): Promise<SetBookShelfReply>
  /** Runs `task` in the shelves' queue, so no shelf change overlaps it. */
  exclusive<T>(task: () => Promise<T>): Promise<T>
}
export function createShelves(deps: {
  settings: Pick<SavedFile<SettingsFile>, 'get' | 'patch'>
  library: Pick<Library, 'shelfBook'>
  books: Pick<BookStates, 'canSetShelves' | 'setShelves'>
  log: Pick<Log, 'info' | 'warn'>
  newId?(): string                                        // randomUUID
}): Shelves

// library.ts (Library)
shelfBook(path: unknown): Promise<{ ok: true; path: string; key: string } | { ok: false; reason: 'invalid' | 'not-listed' | 'missing' }>

// book-state.ts
export interface SavedPosition { page?: number; pageCount?: number; direction?: BookDirection; shelfIds?: string[] }
canSetShelves(path: string, key: string): Promise<boolean>
setShelves(path: string, key: string, change: ShelfChange, known: ReadonlySet<string>):
  Promise<{ ok: true; stored: unknown[]; changed: boolean } | { ok: false; reason: 'read-only' | 'save-failed' }>
// BookStateDeps: hasFile?(key: string): Promise<boolean>   // true unless the file is surely absent (ENOENT)

// lib/shelf-rows.ts
export type BookPlace = 'recent' | 'folder' | `shelf ${string}`
export type BookShelves = Readonly<Record<string, readonly string[]>>     // by shelfKey(path)
export function shelfKey(path: string): string                            // the form isSameBookPath compares
export function sortShelves(shelves: readonly Shelf[]): Shelf[]           // A to Z, case ignored, ties by id
export function shelfRows(scan: LibraryScan, recent: readonly RecentBook[], shelves: readonly Shelf[], on: BookShelves):
  { mine: { shelf: Shelf; books: RowBook[] }[]; folders: { path: string; books: RowBook[]; total: number }[] }
export function placesOf(path: string, …same four): BookPlace[]           // recent, my shelves A to Z, folder
export type DropTarget = BookPlace | 'new'
export function dropResult(from: BookPlace, to: DropTarget, ctrl: boolean): ShelfChange
export function dropPlace(now: readonly (readonly RowBook[])[], then: readonly RowBook[], path: string):
  { pile: number; at: number } | null
```

Rules worth writing down:

- **Name:** white space becomes a space; `\p{Cc}` and U+202A–202E, U+2066–2069 are removed; then runs of
  spaces become one and the ends are trimmed. "Same name" = NFC and lower case. A raw string over 1,000
  characters is `invalid` before any cleaning. Main cleans and checks again and saves its own cleaned form.
- **`shelves` in `settings.json`:** every change starts from the stored array, not from the shown list, so
  bad items and unknown keys of an item stay. Rename changes only the first live item of that id. Delete
  takes out every item with that id (else a duplicate would appear in its place) and remembers them for this
  session; restore appends the same items.
- **`shelfIds`:** bad items stay; ids in neither `live ∪ deleted in this session` are dropped, but only when
  something really changes. No change: no write, and no file is made.
- **`dropResult`:** shelf → other shelf `{ on, off }`; with `Ctrl` `{ on }`; recent or folder → shelf
  `{ on }`; shelf → any folder `{ off }`, with `Ctrl` `{}`; same place, `recent`, folder → folder `{}`. The
  caller treats a target that has the book already as `{}`.
- **`shelfRows`:** a shelf's books are `scan.books` in order, then books only in Recent whose file exists.
  A folder's `total` tells "nothing there" from "everything is on a shelf".
- **`dropPlace`:** `then` is the target's row with the book on it (`shelfRows` on edited data), so the gap
  uses the real order. Between two piles, the gap is at the top of the next one if `piles(then)` starts a
  pile with the book, else at the bottom of the one before.

## 4. Steps

Data part (1 to 6): nothing visible changes. Each step compiles.

1. **Rules.** `shelf-names.ts`, `shelf-rules.ts`. AC-7, AC-8. Check: unit tests.
2. **Saved fields.**
   - `shelves` in `app-files.ts`, in **both** field lists, not in `rendererFields`; `saved:patch` then
     refuses it by itself.
   - `saved-file.ts`: today a failed strict patch sets memory back to what it was *before*. `settings.json`
     is also patched by the page (theme, folders), so that would drop such a change made while the shelf
     save was pending. New: put back only this patch's fields; if another patch came in between, save
     once more, because that patch's write carried the refused shelf. Highlights see no difference.
3. **Book file.** In `book-state.ts`:
   - `FIELDS.shelfIds`: any array, default `[]`.
   - `positionOf` also returns the UUID items when there are any; none for a `changed` book.
   - `positions` keeps a file when `pageCount > 0` **or** it has ids; with page count 0 it hands on
     `shelfIds` alone, without `page`, `pageCount` or `direction`. A file with neither is left out as today.
   - `setShelves`, in the book's queue: set `bookNames`; for a book not loaded, `peek` null while
     `hasFile` says yes means damaged: refuse without `load`. Then `entryOf`, read-only check,
     `changeShelfIds` (for a `changed` book from `[]`), `startFreshIfChanged`, one `patch` with
     `rejectOnSaveFailure: true`. The patch adds `book: opened` only for a book opened in this session,
     never an invented identity.
   - `canSetShelves`: the same checks, no write.
4. **Library.** `positions` spreads into the book already; filter `shelfIds` through `shelvesOf` for
   `books` and `recent` with the shelves as they are at the end of the scan, and add `shelves`.
   `shelfBook`: a string, in the allow-list, `stat` says it is a file; key = the scan's own, else
   `deps.bookKey` (book-state's key; not `bookKeyOfKnown`, whose network key skips realpath).
5. **Service.** One queue for all five. Order in each: types, name or ids, limit, path, read-only, write.
   `create` with a path checks both files first, then settings, then the book. A refusal writes one line
   `[shelves] <channel> refused: <reason>`; success lines as in the spec. Never a name, path or title.
   `setBook` takes a plain object with only `on`/`off`, at least one, both live, not equal.
6. **IPC and wiring.** Channels, preload, `shelves-ipc.ts` (as `library-ipc.ts`). In `index.ts` hand
   `registerRelocateIpc` `{ ...relocate, relocate: (a, b) => shelves.exclusive(() => relocate.relocate(a, b)) }`:
   a shelf change can then never overwrite a file relocate is writing, and F-030's code stays as it is.
   `flushEverything` needs nothing new: book writes are in book-state's `flushAll`, settings in its `flush`.
   Check: `npm test`, `typecheck`; `backup-restore`, `relocate`, `book-state` specs.

Library part (7 to 12):

7. **Store and rows.** `lib/shelf-rows.ts`; the store gets `shelves` and `bookShelves`, filled by `setScan`.
   They are **not** written into `scan`: a new `scan` object drops the title queue and reloads the record.
   `Selection` becomes `{ path, place }`, `bookKey(path, place)` = `<place>|<path>` (`recent|…` and
   `folder|…` stay the same strings). `kept` falls back to the first of `placesOf`, also after a shelf change.
   `runScan` notes shelf changes answered since the newest scan started and lays them over its result, so a
   slow scan can't show an old state.
8. **Rows on screen.** `Shelf` takes `place` and `kind` (`recent`, `mine`, `folder`); my shelves go between
   Recent and the folders with `data-own-shelf`. Label, `Rename shelf`, `Delete shelf` (as `Remove folder`:
   shown on hover and focus, always in Tab order), empty texts, `not on a shelf`. AC-1, AC-6.
9. **Name box, header, actions.** `New shelf` first in the group (36 px, Margin and Books only, disabled at
   30 with the hint, and while there is no scan yet). `Dialog` with modal owner `shelf-name`. Delete's toast uses
   `FOLDER_UNDO_TIMEOUT_MS`; Undo calls restore, then `refreshLibrary()` (the scan had filtered those ids).
   A refusal other than an inline one closes the box and shows the message as a toast. AC-1, AC-6, AC-7.
10. **Record.** `record-shelves.tsx` between the main button and `Latest highlights`, not for a missing or
    unreadable book. Chips are plain text, not buttons. Native checkboxes; a tick shows once main answered.
    AC-4.
11. **Drag** (pointer events, see section 7). AC-2, AC-3, AC-5.
    - Sources: lying books, the open book, the pile beside it; not missing or unreadable ones.
      `pointerdown` (primary button) arms, more than 6 px starts. `dragstart` is prevented on the source: the
      open book has `<img>`s, and a native image drag would cancel the pointer.
    - At the start `setPendingOpen(null)` (it now takes null), and a capture `click` listener on `window`
      swallows the click. It stays until just after `pointerup`, also when `Escape` ended the drag before.
    - `Escape` is caught on `window` in the capture phase and stopped, so the record, the Library and
      fullscreen don't use it. The drag also ends on `pointercancel`, window `blur`, a pointer outside the
      window, and unmount.
    - Target: `document.elementFromPoint` → `[data-new-shelf-drop]` or the closest own or folder shelf; again
      after every scroll. A folder shelf gets the frame only when the drop would change something; the
      gap there only if the book will really lie on it.
    - Look: source box 40% (`data-dragged`); copy `position: fixed`, `pointer-events: none`, `aria-hidden`,
      inside `[data-shelf-rows]` for its colours (the open book hangs as a lying book); frame by `outline`,
      offset 6 px; books above the gap `translateY(-34px)`, the gap a zero-height item with a 34 px dashed
      child. Transforms and outlines move no board. `Ctrl` (key or pointer event) shows `+`. Tips hidden.
    - Header: the buttons get `visibility: hidden` and keep their room; the drop place lies over them,
      44 px high. With 30 shelves nothing changes there.
    - Edge scrolling: `requestAnimationFrame`, at most 12 px a frame, within 48 px of the root's edges.
    - After main's answer the store changes, then the book at its new place gets the focus and is
      scrolled into view (`scroll-margin-top` for the sticky header). On a long shelf the boards shown
      reach the dropped book, as they do for the selected one.
12. **Styles and pictures.** One block at the end of `styles.css`. Compare `margin-shelves.png` and
    `margin-shelves-drag.png` with `Piles.png` and `PilesDrag.png`, and look once at
    `node scripts/design-shots.mjs app <own temp folder> light|sepia|dark`. AC-10. Then `typecheck`, `lint`,
    `npm test`, the specs of section 5, the regression suite.

## 5. Tests

Unit (Vitest). "Service" tests use the real saved files and book states in a temp folder.

| Test | File | Asserts |
|---|---|---|
| `F057_AC7_cleanAndCheckNames` | `main/shelves/shelf-rules.test.ts` | trim, spaces, tab, control, U+202E and U+2066; cleaning twice is the same; empty, 40 and 41 code points; taken ignoring case; own name allowed on rename |
| `F057_AC8_badItemsHiddenAndKept` | same | `isShelf`/`liveShelves`: number as name, bad id, duplicate id, uncleaned name, a 31st, not an array |
| `F057_AC8_changeShelfIdsKeepsWhatItMust` | same | bad items and session-deleted ids stay, stale ids go only with a real change, no duplicate, null for no change |
| `F057_AC8_neverOpenedBookKeepsShelfIds` | `book-state/positions.test.ts` | identity null with ids → `{ shelfIds }` only; neither → left out; one peek a book, no load or write; a `changed` book has none; `recent()` carries them |
| `F057_AC8_firstPageKeepsShelfIds` | `book-state/book-state.test.ts` | shelve a never-opened book, then load and `setPage`: identity and page added, ids kept; the reverse order keeps page, direction, offset, bookmarks and an unknown field |
| `F057_AC9_changedBookKeepsOldFileAside` | same | first shelf change of a `changed` book keeps the old file aside, new file has only the new shelf |
| `F057_AC9_damagedNewerOrFailedBookFileUntouched` | same | damaged, newer version, failed write: refused, bytes and names in the folder the same, memory the same, a later change works |
| `F057_AC9_failedStrictPatchKeepsOtherChange` | `saved/saved-file.test.ts` | shelf save fails while a theme patch is pending: theme stays in memory and on disk, the shelf is in neither |
| `F057_AC8_scanCarriesShelves` | `library/positions.test.ts` | live ids only on `books` and `recent`, `shelves` set, a bad item skipped |
| `F057_AC9_shelfBookRefusals` | `library/library.test.ts` | not a string, unlisted, `..` spelling, file gone; Recent-only path accepted; the key |
| `F057_AC9_everyArgumentRefused` | `main/shelves/shelves.test.ts` | table per method: wrong types, bad names, unknown id, 31st, taken, extra key, no key, `on` = `off`; each reason, files byte-equal, one log line without name or path |
| `F057_AC9_twoCreatesTwoIds` | same | sent together: two shelves, two UUIDs, both on disk |
| `F057_AC9_moveIsOnePatch` | same | `{ on, off }` = one save; at no save is the book on neither |
| `F057_AC9_createWithBookChecksBothFirst` | same | read-only book → no shelf made; read-only settings → no book file; settings saved before the book; failed book write → shelf stays, no `shelfIds` |
| `F057_AC6_deleteAndRestoreExact` | same | delete writes settings only; set-book in between keeps the deleted id; restore brings back item and books; refused at 30, on a taken name, for an id not deleted in this session; a failed delete save changes nothing |
| `F057_AC8_badItemSurvivesEveryChange` | same | create, rename, delete, restore leave the bad item and unknown keys in the file |
| `F057_AC8_exclusiveHoldsShelfChanges` | same | a `setBook` sent during `exclusive` starts after it, also when the task fails |
| `F057_AC9_onlyOurPageAndFiveChannels` | `ipc/shelves-ipc.test.ts` | another sender rejected and nothing called, arguments passed on unchanged, handlers removed |
| `F057_AC9_savedPatchRefusesShelves` | `ipc/saved-ipc.test.ts` | both patch channels refuse; `saved:get` does not show the field |
| `F057_AC1_rowsAndOrder` | `lib/shelf-rows.test.ts` | A to Z ignoring case; scan order, then Recent-only; missing left out; folder rest and `total`; several shelves |
| `F057_AC3_dropResultTable` | same | every row of the table in section 3 |
| `F057_AC2_dropPlace` | same | first, middle, last, between piles, empty shelf, already there |
| `F057_AC3_selectionAndLateScan` | `stores/library-store.test.ts` | ring place falls back in order; changes answered during a scan win over its result |

End-to-end: `e2e/margin-shelves.spec.ts`, Margin, Light, 1280 x 800, library folders in the test's temp folder.
Drags are `mouse.move` steps.

| Test | Fixtures | Asserts |
|---|---|---|
| `F057_AC1_newShelfAndRestart` | two-pages, highlight-text, outline | button, name, `Enter`; label, words, place before the folders; a second shelf sorts A to Z; still there after a restart |
| `F057_AC2_dragOntoShelf` | same three, plus enough copies for a gap | the look of a drag (40%, copy at 8 px, frame, 34 px, gap at the final place), drop, labels, focus; `Escape` (record and Library stay) and a drop elsewhere change nothing; a 5 px press selects; no record and no opening after a drag; double-click opens; PDF size and time the same |
| `F057_AC3_moveAddTakeOff` | two-pages, outline | move, `Ctrl` add with `+`, from Reading now (dragged by its page picture), back to the folder; book files on disk |
| `F057_AC4_recordByKeyboard` | outline | `Tab`, `Space`, `Enter` only: chips, ticks, list stays open, `New shelf…`; ring follows; no block for a missing or a damaged book |
| `F057_AC5_newShelfByDropAndScroll` | 40 copies of one-page, outline | drop place 44 px and as wide as the buttons, 0 px shift below, Cancel and Save; edge scroll both ways, wheel |
| `F057_AC6_renameDeleteUndo` | outline | rename and order; delete, toast, files untouched; Undo after the book went to another shelf; refused Undo text (same name); gone after a restart |
| `F057_AC7_namesAndThirty` | two-pages | three inline messages, `Escape`; markup and Hebrew names as text, nothing run; with 30 shelves disabled buttons, hint, no drop place |
| `F057_AC8_backupAndRestore` | outline, two-pages | F-031's steps with the app data removed: shelves and books back, one of them never opened |
| `F057_AC8_relocateFolderAndHandWritten` | outline, two-pages | moved and relocated: same shelves; folder removed and added: same; hand-written bad item: two shelves shown, item still in the file after a new shelf |
| `F057_AC9_refusalsThroughPreload` | two-pages | bad calls on all five, `saved:patch`; file deleted after the scan; settings and book file of a newer version: message shown, book stays, bytes the same; `main.log` has no name, path or title |
| `F057_AC10_looksLikeTheDesign` | as AC-1 | F-069's AC-1 and AC-3 measurements on two own shelves; 36 px first button; during a drag boards 0 px and only the target pile's books 34 px; two pictures |

34 tests: 23 unit, 11 end-to-end.

Specs to run: `margin-shelves`, `margin-piles`, `margin-library`, `margin-record`, `margin-open-book`,
`margin-rail`, `library`, `library-open`, `library-security`, `recent`, `relocate`, `backup-restore`,
`book-state`, `saved-files`, `open-drop`. Known timing faults outside this feature:
`F030_AC2_refusesOtherBookAndCancel`, `F039_AC6_relocateAndRestore`, `F038_AC3`.
For the regression suite after the build: `F057_AC2_dragOntoShelf`, `F057_AC8_backupAndRestore`.

## 6. Dependencies

None. Pointer events and `node:crypto` do the work.

## 7. Risks

- **Why pointer events, not HTML drag and drop:** `Escape`, `Ctrl`, the wheel, edge scrolling and an exact
  copy are in our hands, `use-file-drop.ts` never sees such a drag, and Playwright can drive it step by step.
  The price is our own click swallowing and end conditions (step 11), each tested in AC-2.
- **Flicker at a book's edge** while books lift: the hit test asks for the shelf, not the book, and
  the pile's own box doesn't move, so the target stays the same.
- **A `changed` book whose new file can't be written** after the old one was kept aside: the old file is
  safe under its `.changed-…` name, as with a saved page today (F-012).
- **Up to 5,000 books:** only the target shelf subscribes to the drag; the copy moves without a render.
- **Team B:** F-063 also changes `styles.css`; keep to the one block at the end.

## 8. Shared surfaces

| Surface | Change | Existing tests |
|---|---|---|
| `books\<key>.json` | every save now also writes `shelfIds: []` | whole-file `toEqual` in `src/main/book-state/book-state.test.ts`, `e2e/book-state.spec.ts` (3), `e2e/recent.spec.ts` `F012_AC3_replacedFileOpensPageOneToastOldFileKept`: the tester adds the field |
| `settings.json` | every save now also writes `shelves: []` | none compares the whole file, as far as Grep shows |
| `positions` | may return an entry without a page | `F060_AC3_positionsReadOnlyLoadedEntryWins`, `F070_AC3_directionFromSameReadNoWrite` stay as they are |
| `SavedFile.patch` strict rollback | own fields only | `saved-file.test.ts`, `highlights.test.ts` stay as they are |
| Record blocks and `Tab` order | `Add to a shelf` after the main button | `F062_AC7_narrowAndKeyboard`: its `steps` list gains that button |
| Header group | one more button, first | none counts them; `F060_AC4_openByClickAndKeyboard`, `F069_AC6_selectAndKeyboard` start at `Add folder` |
| Folder label | new words only when I have a shelf | `F069_AC1_gridAndFlow`, `F060_AC1_recentThenFolderRows` stay as they are |
| `callBridge` in `e2e/helpers/library.ts` | unchanged; new calls go in `helpers/shelves.ts`, which returns the reply | none |
| Input map (F-004) | rows for the drag, `Ctrl` while dragging, `Escape` while dragging: the product-owner adds them at Gate 2 | none |

Test hook, start-up, session, fakes: no change.

## 9. Accepted gaps (also "Gaps for the QA team")

No gap touches saved data.

- The window losing focus, or the pointer leaving it, during a drag: the copy could hang until the next click.
- Sepia and Dark pictures of my shelves and of a drag: a wrong shade (looked at in step 12, no test).
- A drop on a shelf shortened by `Show all`, and no gap among hidden books: the dropped book may need
  `Show all` to be seen.
- A drag on 1 to 3 columns or in a wrapped header: a badly placed drop place or gap.
- A scan that ends in the middle of a drag: the gap may be at the old place; the drop is still right.
- The refused-Undo text for 30 shelves on screen (the rule itself is unit-tested): a wrong message.
- `Remove from recent` for a book that also stands on my shelf: the ring may jump to another copy.
- A name of only invisible characters such as U+200B: a shelf that looks nameless; it can be renamed.
- A file dropped on the window right after a book drag: `open-drop.spec.ts` covers file drops alone.
- A drag started on a missing or damaged book (tester): the worst is a drag that main then refuses with a message.
- `Tab` with the record open (builder): from the last control of the shelves it goes on to the rail and the
  header (before, it went round between record and shelves for ever). `Shift+Tab` backwards from the header
  goes into the record and skips the controls after the chosen book; they are reached forwards.

## 10. Gaps for the QA team

- `hasFile` as wired in `src/main/book-state/index.ts`: the damaged-file test uses its own `hasFile`. If the
  real one wrongly said "no file", a damaged book file would be renamed aside (still on disk), not refused.
- Relocate runs in the shelves' queue (`src/main/index.ts`): the queue is tested, the wiring isn't. Without it,
  a shelf change sent in the same moment as a relocate could be missing from the relocated book.
