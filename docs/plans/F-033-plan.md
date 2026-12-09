# Plan: F-033 Japanese look, step 1 (look setting, palettes, Library art)

2026-12-07 · planner (Team C) · spec `docs/features/F-033-japanese-look.md` (ready) · release v0.7 (ROADMAP section "v0.7 Looks"; there is no `docs/releases/v0.7.md`, the spec's `release:` is still `unplaced`)

Depends on F-005 (themes), F-011 (Library), F-022 (Settings dialog), F-023 (saved files), F-028 (link question): all built. Fable's decisions: `docs/reviews/fable-decisions-F-033-F-034.md`. Mockup: `docs/design/japanese-theme-mockup.html` (the Library of each theme; the art shapes come from there).

## Spec problems

None blocks the build. Clarifications the plan makes (the main session may change them):

- **P1 AC-6 says cards, pills and the indicator have an opaque `--surface` background.** Built code uses
  `--surface-raised` for all three (`recent-card.tsx`, `folder-pills.tsx`, `loading-indicator.tsx`); both tokens
  are opaque in every palette. Changing them to `--surface` would also change Classic. Plan: keep the code; the
  AC-6 test asserts the computed background is opaque (alpha 1) and equals `--surface-raised`. A one-word spec
  fix at Gate 2 ("`--surface-raised`") is proposed.
- **P2 AC-7 "transition-duration `0s` on every element" vs F-005's colour fade.** For 200 ms after a theme change
  `html[data-theme-fading] *` gives every element a 150 ms transition. The plan adds a later, more specific rule
  that sets `transition: none` on `[data-art-layer]` and its descendants, so the AC holds at any moment.
- **P3 "one art layer" vs the mockup's three `<svg>` per theme.** The plan builds one `<svg>` (viewBox
  `0 0 400 250`, `preserveAspectRatio="xMidYMax slice"`) holding all ten motif groups; the builder merges the
  mockup's three layers into it. A local `url(#id)` (the `fibres` pattern) is allowed by AC-7 (only `url(` pointing
  outside the document is refused); the unit scan accepts exactly `url(#...)`.
- **P4 `Settings.look` is required (`look: Look`), unlike `ocr?`.** Test stubs that build a `Settings` object will
  not compile; the builder adds `look: 'classic'` to them (a stub change, not a weakened assertion).

## Summary

After this feature `settings.json` holds a `look` (`classic` default, `japanese`). Settings has a fourth radio
group "Look". `<html>` of the main window and of the link question view carries `data-look`. Three Japanese token
blocks (Washi & Sumi, Aizome Night, Sakura Dusk) override only the palette-table tokens; page filters and highlight
tokens stay Classic. The window's first-paint colour follows look and theme. With the Japanese look and no book
open, the Library (and its empty state) shows one decorative inline SVG art layer behind the content. Pages, the
reading view and the Library over a book get no art. Two skill files get an added "Japanese look" section.

## Files

