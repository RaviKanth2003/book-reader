# Plan: F-029 Cross-page highlights

2026-11-27 · Team C planner · tier hard (Opus) · spec `docs/features/F-029-cross-page-highlights.md`

## Spec problems

1. **"Spread [3, 4]" can't happen in `highlight-text.pdf`** (AC-3 and the edge-case list). Page 4 is
   `/Rotate 90`, so it is wide and alone (F-003). The spreads are [1], [2, 3], [4], and in spread
   mode page 3 is never shown without page 2. **Fix (no decision needed):** "page 3 shown alone"
   means single-page mode. The AC-3 e2e test sets the window to 800 px wide, as
   `F010_AC2_clickRowJumpsAndSelects_singlePage800` does, and opens page 3. The main session may
   reword AC-3 and the edge case to "page 3 shown alone (single-page mode)".
2. **Which list `isLinkedPair` counts over.** The spec says "exactly two items carry it, both pass
   `isHighlight`". Main's file can hold invalid items, but the renderer only ever gets valid ones.
   If main counted over the raw file, the two processes could disagree. For example, take three
   items with one `groupId` where one item is invalid: main would count 3 (a single), while the
   renderer would count 2 (a pair). **Plan:** both processes call the rule on the **valid items**
   (main uses `validItems(entry)`, the same list `load` sends). So "both pass `isHighlight`" holds
   because of what the caller passes in. An invalid half is never in that list, so it is never
   touched (AC-5 holds). Result: a 3-item group with one invalid item is a valid pair of the two
   valid items.
3. **Tests of other features change shape too.** The spec says only "F-007 and F-008 tests that
   call `restore` or `remove` are updated for the new shapes". `highlights:update` now returns
   `Highlight[]` and `restore` takes an array, so F-016 tests (unit and `highlight-notes.spec.ts`)
   and F-010 / F-017 unit tests also change, for shape only. See "Shared surfaces". One F-010 e2e
   test, `F010_Edge_splitHighlightGivesTwoRows`, contradicts F-029 directly. It is rewritten to
   prove the Out line instead (old split pairs **without** a `groupId` still give two rows), not
   deleted.
4. **What `add` returns for a pair is unspecified.** **Plan:** one object in gives one `Highlight`
   out (F-007 unchanged). An array in gives `Highlight[]` out, in page order. The preload gets a
   separate `addHighlightPair` on the same channel, so the types stay simple.
5. Doc only: in `docs/releases/v0.4.md` the `groupId` row sits after a blank line, so it renders
   as its own broken table. Join it to the `Highlight` table above (main session).

No learner decisions.

## Backlog
- No item in `docs/backlog.md` is tagged `→ F-029`. Nothing is retagged.
- Main session: line 94 (`→ new spec … ADV-17`) is now scheduled as F-029, so remove it. Also add
  the spec's four "Out" lines to the backlog (release-doc rule: "each spec's Out items go to
  backlog when the spec is ready"). Neither is done yet.

## 1. Summary
A text selection across pages n and n+1 is saved as two items with one new `groupId` (a UUID
given by main), in one save. One shared rule, `isLinkedPair` in `src/shared/`, decides what counts
as a pair, and main and the renderer both use it. Main's `update` and `remove` act on both items of
a valid pair in one patch. `remove` returns the removed items, and `restore` takes 1–2 items, all
or none. The renderer folds pairs into rows (`lib/highlight-groups.ts`) for the panel, the count,
the export and the layer's selected look, colour and note badge. Anything else stays a single, as
today. No `schemaVersion` bump.

## 2. Files

