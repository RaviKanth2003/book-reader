# Plan: F-016 Highlight colors and notes

Date: 2026-11-22 (planner, Team B; tier ordinary) · Spec: `docs/features/F-016-highlight-colors-notes.md` (ready) · Release: `docs/releases/v0.4.md`

## Spec problems
None blocks the build. The plan settles these itself; the learner only needs to act if they disagree:
1. **Badge inside the blended layer.** The spec draws the badge "in the highlight layer ... like the rects". That layer has `opacity` 0.45/0.35 and `mix-blend-mode` (F-008), so a badge there would be see-through and multiplied. The plan draws badges as siblings of the layer, like the selected outline (not blended, `pointer-events: auto` on the badge only).
2. **Panel rows are fixed height (F-010 windowing, `ROW_HEIGHT_PX = 76`)** and cannot hold the note's 2 lines. The plan raises the one constant to 112 for every row (no variable-height windowing). Rows without a note get airier. If the learner wants denser rows, that is a later F-010 change.
3. **AC-5 "or any of them on a `changed` book".** F-007 (learner decision 4) lets `add` on a changed book start a fresh list after keeping the old file aside; it is not refused. The plan applies "refused on a changed book" to `update` and `restore` only, and keeps `add`'s F-007 behaviour (invalid color still refused).
4. **`Highlight` type.** The spec says `Highlight` gains `color?: string`, `note?: unknown` while `NewHighlight` gains `color?: HighlightColor`. Since `Highlight = NewHighlight & {...}`, the intersection would narrow the stored color. The plan builds `Highlight` from the old `NewHighlight` shapes (renamed `NewHighlightShape`) plus `color?: string; note?: unknown`.
5. **A badge click** lands inside a page box, so F-008's pointer handler would run its hit test and may deselect. The plan makes `use-highlight-input` ignore a pointerdown on a `[data-testid="note-badge"]` (as it already does for links).

Backlog: the only item tagged for F-016 ("cap `highlights:restore` at 32,768 characters") was already done in fast-lane batch-2: `withinSizeCap`, `MAX_RESTORE_SIZE` and the `restore` check exist, with tests `F016_AC5_withinSizeCapTable` and `F016_AC5_restoreOverSizeCapRefused`. Nothing left to handle or defer; `update` calls the same `withinSizeCap`. No backlog edit is needed.

## 1. Summary
After F-016 a highlight has an optional `color` (five names, Sunny default) and an optional plain-text `note` (1-2,000 characters). The "Highlight" pill shows five swatches; `1`-`5` and `H` use/choose the color, remembered as `highlightColor` in `settings.json`. A selected highlight can be recolored and noted (`N`, a note editor that autosaves 1 s after typing and on close). A note badge sits on the page, and F-010's rows get a color dot and the note's first 2 lines. Main gains `highlights:update` (per-book queue, size cap, `rejectOnSaveFailure`). Old files and odd stored values are kept unchanged and drawn as Sunny / without note. No `schemaVersion` bump.

## 2. Files
Create:
- `src/renderer/src/lib/highlight-color.ts` (+ `.test.ts`): `displayColor`, `displayNote`, `COLOR_LABELS`, `colorLabel`, `colorOfDigit`.
- `src/renderer/src/features/highlights/note-draft.ts` (+ `.test.ts`): the pure draft controller (timer injected).
- `src/renderer/src/features/highlights/note-editor.tsx`: the popover (thin view over the draft).
- `src/renderer/src/features/highlights/note-badge.tsx`: the badges of one page.
- `src/renderer/src/features/highlights/color-swatches.tsx`: the five swatch buttons (used by both pills).
- `e2e/highlight-colors.spec.ts`: AC-1, AC-2, AC-4, AC-6. `e2e/highlight-notes.spec.ts`: AC-3, AC-5, AC-7.
- `src/main/saved/app-files.test.ts`: the new settings field.

