# Plan: F-058 Margin look (preview)

Date: 2026-12-25. Spec: `docs/features/F-058-margin-look-preview.md` (ready). Release v0.12.

## Spec problems
None block the work and none needs the learner. Three readings the plan uses; the product owner
confirms them at Gate 2:
1. **AC-3 "panels have 4 px corners":** the side panels are docked, flush with the window edge, and
   have no corners. They get no shadow; "4 px" is checked on buttons, fields, cards and the dialog.
2. **"Every control 36 px" against built code:** below 800 px the toolbar buttons are 32 px (F-010,
   learner's spike decision) so they fit a 640 px window. That stays; 36 px applies from 800 px up.
3. **44 px page arrows** (margin.md): the arrows stay 56 px, because F-059 moves them and a change now
   would change the reading area (AC-7).

Backlog: no item is tagged `→ F-058`.

## 1. Summary
Settings gets a third look, `Margin (preview)`: Margin colours in Light, Sepia and Dark, Atkinson
fonts, 4 px corners, hairlines, no shadows, the new buttons, fields, focus ring, slips and Settings
style. It is done by CSS under `html[data-look='margin']` plus look-neutral `data-*` hooks on shared
components. Nothing moves; Classic and Japanese are unchanged; main and preload are untouched.

## 2. Files
| File | Change |
|---|---|
| `package.json`, lock | the two font packages (devDependencies, as Nunito) |
| `src/renderer/src/main.tsx`, `link-dialog/main.tsx` | import both fonts |
| `src/shared/themes.ts` | third look and its backgrounds |
| `src/renderer/src/styles.css` | one Margin section at the **end**, unlayered (beats utilities) |
| `components/ui/button.tsx` | `data-ui="button"`, `data-variant`, `data-size` |
| `components/ui/icon-button.tsx` | `data-ui="icon-button"`, `data-size` |
| `components/ui/input.tsx` | `data-ui="field"` |
| `components/ui/dialog.tsx` | `data-ui="slip"` |
| `components/ui/toast.tsx` | `data-ui="slip"`; Dismiss button holds a text span and a hidden `X` icon |
| `link-dialog/link-dialog.tsx` | `data-ui="slip question"` on the box, `data-ui="field"` on the address |
| `features/settings/settings-dialog.tsx` | third option; `data-ui="choices"` / `"choice"`; `data-ui="field"` on the select |
| `features/navigation/page-indicator.tsx` | `data-numbers` on the page and progress spans |
| `zoom-control.tsx`, `contents-rows.tsx`, `panel-rows.tsx`, `highlights-panel.tsx` (title), `bookmarks-panel.tsx`, `results-panel.tsx`, `search-box.tsx` (count), `library-card.tsx`, `notebook-view.tsx`, `peek-popup.tsx` | `data-numbers` on the page-number or count element |
| `features/library/folder-pills.tsx` | `data-ui="chip"` |
| `floating-buttons.tsx`, `scrubber.tsx` (label), `go-to-page.tsx`, `loading-indicator.tsx`, `ocr-chip.tsx` | `data-ui="float"` (they have no border; with no shadow they need a hairline) |
| `docs/stack.md` | two font rows |

Not changed: `main/`, `preload/`, `shared/ipc.ts` (`Look` widens by itself; `app-files.ts`,
`link-question.ts` and `window.ts` already go through `isLook` and `windowBackground`).
Components never read the look. The main session, not the builder, copies the colour table into the
skill's `tokens.md` (agent system file).

## 3. Interfaces
```ts
// src/shared/themes.ts
export const LOOKS = ['classic', 'japanese', 'margin'] as const   // order fixed
export const LOOK_BACKGROUNDS: ... = {
  classic: ..., japanese: ...,
  margin: { light: '#d5d7d3', sepia: '#d8cdb4', dark: '#000000' }
}
```
Settings option: `{ value: 'margin', label: 'Margin (preview)' }`. Help sentence unchanged.

**Theme blocks:** `html[data-look='margin'][data-theme='light'|'sepia'|'dark']` (look first: the unit
tests collect Classic by `html[data-theme=`). Literal hex in every cell.

| CSS token | Spec row |
|---|---|
| `--bg`, `--reading-bg`, `--desk` | Desk |
| `--surface`, `--surface-raised`, `--accent-contrast` | Paper |
| `--text`, `--accent` | Ink |
| `--focus-ring` (frames, slip edges, ring) | Ink; Dark `#ffffff` |
| `--text-muted` | Muted |
| `--border`, `--hairline` | Hairline |
| `--control-border`, `--accent-hover`, `--accent-soft` | Control border, Main hover, Soft fill |
| `--disabled-fill`, `--disabled-text` | Disabled |
| `--danger`, `--warning`, `--warning-text`, `--scrim` | Danger, Warning (both), Scrim |
| `--success`, `--coral` | Classic's value of the theme |
| `--page-shadow` | `none`, `none`, `0 0 0 1px #5e5e5e` |

Page filters, highlight and search tokens are inherited, not repeated.

**Shared block `html[data-look='margin']`:** `--font-sans: 'Atkinson Hyperlegible Next Variable',
system-ui, sans-serif`, `--font-mono` likewise for Mono (read both family names in each `index.css`);
`--radius-sm/md/lg/pill: 4px`; `--text-base: 15px`; `--font-weight-extrabold: 600`. Do not touch
`--spacing` or `--spacing-toolbar`.

**Rules (all prefixed with the look):**
- `[data-numbers]`: `font-family: var(--font-mono)`.
- `:focus-visible { outline-style: dashed }` only, so width, colour, 2 px offset and the inner offsets
  of panel rows stay. A choice draws it with `[data-ui='choice']:has(input:focus-visible)`.
- Buttons: 36 px (`data-size` sm, md), 44 px (lg), 15 px, weight 400 (primary and chosen 600).
  primary: ink fill, paper text, thin inner line (`::after`, not a shadow). secondary and raised:
  paper, 1 px `--control-border`, the line on hover. ghost: soft fill on hover.
  `[aria-pressed='true']` or `data-variant='selected'`: paper, ink text, 2 px `--focus-ring` frame.
  The frame must not change the button's box, and must not override a utility that positions it.
  Disabled: disabled fill and text, `opacity: 1`.
- Icon buttons: md 36 px; sm and lg keep their size. Same pressed frame.
- Inside `[data-overlay='toolbar']` under 800 px the 32 px sizes stay.
- Fields: 36 px, 1 px `--control-border`, paper.
- Choices: `[data-ui='choices']` is one row (max 300 px), equal shares; `choice` is 36 px, paper, 1 px
  `--control-border`; `:has(input:checked)` 2 px `--focus-ring` frame, weight 600; the radio is
  `position: absolute; inset: 0; opacity: 0` (still in the DOM, focusable and clickable).
- Slips (dialog, toast, question): paper, 1 px `--focus-ring` edge, `box-shadow: none`. Toast 320 px;
  Dismiss shows the `X` icon (36 px square) and the word is visually hidden, so the name stays
  `Dismiss`. Add `title="Dismiss"`. Question: `width: min(440px, calc(100vw - 2rem))`.
- `[data-ui='float']`: 1 px `--hairline` border. `[data-ui='chip']`: the punched hole (`::before`).

Panel current rows keep the soft fill and the search result's ink bar (panels are F-063).

## 4. Steps
| # | Do | ACs | Check |
|---|---|---|---|
| 1 | Install the two fonts; import in both entry files; stack.md rows | 3 | `check-pins`, `build` |
| 2 | `themes.ts`, three theme blocks, the settings option | 1, 2 | unit tests of AC-1, AC-2 and `themes.test.ts`; e2e AC-1 |
| 3 | Shared block (fonts, radius, sizes), `data-numbers`, dashed ring | 3, 5 | e2e AC-3 |
| 4 | `data-ui` hooks on button and icon button; button, chip, float rules | 3, 7 | unit, `typecheck` |
| 5 | Settings choices, fields, select | 4, 5 | e2e AC-4, AC-5 |
| 6 | Toast, dialog, link question | 6 | e2e AC-6, `notices`, `link-dialog` |
| 7 | Fix any toolbar overflow (padding and gaps, Margin only); `regression:add` | 7 | e2e AC-7; full check list in CLAUDE.md |

## 5. Tests
E2e file owned by this feature: `e2e/margin-look.spec.ts`. Settings are pre-written with
`writeSettingsFile` except in AC-1.

| Name | File, type, fixture | Asserts |
|---|---|---|
| `F058_AC1_marginLookValueAndBackgrounds` | `src/shared/themes.test.ts`, unit | `LOOKS` has the three in order; `isLook('margin')`, not `'Margin'`; the three backgrounds; `windowBackground` follows theme and evening time; a bad look gives Classic |
| `F058_AC1_chooseMarginAndRestart` | e2e, none | Classic at first; the group offers the three names; choosing Margin sets `data-look` within 200 ms; `settings.json` holds `margin` and other saved fields (pre-write `theme: 'sepia'`, `defaultZoom: 'fit-width'`) are unchanged; after restart Margin, window background = `#d8cdb4` (as F033_AC1 reads it). **Regression case** |
| `F058_AC2_marginTokensAndContrast` | `src/renderer/src/lib/margin-palette.test.ts`, unit | with `parseTokenBlocks`, all three themes: exactly one block each, every cell of the table above; text on desk, paper and soft fill >= 4.5; muted the same; danger and warning on paper >= 4.5; control border on desk and paper >= 3; Dark desk and paper `#000000`; Japanese and Classic are covered by the unchanged `look-palette.test.ts` |
| `F058_AC3_fontsCornersNoShadow` | e2e, `outline.pdf` | body 15 px; a label's family is Next and `[data-testid=indicator-page]`'s is Mono, both with a `loaded` face in `document.fonts` (the family string alone proves nothing); blocked-request count 0; a toolbar button and a field: radius 4 px, shadow none; contents panel shadow none; then Classic: family Nunito |
| `F058_AC4_chosenIsFramedNotFilled` | e2e, none | in all six groups the chosen label has a 2 px `--focus-ring` border on a paper fill, others are paper with ink text; search site and time fields (evening theme on) and every button and choice in the dialog are 36 px high |
| `F058_AC5_stitchedFocusRing` | e2e, `outline.pdf` | Tab to a toolbar button: dashed 2 px, offset 2 px, ink colour. Tab to the chosen Theme radio: ring on its label and frame still there. Choose Dark: ring `#ffffff` |
| `F058_AC6_slipMessageAndLinkQuestion` | e2e, `links.pdf` | `showNotice` storage toast: 320 px, 1 px ink edge, shadow none, icon, button named `Dismiss` with an icon, and it closes the toast. Link question: view has `data-look="margin"`, 440 px, 1 px ink edge, `Cancel` focused with a 1 px border and no ink fill, `Open` ink fill, Atkinson loaded in the view; Cancel closes it |
| `F058_AC7_nothingMoves` | e2e, `outline.pdf` | at 1280x800, panel open: header, indicator row, panel and page boxes equal Classic's (so the fit size is F-006's); at 1280, 900 and 640 wide every toolbar button is inside the header, none overlaps and the header does not scroll; back in Classic the toolbar boxes equal those from before |

