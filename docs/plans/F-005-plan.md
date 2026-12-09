# Plan: F-005 Themes: Light, Sepia and Dark

Date: 2026-11-21 · Spec: `docs/features/F-005-themes.md` (ready) · Release: v0.1b (order 4)

## Spec problems

1. **AC-3 against the Dark scanned-page treatment (learner decision).** `FIXTURES.md` says 10 of 12
   sampled `DeepWork.pdf` pages have a text layer, so the book has image-only pages. The cover is
   the likeliest one. If one of the first 10 spreads holds a page F-024 calls `scanned`, AC-5 and
   learner decision (a) give it `--page-filter-scanned`, which only dims it
   (`brightness(0.7) contrast(0.95)`). A light scanned page stays far above a mean luminance of
   0.25, so AC-3 can't pass without making scans muddy, which is what decision (a) avoids.
   **Decided (learner, 2026-11-21): accepted as proposed; the spec's AC-3 is updated.** AC-3's ≤ 0.25 bound applies to pages whose kind is `text`. A `scanned` page on
   those spreads must have `--page-filter-scanned` (AC-5's rule), and its luminance is only
   recorded in the test output. The tester reads each page's kind through the hook first. If
   none of the 10 spreads holds a scanned page, nothing changes.
2. **"Mean luminance" isn't defined (clarification, no decision needed).** The plan uses WCAG
   relative luminance (linearized sRGB, weights 0.2126 / 0.7152 / 0.0722), averaged over every
   pixel of the page box's screenshot. It is the same formula AC-3's 4.5:1 contrast ratio uses.
3. **Built code (handled, no decision needed):** F-023's tests compare the whole settings view
   with `toEqual` (`e2e/saved-files.spec.ts:31,37`, `src/main/ipc/saved-ipc.test.ts:107,112,124`).
   Adding `theme` makes them fail, as the contract intends. The **tester** adds
   `theme: 'light'` to those expected objects in the test stage. That is an exact match, so no
   test gets weaker, and the builder never has to touch tests.

## 1. Summary

The toolbar gets a three-button "Theme" group (Light, Sepia, Dark) that sets `data-theme` on
`<html>` through a new renderer settings store, which F-006 and F-022 reuse. The choice is saved as
`settings.json → theme`. Main reads it before it creates the window, and the window's background
is that theme's `--bg`, so no Light frame shows. Page canvases get `--page-filter` (text pages) or
`--page-filter-scanned` (scanned pages, F-024's kind) once their kind is known, so a scanned page
never shows the inverted look first. No backlog item is tagged `→ F-005`.

## 2. Files

| File | Change |
|---|---|
| `src/shared/themes.ts` | **New.** `THEMES`, `Theme`, `DEFAULT_THEME`, `isTheme`, `THEME_BACKGROUNDS` (the three `--bg` values main and the CSS test share) |
| `src/shared/themes.test.ts` | **New.** Validator test, and a check that the shared `--bg` values equal `styles.css` |
| `src/shared/ipc.ts` | `Settings` becomes `{ theme: Theme }` (F-006 and F-022 add their fields later) |
| `src/main/saved/app-files.ts` | `theme` field `{ default: DEFAULT_THEME, isValid: isTheme }` in **both** `settings` branches (normal and test mode). Add `'theme'` to `rendererFields` |
| `src/main/window.ts` | `DEFAULT_BACKGROUND_COLOR = THEME_BACKGROUNDS.light`; the doc comment drops "F-005 passes" |
| `src/main/index.ts` | `backgroundColor: THEME_BACKGROUNDS[files.settings.get().data.theme]` |
| `src/renderer/src/stores/settings-store.ts` | **New.** Vanilla Zustand store with `load()` and `setTheme()` (Interfaces) |
| `src/renderer/src/stores/settings-store.test.ts` | **New.** Unit tests |
| `src/renderer/src/features/themes/apply-theme.ts` | **New.** `startThemeSync`: store → `dataset.theme`, plus the fade marker |
| `src/renderer/src/features/themes/apply-theme.test.ts` | **New.** Unit test |
| `src/renderer/src/features/themes/theme-control.tsx` | **New.** The toolbar group |
| `src/renderer/src/features/themes/index.ts` | **New.** The app's `settingsStore` wired to `window.bookReader` and `warn` |
| `src/renderer/src/main.tsx` | An async `start()`: `await settingsStore.getState().load()`, then `startThemeSync`, then the existing sequence (app events, test hook, `startLastBook`, render). The settings store is filled before the first render and before F-026's reopen |
| `src/renderer/index.html` | Remove `data-theme="light"` from `<html>` (risk R1) |
| `src/renderer/src/app.tsx` | `<ThemeControl />` before `<DirectionToggle />` in the toolbar's children |
| `src/renderer/src/features/page-canvas/page-canvas.tsx` | Canvas `filter` from the page's kind once rendered. The canvas is `invisible` until `state === 'rendered'` (risk R3) |
| `src/renderer/src/styles.css` | `--page-filter-scanned` in all three themes; a tuned Dark `--page-filter` if AC-3 needs it; the unlayered fade rule (risk R2) |
| `.claude/skills/ui-design/tokens.md` | Add a `--page-filter-scanned` row and the final Dark values (the spec says so) |
| `e2e/themes.spec.ts` | **New.** The feature's e2e spec |
| `e2e/helpers/themes.ts` | **New.** `chooseTheme`, token probes, `pageLuminance`, `contrastRatio` |
| `e2e/saved-files.spec.ts`, `src/main/ipc/saved-ipc.test.ts` | Tester only: expected settings views gain `theme: 'light'` (Spec problems 3) |

## 3. Interfaces

```ts
// src/shared/themes.ts
export const THEMES = ['light', 'sepia', 'dark'] as const
export type Theme = (typeof THEMES)[number]
export const DEFAULT_THEME: Theme = 'light'
export function isTheme(value: unknown): value is Theme       // exactly one of the three strings
/** Each theme's --bg, lower-case #rrggbb; styles.css must match (unit test). */
export const THEME_BACKGROUNDS: Readonly<Record<Theme, string>> =
  { light: '#f7f5ff', sepia: '#f4ecd8', dark: '#17141f' }

// src/shared/ipc.ts
export interface Settings { theme: Theme }

// src/renderer/src/stores/settings-store.ts
export interface SettingsState {
  settings: Settings          // starts as { theme: DEFAULT_THEME }
  readOnly: boolean           // from the last get/patch result; F-022 shows it
  loaded: boolean
  /** getSaved('settings') once. Never rejects: on failure → one warn (error name), defaults kept, loaded = true. */
  load(): Promise<void>
  /** Sets the theme at once, then patchSaved('settings', { theme }). */
  setTheme(theme: Theme): void
}
export interface SettingsStoreDeps {
  getSettings(): Promise<SavedResult<Settings>>
  patchSettings(changes: Partial<Settings>): Promise<SavedResult<Settings>>
  warn(message: string): void
}
export type SettingsStore = StoreApi<SettingsState>
export function createSettingsStore(deps: SettingsStoreDeps): SettingsStore
export function useSettings<T>(selector: (state: SettingsState) => T): T   // reads the app store

// src/renderer/src/features/themes/apply-theme.ts
/** Sets root.dataset.theme now and on every change. On a change (not the first set) it also sets
 *  root.dataset.themeFading, then removes it after 200 ms. Returns the unsubscribe. */
export function startThemeSync(
  store: SettingsStore,
  root: { dataset: DOMStringMap },
  setTimer?: (callback: () => void, ms: number) => () => void
): () => void

// src/renderer/src/features/themes/theme-control.tsx
export function ThemeControl(): React.JSX.Element
```

Rules for `setTheme`:
- The store changes at once, so the subscription repaints at once.
- A patch result is kept (`settings` and `readOnly`) only if no newer `setTheme` started after
  it. A counter does this, so a slow first answer can't turn Dark back into Sepia.
- A rejected patch writes one `warn` line with the error name, never the value, and the chosen
  theme stays for this session.
- A read-only `settings.json` resolves with `readOnly: true`. The theme still changes (edge case).

`ThemeControl`: `<div role="group" aria-label="Theme">` styled like `DirectionToggle`. It holds
three `Button size="sm"`, each with `variant={active ? 'selected' : 'ghost'}`, `aria-pressed`,
`aria-label` and `title` set to "Light", "Sepia" or "Dark", and only the lucide `Sun`, `Coffee`
or `Moon` icon (`aria-hidden`, `size-4`) inside. Native buttons already handle `Tab`, `Enter`
and `Space`. The F-004 input map ignores `Space` on a focused button.

PageCanvas filter: once `state === 'rendered'`, the canvas gets
`style.filter = kind === 'scanned' ? 'var(--page-filter-scanned)' : 'var(--page-filter)'`. It is
set in the same commit as `rendered` and `data-page-kind`. A theme change only changes the
variable, so nothing re-renders.

CSS:
- `--page-filter-scanned` is `none` in Light, `sepia(0.35) brightness(0.97)` in Sepia, and
  `brightness(0.7) contrast(0.95)` in Dark. Dark `--page-filter` starts at
  `invert(0.88) hue-rotate(180deg)`.
- Fade rule, unlayered so it beats utilities only while it applies:
  `@media (prefers-reduced-motion: no-preference) { html[data-theme-fading] *, …::before, …::after { transition-property: color, background-color, border-color, fill, stroke, box-shadow; transition-duration: var(--duration-fast); transition-timing-function: var(--ease-soft) } }`.
- `filter` is deliberately not transitioned.

## 4. Steps

1. **Shared theme constants.** Create `src/shared/themes.ts`. In `window.ts`, take
   `DEFAULT_BACKGROUND_COLOR` from it. AC-2. *Check:* typecheck; `themes.test.ts` passes.
2. **Main saves and applies `theme`.**
   - Add the field to both `settings` branches and to `rendererFields`.
   - Change `Settings`.
   - Make `index.ts` pass the saved theme's background.
   - AC-2. *Check:* typecheck. The unit tests pass once the tester's expectation update (Spec
     problems 3) is in.
3. **Settings store and start order.**
   - Create `settings-store.ts`, `features/themes/index.ts` and `apply-theme.ts`.
   - Make `main.tsx` use an async `start()` that awaits `load()` before everything else.
   - Remove `data-theme` from `index.html`.
   - AC-1, AC-2. *Check:* store and apply-theme unit tests. `npm start` opens in Light with no
     console errors. `reopen.spec.ts` still passes.
4. **Tokens and fade.** Add `--page-filter-scanned` and the fade rule to `styles.css`, and the
   row to `tokens.md`. AC-4, AC-5. *Check:* the `styles.css` comparison test.
5. **Theme control.** Add `ThemeControl` to the toolbar. AC-1, AC-2. *Check:* AC-1 and AC-2 e2e;
   the toolbar still fits on one row at 640 px (look at a screenshot).
6. **Page filters.** Add the kind-based filter and keep the canvas invisible until it is rendered.
   AC-4, AC-5. *Check:* AC-4 and AC-5 e2e, `page-canvas.spec.ts` and `smooth-paging.spec.ts`.
7. **Tune Dark.** Run AC-3. If it fails, adjust Dark's `--page-filter` (for example
   `invert(0.9)`), keep AC-3's contrast at 4.5:1 or more, and write the final values into
   `styles.css` and `tokens.md`. AC-3. *Check:* AC-3 e2e.