Change:
- `src/shared/ipc.ts`: `HIGHLIGHT_COLORS`, types, `highlightsUpdate` channel, `Settings.highlightColor`, `updateHighlight` in `BookReaderApi`.
- `src/preload/index.ts`: `updateHighlight`.
- `src/main/ipc/highlights-ipc.ts`: handler for `highlights:update` (same `fromPage` check) and its `removeHandler`.
- `src/main/highlights/highlight-rules.ts` (+ test): optional color on new items, `checkChanges`.
- `src/main/highlights/highlights.ts` (+ test): `update`.
- `src/main/saved/app-files.ts`: `highlightColor` field (both the test-mode and normal `createSavedFile`), added to `rendererFields`.
- `src/renderer/src/stores/settings-store.ts` (+ test): default and `setHighlightColor`.
- `src/renderer/src/stores/highlights-store.ts` (+ test): `update`, `editingNoteId`, `openNoteEditor`, `closeNoteEditor`.
- `src/renderer/src/features/highlights/highlight-action.ts` (+ test): optional color, remembers it.
- `src/renderer/src/features/highlights/app-highlights.ts`: wires `updateHighlight` and the action's color deps.
- `src/renderer/src/lib/highlight-keys.ts` (+ test): digits and `N`.
- `src/renderer/src/features/highlights/use-highlight-input.ts`: runs the new decisions; ignores a pointerdown on a badge.
- `src/renderer/src/features/highlights/floating-buttons.tsx`: swatches in both pills, "Add note"/"Edit note", renders the editor. Export `lastLineBox`, `rectsBox`, `pillPosition` for the editor.
- `src/renderer/src/features/highlights/highlight-layer.tsx`: per-rect `background-color: var(--highlight-<displayColor>)`; badges as siblings.
- `src/renderer/src/lib/highlight-order.ts` (+ test): `PanelRowData` gains `color` and `note`.
- `src/renderer/src/features/highlights-panel/panel-rows.tsx`, `src/renderer/src/lib/panel-window.ts` (`ROW_HEIGHT_PX` 112): dot and note.
- `src/renderer/src/features/highlights/text-range.ts`, `src/renderer/src/features/open-book/test-hook.ts`, `src/renderer/src/main.tsx`, `src/shared/e2e.ts`: hook fields (`color`, `hasNote`; `color`, `note`) and `updateHighlightViaStore`.
- `src/renderer/src/styles.css`: five `--highlight-<color>` tokens in three themes; `.highlight-rect` loses its fixed background.
- `.claude/skills/ui-design/tokens.md`: the per-theme values.
- `e2e/helpers/highlights.ts`: `updateViaPreload`, `updateViaStore`.
- `docs/click-through.md`: F-016 items (swatches, editor placement, badge look, row layout, dots in all themes).

