# Plan: F-047 Next and previous highlight keys
2026-12-25, Team B planner

## Spec problems
None block the build and none need the learner. For the product-owner to note:
1. `release: v0.11` has no doc in `docs/releases/`; this plan uses the spec and ROADMAP.
2. ROADMAP's schedule table puts F-047 on Team B (as the spec does); its checklist line still says "Team A 1st".
3. As written, status `none` toasts "This book has no highlights yet.", and `none` is also the status after a failed
   highlights load, so the toast would be wrong then (no data risk). Built as written.

## 1. Summary
`J` / `K` select the next / previous highlight in the panel's order, with the panel open or closed, using F-010's
jump (page, select, reveal). Toasts at either end and on a book with none. One row-order source, started with the
highlights load, feeds both the panel and the keys. Renderer only; no IPC, saved data, CSS or new dependency.

## 2. Files
Create:
- `src/renderer/src/features/highlights-panel/row-order.ts`: the always-on row source (geometry reading moved here from `use-panel-rows.ts`).
- `src/renderer/src/features/highlights-panel/step-highlight.ts`: what one press does (injected deps, no DOM).
- `e2e/highlight-keys.spec.ts`, `features/highlights-panel/step-highlight.test.ts` (tester).

Change (all under `src/renderer/src`):
- `lib/highlight-order.ts`: `stepRow`.
- `lib/highlight-keys.ts`: `'next'`, `'previous'`, `highlightStatus`; add `J`/`K` to the header table.
- `lib/highlight-messages.ts`: the three toast texts.
- `features/highlights/app-highlights.ts` + `index.ts`: register and call the step handler.
- `features/highlights/use-highlight-input.ts`: pass `highlightStatus`, handle the two decisions.
- `features/highlights-panel/use-panel-rows.ts`: read geometries from the source.
- `features/highlights-panel/index.ts`: app instances; `startHighlightsPanel()` starts the source and registers the handler.

**Parallel run:** F-039 (in progress) changes `highlights-panel.tsx`, `jump.ts`, `jump-app.ts`, `main.tsx`,
`lib/input-map.ts`. This plan edits **none** of them, so the pair shares no app file. F-039 adds a `shownPages()`
getter to `jump.ts`; F-047 must not add its own (it reads `renderWindowStore.shown` instead).

## 3. Interfaces
```ts
// lib/highlight-order.ts (pure). rows are already in panel order.
export function stepRow(
  rows: readonly HighlightRow[], shownPages: readonly number[],
  selectedId: string | null, dir: 1 | -1
): { id: string } | 'end'
// selectedId in some row.ids -> the neighbour of that row, or 'end'.
// Otherwise (null or unknown): dir 1 -> first row with page >= shownPages[0];
// dir -1 -> last row with page <= shownPages[shownPages.length - 1]; none (or no rows) -> 'end'.

// lib/highlight-keys.ts
type HighlightKeyDecision = /* existing */ | 'next' | 'previous'
interface HighlightKeyContext { /* existing */ highlightStatus: 'loading' | 'none' | 'ok' | 'changed' }
// j/J and k/K are decided BEFORE the `!ctx.enabled` return (status 'none' must still toast):
// null if modalOpen, focus 'text', any of Ctrl/Alt/Meta, e.repeat, or highlightStatus 'loading'.
// Neither selection nor canChange is looked at.

// lib/highlight-messages.ts
export const LAST_HIGHLIGHT_MESSAGE = 'This is the last highlight.'
export const FIRST_HIGHLIGHT_MESSAGE = 'This is the first highlight.'
export const NO_HIGHLIGHTS_MESSAGE = 'This book has no highlights yet.'

// features/highlights-panel/row-order.ts
export function orderedRows(
  doc: PdfDocument | null, highlights: readonly Highlight[],
  geometries: ReadonlyMap<number, PageGeometry>
): HighlightRow[]   // merges knownGeometry(doc, page), then sortRows(rowsOf(highlights).rows, ...)
export function createRowOrderSource(deps: { books: OpenBookStore; highlights: HighlightsStore }): {
  store: StoreApi<{ doc: PdfDocument | null; geometries: ReadonlyMap<number, PageGeometry> }>
  rows(): HighlightRow[]   // [] unless status is 'ok' or 'changed' and a document is open
  start(): () => void      // follows both stores; returns the unsubscribe
}

// features/highlights-panel/step-highlight.ts
export function createHighlightStepper(deps: {
  books: OpenBookStore
  highlights: HighlightsStore
  rows(): readonly HighlightRow[]
  shownPages(): readonly number[]
  jump(id: string): void          // highlightJumper.jump
  toast(message: string): void
}): (dir: 1 | -1) => void

// features/highlights/app-highlights.ts (registry: avoids an import cycle, because highlights/index
// exports FloatingButtons -> use-highlight-input, and highlights-panel imports highlights/index)
export function setHighlightStepHandler(handler: (dir: 1 | -1) => void): void
export function stepHighlight(dir: 1 | -1): void   // no-op until registered
```
`usePanelRows(doc, highlights)` keeps its signature; `highlights-panel.tsx` is not touched.

## 4. Steps
1. **`stepRow` and the messages** (AC-1 to AC-4). Check: unit table, typecheck.
2. **Keys**: `decideHighlightKey` (AC-5, AC-7). `highlightStatus` is required, so pass `state.status` in
   `use-highlight-input.ts` in this step and ignore `'next'`/`'previous'` until step 4. Check: unit.