## 5. Tests

Unit tests (`npm test`):

| Test | File | Asserts |
|---|---|---|
| `F005_AC2_themeValidator` | `src/shared/themes.test.ts` | `isTheme` accepts the three themes; rejects `'purple'`, `'Dark'`, `''`, `null`, `1`, `{}` |
| `F005_AC2_backgroundsMatchStylesCss` | `src/shared/themes.test.ts` | Reads `src/renderer/src/styles.css` as text; each `html[data-theme='x']` block's `--bg` equals `THEME_BACKGROUNDS[x]` (case-insensitive) |
| `F005_AC1_setThemeAppliesAtOnceThenPatches` | `settings-store.test.ts` | After `setTheme('sepia')` the state is sepia synchronously; `patchSettings` was called with `{ theme: 'sepia' }` |
| `F005_AC2_loadUsesSavedThemeAndReadOnly` | `settings-store.test.ts` | `load()` puts the returned `{ theme: 'dark' }` and `readOnly` into the state; `loaded` is true |
| `F005_store_loadFailureKeepsDefaults` | `settings-store.test.ts` | `getSettings` rejects → `load()` resolves, theme `'light'`, `loaded` true, one warn naming the error and no value |
| `F005_store_patchFailureKeepsChoice` | `settings-store.test.ts` | Patch rejects → theme stays `'dark'`, one warn |
| `F005_store_olderPatchResultIgnored` | `settings-store.test.ts` | `setTheme('sepia')`, then `setTheme('dark')`; the sepia answer resolves last → the state stays `'dark'` |
| `F005_AC1_themeSyncSetsDataTheme` | `apply-theme.test.ts` | On start, `dataset.theme` is the store's theme with no `themeFading`. A change updates `dataset.theme` and sets `themeFading`, which the injected timer removes. The unsubscribe stops the updates |

