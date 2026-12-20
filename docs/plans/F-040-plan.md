# Plan: F-040 Page number offset

Date: 2026-12-20. Spec: `docs/features/F-040-page-number-offset.md` (ready). Release v0.9, first in the
chain F-040 -> F-037 -> F-038 -> F-039. Depends on F-004, F-010, F-012, F-017, F-021, F-023, F-025 (via
tooltips), F-030, F-031: all done.

## Spec problems
1. **"An extra argument" (AC-6) cannot be sent from the page.** The preload is typed
   `setBookPageOffset(bookKey, offset)` and forwards exactly two arguments, so a page-side call with a
   third argument never reaches main. The check is still cheap and right in the main handler
   (`(event, ...args)`, refuse when `args.length !== 2`), and it gets a unit test on the handler
   (mocked `ipcMain`, as `data-ipc.test.ts`). The e2e part of AC-6 covers the other refusals from the
   page. Proposal: keep the spec text; the tester covers "extra argument" at handler level, not e2e.
2. Minor: AC-1 says `books\<key>.json` keeps "the same `page`"; setting the offset on a `changed` book
   writes `book: opened` and keeps `page` from the *fresh* file (1), as `setDirection` does. AC-7's
   test only asserts `pageOffset` and the kept-aside file, so no change needed; noted so nobody
   "fixes" the page.

Everything else is clear and matches the built code (`loadPageLabels` has exactly the five callers
the spec lists; `setDirection` is the pattern).

## Summary
After F-040 each book has one saved `pageOffset` (default 0). A pure `applyPageOffset` turns "no
labels" into offset labels (`i`, `ii`, ... then `1`, `2`, ...). One hook `usePageLabels(doc)` (and
`loadLabelsWithOffset` for the export) is the only label source, so the indicator, go-to (D19), the
highlights rows, the export, Contents and link tooltips follow the offset with no code of their own.
The go-to panel gets "Set printed page number..." / "Use PDF page numbers". Main gets
`book-state:set-page-offset`, validated like `set-direction`. Backup/restore and relocate need no code.

## Files
Create:
- `src/renderer/src/features/navigation/set-page-offset.ts`: the non-component flow the panel calls
  (validate input, call `setBookPageOffset`, update the store, give the message). Mirrors
  `book-spread/set-book-direction.ts`.
- `src/renderer/src/features/navigation/set-page-offset.test.ts`, `src/main/ipc/book-state-ipc.test.ts`,
  `e2e/page-offset.spec.ts`.

Change:
- `src/renderer/src/lib/page-labels.ts`: `applyPageOffset`, `toRoman`, `printedPageRange`,
  `checkPrintedPage` (+ `page-labels.test.ts`).
- `src/renderer/src/features/navigation/load-page-labels.ts`: add `loadLabelsWithOffset`,
  `usePageLabels` (`loadPageLabels` unchanged). The hook uses React: if the file must stay
  Node-testable (header comment says it imports types only), put the hook in the new file
  `use-page-labels.ts` next to it and re-export nothing; builder's choice, `loadLabelsWithOffset`
  stays in `load-page-labels.ts` (+ its test file).
- Replace `loadPageLabels` callers: `book-spread/book-view.tsx` (link tooltips),
  `navigation/navigation.tsx` (keeps its 'pending' state: map `undefined` to `'pending'`),
  `contents-panel/contents-panel.tsx`, `highlights-panel/use-panel-rows.ts` (each deletes its local
  `useLabels`), `highlights/export.ts` (`loadLabelsWithOffset(doc, store.pageOffset, warn)`).
- `src/renderer/src/stores/open-book-store.ts`: `pageOffset` (0 with no book) and `setPageOffset(n)`;
  reset to 0 wherever the book is closed/cleared.
- `src/renderer/src/features/open-book/book-opener.ts` (and its `index.ts` wiring only if needed):
  set the store's offset from `bookState.pageOffset` (0 when no state) in the same step as `setOpen`,
  before labels load.