| File | Change |
|---|---|
| `src/shared/themes.ts` | Add `LOOKS`, `Look`, `DEFAULT_LOOK`, `isLook`, `LOOK_BACKGROUNDS`, `windowBackground`; remove `THEME_BACKGROUNDS` |
| `src/shared/themes.test.ts` | Update F005_AC2 test to `LOOK_BACKGROUNDS.classic`; add the AC-1 unit tests |
| `src/shared/ipc.ts` | `Settings.look: Look`; `LinkQuestionData.look: Look` |
| `src/main/saved/app-files.ts` (+ `.test.ts`) | `lookField`; add `look` to both field lists and both `rendererFields` |
| `src/main/window.ts` (+ `.test.ts` if it reads the old constant) | `DEFAULT_BACKGROUND_COLOR = LOOK_BACKGROUNDS.classic.light` |
| `src/main/index.ts` | `backgroundColor: windowBackground(files.settings.get().data)`; pass `look: () => files.settings.get().data.look` to `createLinkQuestion` |
| `src/main/link-question/link-question.ts` (+ test) | Dep `look(): Look` (throws or invalid, then `'classic'`); `pending` and `get()` carry `look` |
| `src/renderer/src/stores/settings-store.ts` (+ test) | Default `look: DEFAULT_LOOK`; `setLook(look)` |
| `src/renderer/src/features/themes/apply-theme.ts` (+ test) | Set `root.dataset.look` at start and on change (no fade; the look has no fade flag) |
| `src/renderer/src/link-dialog/main.tsx` | `data-look` next to `data-theme` |
| `src/renderer/src/styles.css` | Three `html[data-look='japanese'][data-theme=...]` blocks; art display rules; forced-colors rule; fade exclusion (P2). Classic blocks untouched |
| `src/renderer/src/lib/contrast.ts` (+ `contrast.test.ts` is folded into the palette test) | Pure: `parseHex`, `contrastRatio`, `blend` (WCAG 2.x), used by the AC-4 test |
| `src/renderer/src/lib/css-tokens.ts` | Pure: `parseTokenBlocks(css)` returning selector to token map; used by the AC-3/AC-4 unit tests |
| `src/renderer/src/lib/look-palette.test.ts` | AC-3 and AC-4 unit tests |
| `src/renderer/src/features/settings/settings-dialog.tsx` | Group "Look" below Theme, with the help line |
| `src/renderer/src/components/art/library-art.tsx` (+ `.test.tsx`) | The art layer component and its markup scan |
| `src/renderer/src/features/library/library-screen.tsx`, `library-view.tsx` | Mount art in both `LibraryScreen` branches when the look is Japanese; `LibraryView` gets prop `transparent?: boolean` dropping its own `bg-reading-bg` |
| `.claude/skills/ui-design/tokens.md`, `SKILL.md` | Added sections (text below; Fable approves it here) |
| `e2e/look.spec.ts` | New: the feature's e2e spec |
| `e2e/helpers/settings.ts` | Additions only: `RadioGroupName` gains `'Look'`; `SettingsRadio` gains `'Classic' \| 'Japanese'` |

## Interfaces

```ts
// src/shared/themes.ts
export const LOOKS = ['classic', 'japanese'] as const
export type Look = (typeof LOOKS)[number]
export const DEFAULT_LOOK: Look = 'classic'
export function isLook(value: unknown): value is Look
/** Each look and theme's --bg, lower-case #rrggbb; styles.css must match (unit test). */
export const LOOK_BACKGROUNDS: Readonly<Record<Look, Readonly<Record<Theme, string>>>> = {
  classic:  { light: '#f7f5ff', sepia: '#f4ecd8', dark: '#17141f' },
  japanese: { light: '#f3efe4', sepia: '#f3e8e1', dark: '#121826' }
}
/** The window colour from saved settings; an invalid look or theme counts as its default. */
export function windowBackground(settings: { look?: unknown; theme?: unknown }): string

// src/shared/ipc.ts
Settings        { ...; look: Look }
LinkQuestionData { url: string; theme: Theme; look: Look }

// src/main/saved/app-files.ts
const lookField: FieldSpec<Look> = { default: DEFAULT_LOOK, isValid: isLook }

// src/main/link-question/link-question.ts  (LinkQuestionDeps)
look(): Look

// src/renderer/src/stores/settings-store.ts
setLook(look: Look): void   // change({ look }, 'look'): store first, then patchSaved

// src/renderer/src/lib/contrast.ts
export function parseHex(hex: string): { r: number; g: number; b: number; a: number }  // #rgb? no: #rrggbb or #rrggbbaa
export function contrastRatio(a: string, b: string): number                            // opaque #rrggbb pairs
export function blend(ink: string, alpha: number, over: string): string                // #rrggbb

// src/renderer/src/lib/css-tokens.ts
export function parseTokenBlocks(css: string): Map<string, Map<string, string>>        // selector (whitespace-normalised) to token to value

// src/renderer/src/components/art/library-art.tsx
export function LibraryArt(): React.JSX.Element   // <svg data-art-layer aria-hidden="true" ...>; no props
```

`LibraryArt` root: `data-art-layer`, `aria-hidden="true"`, `focusable="false"`, `className="pointer-events-none absolute inset-0 size-full"`,
`style={{ color: 'var(--text)', opacity: 'var(--art-opacity)' }}`. Motif groups `<g data-art="fibres|hills|ring|waves|moon|asanoha|dusk|branch|mist|petals">`.

