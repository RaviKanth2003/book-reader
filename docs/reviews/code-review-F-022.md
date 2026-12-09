# Code review: F-022 Settings screen

## Round 1 — 2026-11-21
Verdict: APPROVED (0 blocking, 3 non-blocking)

Tier: simple. The broken-code spot-check was skipped, as the brief says. The builder's commits
(`f601af6`, `b749ba8`) changed no test file: `f601af6` touches only `src/` code, `b749ba8` only the
spec status. Every test change is in the tester's commits (`36ec84b`, `e0cdb64`). Those changes
are deliberate and none of them weakens a test: the `defaultDirection: 'ltr'` literals,
`smooth-paging.spec.ts` now setting the direction after the open (the learner's per-open decision),
`start-reopen.test.ts` gaining the new fake deps, and the dead `F004_AC4_wheelToAction` test
removed with its function. F-004 AC-4 is still covered by `F004_AC4_rateLimitFakeClock` and
`F004_AC4_wheelAndRepeatRateLimit_bothDirections`.

### Checks
| Check | Result |
|---|---|
| build | pass |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass: 71 files, 577 tests |
| e2e (settings, navigation, book-spread, open-book, reopen, zoom, zoom-input, themes, saved-files, smooth-paging, app) | pass: 81/81 (3.9 min), all 7 `settings.spec.ts` tests included |
| check-pins | pass |
| check-ac F-022 | pass: all 6 ACs have a test (F-001, F-003 and F-004 also still pass) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `settings-button.tsx`, `settings-dialog.tsx`, `isSettingsKey` + `app-events.ts` (Ctrl+, before any other key handling; Ctrl+O guarded by `modalOpen`) | `F022_AC1_panelOpensClosesAndBlocksKeys` (e2e), `F022_AC1_isSettingsKey`, `F022_AC1_ctrlCommaOpensSettingsAnywhere`, `F022_AC1_ctrlOBlockedWhileModal` | Covers both ways to open the panel, with and without a book and from the go-to box; focus goes to the first radio and back to the button; →, PageDown, the wheel, Ctrl+= and Ctrl+O are blocked, and the keys work again after closing |
| UI (640 × 480) | yes: below 800 px the Open text and the direction words become sr-only, and arrows show instead | `F022_UI_toolbarOneRowAt640x480` | Accessible names unchanged, so the existing locators still match |
| AC-2 | yes: the radios are controlled by `useSettings`; `setTheme` goes through the shared `change` helper | `F022_AC2_themeFromPanelAndToolbar`, `F022_AC2_setThemeStillPatchesAtOnce` | Panel → toolbar, toolbar → panel, and two relaunches |
| AC-3 | yes: `defaultDirection` field (main validator + renderer default), `setDefaultDirection` | `F022_AC3_defaultDirectionNextBookAndRestart`, `F022_AC3_directionForBookTable`, `F022_AC3_defaultDirectionValidator`, `F022_AC3_invalidDefaultDirectionRejected`, store tests | The open book's toggle and layout stay unchanged; the next book opens rtl and ← moves forward |
| AC-4 | yes: `getDirectionHint` (Map or object, failure → null). `run()` reads the hint, checks again that the open is still the latest, then calls `applyDirection` just before `setOpen` | `F022_AC4_bookHintBeatsDefaultAndToggleIsPerOpen`, `F022_AC4_getDirectionHint*`, 6 `book-opener` tests (reopen, superseded, failed, unreadable hint) | The F-026 reopen is covered in e2e; `/L2R` over a default of rtl is covered by the unit table |
| AC-5 | yes: `setDefaultZoom`; F-006's `startZoomReset` reads it at the next open | `F022_AC5_defaultZoomFitWidth`, `F022_AC5_setDefaultZoom*` | |
| AC-6 | yes: the note when `readOnly` is set; the exact text matches the spec | `F022_AC6_newerSettingsFileIsReadOnly`, `F022_AC6_readOnlyKeptAfterChange` | File bytes compared after a change and after the close |

Hard rules and the security baseline: no new IPC channel. `saved:patch` validates
`defaultDirection` in main with `isDefaultDirection`. There are no network calls, no new
dependencies, and only `pdf/` touches PDF.js (`pdfjs.ts` passes `getViewerPreferences` through).
Logic sits in `lib/direction.ts` as a pure function with unit tests, and the store's warn message
names the setting, never its value.

### Findings
1. **The dialog backdrop class is a raw colour that builds to nothing** (non-blocking)
   - Where: `src/renderer/src/features/settings/settings-dialog.tsx:110` (`backdrop:bg-black/40`)
   - Problem: the ui-design checklist says "only tokens; no raw colors". `styles.css` also resets
     `--color-*: initial`, so `black` doesn't exist and the built CSS has no backdrop rule (checked
     in `out/renderer/assets/*.css`). The backdrop is Chromium's default, a faint 10% black. It
     works, but the class is dead code that suggests a dimmed backdrop the app doesn't have.
   - Suggested fix: remove the class. If the learner wants a dimmed backdrop, add a scrim token to
     `tokens.md` and `styles.css` (all three themes) and use that.
2. **The dialog is built inside the feature, not as the shared `components/ui` Dialog** (non-blocking)
   - Where: `src/renderer/src/features/settings/settings-dialog.tsx:106-151`. The spec's UI section
     says "the `ui-design` Dialog component", and ui-design `SKILL.md` lists Dialog among the
     components in `components/ui/`.
   - Problem: this is the app's first dialog. The next ones (D15 link confirmation, password) will
     either copy the `showModal`, `modalOpen` and focus-return code or have to move it out later.
     The plan chose this layout, and it behaves correctly.
   - Suggested fix: when the second dialog arrives, move the native `<dialog>` shell (showModal,
     the `close` event that sets `modalOpen`, focus return, `--radius-lg`/`--surface-raised`) into
     `components/ui/dialog.tsx`.
3. **Leftover housekeeping from the plan** (non-blocking)
   - Where: `docs/backlog.md:20` and `:37` are still open; `direction-toggle.tsx:2` still calls the
     toggle "A session setting".
   - Problem: the plan's backlog table says the builder ticks the `quit-after-flush.ts` item (after
     checking `log.ts`) and the `wheelToAction` item (done in code). Neither was ticked. The toggle's
     header comment no longer matches the per-open behaviour.
   - Suggested fix: the main session ticks both backlog items and fixes the comment when it
     updates F-003's "session setting" text and adds the `Ctrl+,` Input map row at Gate 2.

No blocking findings, so no failing test needs to be written first.

### Fixed since the previous round
- (first round)