| File | Change |
|---|---|
| `src/shared/ipc.ts` | `groupId?: string` on `Highlight` (not on `NewHighlight`: the renderer never chooses one). Channel doc comments. `BookReaderApi`: `addHighlightPair`, `removeHighlight → Highlight[]`, `restoreHighlights(items)` (replaces `restoreHighlight`), `updateHighlight → Highlight[]` |
| `src/shared/highlight-pairs.ts` (new) + `.test.ts` | `isLinkedPair`, `groupMembers`, `partsOf`, `GROUP_ID_PATTERN` |
| `src/main/highlights/highlight-rules.ts` | `checkNewPair` (two new text items on consecutive pages); `checkRestoreItems` (1–2 items, size cap each, `checkHighlight` each, distinct ids) |
| `src/main/highlights/highlights.ts` | `add` accepts an array of two; `remove` returns `Highlight[]` and removes a pair; `restore(items)`; `applyUpdate` changes a pair (so `update` and `updateSync` both do) |
| `src/main/ipc/highlights-ipc.ts` | Handlers pass `items` / the new results through (no logic) |
| `src/preload/index.ts` | `addHighlightPair` (channel `highlights:add`), `restoreHighlights`, new result types |
| `src/renderer/src/features/highlights/app-highlights.ts` | Wires the new preload functions into the store's `api` |
| `src/renderer/src/stores/highlights-store.ts` | `addPair(inputs)`, `remove(id) → Highlight[]`, `restore(items)`, `update → Highlight[]`, `checkLimit(count)` |
| `src/renderer/src/features/highlights/highlight-action.ts` | A two-page text selection makes one `addPair` call (one part: `add` as today) |
| `src/renderer/src/features/highlights/delete-highlight.ts` | Undo restores the items `remove` returned |
| `src/renderer/src/lib/highlight-groups.ts` (new) + `.test.ts` | `groupHighlights`, `rowIndex`, `firstShownPart` (pure) |
| `src/renderer/src/features/highlights/highlight-rows.ts` (new) | `rowsOf(highlights)`: rows and index cached per array (WeakMap) |
| `src/renderer/src/lib/highlight-order.ts` | `rowLabel(page, labels, lastPage?)`; `sortRows`; `panelRowOf(row, labels)`, with `PanelRowData.ids` |
| `src/renderer/src/lib/highlights-markdown.ts` | Folds rows; the count is the row count |
| `src/renderer/src/features/highlights/highlight-layer.tsx` | Gets the `shownPages` prop; selected outline on every part of the selected row; colour from the row |
| `src/renderer/src/features/highlights/note-badge.tsx` | Badge only on the row's first shown part |
| `src/renderer/src/features/book-spread/book-view.tsx` | Passes `shownPages` to `HighlightLayer` |
| `src/renderer/src/features/highlights/floating-buttons.tsx`, `use-highlight-input.ts` | Pill and editor anchor to the first shown part; the colour shown and compared is the row's; note `initial` is the row's |
| `src/renderer/src/features/highlights-panel/use-panel-rows.ts`, `panel-rows.tsx`, `highlights-panel.tsx`, `index.ts` | Rows come from groups; `selected = row.ids.includes(selectedId)`; `publishedRows()` adds `ids` |
| `src/renderer/src/features/highlights-panel/jump-to-highlight.ts` | Jumps to the row's first part (page and `select`) |
| `src/renderer/src/features/highlights/export.ts` | Toast count = row count |
| `src/renderer/src/features/open-book/test-hook.ts`, `src/shared/e2e.ts` | `panelRows()` entries gain `ids: string[]`; `updateHighlightViaStore → Highlight[]` |
| `e2e/helpers/highlights.ts` | `removeViaPreload → Highlight[]`, `restoreViaPreload(items[])`, `updateViaPreload`/`updateViaStore → Highlight[]`, new `addPairViaPreload` |
| `e2e/cross-page-highlights.spec.ts` (new) | The F-029 e2e tests |

## 3. Interfaces