- `src/renderer/src/features/navigation/go-to-page.tsx` (+ small child component in the same folder if
  it grows): the button, the row, the saved-offset line. New props: current spread's lower PDF page,
  `hasPdfLabels`, `pageOffset`.
- `src/main/book-state/book-state.ts`: `pageOffset` field (validator), `load` result, `setPageOffset`.
  `src/main/ipc/book-state-ipc.ts`: new handler and `removeHandler`. `src/shared/ipc.ts`:
  channel `bookStateSetPageOffset`, `BookState.pageOffset`, `BookStateLoadResult.pageOffset`,
  `BookPageOffsetResult`, API method. `src/preload/index.ts`: `setBookPageOffset`.
- Fakes that build `BookStateLoadResult`/`BookStateFile` get the new field (typecheck finds them;
  known: `book-opener.test.ts`, `start-reopen.test.ts`, `book-state.test.ts`).
- `docs/features/F-040-...md` is not changed. `docs/backlog.md`: nothing tagged F-040 (see below).

## Interfaces
```ts
// lib/page-labels.ts
export function applyPageOffset(pdfLabels: readonly string[] | null, offset: number, pageCount: number): string[] | null
export function toRoman(n: number): string                       // 1..999, lowercase
export function printedPageRange(pdfPage: number): { min: number; max: number }
export type PrintedPageResult = { ok: true; offset: number } | { ok: false; message: string }
/** `input` is the typed printed number; offset = pdfPage - printed; message `Enter a whole number from <min> to <max>.` */
export function checkPrintedPage(input: string, pdfPage: number): PrintedPageResult

// features/navigation/load-page-labels.ts
export async function loadLabelsWithOffset(doc: PdfDocument, offset: number, warn: (m: string) => void): Promise<string[] | null>
export function usePageLabels(doc: PdfDocument | null): readonly string[] | null | undefined   // undefined while loading

// features/navigation/set-page-offset.ts
export type SetOffsetOutcome = { ok: true } | { ok: false; message: string }
export async function setPageOffsetFlow(
  input: string | null,   // typed printed number; null = "Use PDF page numbers" (offset 0)
  pdfPage: number,
  deps: { bookKey: string | null; setBookPageOffset(key: string, offset: number): Promise<BookPageOffsetResult>;
          setStoreOffset(n: number): void; warn(m: string): void }
): Promise<SetOffsetOutcome>

// shared/ipc.ts
export interface BookPageOffsetResult { pageOffset: number; readOnly: boolean }
IpcChannel.bookStateSetPageOffset = 'book-state:set-page-offset'
BookState.pageOffset: number;  BookStateLoadResult.pageOffset: number   // 0 for `changed`
setBookPageOffset(bookKey: string, offset: number): Promise<BookPageOffsetResult>

// main/book-state/book-state.ts
BookStateFile.pageOffset: number   // FIELDS.pageOffset: default 0, isValid = Number.isSafeInteger(v) && v >= 0 && v <= 999
BookStates.setPageOffset(bookKey: unknown, offset: unknown): Promise<BookPageOffsetResult>
```
Rules for `applyPageOffset`: real labels (non-null) -> return `pdfLabels` unchanged; offset not an
integer 0..999 or `>= pageCount` -> `pdfLabels`; offset 0 -> `pdfLabels` (null stays null); else page
`p <= offset` gets `toRoman(p)`, page `p > offset` gets `String(p - offset)`. Pages 1..offset are
roman (offset <= 999 so `toRoman` is in range); arabic labels never equal a roman label, so no
duplicates. `checkPrintedPage`: input trimmed, `/^[0-9]+$/`, value in `printedPageRange(pdfPage)`
(spec AC-8 text, with `min`/`max`; `1500` -> 501..1500).

Where the rules live: label rule, roman, range and input check are pure in `lib/page-labels.ts`; the
saved-value validator and the IPC checks are in `main/book-state/`; the renderer flow
(`set-page-offset.ts`) holds no rule of its own; `go-to-page.tsx` only draws and calls it.

