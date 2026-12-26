---
id: F-043
title: Evening theme by the clock
release: v0.10
status: done (review)
depends_on: [F-005, F-022, F-023, F-033]
---

Gate 1: decided by Fable (product-owner agent) in the learner's place on 2026-12-20
(`docs/reviews/po-decisions-v0.10.md`).
Gate 2: product acceptance by the product-owner agent, 2026-12-20: Accept (same file).

## User story
As a reader who reads "for long sessions, often in the evening" (product spec §3), I want the app
to switch to my evening theme at a time I choose and back in the morning, so that I get "a reading
theme that suits the time of day" (product spec §2, Vision) without switching by hand every evening
(idea 10 in `docs/reviews/feature-ideas-2026-11-29.md`; learner 2026-12-20: v0.10 "Reading
comfort", third in the list).

## Build order / shared files
- **v0.10 build order:** Team B: **F-043**, then F-045. Team A (after v0.9): F-041 → F-042 → F-044.
- **F-043 is the one v0.10 feature that can start while v0.9 is still building** (Team B is free;
  v0.9 runs on Team C alone). It needs nothing from v0.9 and touches none of v0.9's features. Its
  one shared file with v0.9 is `src/shared/ipc.ts`: F-043 adds three fields to the `Settings`
  interface (line 150), v0.9 changes the `BookState` types and the api list further down. Different
  blocks of one file; the planner confirmed a trivial merge (2026-12-20), so **Team B builds F-043
  while v0.9 builds**.
- **Files F-043 changes (checked by grep 2026-12-20):** `src/shared/themes.ts` (the pure rule, used
  by main and the page), `src/main/saved/app-files.ts` (three fields, in both the test-mode and the
  normal list, and in `rendererFields`), `src/main/index.ts` (line 276: `windowBackground` gets the
  time), `src/shared/ipc.ts` (`Settings`), `src/renderer/src/stores/settings-store.ts`,
  `src/renderer/src/features/themes/apply-theme.ts` (`startThemeSync` applies the shown theme, not
  `settings.theme`) and `theme-control.tsx`, `src/renderer/src/features/settings/settings-dialog.tsx`.
- **No preload change, no new IPC:** the fields travel through F-023's existing `patchSaved`.
- Beside F-041 (Team A, also toolbar and Settings button): F-043 changes `theme-control.tsx` and
  `settings-dialog.tsx`, not `toolbar.tsx`.
- No new dependency, no new CSS token.

## Scope
In:
- A setting "Evening theme": Off (default), Sepia or Dark, with a start and an end time (defaults
  20:00 and 07:00)
- During those hours the app shows the evening theme; outside them it shows my own theme
  (`settings.theme`, unchanged by this feature)
- A manual pick in the toolbar's theme control during the evening wins until the evening ends
- The switch happens while the app is open (with F-005's fade) and is already right when the app
  starts (window colour before the first paint)
- Everything from this PC's clock, in local time

Out (goes to `docs/backlog.md`):
- Sunset and sunrise times, location, time zone lookups, any network call (hard rule 1)
- Following the Windows light/dark setting or Night light (backlog 2026-11-21: one of the two, not
  both; the learner picked the clock)
- More than one time range, different times per weekday, a third "morning" theme
- Light as the evening theme (Decisions 4)
- Changing the look (Classic / Japanese) by the clock
- Brightness, warmth or custom colours (backlog 2026-11-21)
- Remembering a manual pick across a restart (Decisions 2)

## The rule
One pure function in `src/shared/themes.ts`, used by main and by the page:
`shownTheme(settings, minutesOfDay, override)`.
- `minutesOfDay` = local hours × 60 + minutes of this PC's clock (0 to 1439).
- **Evening** = `eveningTheme` is not `off` and the time is in `[eveningFrom, eveningTo)`: the
  start minute is in, the end minute is out. A range that passes midnight (20:00 to 07:00) is in
  when the time is at or after the start **or** before the end. Equal start and end: never evening.
- Not evening → `settings.theme`. Evening → `override` when there is one, else `eveningTheme`.
- **Override:** picking a theme in the **toolbar's theme control** during the evening sets the
  override (memory only) and does not change `settings.theme`. Outside the evening the same control
  sets `settings.theme`, as today. The override is cleared at every boundary (evening starts,
  evening ends), when the three evening settings change, and when the app closes. A boundary is
  seen as "evening or not" differing between two checks. A PC asleep from one evening into the
  next shows "evening" at both checks, so a second test closes that gap (backlog batch-19,
  2026-12-25; Decisions 7): when the last check was in the evening and the real time since it is
  at least the time that was left until the evening's end, the pick is cleared too. Two checks
  inside one evening keep the pick.
- **Settings → Theme** always shows and sets `settings.theme` (my daytime theme), also during the
  evening; then nothing changes on screen until the evening ends, and the row says why (UI).
- **When it is checked:** when the app starts, whenever a setting changes, when the window gets
  focus or becomes visible, and at least once a minute. So a boundary is noticed at most 60 s late,
  also after the PC slept or the clock was changed. Each check stores the clock reading in the
  settings store (`checkClock(minutesOfDay, at?)`; `at` is the moment of the check in epoch ms,
  used only for the slept-through end above; without it only the boundary test runs); the shown
  theme, the Settings rows and the toolbar pick all read that one stored time, so they always agree with each other (Decisions 6).
- A switch by the clock looks exactly like a manual one: `<html data-theme>` changes, with F-005's
  150 ms fade; the page being read stays where it is.

## Acceptance criteria
- AC-1 (the rule): Given the table below, then `shownTheme` returns the stated theme (unit test).
  | `theme` | `eveningTheme` | from–to | time | override | shown |
  |---|---|---|---|---|---|
  | light | off | 20:00–07:00 | 23:00 | none | light |
  | light | dark | 20:00–07:00 | 19:59 | none | light |
  | light | dark | 20:00–07:00 | 20:00 | none | dark |
  | light | dark | 20:00–07:00 | 00:00 | none | dark |
  | light | dark | 20:00–07:00 | 06:59 | none | dark |
  | light | dark | 20:00–07:00 | 07:00 | none | light |
  | sepia | dark | 13:00–15:00 | 14:00 | none | dark |
  | sepia | dark | 13:00–15:00 | 15:00 | none | sepia |
  | light | dark | 20:00–20:00 | 20:00 | none | light |
  | light | dark | 20:00–07:00 | 22:00 | sepia | sepia |
  | light | dark | 20:00–07:00 | 12:00 | sepia | light |
- AC-2 (it switches while I read): Given `two-pages.pdf` open, `theme` Light, evening theme Dark
  20:00–07:00 and the page's clock at 19:59:30, when the clock passes 20:00, then within 60 s
  `<html data-theme>` is `dark`, the page canvases have Dark's `--page-filter`, the current page is
  unchanged, and `settings.json` still holds `theme: "light"`. When the clock then passes 07:00,
  then within 60 s the theme is `light`. With reduced motion the change has no fade. Over these
  boundary crossings the request log holds no request to anything but the app's own files, no
  permission is asked (`geolocation` stays denied; `web-guards.ts` is untouched) and no log line
  holds anything but theme names and times (local only, hard rule 1).
- AC-3 (a manual pick wins until the boundary): Given the evening (clock 21:00, Dark shown), when I
  click "Sepia" in the toolbar's theme control, then Sepia is shown, the control shows Sepia,
  `settings.json` still holds `theme: "light"`, and Sepia stays through a one-minute check. When the
  clock passes 07:00, then Light is shown; when it passes 20:00 the next evening, then Dark (the
  override is gone). Given the evening with the Sepia pick shown, when I change `Evening theme` in
  Settings from Dark to Sepia and back to Dark, then Dark is shown (changing an evening setting
  clears the override). Given the daytime (clock 12:00), when I click "Sepia", then `settings.json`
  holds `theme: "sepia"` (today's behaviour, unchanged).
- AC-4 (right from the first paint): Given `settings.json` with `theme: "light"`,
  `eveningTheme: "dark"`, 20:00–07:00, then main's `windowBackground(settings, minutesOfDay)`
  returns Dark's `--bg` of the saved look at 21:00 (since F-052, 2026-12-25: `#000000` in both
  looks; no rule of this feature changed) and Light's at 12:00 (unit test, both looks),
  and `src/main/index.ts` passes the local time when it creates the window. Given an app start in
  the evening (e2e, page clock fixed at 21:00 before the app's first render), then the first
  applied `data-theme` is `dark` (never `light` first).
- AC-5 (settings row, saved): Given Settings open, then a row "Evening theme" offers `Off`,
  `Sepia`, `Dark`; with Off the two time fields are not in the page; with Sepia or Dark the "From"
  and "To" inputs have the `value` `20:00` and `07:00` on first use (the `value`, not the text
  Windows shows for it). Changing any of the three applies at once (the shown theme follows AC-1
  for the page's clock) and is saved: after a restart the row shows the same values and
  `settings.json` holds `eveningTheme`, `eveningFrom`, `eveningTo`. All three controls work by
  keyboard with the focus ring.
- AC-6 (saved data stays safe): `eveningTheme` accepts only `off`, `sepia`, `dark`; `eveningFrom`
  and `eveningTo` only a string `HH:MM` from `00:00` to `23:59` (two digits each). Given
  `settings.json` with `eveningTheme: "purple"` or `eveningFrom: "25:99"` written before launch,
  then that field gets its default (`off`, `20:00`, `07:00`), one log line names the field, and the
  other settings are used as saved (F-023's per-field rule). A `patchSaved` with a bad value is
  rejected by main (unit test). Given a read-only `settings.json` (newer version), then changes
  apply for the session and nothing is written. No `schemaVersion` bump.
- AC-7 (equal times, and the daytime row): Given From equal to To, then the text `Pick two
  different times.` shows under the fields and the evening theme is not applied. Given the evening
  is active (clock 21:00, Dark shown, From 20:00, To 07:00), then the Theme row's label reads
  `Theme (daytime)` and a line under it reads `Dark is shown until 07:00.` (the line names the theme
  on screen: after a toolbar pick of Sepia it reads `Sepia is shown until 07:00.`); choosing `Sepia` there
  saves `theme: "sepia"` and Dark stays shown. Outside the evening the label is `Theme` and there
  is no such line.

## Data and interfaces
- `settings.json` (renderer fields, `schemaVersion` 1 unchanged): `eveningTheme: 'off' | 'sepia' |
  'dark'` (default `'off'`), `eveningFrom: string` (default `'20:00'`), `eveningTo: string`
  (default `'07:00'`). Three flat fields, so each is validated and defaulted alone.
- `src/shared/themes.ts`: `EVENING_THEMES`, `isEveningTheme`, `isClockTime`, `minutesOf('HH:MM')`,
  `isEvening(settings, minutesOfDay)`, `shownTheme(...)`; `windowBackground(settings,
  minutesOfDay)`.
- Renderer: `settingsStore` holds `themeOverride: Theme | null` (not saved) and exposes the shown
  theme; `startThemeSync` applies the shown theme and owns the one-minute check (its timer is
  already injected, so the unit test drives it).
- **Tests set the time** with Playwright's page clock (`window.clock`, already used in
  `e2e/highlights-export.spec.ts`); no new test hook. Main's part is unit-tested with a passed-in
  time.
- No IPC, no preload change, no input-map key.

## UI
(Changed by F-061, 2026-12-25: in the Margin look the View menu's theme group shows `until 07:00` after a manual pick during the evening, where the toolbar control's tooltip shows it.)

- **Settings**, directly under the Theme row: a radio group `Evening theme`: `Off`, `Sepia`,
  `Dark` (the existing `RadioRow`), help text `Switches by this PC's clock. Nothing is looked up
  online.` When not Off, one line with two labelled time fields, `From` and `To` (native
  `type="time"`, the app's Input look, 1-minute steps).
- **Theme row during the evening:** label `Theme (daytime)` and the line `Dark is shown until
  07:00.` in the row's help style (`--text-muted`).
- **Toolbar theme control:** shows the shown theme. During the evening its tooltip adds
  `(until 07:00)` after a manual pick. No new button.
- No toast when the theme switches by the clock (a calm change; the fade is the feedback).
- Three themes, both looks, keyboard, reduced motion; follows the `ui-design` skill.

## Edge cases
- The app starts in the evening, or stays open over both boundaries: AC-4, AC-2
- The PC sleeps over a boundary, or the clock or time zone is changed: the next check (focus,
  visible, or the one-minute check) puts it right
- The PC sleeps from one evening into the next with a toolbar pick: the pick is cleared at the next
  check and the evening theme returns (batch-19)
- Daylight-saving change: the rule reads the wall clock, so a skipped or repeated hour only moves
  the switch by that hour. Not a rule, a backlog fix (code-review-batch-19.md finding 2): on the
  night the clocks go back, a pick can be cleared up to an hour early if the PC also slept
- Evening theme equal to my own theme: nothing changes on screen; allowed
- Settings open at the boundary: the dialog changes theme with the rest
- F-041 fullscreen: the same switch; no toast interrupts reading
- A page mid-render at the switch: the filter is CSS on the canvas (F-005), so no page is drawn
  again
- F-034 (Japanese look step 2, draft) reads the same `data-theme`: no clash
- Reading direction: not applicable (colour only)

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`shownTheme` table) | none |
| AC-2 | unit (`startThemeSync` with a fake timer and clock) + e2e (page clock over 20:00 and 07:00; canvas filter; saved theme unchanged; request log, permissions, log lines) | `two-pages.pdf` |
| AC-3 | e2e (pick in the evening, boundary clears it, a settings change clears it; pick in the daytime saves) | none (no book needed) |
| AC-4 | unit (`windowBackground` with a time, both looks) + e2e (first `data-theme` with the clock fixed at 21:00) | none |
| AC-5 | e2e (Settings row, input values, restart, keyboard) | none |
| AC-6 | unit (validators, `checkPatch`) + e2e (bad stored values, read-only file) | none |
| AC-7 | e2e (equal times message; `Theme (daytime)` label and line in and out of the evening) | none |

**Tier guess:** simple to ordinary; one small change in `src/main` (the window colour).

## Specs and files updated at Gate 2
- `docs/features/F-005-themes.md`: "the shown theme is `settings.theme` unless the evening theme
  applies (F-043)"; its ACs keep passing because the default is Off.
- `docs/features/F-022-settings-screen.md`: the new row; AC-2 holds with the evening theme Off or
  outside its hours.
- `docs/backlog.md` line 2026-11-21 "Follow the Windows light/dark setting": marked "not with
  F-043".

## Decisions (Gate 1, 2026-12-20)
Decided by the product-owner agent (`docs/reviews/po-decisions-v0.10.md`).
1. A manual pick in the toolbar during the evening lasts until the evening ends and does not
   change the daytime theme.
2. That pick is memory only: it does not survive a restart (judge in use).
3. Off by default; 20:00 to 07:00 when turned on.
4. Sepia and Dark only; Light is not an evening theme.
5. No toast when the clock switches the theme.

Gate 2 (2026-12-20, product-owner agent; the builder's two readings, both kept):
6. One stored clock reading. `checkClock` keeps the last reading in the settings store and every
   part of the page (shown theme, `Theme (daytime)` row, toolbar pick) uses it, so a pick made in
   the up-to-60 s before a check follows the same side of the boundary as the screen does.
7. The Theme row's line names the theme that is on screen, so it follows a toolbar pick
   (`Sepia is shown until 07:00.`). A line saying "Dark" over a Sepia page would be untrue.
   The override surviving a sleep of a day or more (code-review-F-043.md finding 3) was not a
   rule but a backlog fix; it is fixed in backlog batch-19 (2026-12-25, see Override above): a
   pick ends with its evening, also when that end was slept through.

## Changed by F-064 (2026-12-26)
In the Margin look the Evening theme group and its `From` and `To` fields (Mono 13 px) stand in the `Reading` block of the Settings screen; `Theme (daytime)` and its line show there while the evening theme is in force. Words and rules are unchanged.
