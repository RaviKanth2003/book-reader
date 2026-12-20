# Plan: F-043 Evening theme by the clock

Date: 2026-12-20. Spec: `docs/features/F-043-evening-theme.md` (status `ready`). Release: v0.10 Reading
comfort (no release doc; `ROADMAP.md`, `docs/reviews/po-decisions-v0.10.md`). Depends on F-005, F-022,
F-023, F-033 (all done). Tier: simple to ordinary; one small `src/main` change.

## Spec problems
None that block. Two small notes for the product-owner (neither changes an AC):
1. **The link question dialog** (F-028) gets its theme from main (`src/main/index.ts:301`,
   `theme: () => files.settings.get().data.theme`). In the evening it would show the daytime theme while
   the page shows the evening one. The spec is silent. Plan: leave it as is (out of F-043's file list);
   added to `docs/backlog.md` as `→ (unassigned)`. Proposal if wanted later: main passes
   `shownTheme(settings, localMinutes(now), null)` (main can't know the memory-only override).
2. **Tooltip "(until 07:00)"** (UI) is read as: the toolbar button tooltips get the suffix only when the
   evening is active **and** an override is set; text uses `eveningTo` as saved (`HH:MM`).

## Backlog items `→ F-043`
None (grep `→ F-043` in `docs/backlog.md`: no hits; the two lines that mention F-043 are `→ (unassigned)`
Out-of-scope notes and stay). One new line added for note 1 above.

## 1. Summary
After F-043 a reader can set "Evening theme" (Off / Sepia / Dark, From 20:00, To 07:00) in Settings.
One pure rule, `shownTheme`, in `src/shared/themes.ts` decides which theme is shown for this PC's clock;
main uses it for the window colour before the first paint, the page uses it for `<html data-theme>`.
The page re-checks at start, on every setting change, on focus / visible, and every minute. A pick in the
toolbar during the evening is a memory-only override cleared at each boundary and when an evening
setting changes. Settings -> Theme keeps editing `settings.theme` and explains itself in the evening.

## 2. Files
Create:
- `e2e/evening-theme.spec.ts` (the feature's e2e spec; helper functions local to it, or
  `e2e/helpers/evening.ts` if reused)

Change:
- `src/shared/themes.ts`: rule + validators + `windowBackground(settings, minutesOfDay)`
- `src/shared/themes.test.ts`: new unit tests; existing `F033_AC1_windowBackground*` calls get the new
  required second argument (`12 * 60`, evening Off by default so results are unchanged)
- `src/shared/ipc.ts`: `Settings` gets three fields (optional, like `ocr` and `searchSite`, so older test
  stubs still type-check; main always sends them)
- `src/main/saved/app-files.ts` (+ `app-files.test.ts`): three `FieldSpec`s, in the test-mode list, the
  normal list and both `rendererFields` lists; `SettingsFile` needs no extra type
- `src/main/index.ts` line 276: `windowBackground(files.settings.get().data, localMinutesOfDay(new Date()))`
- `src/renderer/src/stores/settings-store.ts` (+ `settings-store.test.ts`): override, minutes, setters
- `src/renderer/src/features/themes/apply-theme.ts` (+ `apply-theme.test.ts`): apply the shown theme, own
  the checks
- `src/renderer/src/features/themes/theme-control.tsx`: show the shown theme, route clicks, tooltip suffix
- `src/renderer/src/features/settings/settings-dialog.tsx`: Evening row, time fields, daytime Theme row
- `src/renderer/src/main.tsx`: only if the check needs its `target` arguments passed (one line)
- `docs/backlog.md`: the link-dialog line
No preload, no IPC, no CSS, no dependency. Does **not** touch `toolbar.tsx`, `web-guards.ts`,
`window.ts`. Shared with v0.9 (Team C): only the `Settings` block of `src/shared/ipc.ts` (different block
from `BookState`/api list). Does not overlap F-041 (`toolbar.tsx`) or F-045.

## 3. Interfaces
```ts
// src/shared/themes.ts
export const EVENING_THEMES = ['off', 'sepia', 'dark'] as const
export type EveningTheme = (typeof EVENING_THEMES)[number]
export const DEFAULT_EVENING_THEME: EveningTheme = 'off'
export const DEFAULT_EVENING_FROM = '20:00'
export const DEFAULT_EVENING_TO = '07:00'
export function isEveningTheme(value: unknown): value is EveningTheme
/** string "HH:MM", two digits each, 00:00..23:59 */
export function isClockTime(value: unknown): value is string
/** "20:30" -> 1230; assumes isClockTime */
export function minutesOf(time: string): number
/** local wall clock of a Date -> hours*60+minutes (0..1439) */
export function localMinutesOfDay(date: Date): number
export interface EveningSettings { eveningTheme?: unknown; eveningFrom?: unknown; eveningTo?: unknown }
/** Not off, from != to, and minutes in [from, to) (wraps midnight). Invalid or missing fields -> false. */
export function isEvening(settings: EveningSettings, minutesOfDay: number): boolean
export function shownTheme(
  settings: EveningSettings & { theme?: unknown },
  minutesOfDay: number,
  override: Theme | null
): Theme   // not evening -> settings.theme (invalid -> DEFAULT_THEME); evening -> override ?? eveningTheme
export function windowBackground(settings: { look?: unknown; theme?: unknown } & EveningSettings, minutesOfDay: number): string
```
`shownTheme` with `eveningTheme === 'off'` never reaches `eveningTheme` (isEvening is false first).

```ts
// src/shared/ipc.ts, Settings (added)
eveningTheme?: EveningTheme   // missing = 'off'
eveningFrom?: string          // missing = '20:00'
eveningTo?: string            // missing = '07:00'
```
```ts
// settings-store.ts
export const eveningOf = (s: Settings): { theme: EveningTheme; from: string; to: string }  // defaults filled
interface SettingsState {
  themeOverride: Theme | null          // not saved
  minutesOfDay: number                 // the page's last clock reading, set by checkClock
  checkClock(minutesOfDay: number): void  // stores the time; clears override when isEvening flipped
  /** Toolbar pick: evening -> override (no save); otherwise setTheme. */
  pickTheme(theme: Theme): void
  setEveningTheme(v: EveningTheme): void; setEveningFrom(v: string): void; setEveningTo(v: string): void
}
export const shownThemeOf = (state: SettingsState): Theme   // shownTheme(state.settings, state.minutesOfDay, state.themeOverride)
export const eveningActiveOf = (state: SettingsState): boolean
```
`change()` (existing) clears `themeOverride` when `changes` has any of the three evening keys.
`setTheme` stays "Settings -> Theme": saves `settings.theme`, never touches the override.
`checkClock` keeps its own `lastEvening` flag in the store closure; when `isEvening` differs from it, it
sets `themeOverride: null` (boundary). The first call just records the flag.

```ts
// apply-theme.ts
export function startThemeSync(
  store: SettingsStore,
  root: { dataset: DOMStringMap },
  setTimer = defaultTimer,                 // unchanged: the 200 ms fade
  clock: {
    now(): Date
    every(callback: () => void, ms: number): () => void   // the 60 s check; default setInterval, cancel
    listen(onWake: () => void): () => void                // focus + visibilitychange (visible); default window/document
  } = defaultClock
): () => void
```
The fade timer parameter stays the 3rd argument, so the existing F-005 tests (which inspect `timers`)
are unaffected: the minute check uses `clock.every`, not `setTimer`. Start: `checkClock(now)` first,
then apply `shownThemeOf` (first apply is the first `data-theme`, never the daytime one). On every store
change apply `shownThemeOf(state)` (existing fade logic, same code path).

## 4. Steps (each leaves the project compiling)
1. **Rule and validators** in `src/shared/themes.ts` (+ `windowBackground` second arg; update the
   existing F033 calls). Serves AC-1, AC-4, AC-6. Check: `npm test -- src/shared/themes.test.ts`.
2. **Saved fields**: `Settings` fields in `ipc.ts`; `eveningThemeField` (`isEveningTheme`),
   `eveningFromField` / `eveningToField` (`isClockTime`) in `app-files.ts`, in all four lists. Update the
   whole-object `toEqual`s listed under Shared surfaces. Serves AC-6. Check: `app-files.test.ts`,
   `saved-ipc.test.ts`.
3. **Window colour**: `src/main/index.ts` passes `localMinutesOfDay(new Date())`. Serves AC-4. Check:
   typecheck.
4. **Store**: override, `minutesOfDay`, `checkClock`, `pickTheme`, evening setters, `shownThemeOf`,
   `eveningOf`. Serves AC-2, AC-3, AC-5. Check: `settings-store.test.ts`.
5. **Theme sync**: `startThemeSync` applies the shown theme, the minute check, focus / visible check,
   unsubscribe cleans all three. Serves AC-2, AC-4. Check: `apply-theme.test.ts`.
6. **Toolbar control**: highlighted button = shown theme; click -> `pickTheme`; tooltip suffix
   `(until HH:MM)` when evening active and override set. Serves AC-3.
7. **Settings dialog**: "Evening theme" `RadioGroup` (Off / Sepia / Dark) under Theme with the help text;
   From / To `type="time"` inputs (`step=60`, app Input look, labelled, only when not Off) -> setters;
   `Pick two different times.` when equal (shown only while the fields show); Theme row label
   `Theme (daytime)` + `{Dark|Sepia|Light} is shown until {To}.` while `eveningActiveOf`. A blank / invalid
   input value (cleared field) is ignored: the setter is called only when `isClockTime(value)`. Serves
   AC-5, AC-7.
8. **e2e spec** `e2e/evening-theme.spec.ts`, then `npm run typecheck`, `lint`, `test`, the feature's e2e
   plus covering specs (Section 8), `npm run check-ac -- F-043`.

## 5. Tests (12)
Naming: `F043_ACn_...` (spec's "AC-n").

| Test | File | Type | Fixture | Asserts |
|---|---|---|---|---|
| `F043_AC1_shownThemeTable` | `src/shared/themes.test.ts` | unit | none | the 11 table rows exactly (`shownTheme`) plus `isEvening` at 20:00 / 07:00 edges |
| `F043_AC4_windowBackgroundByTime` | `src/shared/themes.test.ts` | unit | none | both looks: Dark's `LOOK_BACKGROUNDS[look].dark` at 21:00, Light's at 12:00; evening Off ignores the time; `localMinutesOfDay` of a local Date |
| `F043_AC6_validators` | `src/shared/themes.test.ts` | unit | none | `isEveningTheme` (`off/sepia/dark` only, `light`/`purple`/non-string no); `isClockTime` (`00:00`, `23:59` yes; `24:00`, `25:99`, `7:00`, `07:0`, `07:00:00`, ` 07:00`, number no) |
| `F043_AC6_savedFieldsDefaultAndRejectBadPatch` | `src/main/saved/app-files.test.ts` | unit | none | stored `eveningTheme: "purple"` and `eveningFrom: "25:99"` -> defaults `off` / `20:00`, other fields kept, one log line per field naming only the field; `patchSaved`-style `checkPatch` of a bad value rejected `invalid-value`, a good one accepted; defaults when absent |
| `F043_AC3_overrideRules` | `src/renderer/src/stores/settings-store.test.ts` | unit | none | evening: `pickTheme` sets override, no `patchSettings`, shown = pick; daytime: `pickTheme` patches `theme`; a boundary `checkClock` (both directions) clears it; each of the three evening setters clears it; `setTheme` leaves it |
| `F043_AC2_themeSyncSwitchesByClock` | `src/renderer/src/features/themes/apply-theme.test.ts` | unit | none | fake clock + `every` + `listen`: first apply is the shown theme at start-up (evening start -> `dark` first); crossing 20:00 and 07:00 by the minute check sets `data-theme` with `themeFading`; a wake call re-checks; unsubscribe cancels the check and the listeners; `settings.theme` unchanged |
| `F043_AC2_switchesWhileReading` | `e2e/evening-theme.spec.ts` | e2e | `two-pages.pdf` | page clock installed at 19:59:30, theme Light, evening Dark 20:00-07:00: `runFor` past 20:00 -> `data-theme` `dark` within 60 s, canvases' `filter` equals Dark's `--page-filter`, current page unchanged, `settings.json` `theme` still `light`; past 07:00 -> `light`; reduced-motion run: no `data-theme-fading`; request log has only app files, `geolocation` permission check denied, log file lines hold no text beyond theme names and times |
| `F043_AC3_manualPickWinsUntilBoundary` | `e2e/evening-theme.spec.ts` | e2e | none | at 21:00 Dark shown; click Sepia: Sepia shown, control pressed on Sepia, `settings.json` `theme` `light`, still Sepia after a 60 s `runFor`; clock past 07:00 -> Light, past 20:00 next day -> Dark; evening Dark -> Sepia -> Dark in Settings clears a Sepia pick (Dark shown); at 12:00 a Sepia click saves `theme: "sepia"` |
| `F043_AC4_firstPaintIsEvening` | `e2e/evening-theme.spec.ts` | e2e | none | clock installed at 21:00, then page reload; a recorder (init script, MutationObserver on `<html>`) shows the first `data-theme` is `dark`, never `light` |
| `F043_AC5_settingsRowSavedAcrossRestart` | `e2e/evening-theme.spec.ts` | e2e | none | Off: no time inputs in the page; Sepia/Dark: inputs `value` `20:00` / `07:00`; change all three: shown theme follows the rule at once; restart: row shows same values and `settings.json` holds the three fields; keyboard: Tab/arrow/Space reach the radios and inputs with a visible focus ring |
| `F043_AC6_badStoredValuesAndReadOnly` | `e2e/evening-theme.spec.ts` | e2e | none | `settings.json` with `eveningTheme: "purple"`, `eveningFrom: "25:99"` before launch: row shows Off, one log line names each field, other saved settings used; a newer-version (read-only) file: changing the evening row applies for the session and the file is byte-identical |
| `F043_AC7_equalTimesAndDaytimeRow` | `e2e/evening-theme.spec.ts` | e2e | none | From = To: text `Pick two different times.` shows and Light stays shown at 21:00; evening active (21:00, Dark, 20:00-07:00): label `Theme (daytime)` and `Dark is shown until 07:00.`, choose Sepia there -> `settings.json` `theme: "sepia"`, Dark still shown; at 12:00 label `Theme`, no line |

AC-2 has a unit and an e2e row; AC-1..AC-7 each have a test, so
`check-ac` passes. Themes in all three, both looks (CLAUDE.md "visual tests in all themes"): the AC-2 e2e
checks Light, Dark; the AC-3 e2e visits Sepia; the AC-7 line is checked under Classic and Japanese by one
loop inside `F043_AC7_...` (no separate test). e2e spec owned: `e2e/evening-theme.spec.ts`.

## 6. Dependencies
None. (Playwright's page clock, `window.clock`, is already used in `e2e/highlights-export.spec.ts`.)

## 7. Risks and unknowns
- **Page clock and timers:** `setFixedTime` freezes time and fires no timers. AC-2/3 use
  `clock.install({ time })` then `runFor(ms)` so the one-minute interval fires; AC-4 installs at 21:00 and
  reloads so the first render is under the fake clock. If install-then-reload does not give a clean first
  render, fall back to `page.addInitScript` overriding `Date` before app code. Not a learner decision.
- **Fade vs. "first set":** the existing code fades only on a store change. The new first apply stays
  instant. A clock switch that comes from the interval changes store state (`minutesOfDay`) so it fades
  through the same path; this is why `checkClock` writes the time into the store.
- **Store churn:** writing `minutesOfDay` every minute notifies all subscribers once a minute. Cheap;
  `checkClock` skips the `set` when the value is unchanged (the focus/visible path often repeats).
- **Native time input:** read `value`, never the displayed text (spec review finding 2).
- **Boundary and the Settings dialog:** the dialog reads `eveningActiveOf`, so its Theme row text changes
  at the boundary with the rest.
- **Equal times:** `isEvening` is false, the message shows, values are still saved (the spec only says it
  is not applied).
- **Day-time `settings.theme` default** and `shownTheme` with an invalid `theme` fall back to Light, like
  `windowBackground` does today.
- **Log lines:** main logs only the field names for an invalid value (existing F-023 rule); no new log
  line is added by this feature.
- Merge: `src/shared/ipc.ts` shared with v0.9 (Team C), different block; rebase and re-run typecheck.

## 8. Shared surfaces
- **`Settings` shape / saved `settings.json`** gains three defaulted fields. Tests that assert the whole
  object and need the three fields added (`eveningTheme: 'off'`, `eveningFrom: '20:00'`,
  `eveningTo: '07:00'`): `src/main/ipc/saved-ipc.test.ts` (four `toEqual`s, lines ~107-133),
  `e2e/saved-files.spec.ts` (lines 31, 37, 48: the tests of F-023's get/patch), and any such assertion in
  `src/main/saved/app-files.test.ts` and `src/main/data/backup*.test.ts` (check with Grep for
  `searchSite: 'google'`). These are expected-value updates for the new defaults, not weakening.
- **`windowBackground` signature** (now needs `minutesOfDay`): `src/shared/themes.test.ts`
  `F033_AC1_windowBackground*` (calls get `12 * 60`); `src/main/index.ts` only caller.
- **`startThemeSync`**: `src/renderer/src/features/themes/apply-theme.test.ts` (F-005 tests; unchanged
  because the new 4th parameter has a default and the 3rd stays the fade timer). Caller `src/renderer/src/main.tsx`
  (no change needed with defaults).
- **Settings store state** (`themeOverride`, `minutesOfDay`): `settings-store.test.ts` asserts
  `settings` `toEqual` defaults (line ~34); the new fields live beside `settings`, not inside, so it stays.
- **Toolbar theme control** (`aria-pressed` follows the shown theme): `e2e/themes.spec.ts`
  (`F005_AC1_themeControl*`), `e2e/helpers/themes.ts` (`chooseTheme`, `themeButton`), `e2e/look.spec.ts`,
  `e2e/open-ui.spec.ts`, `e2e/render-ui.spec.ts`, `e2e/navigation.spec.ts`: all run with evening Off (the
  default), so unchanged.
- **Settings dialog**: `e2e/settings.spec.ts` (F-022 tests count radio groups / tab order; a new group
  under Theme may shift a count: builder checks `F022_AC1`/focus-order tests and updates only the
  expected list if the spec's new row is the cause, reporting it).
- **Start-up / session / test hook / input map / `e2e/helpers/*`**: none (no new hook, no key).
- **Run before reporting:** `e2e/evening-theme.spec.ts`, `e2e/themes.spec.ts`, `e2e/settings.spec.ts`,
  `e2e/saved-files.spec.ts`, `e2e/look.spec.ts`, plus unit suites.