E2e tests: `e2e/themes.spec.ts`, the spec this feature owns. Every test ends with
`expectBlocked(app, 0)`. Theme buttons are found with
`getByRole('group', { name: 'Theme' }).getByRole('button', { name })`. A token's computed value
is read through a probe element (`probe.style.backgroundColor = 'var(--surface)'`, or
`probe.style.filter = 'var(--page-filter)'`) so it is compared in the browser's own format, never
as a literal. Colors after a click are read with retrying assertions (`toHaveCSS` or
`expect.poll`) because of the 150 ms fade.

| Test | Fixture | Asserts |
|---|---|---|
| `F005_AC1_themeControlNoBook` | none | For Sepia, Dark and Light in turn: click → `<html data-theme>`, toolbar background = the `--surface` probe (for Sepia also exactly `rgb(251, 245, 230)`), `aria-pressed` true on that button and false on the other two. Keyboard: focus with `Tab` presses until a theme button has focus; `Enter` and then `Space` on the others select them |
| `F005_AC1_themeControlWithBookOpen` | Rahula | Book open at page 3. Click and `Space` select themes as above. After `Space` on a focused theme button, `getOpenBook().currentPage` is unchanged |
| `F005_AC2_sepiaSurvivesRestart` | none | Click Sepia → poll until `settings.json` holds `"theme": "sepia"`. Close and relaunch with the same `userDataDir`. Main's `getBackgroundColor()` equals `#F4ECD8` (case-insensitive), `data-theme="sepia"`, and the Sepia button is pressed |
| `F005_AC2_invalidThemeFallsBackToLight` | none | Before launch, write `settings.json` at schemaVersion 1 (same format as F-023's AC-4 test) with `theme: 'purple'`, `testA: 'kept'`. After launch: `data-theme="light"`, background `#F7F5FF`, `getSaved('settings').data.testA === 'kept'`, and a log line names `theme` but not `purple` |
| `F005_AC3_darkPagesAndInterface` | DeepWork.pdf | Dark, `reducedMotion: 'reduce'`. Spreads 1–10, starting at page 1 and pressing → 9 times. On each spread, wait until every shown page is rendered, take a screenshot of each page box, decode it with `@napi-rs/canvas`, and require mean relative luminance ≤ 0.25 (text pages; scanned pages per Spec problems 1). The toolbar background is the `--surface` probe and `main` is the `--reading-bg` probe. Luminances are written to `test-results/f005/ac3.json` |
| `F005_AC3_darkTextContrast` | one-page.pdf | Dark. Page box screenshot: background = median pixel luminance, text = 99.9th-percentile luminance; `(Lt+0.05)/(Lb+0.05) ≥ 4.5` |
| `F005_AC4_textPageFilterPerTheme` | two-pages.pdf | For each theme: both canvases' computed `filter` equals the `--page-filter` probe. The F-024 canvas log shows no new render after the switches (edge case: only the filter changes) |
| `F005_AC4_placeholdersUseThemeTokens` | two-pages.pdf, broken-page.pdf | For each theme: a MutationObserver installed before opening `two-pages.pdf` records the loading placeholder's background when it appears; it must equal the `--surface-raised` probe. Then `broken-page.pdf` page 7: error placeholder background = `--surface`, icon color = `--danger`. Screenshots go to `test-results/f005/` |
| `F005_AC5_mixedScannedFilters` | mixed-scanned.pdf | Dark, spread with pages 2–3: page 2's `filter` equals the `--page-filter` probe and page 3's equals the `--page-filter-scanned` probe; `data-page-kind` is `text` / `scanned` |
| `F005_AC5_scannedFirstPaintFilter` | scanned.pdf | Dark. A MutationObserver (attributes and subtree on the reading area, installed before opening) records every canvas's computed `visibility` and `filter` on each mutation. Paging through all 6 pages, every record with `visibility: visible` has the `--page-filter-scanned` value |

Other e2e specs the builder and reviewer run (they cover changed code): `saved-files.spec.ts`,
`reopen.spec.ts`, `page-canvas.spec.ts`, `smooth-paging.spec.ts` (without `@slow`),
`render-ui.spec.ts`, `open-ui.spec.ts` and `book-spread.spec.ts`.

## 6. Dependencies

None. The e2e helper decodes PNG screenshots with `@napi-rs/canvas` 1.1.0, already pinned as a
tooling devDependency (MIT). Icons come from the pinned `lucide-react` 1.70.0.

## 7. Risks and unknowns

- **R1 Light frame before the store loads.** `index.html` has `data-theme="light"` today, so the
  page would paint Light `--bg` before `getSaved` answers. Without the attribute, `var(--bg)` is
  undefined and `body` is transparent, so the window's `backgroundColor`, which is already the
  saved theme's, shows until `startThemeSync` sets the theme before the first React render.
  *Check:* AC-2 relaunch. Watching a Dark start by eye is enough.
- **R2 Fade against one-shot color reads.** Existing specs set `data-theme` directly and read
  colors once (`book-spread.spec.ts:238`, `navigation.spec.ts:578`, `open-ui.spec.ts`). A global
  transition would make them read mid-fade colors. The fade therefore applies only while
  `data-theme-fading` is present, and only a store change sets that. Direct attribute changes
  stay instant.
- **R3 Unfiltered pixels before the kind is known.** PDF.js draws straight into the visible
  canvas while the `animate-pulse` placeholder (opacity down to 0.5) covers it. In Dark, a white
  page would show through. Keeping the canvas `invisible` until `rendered` prevents this. *Check:*
  `page-canvas.spec.ts` and `smooth-paging.spec.ts`, since they watch canvas states.
- **R4 Token formats.** Comparing through a probe element avoids differences in how filter and
  color strings are written. `getBackgroundColor()` may return upper case: compare
  case-insensitively.
- **R5 Dark tuning.** By arithmetic, `invert(0.88)` turns a white page into about 0.12 sRGB,
  roughly 0.014 relative luminance, and black text into about 0.75. That should pass AC-3 with
  room to spare, so tuning is likely a no-op. Thin anti-aliased text on `one-page.pdf` at fit
  size could lower the 99.9th percentile. If so, report it rather than changing the percentile.
- **R6 Start-up delay.** Rendering now waits for one `saved:get` round trip (milliseconds).
  Notices and second-launch paths already wait in main's outbox, so nothing is lost while
  `start()` waits.
- The ui-design `SKILL.md` line "how photos and scanned pages are treated is decided in F-005"
  goes stale. The skill belongs to the learner, so the main session may update it after Gate 2.
  The builder doesn't.