Existing test changes (tester): `src/shared/themes.test.ts` learns the third look in
`F033_AC1_windowBackgroundFollowsLookAndTheme` (list; 7 distinct colours),
`F033_AC1_lookBackgroundsMatchStylesCss` (collector for margin blocks) and
`F052_AC2_windowBackgroundBlack` (Dark selector). No Classic or Japanese expectation changes.

Specs to run: `margin-look`, `look`, `settings`, `themes`, `notices`, `open-drop`, `link-dialog`,
`link-dialog-security`, plus the regression suite.

## 6. Dependencies
| Package | Version | Licence | Why |
|---|---|---|---|
| `@fontsource-variable/atkinson-hyperlegible-next` (dev) | 5.3.1 | OFL-1.1 | UI font (D14) |
| `@fontsource-variable/atkinson-hyperlegible-mono` (dev) | 5.3.1 | OFL-1.1 | page numbers and counts |

Both are bundled by Vite, as Nunito is. `node_modules` is shared with the main folder, so the workflow
installs them.

### Dependencies installed
2026-12-25 (Team B): `@fontsource-variable/atkinson-hyperlegible-next@5.3.1` and
`@fontsource-variable/atkinson-hyperlegible-mono@5.3.1`, both dev, OFL-1.1, published 2026-12-06. Lock file
in the worktree, `--no-save` install in main; `node_modules` junction, `check-pins` and `typecheck` verified.