```ts
// src/shared/ipc.ts
export type Highlight = NewHighlightShape & { id: string; createdAt: string; color?: …; note?: …; groupId?: string }
// BookReaderApi
addHighlight(bookKey: string, input: NewHighlight): Promise<Highlight>                       // unchanged
addHighlightPair(bookKey: string, inputs: readonly [NewHighlight, NewHighlight]): Promise<Highlight[]>
removeHighlight(bookKey: string, id: string): Promise<Highlight[]>                           // [] when nothing removed
restoreHighlights(bookKey: string, items: readonly Highlight[]): Promise<Highlight[]>
updateHighlight(bookKey: string, id: string, changes: HighlightChanges): Promise<Highlight[]>
updateHighlightSync(...): HighlightSyncResult                                                // unchanged

// src/shared/highlight-pairs.ts: pure, no imports beyond the Highlight type
export const GROUP_ID_PATTERN: RegExp   // lowercase UUID v4, the same as highlight-rules' UUID_V4 (export it from here and import it there)
/** `parts`: every VALID item carrying one groupId (see Spec problem 2). True when there are exactly 2,
 *  both share a groupId string matching GROUP_ID_PATTERN, both are kind 'text', and their pages differ by 1. */
export function isLinkedPair(parts: readonly Highlight[]): parts is readonly [Highlight, Highlight]
/** One pass: groupId (string values only) → the items carrying it, in list order. */
export function groupMembers(items: readonly Highlight[]): Map<string, Highlight[]>
/** The item alone, or its valid pair in page order. */
export function partsOf(item: Highlight, items: readonly Highlight[], members?: Map<string, Highlight[]>): Highlight[]

// src/main/highlights/highlight-rules.ts
export function checkNewPair(value: unknown, pageCount: number): RuleCheck<[NewHighlight, NewHighlight]>
//   array of exactly 2, each checkNewHighlight (a groupId key → 'unknown-key'), both kind 'text',
//   pages n and n+1 in either order. Refusals use field 'pair' ('invalid-value'). Result in page order.
export function checkRestoreItems(value: unknown, pageCount: number): RuleCheck<Highlight[]>
//   array of 1–2, withinSizeCap on each item, checkHighlight on each, ids distinct ('duplicate-id').

// src/main/highlights/highlights.ts (Highlights interface)
add(bookKey: unknown, input: unknown): Promise<Highlight | Highlight[]>   // array in → array out
remove(bookKey: unknown, id: unknown): Promise<Highlight[]>
restore(bookKey: unknown, items: unknown): Promise<Highlight[]>
update(bookKey: unknown, id: unknown, changes: unknown): Promise<Highlight[]>
// applyUpdate returns { items: Highlight[]; saving }

// src/renderer/src/lib/highlight-groups.ts
export interface HighlightRow {
  id: string                   // the first part's id (row key, jump and delete target)
  ids: string[]                // 1 or 2, page order
  parts: Highlight[]           // page order
  page: number                 // first part's page
  lastPage: number             // = page for a single
  kind: 'text' | 'area'
  text: string | null          // text parts joined with one space; null for area
  color: HighlightColor        // displayColor(parts[0])
  note: string | null          // displayNote(parts[0])
}
export function groupHighlights(highlights: readonly Highlight[]): HighlightRow[]  // one pass + one map; order = first appearance
export function rowIndex(rows: readonly HighlightRow[]): Map<string, HighlightRow> // every part id → its row
export function firstShownPart(row: HighlightRow, shownPages: readonly number[]): Highlight // else parts[0]

// src/renderer/src/lib/highlight-order.ts
export function rowLabel(page: number, labels: readonly string[] | null, lastPage?: number): string
//   single: unchanged. Pair: "Pages 2–3" (en dash) when both labels equal their numbers (or there are no
//   labels); else "<l2>–<l3> · pages 2–3" (e.g. "xii–xiii · pages 13–14").
export function sortRows(rows: readonly HighlightRow[], geometries: ReadonlyMap<number, PageGeometry>): HighlightRow[]
//   sortHighlights on each row's parts[0], mapped back. sortHighlights itself stays.
export interface PanelRowData { id: string; ids: string[]; page: number; kind; label; text; color; note }
export function panelRowOf(row: HighlightRow, labels: readonly string[] | null): PanelRowData

// store (highlights-store.ts)
addPair(inputs: readonly [NewHighlight, NewHighlight]): Promise<Highlight[]>
remove(id: string): Promise<Highlight[]>
restore(items: readonly Highlight[]): Promise<Highlight[]>
update(id: string, changes: HighlightChanges, bookKey?: string): Promise<Highlight[]>
```

