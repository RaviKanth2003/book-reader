# Plan: F-022 Settings screen

Date: 2026-11-21 · Spec: `docs/features/F-022-settings-screen.md` (ready) · Release: v0.1b (order 6) · Tier: simple

## Spec problems

None block the work. Interpretations the plan makes, for the main session to confirm at Gate 2:

1. **"Focus returns to the Settings button" (AC-1) after `Ctrl+,`.** A native modal `<dialog>` returns
   focus to whatever had it before (for `Ctrl+,` that may be the page or the go-to box). The plan
   always focuses the toolbar's "Settings" button when the panel closes, as AC-1 words it.
2. **Where the `Ctrl+,` row goes.** The spec says F-004's Input map table; that table still shows the
   v0.1a rows (`Ctrl+Wheel` "does nothing"), because F-006's replacement is a Gate 2 spec edit that
   hasn't been applied yet. The main session adds the row to whichever table is current at Gate 2,
   and updates F-003's "session setting" text. The builder edits no spec.
3. **The 640 × 480 toolbar.** The toolbar already holds the Open button with text, the title, the
   zoom group, the theme group and the direction toggle with text labels. A seventh control may not
   fit on one row. The spec only demands the result; the plan lets the builder shrink visible text
   (step 7) while accessible names stay the same.
4. **`/L2R` has no fixture.** Only `rtl.pdf` carries a hint (`/R2L`). The `/L2R`-over-default-`rtl`
   edge case is proven by unit tests with the fake engine, not e2e.
5. **A hint that can't be read** (PDF.js rejects) is treated as no hint (`null`): the book opens in
   the default direction. The spec is silent; this never blocks opening a book.

## 1. Summary