## 7. Risks and unknowns
- **Toolbar width:** 15 px Atkinson is wider than Nunito. AC-7 checks it; the builder tightens padding
  or gaps in Margin only. No learner decision expected.
- **Unlayered CSS beats every utility,** including `hidden`, `absolute` and `max-[800px]:` ones. Set
  only the properties a rule needs, and look at the narrow toolbar.
- **Shadow tokens of `none`** make Tailwind's composed `box-shadow` compute to `none`; AC-3 checks it.
  If a utility ring disappears with it, set `box-shadow: none` per element instead.
- No data risk: one new value of an existing field, written by `patch`. An older build reads `margin`
  as invalid and shows Classic.

## 8. Shared surfaces
| Surface | Change | Existing tests that rely on it |
|---|---|---|
| `components/ui/{button,icon-button,input,dialog}` | `data-*` attributes only | none assert them |
| `components/ui/toast` | Dismiss gets a span, a hidden icon and a title; same name | `notices.spec.ts` (`Dismiss` click), `open-drop.spec.ts` (`expectDropMessageAndDismiss`) |
| `LOOKS` / Look radio group | third option; order and help line kept | `look.spec.ts` `F033_AC2_lookRadiosKeyboardAndRestart`; `themes.test.ts` (above). `scrubber-palette.test.ts` and `look-palette.test.ts` list their own looks and are unaffected |
| `e2e/helpers/settings.ts` | add `'Margin (preview)'` to `SettingsRadio` and `'Evening theme'` to `RadioGroupName` (types only) | all users unaffected |
| `styles.css` | new section at the end | `look.spec.ts` token tests; Classic and Japanese blocks untouched |