Main rules in detail:
- **add (pair):** `loadedKey` → `checkNewPair` → read-only refusal → limit
  (`status ok && valid + 2 > 5000` → refused whole, `'limit'`) → on a `changed` book `keepAside`
  once and a fresh file (the existing branch) → both items get the same `randomUUID()` groupId,
  each its own id and the same `createdAt` → **one** `patch({book, highlights:[...all, a, b]},
  {rejectOnSaveFailure:true})`. Log: `added a pair (pages 2–3)`, with no text.
- **remove:** find the valid item → `partsOf(item, validItems)` → one patch filtering those ids →
  return them in page order. Unknown id, or a `changed` book: `[]` (as today, no save). Log:
  `removed n (page p)`.
- **update / updateSync:** `applyUpdate` finds the item. Then, for each part in `partsOf`, it
  copies the stored item, applies the changes, and replaces it in one patch. It returns all
  parts. Changes on a pair set the same colour and note on both.
- **restore:** `checkRestoreItems` → every id absent from the file (raw list, as today) →
  read-only → changed → `valid + n > 5000` → one patch appending all. Any failure refuses the
  whole set. Kept unchanged: `groupId` and unknown keys (unknown-key rule). Main never writes a
  new groupId here.
- **load:** unchanged. Grouping never rewrites the file.

## 4. Steps

1. **Shared rule.** Add `groupId?` to `Highlight`; write `src/shared/highlight-pairs.ts`; move the
   UUID pattern there and import it in `highlight-rules.ts`. *AC-5.* Check: `npm run typecheck`,
   and the shared unit test.
2. **Main.** Add `checkNewPair` and `checkRestoreItems`. Then `add`, `remove`, `restore`, and
   `update` through `applyUpdate`, as above. Update `Highlights` and the IPC handler (`restore`
   passes `items`). Update the shapes in existing `highlights.test.ts` rows (see Shared
   surfaces). *AC-1, AC-3, AC-5, AC-6.* Check: `npm test -- --reporter=dot src/main/highlights`.
3. **IPC, preload, store, action, deleter.** Add the preload functions; change the store as in
   Interfaces. `checkLimit(n)` refuses when `highlights.length + n > 5000`: one toast, main not
   asked. `addPair` on a `changed` status starts the fresh list with both items; `remove` drops
   every returned id and clears `selectedId` / `editingNoteId` if they are among them; `update`
   maps every returned item. In `highlight-action`, a text selection with 2 parts calls `addPair`
   once (1 part: `add`). In the deleter: `const removed = await store.remove(id)`; if `[]`, no
   toast; Undo calls `store.restore(removed)`. Update the test hook types and the e2e helpers.
   *AC-1, AC-3, AC-6.* Check: typecheck and unit tests.
4. **Grouping lib.** Write `lib/highlight-groups.ts` and `features/highlights/highlight-rows.ts`
   (`rowsOf` caches `{ rows, byId }` in a `WeakMap` keyed by the store's array; the store replaces
   the array on every change). Add `rowLabel(…, lastPage)`, `sortRows` and `panelRowOf(row)`.
   *AC-2, AC-3.* Check: lib unit tests.
5. **Panel.** In `usePanelRows`: `sortRows(rowsOf(highlights).rows, pages).map(panelRowOf)`. The
   geometry pages come from every part. Count, title, focus and delete already work on `rows`.
   Set `selected = row.ids.includes(selectedId)`, and do the same in `highlights-panel.tsx`'s
   focus lookup. The jumper looks up the row by id, goes to `row.page`, calls
   `select(row.id)`, and reveals `parts[0]`. `publishedRows` adds `ids`. *AC-2.*