After this feature the toolbar's right end has a "Settings" gear button; it and `Ctrl+,` open a
modal "Settings" dialog with three radio groups (Theme, Default zoom, Default reading direction)
that apply and save at once. `settings.json` gains `defaultDirection`. Every route that opens a book
(dialog, drop, second launch, F-026's reopen) now sets the reading direction before the first spread:
the book's own `/ViewerPreferences /Direction` hint, else `defaultDirection`. The toolbar's direction
toggle changes only the open book. A newer-version `settings.json` shows a note in the panel. The
panel sets F-006's `modalOpen`, so page, wheel, zoom keys and `Ctrl+O` do nothing while it is open.

## 2. Files

| File | New / change | Purpose |
|---|---|---|
| `src/shared/direction.ts` | new | `DefaultDirection`, `DEFAULT_DIRECTION`, `isDefaultDirection` (same shape as `shared/zoom.ts`) |
| `src/shared/direction.test.ts` | new | validator |
| `src/shared/ipc.ts` | change | `Settings` gains `defaultDirection: DefaultDirection` |
| `src/main/saved/app-files.ts` | change | a `defaultDirection` field (default `'ltr'`, `isDefaultDirection`) in both settings variants, and in both `rendererFields` lists |
| `src/renderer/src/lib/direction.ts` | new | pure `directionForBook(hint, defaultDirection)` |
| `src/renderer/src/lib/direction.test.ts` | new | unit tests |
| `src/renderer/src/pdf/engine.ts` | change | `EngineDocument.getViewerPreferences(): Promise<unknown>` (required) |
| `src/renderer/src/pdf/pdfjs.ts` | change | passes `pdf.getViewerPreferences()` through |
| `src/renderer/src/pdf/test-support/fake-engine.ts` | change | option `viewerPreferences` (a `Map`, a plain object, or `null`) and a way to make it reject |
| `src/renderer/src/pdf/types.ts`, `pdf-api.ts` | change | `PdfDocument.getDirectionHint()` |
| `src/renderer/src/pdf/pdf-api.test.ts` | change | hint mapping tests |
| `src/renderer/src/stores/settings-store.ts` | change | `setDefaultZoom`, `setDefaultDirection`; one private change helper shared with `setTheme`; default settings include `defaultDirection` |
| `src/renderer/src/stores/settings-panel-store.ts` | new | `{ open, openPanel(), closePanel() }`, so the toolbar button and `Ctrl+,` open the same dialog |
| `src/renderer/src/features/settings/index.ts` | new | the app's `settingsPanelStore` instance and `useSettingsPanel` hook (same split as `features/zoom/index.ts`) |
| `src/renderer/src/features/settings/settings-dialog.tsx` | new | the dialog (see Interfaces) |
| `src/renderer/src/features/settings/settings-button.tsx` | new | toolbar gear `IconButton`; holds the ref the dialog focuses on close |
| `src/renderer/src/features/open-book/book-opener.ts` | change | after `loadDocument`, reads the hint and applies the direction before `setOpen` (new dep `applyDirection`) |
| `src/renderer/src/features/open-book/book-opener.test.ts` | change | new dep in the fakes; new direction tests |
| `src/renderer/src/lib/input-map.ts` | change | `isSettingsKey(e)` |
| `src/renderer/src/app-events.ts` | change | `Ctrl+,` opens the panel (any focus, any state); `Ctrl+O` does nothing while `modalOpen`; new deps `openSettings()`, `modal` |
| `src/renderer/src/app-events.test.ts` | change | new deps; new tests |
| `src/renderer/src/app.tsx` | change | `<SettingsButton />` last in the toolbar, `<SettingsDialog />` once |
| `src/renderer/src/main.tsx` | change | wires `applyDirection` and the new `startAppEvents` deps |
| `src/renderer/src/features/open-book/toolbar.tsx`, `book-spread/direction-toggle.tsx` | change only if step 7's measurement needs it | narrow-width visible text |
| `src/renderer/src/lib/navigation.ts`, `navigation.test.ts` | change | backlog: remove dead `wheelToAction` and its test (`decideWheel` already has its unit tests) |
| `src/main/ipc/saved-ipc.test.ts`, `e2e/saved-files.spec.ts`, `features/themes/apply-theme.test.ts`, `stores/settings-store.test.ts` | change (tester) | whole-`Settings` literals gain `defaultDirection: 'ltr'` (typecheck and `toEqual`); a new field is correct, nothing weakens |
| `e2e/helpers/settings.ts` | new | `settingsButton`, `settingsDialog`, `openSettings`, radio locators, `writeSettingsFile` |
| `e2e/settings.spec.ts` | new | the feature's e2e |

No change to the preload, `ipc.ts` channels or `window.ts`: `saved:patch` already accepts any renderer field.

## 3. Interfaces

```ts
// src/shared/direction.ts
export const DEFAULT_DIRECTIONS = ['ltr', 'rtl'] as const
export type DefaultDirection = (typeof DEFAULT_DIRECTIONS)[number]
export const DEFAULT_DIRECTION: DefaultDirection = 'ltr'
export function isDefaultDirection(value: unknown): value is DefaultDirection

// src/shared/ipc.ts
export interface Settings { theme: Theme; defaultZoom: DefaultZoom; defaultDirection: DefaultDirection }

// src/renderer/src/lib/direction.ts  (ReadingDirection from lib/spreads)
/** The book's own hint wins; no hint → the default. */
export function directionForBook(hint: ReadingDirection | null, defaultDirection: ReadingDirection): ReadingDirection

// src/renderer/src/pdf/engine.ts
interface EngineDocument { getViewerPreferences(): Promise<unknown> }  // PDF.js: Map | object | null
// src/renderer/src/pdf/types.ts
interface PdfDocument {
  /** `Direction` R2L → 'rtl', L2R → 'ltr'; missing, 'None', non-string or a rejected read → null. */
  getDirectionHint(): Promise<'ltr' | 'rtl' | null>
}

// src/renderer/src/stores/settings-store.ts (added to SettingsState)
setDefaultZoom(zoom: DefaultZoom): void
setDefaultDirection(direction: DefaultDirection): void
// each: state changes at once, then patchSettings({ field }); the newest call wins (the existing
// latestPatch counter, now shared by all three setters); a failed save keeps the value, one warn
// naming the setting (never its value).

// src/renderer/src/stores/settings-panel-store.ts
export interface SettingsPanelState { open: boolean; openPanel(): void; closePanel(): void }
export function createSettingsPanelStore(): StoreApi<SettingsPanelState>

// src/renderer/src/features/open-book/book-opener.ts
interface BookOpenerDeps {
  /** Sets the reading direction for the book about to open: hint, else the settings default. */
  applyDirection(hint: 'ltr' | 'rtl' | null): void
}
// main.tsx: applyDirection = (hint) => readingDirectionStore.getState().setDirection(
//   directionForBook(hint, settingsStore.getState().settings.defaultDirection))

// src/renderer/src/lib/input-map.ts
/** Ctrl + ',' with no Alt, Shift or Meta. */
export function isSettingsKey(e: { key: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }): boolean

// src/renderer/src/app-events.ts (AppEventsDeps gains)
openSettings(): void
modal: ModalStore   // Ctrl+O returns early while modalOpen
```

**Dialog behavior** (`settings-dialog.tsx`):
- A native `<dialog>` (`showModal()` in an effect when `open` becomes true). `--radius-lg`,
  `--surface-raised`, title "Settings" (`aria-labelledby`), a "Close" button at the bottom, no Save.
- Three `<fieldset>` + `<legend>` radio groups: "Theme" (Light, Sepia, Dark), "Default zoom" (Fit
  spread, Fit width), "Default reading direction" (Left to right, Right to left, plus the help
  text). Controlled by `useSettings`, so the panel always shows the current store values (AC-2's
  toolbar-then-reopen case needs no extra code). Radios call the store setters.
- The first radio has `autoFocus`. The `close` event (Escape, the Close button, `dialog.close()`)
  calls `closePanel()`, sets `modalOpen` false, and focuses the Settings button (Spec problem 1).
  `modalOpen` is set true when shown and false on unmount too.
- Read-only note at the top with a `--warning` icon when `settings.readOnly`, exactly: "settings.json
  was made by a newer version of Book Reader. Changes here apply until you close the app and won't
  be saved."
- Closed dialogs are `display: none`, so they are out of the accessibility tree; the dialog is
  mounted once in `App` and does nothing until opened.

## 4. Steps

Each step leaves `typecheck`, `lint` and `test` green, apart from the tester's failing AC tests.

1. **Saved field.** `shared/direction.ts`, `Settings.defaultDirection`, the field in
   `app-files.ts`, store default. *ACs:* AC-3. *Check:* `shared/direction.test.ts` and the updated
   settings literals.
2. **`directionForBook`.** *ACs:* AC-3, AC-4. *Check:* `lib/direction.test.ts`.
3. **Hint from PDF.js.** Engine, `pdfjs.ts`, fake engine, `getDirectionHint`. *ACs:* AC-4. *Check:*
   `pdf-api.test.ts`. Early check: read `rtl.pdf`'s hint once through `scripts/lib/pdfjs-node.mjs`
   and note the runtime shape (Map or object); see Risks.
4. **Store setters.** `setDefaultZoom`, `setDefaultDirection`, shared change helper. *ACs:* AC-2,
   AC-3, AC-5, AC-6. *Check:* `settings-store.test.ts`.
5. **Direction on open.** `applyDirection` dep; in `run()`, after `loadDocument` succeeds and before
   the "still latest?" check completes: `hint = await doc.getDirectionHint().catch(() => null)`,
   re-check `isLatest()` (a stale document is destroyed as now, and never touches the direction
   store), then `applyDirection(hint)` immediately before `setOpen`. Covers `open`, drop, second
   launch and `reopen`, which share `run()`. *ACs:* AC-3, AC-4. *Check:* `book-opener.test.ts`.
6. **Panel.** Panel store, dialog, button, `app.tsx`, `Ctrl+,` and the `Ctrl+O` guard in
   `app-events.ts`, `isSettingsKey`. *ACs:* AC-1, AC-2, AC-5, AC-6. *Check:* `input-map.test.ts`,
   `app-events.test.ts`, then the e2e.
7. **Toolbar at 640 × 480.** Measure with the e2e row first. If a control is clipped or wraps, hide
   the visible text of "Open" and of the direction toggle below a width (for example
   `max-[800px]:sr-only` on the label spans), keeping every `aria-label`/accessible name and the
   tooltips, so existing locators still match. *ACs:* UI row. *Check:* `F022_UI_*` e2e.
8. **Backlog cleanup.** Remove `wheelToAction` and its test. *Check:* `navigation.test.ts`,
   typecheck.
9. **e2e.** Write `e2e/settings.spec.ts`; run it and the covering specs (section 5).

## 5. Tests

Every e2e test ends by checking the main request log has 0 blocked requests (`expectBlocked`).
Direction e2e tests (AC-3, AC-4) run in both reading directions where the spec's wording allows.

**Owned e2e spec:** `e2e/settings.spec.ts`.

**Covering specs to run as well:** `navigation.spec.ts`, `book-spread.spec.ts`, `open-book.spec.ts`,
`reopen.spec.ts`, `zoom.spec.ts`, `zoom-input.spec.ts`, `themes.spec.ts`, `saved-files.spec.ts`,
`smooth-paging.spec.ts`, `app.spec.ts`.

**Tests that change on purpose (the tester edits them, the builder never does):**
- The `defaultDirection: 'ltr'` literals listed in section 2.
- Any F-001 / F-003 / F-004 test that sets the direction and then opens another book in the same
  session and expects the toggle to survive (learner decision 2026-11-21). The tester greps
  `e2e/` and `book-opener.test.ts` for a `setDirection` or toggle click followed by an `openPath`,
  a drop or a reopen; each one is rewritten to set the direction after the open, and listed in the
  tester's report. No assertion is loosened.
- `navigation.test.ts`: the `F004_AC4_wheelToAction` test goes with the dead function.

### Unit

| Test | File | Asserts |
|---|---|---|
| `F022_AC3_defaultDirectionValidator` | `shared/direction.test.ts` | `'ltr'` and `'rtl'` pass; `'up'`, `'LTR'`, `''`, 1, null, undefined fail |
| `F022_AC3_directionForBookTable` | `lib/direction.test.ts` | (null, ltr) → ltr; (null, rtl) → rtl; (rtl, ltr) → rtl; (ltr, rtl) → ltr (the `/L2R` edge case) |
| `F022_AC4_getDirectionHintMapping` | `pdf/pdf-api.test.ts` | fake engine: `Map` and plain-object preferences with `R2L` → rtl, `L2R` → ltr; `None`, `'weird'`, a number, a missing key, `null` preferences → null |
| `F022_AC4_getDirectionHintRejectionIsNull` | `pdf/pdf-api.test.ts` | a rejecting `getViewerPreferences` → null, no throw |
| `F022_AC2_setThemeStillPatchesAtOnce` | `stores/settings-store.test.ts` | the refactored helper keeps F-005's behavior (existing tests stay and pass; this one adds a theme and a zoom change started back to back: both survive) |
| `F022_AC5_setDefaultZoomUpdatesThenPatches` | `stores/settings-store.test.ts` | state changes before the patch resolves; `patchSettings` gets `{ defaultZoom }` only; a failed save keeps the value and warns once with no value in the message |
| `F022_AC3_setDefaultDirectionUpdatesThenPatches` | `stores/settings-store.test.ts` | same for `defaultDirection`; two quick changes: the newest wins even if the older answer arrives last |
| `F022_AC6_readOnlyKeptAfterChange` | `stores/settings-store.test.ts` | a patch answer with `readOnly: true` keeps the changed value and sets `readOnly` |
| `F022_AC3_openAppliesDirectionBeforeFirstSpread` | `features/open-book/book-opener.test.ts` | with the fake store: `applyDirection` is called with the hint after `loadDocument` and before `setOpen`; `rtl` hint → the direction store is `rtl` when `setOpen` runs |
| `F022_AC4_toggleChoiceDoesNotSurviveNextOpen` | `book-opener.test.ts` | direction store set to `rtl` by hand, then a book with no hint opens with default `ltr` → `ltr`; opening the same hinted book again → `rtl` |
| `F022_AC4_reopenAppliesDirection` | `book-opener.test.ts` | `reopen(saved)` with an `rtl` hint also calls `applyDirection('rtl')` before `setOpen` |
| `F022_AC4_supersededOpenLeavesDirectionAlone` | `book-opener.test.ts` | a stale open (a newer one started) never calls `applyDirection` and destroys its document |
| `F022_AC1_isSettingsKey` | `lib/input-map.test.ts` | Ctrl+`,` true; with Shift, Alt or Meta false; `,` without Ctrl false; Ctrl+`.` false |
| `F022_AC1_ctrlCommaOpensSettingsAnywhere` | `app-events.test.ts` | `Ctrl+,` calls `openSettings` and `preventDefault`s, also when the event target is a text input |
| `F022_AC1_ctrlOBlockedWhileModal` | `app-events.test.ts` | with `modalOpen` true `Ctrl+O` doesn't call `openWithDialog` and isn't prevented-as-handled; with false it does (F-001's test stays) |
| `F022_AC3_invalidDefaultDirectionRejected` | `main/ipc/saved-ipc.test.ts` | `patch settings { defaultDirection: 'up' }` rejects and changes nothing; `'rtl'` is accepted; default is `'ltr'` |

### e2e (`e2e/settings.spec.ts`)

| Test | Fixture | Asserts |
|---|---|---|
| `F022_AC1_panelOpensClosesAndBlocksKeys` | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf | With no book: the "Settings" button opens a dialog titled "Settings" showing Light, Fit spread, Left to right, focus on the first radio; `Escape` closes it and focus is on the button. With the book open (`Ctrl+,`, also while the go-to box has focus): same; the Close button closes it. While open: `ArrowRight`, `PageDown`, a wheel and `Ctrl+=` leave the page and zoom unchanged, `Ctrl+O` shows no file dialog (the `dialog.ts` stub is not called), `getOpenBook().currentPage` unchanged; after closing, `ArrowRight` works again |
| `F022_UI_toolbarOneRowAt640x480` | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf | Window 640 × 480 with a book open: every toolbar button and group is inside the header's box, all on one row (equal vertical centers within 1 px), none clipped |
| `F022_AC2_themeFromPanelAndToolbar` | none | Choosing Dark in the panel sets `<html data-theme="dark">` at once and the toolbar's Dark button is pressed; with the panel closed, choosing Sepia in the toolbar, then reopening shows Sepia checked; after relaunch with the same `--user-data-dir`, Sepia is still used |
| `F022_AC3_defaultDirectionNextBookAndRestart` | DeepWork.pdf, java precisely.pdf | Default ltr, DeepWork open: choosing "Right to left" in the panel leaves the toggle on "Left to right" and the page layout unchanged; opening java precisely.pdf gives toggle "Right to left" and `←` moves forward; after relaunch the panel shows Right to left checked |
| `F022_AC4_bookHintBeatsDefaultAndToggleIsPerOpen` | rtl.pdf, DeepWork.pdf | Default ltr: rtl.pdf opens "Right to left"; switching the toggle to "Left to right" then opening DeepWork.pdf gives "Left to right"; opening rtl.pdf again gives "Right to left". Relaunch with `session.json` naming rtl.pdf as `lastBook` (F-026's reopen) and default ltr: the reopened book is "Right to left" |
| `F022_AC5_defaultZoomFitWidth` | two-pages.pdf, java precisely.pdf | Choosing "Fit width" with two-pages.pdf open leaves its `getZoom().mode` unchanged; opening java precisely.pdf gives `fit-width`; after relaunch the panel shows Fit width checked and a newly opened book is `fit-width` |
| `F022_AC6_newerSettingsFileIsReadOnly` | none | `settings.json` written before launch with `schemaVersion: 999`: the panel shows the exact note; choosing Dark applies at once; the file's bytes on disk are identical before and after (compared after a `flush`-safe wait of the existing helper) |

Counts: 16 unit/component rows, 7 e2e rows (23 tests).

## 6. Dependencies

None. `lucide-react` 1.70.0 should have a `Settings` icon (the gear); the builder checks the name
exists in 1.70.0 before using it (`Settings2` is the fallback).

## 7. Risks and unknowns

- **What `getViewerPreferences()` returns.** The pinned pdfjs-dist 6.5.438 types say
  `Map<any, any> | null`; older versions returned a plain object. `getDirectionHint` handles both
  and the fake engine tests both. The builder confirms `Direction` is `'R2L'` for `rtl.pdf` with the
  node helper in step 3 before building on it. Fixtures: FIXTURES.md says `rtl.pdf` has `/Direction /R2L`.
- **Toolbar at 640 px** (spec problem 3). Measured first (step 7); the fix keeps accessible names so
  `directionButton`, `zoomButton` and `themeButton` locators don't change.
- **Locator clashes.** The dialog has radios named "Light", "Fit width", "Left to right" and groups
  named "Theme", "Default zoom", "Default reading direction". The existing helpers look up
  `button` roles inside a group, and radios are not buttons, so they don't clash; a closed dialog is
  also out of the accessibility tree. If a locator turns out to match twice, the new helpers use
  `exact: true`, not renamed controls.
- **Changed behavior of the open flow.** The direction is now set on every open, which resets a
  hand-chosen toggle. This is the learner's decision (spec-review finding 2); the risk is a covering
  e2e that relied on persistence, handled by the tester list in section 5.
- **Hint read before `setOpen`.** One extra awaited PDF.js call per open; it reads only the catalog
  and is small. If it ever hangs, the book never opens, so `getDirectionHint` is the only new await
  in the flow and is covered by the rejection test (a hang is not expected: it is a catalog read).
- **Dialog focus and `modalOpen`.** If the dialog is closed by something other than its own events
  (the window is reloaded), `modalOpen` would stay true. The unmount cleanup and the `close` event
  both reset it; the renderer-crash reload also reloads the stores.
- **Team B overlap.** F-025 may also touch `app.tsx`, the toolbar and `main.tsx`; the merge of `main`
  into the branch before Gate 2 resolves any conflict by keeping both additions.
- **Timing.** Another team may run e2e at the same time. Nothing here is timing-based; report any
  timing-only failure as such.

## Backlog items tagged `→ F-022`

| Item | Handled |
|---|---|
| Use the PDF's own `/ViewerPreferences /Direction` hint | Handled: AC-4, steps 2, 3 and 5 |
| `wheelToAction` is dead code | Handled: step 8 |
| `quit-after-flush.ts` warning may not reach the file | No change: `log.ts` documents synchronous file writes, so the line is written before `app.exit(0)`. The builder confirms this in `log.ts` and ticks the item in the backlog |
| F-023 follow-ups: (1) the `__ELECTRON_LOG__` listener; (2) a minimized-then-closed maximized window | Deferred: neither touches the settings screen, and each needs its own test and a behavior decision. Stay in the backlog, retagged to the next release that touches `main/log.ts` / `window-state.ts` |
| Two e2e launches without test mode show windows | Deferred: needs a window-only switch; unrelated to this feature |
| ui-design `SKILL.md` still says scanned treatment is "decided in F-005" | Deferred to the learner: it is a learner-owned file (the plan writes no agent or skill files). One-line fix for the learner or main session: point to `tokens.md` (`--page-filter`, `--page-filter-scanned`) |