## 3. Interfaces
```ts
// src/shared/ipc.ts
export const HIGHLIGHT_COLORS = ['sunny', 'mint', 'sky', 'pink', 'lavender'] as const
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number]
type NewHighlightShape =
  | { kind: 'text'; page: number; rects: HighlightRect[]; text: string }
  | { kind: 'area'; page: number; rects: HighlightRect[]; text?: never }
export type NewHighlight = NewHighlightShape & { color?: HighlightColor }
export type Highlight = NewHighlightShape & { id: string; createdAt: string; color?: string; note?: unknown }
export interface HighlightChanges { color?: HighlightColor; note?: string | null }
IpcChannel.highlightsUpdate = 'highlights:update'
interface Settings { /* ... */ highlightColor: HighlightColor }
interface BookReaderApi { updateHighlight(bookKey: string, id: string, changes: HighlightChanges): Promise<Highlight> }

// src/renderer/src/lib/highlight-color.ts
export const COLOR_LABELS: Record<HighlightColor, string>        // 'Sunny' ...
export function displayColor(h: Pick<Highlight, 'color'>): HighlightColor   // unknown -> 'sunny'
export function displayNote(h: Pick<Highlight, 'note'>): string | null      // not a 1-2000 char string -> null
export function colorOfDigit(key: string): HighlightColor | null            // '1'..'5'

// src/main/highlights/highlight-rules.ts
export const MAX_NOTE_LENGTH = 2000
export function checkChanges(value: unknown): RuleCheck<HighlightChanges>   // note \r\n -> \n before counting
// checkNewHighlight: optional `color` (one of five) copied into value; checkHighlight unchanged (lenient)

// src/main/highlights/highlights.ts
update(bookKey: unknown, id: unknown, changes: unknown): Promise<Highlight>
// order inside the queue: withinSizeCap(changes) -> checkChanges -> read-only -> changed-book -> unknown id
// refusal fields: null/'too-large', change key + reason, 'highlights'/'read-only', 'bookKey'/'changed-book', 'id'/'unknown-id'
// item = { ...stored }, color set, note set or `delete item.note` for null, every other key untouched
// await file.patch({ highlights }, { rejectOnSaveFailure: true }); log "updated (page N)" - never the note

// src/renderer/src/stores/highlights-store.ts
update(id: string, changes: HighlightChanges, bookKey?: string): Promise<Highlight>
// bookKey given (the editor keeps its own): sent for that book; the store changes only if still the open book
editingNoteId: string | null; openNoteEditor(id: string): void; closeNoteEditor(): void

// src/renderer/src/features/highlights/highlight-action.ts
highlight(color?: HighlightColor): Promise<void>   // color ?? deps.currentColor(); after all adds resolve
// deps gain currentColor(): HighlightColor and rememberColor(c: HighlightColor): void when a color was passed

// src/renderer/src/lib/highlight-keys.ts
type HighlightKeyDecision = 'highlight' | 'delete' | 'clear-selection' | 'deselect' | 'note' | { color: HighlightColor } | null
// digit: needs enabled, no modal, focus not text, no modifier, !repeat, canChange, and (hasSelection or selectedId)
// N: selectedId !== null, canChange, !repeat

// src/renderer/src/features/highlights/note-draft.ts
export interface NoteDraftDeps {
  bookKey: string; id: string; initial: string | null
  save(bookKey: string, id: string, changes: HighlightChanges): Promise<unknown>
  setTimer(fn: () => void, ms: number): unknown; clearTimer(handle: unknown): void
  onChange(state: { text: string; notSaved: boolean }): void
}
export interface NoteDraft { setText(text: string): void; close(): Promise<void>; readonly text: string; readonly notSaved: boolean }
export const NOTE_SAVE_DELAY_MS = 1000
// one save in flight; the newest text wins; empty -> { note: null }; text equal to the last saved sends nothing;
// a rejected save sets notSaved = true and keeps the text; the next setText or close() tries again

// src/renderer/src/lib/highlight-order.ts
interface PanelRowData { /* ... */ color: HighlightColor; note: string | null }
```

