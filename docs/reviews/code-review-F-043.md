# Code review: F-043 Evening theme by the clock

## Round 2 — 2026-12-20
Verdict: APPROVED (0 blocking, 0 new non-blocking)

Scope: commit 5fbfeae (review round 1 fixes). It changes only
`src/renderer/src/features/settings/settings-dialog.tsx` (2 lines). No test file was changed by a
builder commit on this branch: `git log main..HEAD -- e2e '*.test.ts' '*.spec.ts'` lists only the
tester's 4656265. Broken-code spot-check skipped (not a hard feature, as briefed).

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (reported after the last change) |
| unit | pass, 1250/1250 (167 files) |
| e2e (`evening-theme`, `themes`, `settings`, `saved-files`, `look`; `--workers=1`) | pass, 34/34 |
| check-ac F-043 / check-pins | pass (7 ACs have tests) / pass |

Not re-run here: the round-2 diff raised no doubt that needed a run. No `--repeat-each=3` run, as
no new tests were added.

### AC coverage
Unchanged from round 1; AC-5's time fields now have the app's Input look, so AC-5 is fully met.

### Findings
None.

### Fixed since the previous round
- 1. Time fields restyle a plain `<input>` (blocking): fixed. `TimeField` now renders the shared
  `Input` (`settings-dialog.tsx:102`) with `type="time"`, `step={60}`, `id`, `value` and the
  `isClockTime` guard kept; the own class string is gone, so the fields share the radius, height
  and focus ring of every other text field.
- 2. Backlog line added twice (non-blocking): still open; backlog tidy-up, does not stop the merge.
- 3. Override can survive a sleep longer than a day (non-blocking): still open; backlog.

## Round 1 — 2026-12-20
Verdict: CHANGES REQUESTED (1 blocking, 2 non-blocking)

Scope: `git diff main...HEAD` (commits f1e06c5 plan, 4656265 tests, c80496c build). The builder's
commit c80496c changes no test file (only `docs/`, `src/main/index.ts`, `src/main/saved/app-files.ts`,
`src/shared/{ipc,themes}.ts`, the settings store, `apply-theme.ts`, `theme-control.tsx`,
`settings-dialog.tsx`). Broken-code spot-check skipped (not a hard feature, as briefed).

### Checks
| Check | Result |
|---|---|
| typecheck / lint / unit / e2e (`evening-theme.spec.ts`, `saved-files.spec.ts`) / check-pins / check-ac | Reported passing after the last change; not re-run here (no doubt from the diff needed a run) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `isEvening` / `shownTheme` in `src/shared/themes.ts` (half-open range, midnight wrap, equal times never evening) | `src/shared/themes.test.ts` (table) | Matches the rule as written |
| AC-2 | yes: `startThemeSync` checks at start, every 60 s, on focus and visible; applies `shownThemeOf` with the existing fade | `apply-theme.test.ts`, `F043_AC2_switchesWhileReading` | No new IPC, no network, `web-guards.ts` untouched |
| AC-3 | yes: `pickTheme` sets the memory-only override in the evening, else `setTheme`; override cleared on boundary flip (`checkClock`) and on any evening-setting change (`change`) | `settings-store.test.ts`, `F043_AC3_manualPickWinsUntilBoundary` | `load()` runs before `startThemeSync` (`main.tsx:48-49`), so the first `lastEvening` is from saved settings: no spurious clear |
| AC-4 | yes: `windowBackground(settings, minutesOfDay)`; `index.ts:276` passes `localMinutesOfDay(new Date())` | `themes.test.ts`, `F043_AC4_firstPaintIsEvening` | |
| AC-5 | yes, except the time fields' look (finding 1) | `F043_AC5_settingsRowSavedAcrossRestart` | Fields absent with Off; `value` 20:00 / 07:00 |
| AC-6 | yes: three `FieldSpec`s with `isEveningTheme` / `isClockTime`, in both field lists and both `rendererFields`; no `schemaVersion` bump | `app-files.test.ts`, `saved-ipc.test.ts`, `F043_AC6_badStoredValuesAndReadOnly` | |
| AC-7 | yes: `Pick two different times.`; `Theme (daytime)` + `<Theme> is shown until <to>.` only while `eveningActiveOf` | `F043_AC7_equalTimesAndDaytimeRow` | |

### Findings
1. **Time fields restyle a plain `<input>` instead of using the app's `Input`** (blocking)
   - Where: `src/renderer/src/features/settings/settings-dialog.tsx:87-113` (`TimeField`)
   - Problem: the spec's UI section asks for "native `type="time"`, the app's Input look", and the
     ui-design skill says to reuse the own components in `components/ui/` (Input among them)
     rather than restyle plain elements. `TimeField` writes its own classes (`rounded-md ... py-2`)
     while `components/ui/input.tsx` uses `h-10 rounded-sm ... px-3`: a different radius and height
     from every other text field in the app, and a second place to keep in step when the Input
     look changes.
   - Suggested fix: render `Input` with `type="time"`, `step={60}`, `id`, `value`, `onChange`
     (keep the `isClockTime` guard). No failing test first: it is a look-only change; the AC-5 e2e
     (values, keyboard, focus ring) must keep passing.
2. **Backlog line added twice** (non-blocking)
   - Where: `docs/backlog.md:37` and `docs/backlog.md:243`
   - Problem: the same "link question dialog uses `settings.theme`" item is added in two places.
   - Suggested fix: keep one.
3. **Override can survive a sleep longer than a day** (non-blocking)
   - Where: `src/renderer/src/stores/settings-store.ts` `checkClock`
   - Problem: the override is cleared only when evening/daytime flips between two checks; a PC
     asleep from one evening to the next evening wakes with the old pick still shown. Rare and
     harmless; backlog.

### Fixed since the previous round
- First round.
