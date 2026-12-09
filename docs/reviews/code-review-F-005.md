# Code review: F-005 Themes: Light, Sepia and Dark

## Round 1 — 2026-11-21
Verdict: APPROVED (0 blocking, 1 non-blocking)

Branch `feature/F-005-themes` (Team A worktree), `git diff main..HEAD` (main already merged in).

### Checks
| Check | Result |
|---|---|
| build | pass (one bundler warning about a `"use client"` directive in a dependency, there before F-005) |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass: 64 files, 526 tests |
| e2e (themes, saved-files, reopen, page-canvas, smooth-paging, render-ui, open-ui, book-spread) | pass: 50 passed, 0 failed (`@slow` filtered as usual); themes.spec 11/11 |
| check-pins | pass |
| check-ac F-005 | pass: all 5 ACs have a test |
| Builder changed no test file | confirmed: `b020a65` touches only source, CSS, `tokens.md`, `tsconfig.web.json` and the spec's `status` line; every test file change is in the tester's commit `28906ab` |
| Tests fail for the right reason (temp copy outside the repo) | confirmed, see below |

**Do the tests catch broken code?** I changed a temp copy outside the repo and ran the tests:
- `isTheme` accepts any string → `F005_AC2_themeValidator` fails ("purple: expected true to be false").
- `setTheme` drops the newest-wins counter → `F005_store_olderPatchResultIgnored` fails ('sepia' vs 'dark').
- `setTheme` no longer changes the store right away → 4 store tests fail.
- `startThemeSync` never sets `themeFading` → `F005_AC1_themeSyncSetsDataTheme` fails.
- Sepia `--bg` in `styles.css` drifts by one digit → `F005_AC2_backgroundsMatchStylesCss` fails.
- Main's theme validator accepts any string → both `F005_AC2_ipc…` tests fail.
- Main passes Light's background whatever the saved theme is → `F005_AC2_sepiaSurvivesRestart` fails (`#f7f5ff` vs `#f4ecd8`).
- `PageCanvas` always uses `--page-filter` → `F005_AC5_mixedScannedFilters` (page 3 gets the inverted filter) and `F005_AC5_scannedFirstPaintFilter` (19 of 19 records wrong) fail. `F005_AC4_textPageFilterPerTheme` correctly still passes.
- Only the `invisible` class is removed (risk R3) → `F005_AC5_scannedFirstPaintFilter` fails (5 of 19 shown records have no filter yet).

AC-3 run data (`test-results/f005/ac3.json`): pages 1–2 of `DeepWork.pdf` are `scanned` (luminance 0.145 and 0.364, recorded only, as the learner decided); text pages 3–19 are 0.015–0.087, well under 0.25 with the starting Dark filter, so no tuning was needed.

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `theme-control.tsx`, `settings-store.ts`, `apply-theme.ts` | `F005_AC1_themeControlNoBook`, `F005_AC1_themeControlWithBookOpen`, `F005_AC1_themeNamesAreTheThreeButtons`, `F005_AC1_setThemeAppliesAtOnceThenPatches`, `F005_AC1_themeSyncSetsDataTheme` | Click, `Tab`, `Enter` and `Space`, with and without a book; Sepia toolbar checked as exactly `rgb(251, 245, 230)`; the page doesn't turn on `Space` |
| AC-2 | yes: `shared/themes.ts`, `app-files.ts`, `main/index.ts`, `main.tsx` start order | `F005_AC2_sepiaSurvivesRestart`, `F005_AC2_invalidThemeFallsBackToLight`, `F005_AC2_themeValidator`, `F005_AC2_backgroundsMatchStylesCss`, `F005_AC2_ipcPatchesThemeAndRejectsInvalid`, `F005_AC2_invalidStoredThemeFallsBackToLight`, `F005_AC2_loadUsesSavedThemeAndReadOnly`, `F005_AC2_themeSyncFirstSetHasNoFade` | `getBackgroundColor()` after relaunch; `"purple"` gives Light, keeps `testA`, and the log names `theme` but not the value |
| AC-3 | yes: Dark `--page-filter` `invert(0.88) hue-rotate(180deg)` | `F005_AC3_darkPagesAndInterface`, `F005_AC3_darkTextContrast` | Luminance ≤ 0.25 on text pages, scanned pages checked for `--page-filter-scanned`; toolbar and reading area on every spread; contrast ≥ 4.5:1 on `one-page.pdf` |
| AC-4 | yes: `page-canvas.tsx` filter from the page's kind; placeholders already use `bg-surface-raised`, `bg-surface`, `text-danger` | `F005_AC4_textPageFilterPerTheme`, `F005_AC4_placeholdersUseThemeTokens` | Compared with token probes, not literals; canvas log shows no re-render on a theme change; screenshots in all three themes |
| AC-5 | yes: `kind === 'scanned'` → `var(--page-filter-scanned)`, set in the same commit as `rendered`; canvas `invisible` until rendered | `F005_AC5_mixedScannedFilters`, `F005_AC5_scannedFirstPaintFilter` | The MutationObserver test catches both a wrong filter and an unfiltered first frame (checked above) |

Rules and security: no new IPC channel (theme goes through F-023's `saved:patch` with an `isTheme` validator and `rendererFields`), no network (every e2e test ends with `expectBlocked`), no new dependency, no raw colors in renderer code, logs carry error names only, only `pdf/` imports PDF.js. The ui-design checklist passes: tokens only, `Button` reused (`selected`/`ghost` like the direction toggle), icon-only buttons with `aria-label` and a same-text `title`, reachable with `Tab`, the fade only under `prefers-reduced-motion: no-preference`. The Light, Sepia and Dark screenshots (`test-results/f005/placeholders-*.png`) look right, and the toolbar fits on one row.

Small change not in the plan's file list: `tsconfig.web.json` now excludes `src/shared/**/*.test.ts`, because `themes.test.ts` uses Node's `fs` and `__dirname`. `tsconfig.node.json` still checks it (it includes `src/shared/**/*`). That's fine.

### Findings
1. **ui-design `SKILL.md` still says F-005 will decide the scanned-page treatment** (non-blocking)
   - Where: `.claude/skills/ui-design/SKILL.md` (the line saying photos and scanned pages are treated as "decided in F-005"; plan §7, last risk)
   - Problem: F-005 has made that decision (option a: invert text pages, dim scanned pages, values in `tokens.md`), so the line is now out of date. The skill belongs to the learner, so the builder rightly left it alone.
   - Suggested fix: after Gate 2, the main session (with the learner's OK) points that line to `tokens.md` `--page-filter` / `--page-filter-scanned` and the 2026-11-21 decision. Backlog by default.

### Fixed since the previous round
- (first round)