6. **Layer and controls.** `book-view` passes `shownPages` (pages with `shown`). The layer looks
   up each item's row once (`byId`). A rect's colour is the row colour; outlines are drawn for
   every item on this page whose row contains `selectedId`. `NoteBadges` draws a badge only when
   `firstShownPart(row, shownPages).id === item.id` and the row has a note. In
   `FloatingButtons`, `selected` becomes the row of `selectedId`, and the anchor is
   `firstShownPart(row, pages.map(p => p.page))`. The swatch `current` is `row.color`. A recolour
   is sent when `color !== row.color` **or the parts' stored colours differ** (the same in
   `use-highlight-input`'s digit keys). The note editor gets `id = anchor part id` and `initial =
   row.note`. *AC-2, AC-3.*
7. **Export.** `highlightsToMarkdown` loops over `sortRows(groupHighlights(highlights))`. The
   heading is `rowLabel(row.page)` (the first page only, learner decision). The quote is
   `row.text`, then the row's colour and note once. The count is the number of rows. The toast in
   `export.ts` uses the same count. *AC-4.*
8. **e2e.** Write `e2e/cross-page-highlights.spec.ts` (section 5). Rewrite
   `F010_Edge_splitHighlightGivesTwoRows` and update the other e2e shapes. New timing-sensitive
   tests (AC-3, AC-6) run with `--repeat-each=3`. Check: `npm run check-ac -- F-029`, typecheck,
   lint, `npm test`, then the e2e specs listed below.

## 5. Tests (the tester's work list)

**Unit**

| Test | File | Asserts |
|---|---|---|
| `F029_AC5_isLinkedPairTable` | `src/shared/highlight-pairs.test.ts` | True for 2 text items, pages 2/3 (either list order), one v4 UUID. False for: a lone half; 3 items; `groupId` `'abc'`, an uppercase UUID, or a number; pages 2/4; both on page 2; one area item. `partsOf` returns `[item]` for each false case and the page-ordered pair for the true one |
| `F029_AC1_addPairOnePatchSameGroupId` | `src/main/highlights/highlights.test.ts` | Pair add → `storage.save` called once; the file holds both items with an equal `groupId` matching the v4 pattern, their own ids, and texts as sent; `schemaVersion` 1; a single add has no `groupId`. Refused with nothing saved: an input carrying `groupId`, an array of 1 or 3, pages 2/4, an area part |
| `F029_AC1_addPairFailedSaveSavesNeither` | same | Save rejects → `add` rejects; memory and file still without either item; the next single add saves only itself |
| `F029_AC1_addPairChangedBookAndReadOnly` | same | `changed` book → `keepAside` called once, then the fresh file holds exactly both items. Read-only file → refused, no save, no keep-aside |
| `F029_AC6_pairOverLimitRefusedWhole` | same | 4,999 valid items → pair refused (`limit`), still 4,999 items, no save; 4,998 → pair accepted (5,000) |
| `F029_AC3_pairUpdateRemoveRestoreOnePatch` | same | From the page-3 half: `update({color, note})` → one save, both items changed, returns both; `remove` → one save, returns both (page order), file empty of them; `restore(returned)` → one save, both back with the same `groupId`, colour and note |
| `F029_AC3_pairRestoreAllOrNone` | same | Refused whole, file unchanged, for: one id already present; one item over 32,768 chars; two equal ids; 3 items; not an array. A failed save on pair `update` / `remove` / `restore` rejects and leaves memory unchanged |
| `F029_AC5_mainChangesOnlyTheItemForNonPairs` | same | Each case gives singles, and `load` doesn't save. Lone half: remove and update touch only it. Three-item group: removing one removes exactly that one, updating one changes exactly that one. Invalid half next to a valid half: the valid one is removed alone and the invalid item's JSON is byte-equal after. Non-UUID `groupId` and non-consecutive pages: the same |
| `F029_AC2_groupHighlightsJoinsPairInPageOrder` | `src/renderer/src/lib/highlight-groups.test.ts` | Pair stored page-3 first + 2 singles → 3 rows; the pair row has `ids` [p2, p3], `page` 2, `lastPage` 3, `text` = part2 + ' ' + part3; `rowIndex` maps both ids to that row |
| `F029_AC3_rowUsesFirstPartColourAndNote` | same | Parts mint/pink with notes "a"/"b" → row `color` mint, `note` "a"; `firstShownPart` with [3] → the page-3 part, with [2,3] or [] → the page-2 part |
| `F029_AC5_brokenGroupsAreSingleRows` | same | The same table as `isLinkedPair`: each case gives one row per item |
| `F029_AC2_rowLabelForTwoPages` | `src/renderer/src/lib/highlight-order.test.ts` | `rowLabel(2, null, 3)` = "Pages 2–3"; with Effective-Java-like labels (13→"xii", 14→"xiii") = "xii–xiii · pages 13–14"; labels equal to numbers → "Pages 13–14" |
| `F029_AC4_pairIsOneQuoteUnderFirstPage` | `src/renderer/src/lib/highlights-markdown.test.ts` | 2 singles + pair (pages 2/3, note on part 1, the other part's note differs) → "3 highlights"; one `> part2 part3` quote under `## Page 2`; no `## Page 3` heading; colour line and note once (the first part's) |

