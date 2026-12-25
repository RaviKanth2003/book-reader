# Code review: F-058 Margin look (preview)

## Round 1 — 2026-12-25
Verdict: APPROVED (0 blocking, 3 non-blocking)

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (run by the pipeline after the last change) |
| unit | pass, 1446/1446 (one earlier 5 s timeout in `F029_AC6_pairOverLimitRefusedWhole`, outside this change; passed on rerun) |
| listed e2e / margin-look x3 | pass, 45/45 and 18/18 |
| regression | pass, 83/83 |
| check-pins / check-ac | pass; 7 of 7 ACs covered |
| full e2e | not run, as instructed |

Re-run here, to settle one doubt: toolbar widths, in a copy of the worktree (since removed).

The builder's commit (691ebf9) changes no test file; it adds the AC-1 line to `e2e/regression.json`.
The tester's helper change (`e2e/helpers/settings.ts`) only widens two types. The `themes.test.ts`
changes add the third look and weaken nothing for Classic or Japanese.

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F058_AC1_marginLookValueAndBackgrounds`, `F058_AC1_chooseMarginAndRestart` | checks that other saved settings are kept |
| AC-2 | yes | `F058_AC2_marginTokensAndContrast` | table matches `styles.css` |
| AC-3 | yes | `F058_AC3_fontsCornersNoShadow` | |
| AC-4 | yes | `F058_AC4_chosenIsFramedNotFilled` | |
| AC-5 | yes | `F058_AC5_stitchedFocusRing` | |
| AC-6 | yes | `F058_AC6_slipMessageAndLinkQuestion` | |
| AC-7 | yes | `F058_AC7_nothingMoves` | narrower widths: finding 1 |

Saved data and security: the only saved change is one new allowed value of `look`, checked by
`isLook` in main (settings, restore and the link question all go through it). No new IPC call,
preload or main change. The two fonts are pinned exactly and bundled. No broken versions were tried:
nothing about saved data or security looks untested.

### Findings
1. **Margin toolbar clips Settings at 800 to about 841 px** (non-blocking)
   - Where: `src/renderer/src/styles.css`, the 36 px sizes and the `width < 1180px` block
   - Problem: at 800 px with a book open the bar needs 842 px, so the Settings button is outside the
     window. `Ctrl+,` still opens Settings. AC-7's named widths pass, and Classic is worse (finding 2).
   - Suggested fix: keep the 32 px or tighter sizes up to about 850 px in Margin; F-059 replaces the bar.
2. **Classic toolbar overflows from 800 to 1141 px** (non-blocking here; already on main; for the
   product owner's backlog)
   - Where: `features/open-book/toolbar.tsx` and its controls, on `main`
   - Problem: with `outline.pdf` open the bar needs 1142 px. At 900 px `Left to right`, `Right to left`,
     `Fullscreen` and `Settings` are outside the window; at 800 px `Dark` too. Measured on a build of
     main's `src`. This is normal use of a half-screen window. No existing test asserts Classic fits there.
   - Suggested fix: apply the narrow-toolbar treatment (arrows for the direction words, tighter gaps)
     in Classic and Japanese too, with a failing test first.
3. **The toast's Dismiss gained a tooltip in every look** (non-blocking, cosmetic)
   - Where: `src/renderer/src/components/ui/toast.tsx:43`
   - Problem: Classic and Japanese now show a "Dismiss" tooltip on a button that already reads Dismiss.
   - Suggested fix: none needed now.