CSS shape for the art (in `styles.css`):

```css
[data-art-layer] [data-art] { display: none; }
html[data-theme='light'] [data-art-layer] :is([data-art='fibres'], [data-art='hills'], [data-art='ring']),
html[data-theme='dark']  [data-art-layer] :is([data-art='waves'], [data-art='moon'], [data-art='asanoha']),
html[data-theme='sepia'] [data-art-layer] :is([data-art='dusk'], [data-art='branch'], [data-art='mist'], [data-art='petals']) { display: inline; }
@media (forced-colors: active) { [data-art-layer] { display: none; } }
html[data-theme-fading] [data-art-layer], html[data-theme-fading] [data-art-layer] * { transition: none; }  /* after F-005's fade rule */
```

## Steps

Each step leaves the project compiling (S2 fixes the stubs that S1's `Settings.look` breaks, in one step).

1. **Shared look.** `themes.ts` additions and `LOOK_BACKGROUNDS`/`windowBackground`; update `themes.test.ts`. Check: `npm test -- src/shared`. AC-1.
2. **Saved field and store.** `Settings.look`, `lookField` in both lists and both `rendererFields`, store default and `setLook`, fix `Settings` stubs. Check: typecheck, `app-files` and `settings-store` tests. AC-1, AC-2.
3. **Main.** `window.ts`, `index.ts` (`windowBackground`), link question carries `look`. Check: `link-question` and `window` tests. AC-1, AC-3.
4. **Renderer sync.** `apply-theme.ts` sets `data-look`; `link-dialog/main.tsx` sets it. Check: `apply-theme` test. AC-1, AC-2, AC-3.
5. **Tokens.** Three Japanese blocks in `styles.css` (exactly the spec's palette table rows, `--art-opacity` last, no other token), `contrast.ts`, `css-tokens.ts`. Check: the palette unit test. AC-3, AC-4.
6. **Settings group.** "Look" `RadioGroup` below Theme (options Classic, Japanese; help "Japanese changes the colours and adds soft art to the Library. Pages stay as they are."), `onChange={setLook}`. Works read-only (F-022 behaviour already applies the change in memory). Check: e2e AC-2. AC-2.
7. **Art.** `LibraryArt` (shapes from the mockup, merged into one svg), the CSS rules, the mount in `LibraryScreen`. Mount shape: `<div className="relative h-full"><LibraryArt /><div className="relative h-full">{content}</div></div>` in both branches only when `useSettings(s => s.settings.look) === 'japanese'`, with `LibraryView transparent` there; otherwise unchanged output. `LibraryOverlay` is not touched. Check: markup unit test, e2e AC-6, AC-7, AC-5(d). AC-5, AC-6, AC-7.
8. **Skill text.** Append the two sections below (additions only). AC: none (agent-system files).
9. **Run.** typecheck, lint, test, `npm run check-ac -- F-033`, the e2e specs listed under Tests.

## Tests

Unit (Vitest):

| Name | File | Asserts |
|---|---|---|
| `F033_AC1_lookFieldDefaultsAndRejectsBadValues` | `src/main/saved/app-files.test.ts` | Both lists (test mode and normal): missing gives `classic`; `"zen"`, `1`, `null`, `{}` give `classic` with other settings kept; `"japanese"` kept; no save is issued by load; `look` is in `rendererFields` |
| `F033_AC1_windowBackgroundFollowsLookAndTheme` | `src/shared/themes.test.ts` | `windowBackground` for 2 looks x 3 themes equals `LOOK_BACKGROUNDS`; invalid look or theme falls back to Classic / Light; `isLook` validator |
| `F033_AC1_lookBackgroundsMatchStylesCss` | `src/shared/themes.test.ts` | Six `--bg` values of the Classic and Japanese blocks equal `LOOK_BACKGROUNDS` (lower-case) |
| `F033_AC2_lookSyncAndSetLook` | `apply-theme.test.ts`, `settings-store.test.ts` | `dataset.look` set at start and on change; `setLook` changes the store at once, then patches `{ look }` only |
| `F033_AC3_linkQuestionCarriesSavedLook` | `src/main/link-question/link-question.test.ts` | `get()` returns the saved look; a throwing or invalid look dep returns `classic` (existing F028 `toEqual` at line ~137 gains `look: 'classic'`, deliberate) |
| `F033_AC3_japaneseBlocksHaveTableValues` | `src/renderer/src/lib/look-palette.test.ts` | Each of the 3 Japanese blocks holds the table's 20 values (trim, lower-case); Classic blocks have no `--art-opacity`; `--art-opacity` in (0, 0.15] |
| `F033_AC4_contrastAndArtInkAndTokenSet` | same | The contrast table for 3 themes (text 4.5, non-text 3); each ink (`--text`, `--accent`, `--coral`) blended at `--art-opacity` over `--reading-bg` keeps `--text` and `--text-muted` at 4.5; each block's token set equals the table's exactly (so no page filter, highlight or search token is redefined); `contrastRatio(black, white)` is 21 |
| `F033_AC7_artMarkupHasOnlyAllowedParts` | `library-art.test.tsx` | `renderToStaticMarkup`: root attributes (`data-art-layer`, `aria-hidden`, no `tabindex`, no `<a>`/`<button>`); the 10 `data-art` groups; none of `<image>`, `<img>`, `<foreignObject>`, `<filter>`, `<animate*>`, `<set>`, `@keyframes`, `data:`, `url(` other than `url(#`; every `fill`/`stroke` is `none`, `currentColor`, `var(--text)`, `var(--accent)`, `var(--coral)` (`white`/`black` only inside `<mask>`) |

E2E (`e2e/look.spec.ts`, launched with `helpers/launch.ts`, settings written with `writeSettingsFile`):

| Name | Fixture | Asserts |
|---|---|---|
| `F033_AC1_startsClassicOrJapaneseFromTheSavedFile` | none | No `settings.json`, no `look` field, `"zen"`, `5`: `data-look="classic"`; the file with no `look` is byte-identical after start; `"japanese"` with each theme: `data-look="japanese"` |
| `F033_AC2_lookRadiosKeyboardAndRestart` | none | Arrow keys and `Space` on the Look group; `data-look` changes at once; `settings.json` holds the value; restart keeps Japanese; back to Classic |
| `F033_AC2_newerSchemaLookIsSessionOnly` | none | `schemaVersion: 999`: choosing Japanese sets `data-look`, radios usable, read-only note shown, file bytes unchanged (data loss branch) |
| `F033_AC3_japanesePaletteEveryThemeAndLinkQuestion` | `two-pages.pdf` | Per theme, with and without a book: the 20 tokens equal the table; `--art-opacity` in range; page filters, highlight tokens, `--search-hit(-current)` equal Classic; Classic has every F-005 value and no `--art-opacity`; the link question view (via `linkDialogRun`) has `data-look="japanese"` and the same tokens |
| `F033_AC5_pagesAndHighlightsIdenticalInBothLooks` | `highlight-text.pdf` | Five highlights (one per colour); per theme: swatch values and saved names unchanged, canvas `filter` equal, page-box screenshots equal (Classic vs Japanese); no `[data-art-layer]` with the book shown nor with `Ctrl+L`, in both looks |
| `F033_AC6_libraryArtPerThemeAndEmptyState` | `highlight-text.pdf` (a Recent card) | Per theme, Library and empty state: exactly one layer, before its content sibling, `aria-hidden`, `pointer-events: none`, no focusable child, computed opacity equals `--art-opacity`, only the active theme's motifs displayed, cards/pills/indicator background opaque and equal `--surface-raised` (P1); none in Classic, with a book, or over a book |
| `F033_AC7_artIsLocalStaticAndHiddenUnderForcedColors` | none | 0 blocked requests (`expectBlocked`); `animation-name: none` and `transition-duration: 0s` on every layer element, including right after a theme change (P2); `page.emulateMedia({ forcedColors: 'active' })` gives `display: none` |

Total: 9 unit (the sync test has one part in each of two files), 7 e2e = 16 tests. Every AC has at least one test with its id (AC-5's unit part is covered by the token-set check in AC-4's test).

**E2E specs to run:** `e2e/look.spec.ts` (owned), plus covering changed code: `e2e/settings.spec.ts`, `e2e/themes.spec.ts`, `e2e/link-dialog.spec.ts`, `e2e/library.spec.ts`, `e2e/library-open.spec.ts`, `e2e/highlight-themes.spec.ts`, `e2e/saved-files.spec.ts`. F-032's memory specs are not part of this run (spec).

## Dependencies

None.

## Risks and unknowns

- **Contrast numbers.** Fable computed the table; if a test disagrees the builder stops and reports (a value changes in the spec, never in the test). One quick spike checks it before tests exist.
- **Merging the mockup art into one svg.** The mockup draws three layers per theme with different viewBoxes; clipping with `xMidYMax slice` may crop motifs on narrow windows. Check at 640 px and at 1920 px wide in the e2e run (no scrollbar: `scrollWidth` equals `clientWidth` of the Library root).
- **Stacking.** The art is `absolute inset-0` below a `relative` content sibling; `LibraryView`'s scroll container stays the content's, so the art does not scroll. A card hover shadow must still draw over the art (content is later in the DOM).
- **`windowBackground` for a read-only newer file.** It reads the in-memory data, as `theme` does today; no extra branch.
- **Forced colours emulation** (`emulateMedia({ forcedColors })`) is new to the e2e suite; if the Electron build rejects it, report it (do not drop the check).
- **Existing tests that assert changed shapes** are listed under Shared surfaces.

## Shared surfaces

- **`THEME_BACKGROUNDS` removed.** Users: `src/main/index.ts`, `src/main/window.ts`, `src/shared/themes.test.ts` (`F005_AC2_themeValidator` unaffected; `F005_AC2_backgroundsMatchStylesCss` changes deliberately to `LOOK_BACKGROUNDS.classic`, same assertions).
- **`Settings` and `LinkQuestionData` gain `look`.** Tests asserting full settings objects: `src/main/ipc/saved-ipc.test.ts` (two `toEqual` at lines ~107 and ~112 gain `look: 'classic'`), `src/main/link-question/link-question.test.ts` (`F028_AC1_themeFallsBackToLightWhenSettingsFail`, `toEqual { url, theme }`). Stubs in `settings-store.test.ts`, `apply-theme.test.ts`, `book-opener.test.ts` gain `look`. The e2e specs read settings by key (`readSettingsFile(...)['theme']`), so none compares a whole file except F-022's byte checks (`settings.spec.ts` `F022_AC6_newerSettingsFileIsReadOnly`), which remain valid.
- **Settings dialog** gains a fourth radio group (F-022). Tests that depend on the dialog: `e2e/settings.spec.ts` (`F022_AC1_panelOpensClosesAndBlocksKeys`, `F022_AC2_themeFromPanelAndToolbar`, `F022_AC6_...`, `batch16_settingsBackdropIsTheScrimInEveryTheme`), `e2e/backup-restore.spec.ts` (dialog layout), `e2e/helpers/settings.ts` (`RadioGroupName`, `SettingsRadio`: additions). Focus order and first-radio focus stay (Theme is first).
- **Library screen** (F-011): `LibraryView` root loses `bg-reading-bg` only when `transparent`; default output is unchanged. Tests: `e2e/library.spec.ts`, `e2e/library-open.spec.ts`, `e2e/library-covers.spec.ts`.
- **`styles.css`** gains blocks; `src/shared/themes.test.ts` and `e2e/themes.spec.ts` / `e2e/link-dialog.spec.ts` (TOKENS table) read the Classic blocks, which are not changed.
- **Test hook, session behaviour, input map:** None. No new hook (spec); start-up order unchanged.
- **Agent-system files** `.claude/skills/ui-design/tokens.md` and `SKILL.md`: additions only.

## Backlog

No item in `docs/backlog.md` is tagged `→ F-033` (the only F-033 mention, line 58, says worker rendering is not F-033). Nothing to handle, defer or retag.

## Text added to the skill files (for Fable's approval; additions only)

Append at the end of `.claude/skills/ui-design/tokens.md`:

```markdown
## Japanese look (F-033, v0.7)

A second look, chosen in Settings (`settings.json` `look`: `classic` or `japanese`; `<html data-look>`). Classic is
the palette above and is never changed by the look. With `data-look="japanese"` three blocks,
`html[data-look='japanese'][data-theme='light' | 'sepia' | 'dark']`, redefine exactly the tokens below; every other
token (page filters, highlight colours, `--search-hit`, `--search-hit-current`, sizes, fonts) is inherited from the
theme's Classic block. Light is Washi & Sumi, Dark is Aizome Night, Sepia is Sakura Dusk.

| Token | Light: Washi & Sumi | Dark: Aizome Night | Sepia: Sakura Dusk |
|---|---|---|---|
| `--bg` | `#F3EFE4` | `#121826` | `#F3E8E1` |
| `--surface` | `#FAF7EF` | `#1A2233` | `#FAF1EB` |
| `--surface-raised` | `#FFFDF8` | `#232D42` | `#FFF8F3` |
| `--reading-bg` | `#E7E1D2` | `#0C111B` | `#E9DAD1` |
| `--text` | `#26252A` | `#E9E6DC` | `#3B2A2E` |
| `--text-muted` | `#5F5A50` | `#9FA9BC` | `#645052` |
| `--border` | `#D9D2C1` | `#33405A` | `#E0CCC5` |
| `--accent` | `#165E83` | `#86B6DC` | `#8E3B5C` |
| `--accent-hover` | `#0F4A69` | `#A8CDEB` | `#732A48` |
| `--accent-contrast` | `#FFFFFF` | `#0C111B` | `#FFFFFF` |
| `--accent-soft` | `#DCE8EE` | `#22344F` | `#F3DDE3` |
| `--coral` | `#D9482B` | `#F2906F` | `#CC4A70` |
| `--success` | `#2F7A4D` | `#6FCF9B` | `#3F7A50` |
| `--warning` | `#B26A00` | `#F0B955` | `#A8660A` |
| `--warning-text` | `#855000` | `#F0B955` | `#825006` |
| `--danger` | `#B3243A` | `#FF8A93` | `#B02A3B` |
| `--focus-ring` | `#165E83` | `#A8CDEB` | `#8E3B5C` |
| `--scrim` | `#26252A66` | `#00000099` | `#3B2A2E66` |
| `--page-shadow` | `0 2px 6px #26252A1A, 0 12px 28px #165E831A` | `0 2px 8px #00000066, 0 12px 32px #00000080` | `0 2px 6px #3B2A2E1A, 0 12px 28px #8E3B5C1A` |
| `--art-opacity` (new, Japanese only) | `0.08` | `0.15` | `0.1` |

`--art-opacity` is the opacity of the Library art layer; it may be tuned downward freely, upward only to `0.15`
and only while `--text` and `--text-muted` keep 4.5:1 against each art ink (`--text`, `--accent`, `--coral`)
blended at that opacity over `--reading-bg`. It is not defined in the Classic look. A unit test checks the
contrast table (text pairs 4.5:1, non-text 3:1) for the three Japanese blocks; the Classic blocks are outside it.
```

Append at the end of `.claude/skills/ui-design/SKILL.md`:

```markdown
## Japanese look (F-033, v0.7)

- Two looks, Classic and Japanese, set in Settings only (no toolbar control). Components never read the look in
  code: only CSS under `html[data-look='japanese']` changes. The one allowed code check is mounting the Library art.
- Art lives only behind the Library screen shown with no book open (the Library, its empty state, loading and
  error states). Never in the reading view, over a book, in dialogs or in the Library opened over a book.
- Art is one decorative inline SVG layer: `data-art-layer`, `aria-hidden="true"`, `pointer-events: none`, no
  focusable content, `opacity: var(--art-opacity)`, motif groups `<g data-art="...">` shown per theme by CSS.
- Art is built only from `currentColor`, `var(--text)`, `var(--accent)` and `var(--coral)` (`white` and `black`
  only inside a `<mask>`); no bitmaps, `<image>`, `<img>`, `<foreignObject>`, `<filter>`, `mix-blend-mode`,
  `background-attachment: fixed`, animation or transition. Hidden under forced colours.
- Cards, folder pills and indicators on the Library keep an opaque surface background; headings sit directly on
  the art, so `--text` and `--text-muted` must keep 4.5:1 against the art blended over `--reading-bg`.
- Pages, page filters, highlight colours and search marks are the same in both looks.
```