## 4. Steps
Each step leaves `typecheck` and the unit tests green.
1. **Shared types, color helpers.** `ipc.ts` types, `highlight-color.ts`. Serves AC-4. Check: `npm run typecheck`, unit.
2. **Main rules.** Color on `checkNewHighlight`, `checkChanges`. AC-1, AC-5. Check: rules tests.
3. **Main `update`, IPC, preload.** Handler, channel, `updateHighlight`. AC-2, AC-3 (null drops key), AC-5, AC-7. Check: `highlights.test.ts`.
4. **Settings field.** `Settings.highlightColor` in main (both variants, `rendererFields`) and `settings-store.setHighlightColor`. AC-1. Check: the two settings tests plus `e2e/settings.spec.ts`.
5. **Store `update` and action color.** `highlights-store.update`, `highlight-action` color, `app-highlights` wiring. AC-1, AC-2. Check: store and action tests.
6. **Tokens and layer.** Five tokens in three themes (builder picks values; the spike's numbers are the start), per-rect color, `tokens.md`. AC-4, AC-6. Check: view in the app; AC-6 later.
7. **Keys and swatches.** `highlight-keys`, `color-swatches`, both pills, `use-highlight-input`. AC-1, AC-2. Check: key tests; `e2e/text-highlighter.spec.ts` still passes (the "Highlight" button name is unchanged).
8. **Note draft.** `note-draft.ts` with tests. AC-3, AC-5. Check: unit.
9. **Note editor and badge.** Store editing state, `note-editor.tsx` (focus in the box, `maxlength` 2000, count from 1,800, "Not saved yet", Done, Escape and click-outside save and close, unmount flushes, own key handling stops `keydown` from reaching the window handlers), `note-badge.tsx`, page change closes the editor from `startSelectionWatch`. AC-3, AC-5, AC-7.
10. **Panel rows and hooks.** Dot (`role="img"`, `aria-label` color name), note lines, `ROW_HEIGHT_PX`, hook fields, `updateHighlightViaStore`. AC-2, AC-3. Check: `e2e/highlights-panel.spec.ts`.
11. **E2E specs.** The two spec files and helpers (the tester writes them before steps 5-10; listed last as they are checked last). Run: `highlight-colors`, `highlight-notes`, `highlights-panel`, `highlights-data`, `highlights-errors`, `highlight-kill`, `highlight-themes`, `text-highlighter`, `area-highlighter`, `settings`, `saved-files`.
12. **Click-through list** in `docs/click-through.md`.

## 5. Tests
Unit (Vitest), fixtures none:

| Test | File | Asserts |
|---|---|---|
| `F016_AC1_checkNewHighlightColor` | `highlight-rules.test.ts` | each of five accepted and copied; `'red'`, `3`, `null` refused with field `color` |
| `F016_AC4_checkHighlightKeepsAnyColorAndNote` | same | stored/restored items with `color: 'red'`, `note: 42` pass and the deep copy keeps them |
| `F016_AC5_checkChangesTable` | same | needs one key; unknown key; bad color; note of 0, 1, 2,000, 2,001 chars, non-string; `null`; `\r\n` counted as one |
| `F016_AC2_updateKeepsOtherKeysAndNullDropsNote` | `highlights.test.ts` | recolor keeps `id`, `rects`, `text`, `createdAt`, unknown keys; `note: null` removes the key; resolves with the item; file written |
| `F016_AC5_updateAndAddRefusals` | same | unknown id, unknown/missing bookKey, bad changes, 40,000-char note (`too-large`), changed book, read-only, `add` with unknown color, `restore` on read-only: each rejects, memory and file unchanged, one log line with field and reason, no note text in it |
| `F016_AC5_saveFailureRollsBackUpdate` | same | a failing save rejects and the old note stays in memory |
| `F016_AC4_displayColorAndNote` | `highlight-color.test.ts` | unknown color -> sunny; note 42, `''`, 2,001 chars -> null; valid note kept; `colorOfDigit` |
| `F016_AC1_digitAndNKeyDecisions` | `highlight-keys.test.ts` | digits with a selection and with a selected highlight, none otherwise; none in a text focus, modal, read-only, repeat; `N`; `Escape` unchanged |
| `F016_AC1_actionPassesColorAndRemembers` | `highlight-action.test.ts` | no color uses `currentColor()`; a given color goes into every add and is remembered after success only |
| `F016_AC1_setHighlightColorSaves` | `settings-store.test.ts` | default `'sunny'`; changes at once; patches `{ highlightColor }` |
| `F016_AC1_highlightColorFieldDefaultAndInvalid` | `app-files.test.ts` | default `'sunny'`; `'red'` falls back; the field is renderer-writable |
| `F016_AC2_updateChangesStoreOnlyAfterResolve` | `highlights-store.test.ts` | store unchanged while pending and after a rejection; replaced in place after resolve; a given `bookKey` of a closed book doesn't change the new book's list |
| `F016_AC3_draftDebounceCloseEmptyUnchangedNewestWins` | `note-draft.test.ts` | fake clock: 1 s after the last keystroke; close saves; empty -> `null`; unchanged sends nothing; one save in flight, newest text wins |
| `F016_AC5_draftKeepsTextWhenSaveRejects` | same | rejection: `notSaved`, text kept; next keystroke or close retries and clears it |
| `F016_AC2_panelRowCarriesColorAndNote` | `highlight-order.test.ts` | `panelRowOf` gives `color` and `note` (invalid -> sunny / null) |

E2E (Playwright, own specs `e2e/highlight-colors.spec.ts`, `e2e/highlight-notes.spec.ts`; each ends by checking 0 blocked requests, release criterion 12):

| Test | Fixture | Asserts |
|---|---|---|
| `F016_AC1_swatchHAndDigitPickColorAndSurviveRestart` | highlight-text.pdf [2,3], scanned.pdf | both directions inside the test: pill shows "Highlight" and five named swatches (Sunny current); Mint swatch -> `color: 'mint'` saved and `settings.json` `highlightColor: 'mint'`; select S2, `H` -> Mint; area on scanned page 2 + `4` -> Pink; relaunch: both drawn, `H` uses Pink |
| `F016_AC2_recolorKeepsEverythingElse` | highlight-text.pdf | selected pill shows five swatches, "Add note", "Delete highlight"; Sky swatch and `3` recolor; redrawn within 100 ms of the save resolving (measured in the page after `updateHighlightViaStore` resolves); file keeps `id`, `rects`, `text`, `createdAt`, `highlightColor` unchanged; panel dot `aria-label` "Sky" |
| `F016_AC3_noteTypeSaveCloseBadgePanel` | highlight-text.pdf | `N` and the button open the editor with focus in the box; "First line", `Enter`, "second line", wait 1 s -> saved `"First line\nsecond line"` with editor open; badge and panel's 2 note lines; `Escape` closes; badge click selects and reopens; clearing then closing removes the `note` key and the badge |
| `F016_AC3_deleteUndoKeysAndLimit` | highlight-text.pdf | delete a colored, noted highlight and Undo: both back; keys `H`, `1`, `N`, `Delete`, `→` typed in the box change nothing else; box stops at 2,000 characters; count shown from 1,800 |
| `F016_AC4_oldAndOddValuesDrawnAndKept` | DeepWork.pdf | v0.2-shape file: all Sunny, no badge; recolor one -> only it gains `color`; items with `color: 'red'` / `note: 42` drawn as Sunny without note and still `'red'` / `42` in the file after another change |
| `F016_AC5_failedNoteSaveKeepsDraft` | DeepWork.pdf | via preload: each refusal case of the spec's list rejects with nothing changed on disk (incl. 40,000-char note, `add` unknown color, `restore` over 32,768, changed and read-only files); then `.tmp` folder: one toast, editor open with the text and "Not saved yet", old note on disk; folder removed, next keystroke saves and the line goes |
| `F016_AC6_everyColorVisibleInEveryTheme` | one-page.pdf | 5 colors x Light/Sepia/Dark: F-008 AC-5's luminance (>= 0.05) and contrast (>= 4.5) checks; layer `background-color` equals the token. Reuses the helpers of `highlight-themes.spec.ts` |
| `F016_AC7_noteAndColorSurviveKill` | DeepWork.pdf p.20 | note `zebra-quartz-7 note` + Lavender; kill main 1 s after typing stops; relaunch: both there |
| `F016_AC7_thousandNotedUpdateTimeAndLogClean` | DeepWork.pdf | 1,000 highlights with 2,000-char notes (written by the test): `highlights:update` resolves within 500 ms; change, remove, send 2,001 chars (refused); `main.log` has neither `zebra-quartz-7` nor the book's full path |

Timing-sensitive new tests (AC-2's 100 ms, AC-7's 500 ms) run with `--repeat-each=3`. Tests = 15 unit + 9 e2e = 24.

## 6. Dependencies
None. Icons (`Check`, `StickyNote`, `AlertCircle`, `X`) exist in the installed lucide-react 1.70.0 (`alert-circle` is an alias of `circle-alert`; the builder may use either).

## 7. Risks and unknowns
- **AC-7 timing.** `update` rewrites the whole file: 1,000 x 2,000-char notes is about 2.5 MB, and `splitValid` deep-clones every item per call. Spike below; if it cannot meet 500 ms the fix is a design choice (keep valid items cached) or a relaxed limit, which is the learner's.
- **AC-6 colors.** Mint, Sky, Pink and Lavender have not been checked in the three themes (Dark uses `normal` blend at 0.35). Spike below; if one fails the contrast check with its listed hex, the builder tunes the per-theme value (the spec allows it); only a failure that tuning cannot fix is a learner decision.
- **Escape and keys in the editor.** The editor handles Escape itself (`preventDefault`, so the panel's `defaultPrevented` check and the library's skip it). `decideHighlightKey` already returns null for a text focus, and F-004's navigation ignores arrows in text inputs; the e2e test `F016_AC3_deleteUndoKeysAndLimit` proves it.
- **Click outside** closes the editor, but a click on a swatch, "Done" or the badge must not double-fire; the editor's outside check ignores its own root and the badge.
- **Save-on-close ordering.** Page change, Escape and book change all call `close()`; the draft keeps its `bookKey` so a late save goes to the old book. Unmount cleanup must call it once only.
- **Existing tests that depend on the pill or row size** (`highlights-panel.spec.ts` windowing counts) must keep passing without edits; report any that cannot.
- Per-theme hex values: start from `tokens.md` (Sunny `#FFD84D`, Mint `#7EE0B5`, Sky `#7CC7FF`, Pink `#FF9BC8`, Lavender `#C3B1FF`).