3. **Row source** (AC-6, spec Decisions 6). Move `useGeometries`' logic into `row-order.ts`, keeping at most 4
   requests at a time and one update per 50 ms. It runs off the highlights store (so it starts at load): read only
   the missing pages, drop the found map when the document changes, ignore late answers (token). `usePanelRows`
   reads the source's geometries (only when `state.doc === doc`) and calls `orderedRows`, then `panelRowOf`.
   `rows()` calls the same `orderedRows`. Create it in `index.ts`, start it in `startHighlightsPanel()`.
   Check: `highlights-panel.spec.ts` stays green.
4. **Stepper and wiring** (all ACs). In order: return if `books.loading !== null` or status `'loading'`; no rows ->
   toast none; `stepRow` `'end'` -> toast first/last by `dir`; else, if `editingNoteId !== null`,
   `closeNoteEditor()` (as a page change does; the unmount saves the draft), then `jump(id)`.
   App instance in `index.ts`: `shownPages` = `renderWindowStore.getState()` `.shown` when its `doc` is the open
   document and it is non-empty, else `[currentPage]`; `toast` = `noticesStore.push('info', m, { timeoutMs: 4000,
   group: 'highlight-step' })`. Register it with `setHighlightStepHandler`; the hook calls `stepHighlight(1 | -1)`.
   Check: `highlight-keys.spec.ts`.

`J`/`K` never call `setCurrentPage` or `jumpToPage`. Nothing is logged by the new code.

## 5. Tests
Unit:
- `F047_AC1_AC4_stepRowTable` (`lib/highlight-order.test.ts`): middle; each end; nothing selected on a spread with
  and without highlights, both directions; a pair; a pair by its second part's id; two highlights on a rotated
  page ordered by `sortRows` with and without geometry; empty list; unknown selected id.
- `F047_AC5_keyRules` (`lib/highlight-keys.test.ts`): `j J k K`, Shift; Ctrl/Alt/Meta, repeat, text focus,
  `modalOpen`, `loading` -> null; button focus, `none`, `changed`, read-only, no selection -> decides.
  Also add `highlightStatus: 'ok'` to the file's `READY`.
- `F047_edge_stepClosesTheNoteEditor` (`step-highlight.test.ts`): editor open on A, step -> `closeNoteEditor`
  called, then `jump(B)`; on `'end'` the editor stays. (Guards an unsaved note.)

E2e, `e2e/highlight-keys.spec.ts`, one per AC, items written with `writeHighlightsFile`; selected id from
`getHighlightSelection`, history from `jumpHistory`. Assertions are the spec's AC text:
| Test | Fixture | Asserts |
|---|---|---|
| `F047_AC1_nextWalksTheBook` | `outline.pdf` | A, B, C, D and spreads; fifth press: D stays, one last toast |
| `F047_AC2_previousWalksBack` | `outline.pdf` | C, B, A; first toast; five more presses, still one |
| `F047_AC3_startsFromTheShownSpread` | `outline.pdf` | from [4, 5], [6, 7], [1], both keys |
| `F047_AC4_selectionIsUsableAndAPairIsOneStop` | `highlight-text.pdf` | three stops, both parts drawn; `3`, `N`, `Delete`, next `J`; from the page-3 part to S4 |
| `F047_AC5_keyRules` | `outline.pdf`, `links.pdf`, `rtl.pdf` | Shift, Ctrl, Alt, go-to input, button and panel row, repeat, settings open, link question, no book, RTL order |
| `F047_AC6_backZoomPanelAndReadOnly` | `outline.pdf` | history `[1]`, Back button, Alt+Left; reveal at 200%; panel row marked; schemaVersion 999 bytes identical |
| `F047_AC7_nothingToWalk` | `two-pages.pdf`, `highlight-text.pdf` | none and `changed` toast; load delay: inert, not queued; no highlight text, note or title in the log |

Run: `highlight-keys`, `highlights-panel`, `text-highlighter`, `highlight-notes`, `highlight-colors`,
`cross-page-highlights`, `back-after-jump`, `highlight-memory`.

## 6. Dependencies
None.

## 7. Risks and unknowns
- Geometry is now read at every load of a book with highlights, not only when the panel opens. pdf/ cleans each
  page after the read and caches the result, so the cost is small; `highlight-memory.spec.ts` checks it.
- `renderWindowStore.shown` is published in an effect after a page change. Selected-highlight steps don't use it;
  the start rule does, so e2e waits for the shown spread before pressing.
- F-048 changes the panel's rows next: the source holds only geometries and order, no filter, so a colour filter
  stays in the panel and the keys keep walking everything (Decisions 4).
- Gate 2 (not this build): Input map rows in F-004 and `v0.2.md`, the F-010 and F-039 lines.

## 8. Shared surfaces
- **`HighlightKeyContext`** gains a required field: `lib/highlight-keys.test.ts` (`READY`; test
  `F008_AC7_highlightKeysFollowFocusRules` and the others that use it). No behaviour of existing keys changes.
- **Panel row order** now comes from the shared source: `e2e/highlights-panel.spec.ts`,
  `e2e/cross-page-highlights.spec.ts`, `e2e/highlight-colors.spec.ts`, `e2e/highlight-notes.spec.ts` (rows via
  `hookRows`/`domRows`). Expected to stay green unchanged.
- **Start-up:** `startHighlightsPanel()` also starts the source (geometry reads at load). `main.tsx` unchanged.
- Test hook, e2e helpers, fakes, session, input map file: none.

## Backlog
No item is tagged `→ F-047`. The spec's Out list is already one untagged line (2026-12-20).
