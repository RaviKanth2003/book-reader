# Code review: F-033 Japanese look, step 1 (look setting, palettes, Library art)

## Round 1 — 2026-12-08
Verdict: APPROVED (0 blocking, 3 non-blocking)

Reviewed `git diff main...HEAD` (merge base; `main..HEAD` also shows main's later F-035/F-036 work,
which is not part of this branch). The builder's commits (`322ebda`, `81d3ec8`) change no test
file; every test change is in the tester's commits (`692392a`, `326f328`) and matches the plan's
"Shared surfaces" list (stubs and full-object `toEqual`s gain `look: 'classic'`, no assertion
removed or loosened). Broken-code spot-check skipped (not a hard feature, per the brief).

### Checks
Run by the pipeline after the last change; not re-run here (no doubt from the diff needed one).

| Check | Result |
|---|---|
| build | pass (exit 0) |
| typecheck | pass (exit 0) |
| lint | pass (exit 0) |
| unit | pass (154 files, 1217 tests) |
| e2e (full suite) | pass (397 passed, 13.7 min) |
| check-ac F-033 | pass (exit 0) |
| check-pins | pass (exit 0) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `lookField` in both lists and both `rendererFields` (`app-files.ts`), `windowBackground` + `LOOK_BACKGROUNDS` (`themes.ts`), `index.ts:269` | `F033_AC1_lookFieldDefaultsAndRejectsBadValues`, `F033_AC1_windowBackgroundFollowsLookAndTheme`, `F033_AC1_lookBackgroundsMatchStylesCss`, e2e `F033_AC1_startsClassicOrJapaneseFromTheSavedFile` | Byte-identical file without `look` checked in e2e |
| AC-2 | yes: `setLook` (store first, then patch), Look radio group below Theme with the spec's help line | `F033_AC2_lookSyncAndSetLook`, e2e `F033_AC2_lookRadiosKeyboardAndRestart`, `F033_AC2_newerSchemaLookIsSessionOnly` | Arrow keys, Space, restart, read-only note and file bytes all asserted |
| AC-3 | yes: three `html[data-look='japanese'][data-theme=...]` blocks match the palette table exactly; link question carries `look` (`link-question.ts`, `link-dialog/main.tsx`) | `F033_AC3_japaneseBlocksHaveTableValues`, `F033_AC3_linkQuestionCarriesSavedLook`, e2e `F033_AC3_japanesePaletteEveryThemeAndLinkQuestion`, `F033_AC3_linkQuestionViewIsJapanese` | With and without a book; Classic values and untouched tokens compared |
| AC-4 | yes (values from the spec) | `F033_AC4_contrastAndArtInkAndTokenSet` (`lib/contrast.ts`, `lib/css-tokens.ts` pure) | Token-set equality guards against extra tokens |
| AC-5 | yes: art mounted only in `LibraryScreen`; `LibraryOverlay` untouched | e2e `F033_AC5_pagesAndHighlightsIdenticalInBothLooks` | Swatches, saved names, filter, page-box screenshot equality, no art with book and over book |
| AC-6 | yes: `library-screen.tsx` wraps both branches, `LibraryView transparent`; CSS shows per-theme motif groups | e2e `F033_AC6_libraryArtPerThemeAndEmptyState` | Computed opacity vs `--art-opacity`, motif display, opaque card and pill, 640/1600 px no overflow, Classic absent. Cards use `--surface-raised` (plan P1) |
| AC-7 | yes: static inline SVG, only ink tokens and local `url(#...)`; fade exclusion and forced-colours rule in `styles.css` | `F033_AC7_artMarkupHasOnlyAllowedParts`, e2e `F033_AC7_artIsLocalStaticAndHiddenUnderForcedColors` | Transition checked during the F-005 fade too (plan P2) |

Other checks: no network, no new IPC channel (the `look` field goes through F-023's validated
`saved:patch`; `link-dialog:get` returns main's own value), no dependency added, PDF.js untouched,
hooks in `LibraryScreen` all run before the early return, components read the look only to decide
mounting (spec allows it). Skill files: additions only, text identical to the plan's.
Specificity checked: the art's `transition: none` rule (0,2,1) beats F-005's
`html[data-theme-fading] *` (0,1,1); the active-motif rule (0,3,1) beats the hide rule (0,2,0).

### Findings
1. **Spec wording to fix at Gate 2: AC-6 says `--surface`, code and test use `--surface-raised`** (non-blocking)
   - Where: `docs/features/F-033-japanese-look.md` AC-6; `e2e/look.spec.ts:495-508`
   - Problem: plan P1 kept the existing `--surface-raised` backgrounds (both opaque in every palette); the spec text still says `--surface`. Behaviour is what the spec intends (opaque cards), the word differs.
   - Suggested fix: the one-word spec change at Gate 2, together with the F-022 (Look group) and F-005 (window colour per look) spec updates the spec lists.
2. **AC-6 "the indicator" is not asserted** (non-blocking)
   - Where: `e2e/look.spec.ts:493-508` checks the Recent card and folder pill only
   - Problem: the loading/slow-scan indicator's opaque background over the art is not tested. It already uses `--surface-raised` (plan P1), so no bug today; a later change could make it see-through unnoticed.
   - Suggested fix: backlog: add the indicator to the opaque-surface check when a slow scan can be produced cheaply.
3. **Fable's approval of the skill text is not on file** (non-blocking)
   - Where: `docs/plans/F-033-plan.md` "Text added to the skill files"; `.claude/skills/ui-design/tokens.md`, `SKILL.md`
   - Problem: the spec requires Fable to approve the added sections in the plan (agent-system files); the plan shows the text but no approval line. The committed text matches the plan exactly.
   - Suggested fix: the main session records Fable's approval (or asks for it) before Gate 2.

### Fixed since the previous round
- First round.