Main `setPageOffset` (copy `setDirection`'s shape): reject in this order with
`refusal('book-state:set-page-offset', field, reason)`: `bookKey` not a string / not a book key /
not loaded; `offset` not a safe integer 0..999 or `>= opened.pageCount`. Inside the queue:
`startFreshIfChanged`, then `entry.file.patch({ book: opened, pageOffset })`, log
`[book-state] <short>: saved page offset`, return `{ pageOffset, readOnly }`. `load` returns
`pageOffset: status === 'ok' ? data.pageOffset : 0`. The handler `(event, ...args)` refuses
`args.length !== 2` before calling main.

## Steps
1. **Pure rules** (AC-2, AC-8 pure part): `toRoman`, `applyPageOffset`, `printedPageRange`,
   `checkPrintedPage` in `lib/page-labels.ts`. Check: unit tests.
2. **Main data** (AC-6, AC-7): field + validator, `load` result, `setPageOffset`, handler with
   arg-count check, shared types, preload, fakes. Check: `npm run typecheck`, book-state and ipc
   unit tests.
3. **Store and open flow** (AC-6 restart, AC-5/AC-7 ignore rules): `pageOffset` in
   `openBookStore`, set by the opener. The "ignore the saved number when the PDF has real labels" part
   needs no code here: it falls out of `applyPageOffset` returning real labels unchanged (and nothing
   rewrites the file on open). Check: `book-opener.test.ts` still green.
4. **One label source** (AC-4): `loadLabelsWithOffset`, `usePageLabels`; replace the four hooks and
   the export call. Behaviour with offset 0 must be byte-identical to today. Check: unit test for
   `loadLabelsWithOffset`; run `navigation`, `contents-panel`, `highlights-panel`,
   `highlights-export`, `links` e2e specs.
5. **Renderer flow** (AC-8 rejecting call): `set-page-offset.ts`. Check: unit tests.
6. **Panel UI** (AC-1, AC-3, AC-5, AC-8): button, row (label "PDF page N is printed page", numeric
   input, Set/Cancel, Enter/Esc, focus), saved line + "Use PDF page numbers", message styles,
   hidden when `usePageLabels`' underlying PDF has real labels. The panel needs to know "the PDF has
   real labels" separately from the displayed labels: `Navigation` also holds the raw result (add a
   second return value or a small `usePdfHasLabels`; builder's choice, keep it in
   `load-page-labels.ts`). "PDF page" = `Math.min(...spread.pages)`. Check: e2e.
7. **e2e** `e2e/page-offset.spec.ts` as in Tests. Both reading directions inside AC-1 and AC-3 tests.
8. Gate: `typecheck`, `lint`, `npm test`, `npm run check-ac -- F-040`, the e2e specs listed below.