**e2e** (`e2e/cross-page-highlights.spec.ts`, fixture `highlight-text.pdf`; each test ends with
0 blocked requests)

| Test | Asserts |
|---|---|
| `F029_AC1_pairSavedInOneSave_ltr` / `_rtl` | Open at page 2 ([2, 3]), drag S3 from page 2 to page 3, press `H`. The file has two items on pages 2 and 3 whose texts joined with one space equal `S3.text`, the same v4 `groupId`, and `schemaVersion` 1. `main.log` has one "added a pair" line and no S3 text. Then highlight S1 (key): its item has no `groupId` |
| `F029_AC2_panelOneRowCountJumpSelectsBoth` | Seed S1 and S2 as singles; make S3 as above. Open the panel: title "Highlights (3)"; `panelRows()` has 3 entries; the S3 row reads "Pages 2–3", its text is `S3.text`, and it has 2 `ids`. Go to page 4, click the row: current page 2, one or more `highlight-outline` on page 2 **and** on page 3, `selectedId` in the row's ids |
| `F029_AC3_colourNoteDeleteUndoActOnPair` | Make S3. Click the page-3 half, press `3` (Sky): both items in the file are Sky. `N`, type a note, `Escape`: the note is on both items; `highlightBoxes(2)` has `hasNote` and page 3's half doesn't. Resize to 800 px and go to page 3 (shown alone, Spec problem 1): the badge is on the page-3 part, and on clicking it the pill sits within page 3's box. `Delete`: neither item in the file; one "Highlight deleted." toast. Undo: both back with the same `groupId`, colour and note. Relaunch the same user data: two items, same `groupId`, both Sky, both noted. Run with `--repeat-each=3` |
| `F029_AC4_exportOneQuote` | Seed S1, S2 and the S3 pair (shared `groupId`, note on both). Export with `setNextSavePath`: the file says "3 highlights"; under `## Page 2` there is one quote with `S3.text`, then "*Sunny* — <note>" once; there is no `## Page 3`; the toast says 3 |
| `F029_AC6_limitPairRefusedToastOnce` | Seed 4,999 items on pages 1 and 4 (`sampleHighlight`). Open at 2, drag S3, `H`: exactly one limit toast; file bytes unchanged; store still 4,999. Run with `--repeat-each=3` |

AC-5 is unit only (spec test plan). Labels for AC-2 are covered by the `rowLabel` unit test; the
panel already passes the book's labels (F-010 AC-1 proves that wiring).

**Rewritten existing tests** (shape or superseded, none weakened): see Shared surfaces.

**e2e specs to run:** the feature's own spec plus the F-007, F-008, F-009, F-010, F-016 and F-017
specs (release doc), listed in `e2eSpecs`. `highlight-memory.spec.ts` runs only at the release
gate.

## 6. Dependencies
None. `randomUUID` from `node:crypto` is already used.

## 7. Risks and unknowns
- **5,000 highlights (F-010 AC-6, 1 s):** `groupHighlights` is one pass plus a map, and `rowsOf`
  caches it per array. Each layer looks rows up in O(1). Covered by the existing
  `F010_AC6_5000HighlightsFirstRowsWithin1s`; no spike.