Test hook, fakes, start-up behaviour and input map: unchanged.

## 9. Accepted gaps
- Chinese or Japanese title in Margin: a letter missing from both the new font and the system font shows as a box.
- Read-only settings with Margin: the choice is not kept after closing (the mechanism is F-033's, already tested).
- Evening theme switching by the clock inside Margin: a wrong colour until reopening (the logic ignores the look).
- Sepia and Dark slips, buttons and Settings in e2e: a wrong-looking control; the colours are unit tested.
- Button hover, inner line, disabled grey, chip hole, float hairline: a cosmetic flaw.
- Numbers outside the page indicator not in Mono: cosmetic.
- Right-to-left layout in Margin: a cosmetic misalignment; no rule depends on direction.
- Reduced motion: no new animation is added, so nothing to test.
- Library cards' 4 px corners and no shadow (no e2e): a card looks a bit different from the rest.
- Disabled controls in Margin not checked in e2e (tokens are unit tested): a greyed control looks wrong.

## Gaps for the QA team
- Margin toolbar between 800 and 899 px is not tested (AC-7 checks 640, 900, 1280): at 800 to about 841 px the Settings button is pushed out of the window (`Ctrl+,` still works); Classic overflows far more there already on main.
- The chosen Library tab (`Books` / `Notebook`) in Margin has no test: it could look filled or unframed.