## Tests
Unit (Vitest):
| Name | File | Asserts |
|---|---|---|
| `F040_AC2_applyPageOffsetRule` | `lib/page-labels.test.ts` | the spec's tables: `(null,2,4)`, offset 0 -> null, offset 4 on 12 pages, real labels untouched for any offset, bad offsets (-1, 1.5, 1000, `>= pageCount`, NaN) return input; no duplicate labels in every case; `toRoman` 1..999 samples (4, 9, 14, 49, 99, 444, 999) |
| `F040_AC3_resolveGoToWithOffsetLabels` | same | with `['i','ii','1','2']`: `1`->3, `II`->2, `2`->4, `3`->3 (D19 step 2), `zzz` -> message `Enter a printed page number or a page from 1 to 4.` |
| `F040_AC4_rowLabelFollowsOffset` | same or the panel-rows test | `rowLabel` with offset labels gives `1 · page 3`; with null `Page 3` |
| `F040_AC8_printedPageRangeAndInputCheck` | same | `printedPageRange(1500)` = 501..1500, `(12)` = 1..12; `checkPrintedPage` on page 2: `3`, `0`, `-1`, `1.5`, `abc`, `''` give `Enter a whole number from 1 to 2.`; `2` gives offset 0; `1` gives offset 1 |
| `F040_AC4_loadLabelsWithOffset` | `navigation/load-page-labels.test.ts` | no labels + 2 -> offset labels; real labels untouched; labels read failure + offset -> still offset labels, warn without label text |
| `F040_AC8_setPageOffsetFlowRejects` | `navigation/set-page-offset.test.ts` | invalid input: no call to `setBookPageOffset`; rejecting call: message `Couldn't set the page numbers.`, store untouched; success (also `readOnly: true`) updates the store; `null` input sends 0 |
| `F040_AC6_setPageOffsetRefusals` | `main/book-state/book-state.test.ts` | table: non-integer, negative, 1000, `>= pageCount`, not-a-string key, unknown key, not-loaded key -> reject, nothing written, exactly one refusal log line with no title/path; valid -> saved, log `saved page offset` |
| `F040_AC6_handlerRefusesSenderAndExtraArgument` | `main/ipc/book-state-ipc.test.ts` | other sender and a third argument reject and `states.setPageOffset` is not called |
| `F040_AC7_changedAndReadOnlyBook` | `book-state.test.ts` | `load` of a `changed` book gives `pageOffset: 0`; set on `changed` keeps old file aside and saves in the fresh one; `schemaVersion` 999 file: `readOnly: true`, nothing written; stored garbage `pageOffset` falls back to 0 |