- **Selected look across pages:** `selectedId` stays one id (the part that was clicked, or the
  row's first part on a jump), and the group is derived from it. So `getHighlightSelection()`
  keeps its shape. F-008's page-change deselect still runs before the jump's `select` (the order
  is unchanged).
- **Note editor on a pair:** it saves through `update(id)` with the id of the part it anchors
  to. Main changes both, so the editor's id can be either half. `updateSync` goes through the
  same `applyUpdate`, so an unload save changes both halves too.
- **Colours that differ** (an older build changed one half): the drawing and the panel use the
  first part's colour. A digit equal to that colour still sends an update when the stored
  colours differ, so the pair is brought back together.
- **Deleting both halves fast** (`Delete` on one half while the other half's removal is in
  flight): the deleter's `removing` set gets every id of the row, so the second delete does
  nothing.
- **Hidden neighbour pages:** the note badge on a page that isn't shown doesn't matter (it is
  hidden). `firstShownPart` falls back to `parts[0]`.

## 8. Shared surfaces

| What changes | Existing tests that rely on it (shape updates only) |
|---|---|
| `highlights:remove` → `Highlight[]` | `highlights.test.ts`: `F007_AC1_removeAndUnknownId`, `F007_AC4_changedBookRemoveIsNoopRestoreRefused` (`toBeUndefined()` → `toEqual([])`), `F007_AC6_newerVersionReadOnlyRefusesChanges`; `highlights-store.test.ts` `F007_AC1_removeAndRestoreUpdateAfterMain`; `delete-highlight.test.ts` (all four: the mock resolves `[H1]`, and Undo expects `restoreHighlights(KEY, [H1])`) |
| `highlights:restore(bookKey, items[])` | `highlights.test.ts`: `F007_AC1_restorePutsBackSameItem`, `F007_AC5_refusalsChangeNothingAndLogFieldReason`, `F016_AC5_restoreOverSizeCapRefused`, `F007_AC5_limitCountsValidItemsOnly`, `F007_AC7_logsNeverTextOrPath`, `F007_AC4_changedBookRemoveIsNoopRestoreRefused`, `F007_AC6_newerVersionReadOnlyRefusesChanges`, `F016_AC5_updateAndRestoreRefusedOnChangedAndReadOnly`; `highlight-notes.spec.ts` lines 219, 276, 293: **must pass `[item]`**, or they would be refused as "not an array" and stop proving the size-cap, changed and read-only branches |
| `highlights:update` → `Highlight[]` | `highlights.test.ts` `F016_AC2_updateKeepsOtherKeysAndNullDropsNote`, `F016_AC5_*`; `highlights-store.test.ts` `F016_AC2_*`; `highlight-notes.spec.ts` line 201 (`toMatchObject([{ id, color: 'mint' }])`) and 394–399 (timed helper); `highlight-colors.spec.ts` (awaits only) |
| Pair add from the action | `highlight-action.test.ts`: `F008_AC3_textSelectionAddsOncePerPage` becomes `F008_AC3_textSelectionAcrossPagesAddsOnePair` (one `addHighlightPair` call with the same two inputs: page, rects, text, colour); `F008_AC3_failedAddKeepsTheSelection` (one rejected pair call keeps the selection). `text-highlighter.spec.ts` `F008_AC3_acrossPagesTwoHighlights_*` still passes unchanged (still two items, one per page) |
| Panel rows fold pairs; `panelRows()` gains `ids` | `highlights-panel.spec.ts` `F010_Edge_splitHighlightGivesTwoRows` is rewritten as `F010_Edge_oldSplitPairWithoutGroupIdGivesTwoRows` (seed S3's two parts **without** `groupId` → two rows "Page 2" / "Page 3"); `highlight-order.test.ts` `F010_AC1_panelRowOfTextAndArea` and the F-016 `panelRowOf` tests (input `groupHighlights([h])[0]`, expected gains `ids`) |
| Export folds rows | `highlights-markdown.test.ts` F-017 AC-1 "split" case: unchanged, since those items have no `groupId` (still two quotes; fix the comment only) |
| `HighlightLayer` new prop `shownPages`; badge rule | `highlight-notes.spec.ts` / `highlight-colors.spec.ts` badge and colour checks on single highlights: unchanged behaviour |
| `e2e/helpers/highlights.ts` result types | Callers above |
| Start-up, `session.json`, input map, fakes in `test-utils/` | None |

Docs the main session updates at merge (the planner doesn't edit specs): F-008 AC-3 wording, the
F-010 edge line "split … two rows", the F-017 edge line "two quotes under two headings" (now
"pairs made before F-029"), and v0.4's table fix (Spec problem 5).