e2e (`e2e/page-offset.spec.ts`, own spec):
| Name | Fixture | Asserts |
|---|---|---|
| `F040_AC1_setOffsetOnPage4` | `highlight-text.pdf` | the AC-1 flow: `2 (4 of 4)`, file `pageOffset: 2` and `page` unchanged, no dialog/toast; [2,3] -> `ii–1 (2–3 of 4)`, row text "PDF page 2 is printed page"; [1] -> `i (1 of 4)`; repeated in right-to-left |
| `F040_AC3_goToWithOffsetBothDirections` | `highlight-text.pdf` (offset 2 pre-written) | `1`->page 3, `ii`/`II`->2, `2`->4, `3`->3, `zzz` message; in ltr and rtl |
| `F040_AC4_everythingFollowsAndClears` | `highlight-text.pdf`, `links.pdf` | highlight row `1 · page 3`, export heading `## 1 · page 3` (via `setNextSavePath`), link tooltip label `1` (`links.pdf`, `pageOffset: 2` pre-written); after "Use PDF page numbers": `Page 3`, `## Page 3`, `2–3 of 4`, file `0` |
| `F040_AC5_booksWithLabelsIgnoreOffset` | `outline.pdf` | no control in `Ctrl+G`, indicator unchanged; pre-written `pageOffset: 3`: labels are the PDF's, file byte-identical after open |
| `F040_AC6_savedAndRefusedFromPage` | `highlight-text.pdf` | restart keeps `2 (4 of 4)`; page-side calls with `1.5`, `-1`, `1000`, `4` (= page count), unloaded key reject, file unchanged, one log line per refusal (grep log for channel and field only) |
| `F040_AC7_readOnlyChangedBackupRelocate` | `highlight-text.pdf`, `one-page.pdf` | `schemaVersion` 999: offset changes this session, file byte-identical, `readOnly: true`; `changed` file with `pageOffset: 3`: plain indicator, control offered, set -> old file kept aside, new file has the new offset; backup/restore keeps offset 2; relocate keeps offset 2 (F-030's hook) |
| `F040_AC8_refusedInputInPanel` | `highlight-text.pdf` | on [2,3]: `3`, `0`, `-1`, `1.5`, `abc`, empty -> message, row stays open with focus in the input, file unchanged, no `set-page-offset` log line; `2` clears; a forced rejecting call shows `Couldn't set the page numbers.` (use a page-side stub of `window.bookReader.setBookPageOffset` if the test hook allows; else covered only by the unit test and dropped here) |

check-ac needs a test per AC-1..8: all covered. Totals: 9 unit + 7 e2e = 16 tests.

e2e specs to run (feature's own plus specs covering changed code): `e2e/page-offset.spec.ts`,
`e2e/navigation.spec.ts`, `e2e/contents-panel.spec.ts`, `e2e/highlights-panel.spec.ts`,
`e2e/highlights-export.spec.ts`, `e2e/links.spec.ts`, `e2e/book-state.spec.ts`,
`e2e/direction-per-book.spec.ts`, `e2e/saved-files.spec.ts`.

## Dependencies
None.

## Backlog
No item in `docs/backlog.md` is tagged `-> F-040` (searched for "F-040": no hit). Nothing to retag.

## Risks and unknowns
- **Offset must be in the store before the labels load**, else the first indicator flashes the plain
  form. Mitigation: the opener sets it with `setOpen`; the hook reads it reactively anyway, so a late
  value self-corrects. Check in AC-6 restart test (indicator right on first paint after load).
- **`Navigation`'s `'pending'` state** (Ctrl+G does nothing until labels are known) must survive the
  move to `usePageLabels` (`undefined` = pending). The "hide control when real labels" check needs the
  raw (un-offset) result: do not derive it from displayed labels (they are non-null once an offset is
  set).
- Labels are applied on each offset change from the cached PDF labels: no second PDF.js call.
- The Contents panel reads labels `undefined` while loading: keep that contract.
- Two windows/books: the store holds one book's offset; a late `setBookPageOffset` result for a book
  that has since changed must not write into the store (compare `bookKey` in the flow before
  `setStoreOffset`).
- Spread "lower PDF page" is `Math.min(...spread.pages)` in both directions (rtl lists pages in
  reading order, so do not use `pages[0]`).

## Shared surfaces
- **Page labels for every display** (indicator, go-to, rows, export, Contents, tooltips): now
  `usePageLabels`. Tests that assert them (must stay green with offset 0): `e2e/navigation.spec.ts`
  (label indicator, go-to D19 tests), `e2e/contents-panel.spec.ts` (page labels on rows),
  `e2e/highlights-panel.spec.ts` and `e2e/highlights-export.spec.ts` (row/heading labels with
  `outline.pdf`), `e2e/links.spec.ts` (tooltip page label), unit `load-page-labels.test.ts`.
- **`BookStateFile` / `BookStateLoadResult` / `BookState` shapes**: `src/main/book-state/book-state.test.ts`,
  `book-opener.test.ts`, `start-reopen.test.ts`, `input-map.test.ts` (fakes with `direction:` literal),
  `e2e/book-state.spec.ts` (file content equality may compare whole objects: check for exact-object
  asserts, since the new default field appears in written files), `e2e/direction-per-book.spec.ts`,
  `e2e/saved-files.spec.ts`, `e2e/backup-restore.spec.ts`, `e2e/relocate.spec.ts`.
- **`openBookStore` / `setOpen`**: a new field; tests that build the store state (`open-book-store`
  tests, the test hook `window.__bookReaderTest` if it snapshots the store).
- **IPC and preload surface** (`ipc.ts`, preload, `book-state-ipc.ts`): also touched by F-039 later;
  never in parallel. Any test listing all channels or all `bookReader` methods (Grep
  `IpcChannel` in `src/**/*.test.ts` and `e2e/*security*.spec.ts`, e.g. `library-security.spec.ts`,
  `links-security.spec.ts`) must be updated by the builder if it enumerates them.
- **Go-to panel**: the `go-to-page` test ids and message style (`go-to-message`) are reused;
  `e2e/navigation.spec.ts` asserts them.
- Session start-up: unchanged (the offset is read in the existing `book-state:load`).

Teams: touches `src/main`, `src/shared/ipc.ts`, preload, navigation, panels, export. Do not run in
parallel with F-037, F-038, F-039 or any team editing `navigation.tsx` / `book-state.ts`.
