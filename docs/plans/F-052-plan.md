# Plan: F-052 Dark theme goes completely black

Date: 2026-12-25. Spec: `docs/features/F-052-black-dark-theme.md` (v0.10; no release file for v0.10
in `docs/releases/` yet). No backlog item is tagged `→ F-052`.

## Decided after the spike (product-owner, 2026-12-25; the spec has the same values)
These settle the three spec problems below and replace the plan's choices there.
1. **Problem 1: `--highlight-opacity` stays `0.35`, not 0.42.** Measured, not hand-calculated: all
   five colours pass AC-6 (bands 2.04 to 2.47, text 6.00 to 6.44) and `F008_AC5`, F-016's colour
   test and `F009_AC6` pass at 0.35. AC-6 re-tunes only when a number fails, so the token is not
   touched and F-008 / F-016 need no new value.
2. **Problem 2: the spec's start values are replaced.**
   - `--search-hit`: `#ff947863` (band 2.157, text 5.775).
   - `--search-hit-current`: measure the text inside the current match in both looks for
     `#ff947873`, `#ff94786f`, `#ff94786b`, in this order; take the first with text at least 4.7:1
     in both looks. `#ff94786b` (band 2.360, text 5.205) is the measured floor; nothing above
     `#ff947873`. The builder writes the chosen value and its two figures into `tokens.md`.
   - Selection: 42% of `--accent` (Classic 2.077 / 5.377, Japanese 2.424 / 5.136).
   - New check in AC-6: the current match's band contrast against the paper is at least 0.15
     higher than an other match's (0.203 at the floor value).
3. **Problem 3: accepted.** The `SKILL.md` line is now in the spec's file list.

## Spec problems (as the planner found them; settled above)
1. **Highlight strength (conflicts with older tests).** AC-6 says highlight tokens are re-tuned only
   if one of its numbers fails; at 0.35 they pass (lowest about 2.04:1). But F-008 AC-5, F-016's
   colour test and F-009 AC-6 also need a mean-luminance difference of at least 0.05 from the bare
   page. On black paper, hand calculation says sky, pink, lavender and probably mint fail that at
   0.35. **Choice:** raise Classic Dark `--highlight-opacity` to about `0.42` (inherited by Japanese);
   text stays at least 4.5:1. Spike 1 measures it. At merge the product-owner records the value in
   F-008 / F-016.
2. **Search and selection start values fail "text inside each band at least 4.5:1".** By hand
   calculation the current match at `#ff947899` gives about 2.9:1, and the 45% selection is marginal
   in Aizome Night. **Choice:** `--search-hit` about `#ff947863`, `--search-hit-current` about
   `#ff94786b`, selection about 42% (the spec calls its values start values). Spike 2 fixes the
   final numbers. The two search fills then differ little; the coral outline tells them apart.
3. `tokens.md` is listed as the only skill file; `.claude/skills/ui-design/SKILL.md` also says
   "scanned pages are dimmed, not inverted" (about line 70). The plan updates that line too.

## 1. Summary
Dark in both looks turns black (window, app, reading area, toolbar, panels, text-page paper), and
scanned pages are inverted like text pages. Floating things are a near-black grey; pages and cards
get a 1px `--border` ring. It is a token change plus one Dark-only selection rule: no component,
IPC, setting or saved-data change. Light and Sepia are untouched.

## 2. Files
| File | Change |
|---|---|
| `src/renderer/src/styles.css` | the two Dark blocks, one selection rule, two comments |
| `src/shared/themes.ts` | `LOOK_BACKGROUNDS.classic.dark`, `.japanese.dark` = `'#000000'` |
| `.claude/skills/ui-design/tokens.md`, `SKILL.md` | Dark columns (Classic, Aizome Night), contrast notes, the scanned-page rule |
| `e2e/black-dark.spec.ts` (new), `src/renderer/src/lib/look-palette.test.ts` | F-052 tests |
| `src/shared/themes.test.ts`, `look-palette.test.ts`, `e2e/helpers/look.ts`, `e2e/link-dialog.spec.ts`, `e2e/themes.spec.ts` | expected values the spec lists |

No file under `src/main` or `src/preload`. `book-view.tsx` and `page-canvas.tsx` do not change, so
this can run beside F-041, F-042, F-044 and F-046. It shares `styles.css` and `tokens.md` with F-034.

## 3. Interfaces
No TypeScript signature changes; `windowBackground` returns black through `LOOK_BACKGROUNDS`.

Tokens (where each rule lives is `styles.css`):

| Token | Classic Dark block | Japanese Dark block |
|---|---|---|
| `--bg`, `--surface`, `--reading-bg` | `#000000` | `#000000` |
| `--surface-raised` | `#131019` | `#0e1420` |
| `--page-shadow` | `0 0 0 1px var(--border)` | `0 0 0 1px var(--border)` |
| `--page-filter` | `invert(1) hue-rotate(180deg) brightness(0.85)` | (inherited) |
| `--page-filter-scanned` | the same string as `--page-filter` | (inherited) |
| `--search-hit` | `#ff947863` | (inherited) |
| `--search-hit-current` | first of `#ff947873`, `#ff94786f`, `#ff94786b` with text at least 4.7:1 in both looks | (inherited) |
| `--highlight-opacity` | `0.35` (not changed) | (inherited) |

Selection, placed after `.textLayer ::selection` (it also covers the OCR layer), no new token:
```css
html[data-theme='dark'] .textLayer ::selection {
  background: color-mix(in srgb, var(--accent) 42%, transparent);
}
```
The Japanese blocks get no new token name (F-033 AC-4 compares the exact set).

Test values: `look-palette.test.ts` reads the source, so its `--page-shadow` is
`0 0 0 1px var(--border)`. `e2e/helpers/look.ts` reads computed values, where `var()` is already
resolved: `0 0 0 1px #3a3450` (Classic) and `0 0 0 1px #33405a` (Japanese).

## 4. Steps
1. **Tokens and window colour** (AC-1, 2, 5, 7): change `--bg`, `--surface`, `--surface-raised`,
   `--reading-bg`, `--page-shadow` in both Dark blocks and `LOOK_BACKGROUNDS`. Update the expected
   values in `themes.test.ts`, `look-palette.test.ts`, `look.ts`, `link-dialog.spec.ts`
   (`surfaceRaised` `#131019`, `surface` `#000000`). Check: `npm test`.
2. **Page filters** (AC-3, 4): set the two filter tokens and fix the comment above them. In
   `themes.spec.ts`: `F005_AC5_mixedScannedFilters` expects equal tokens in Dark; update the
   2026-11-21 comment in `F005_AC3`. Check: `themes.spec.ts`.
3. **Highlights, search, selection** (AC-6): apply the values of "Decided after the spike"
   (`--highlight-opacity` is left alone; pick `--search-hit-current` by its rule). Check: `highlight-themes`,
   `highlight-colors`, `area-highlighter`, `search` specs.
4. **Docs:** `tokens.md` (values of the table above, new contrast figures) and the `SKILL.md` line.
5. **Run** the e2e specs listed below.

## 5. Tests (one per AC; AC-2 and AC-5 have a unit and an e2e part)
e2e tests are in `e2e/black-dark.spec.ts`. Read tokens with `tokenValue`; literals only where the AC
names them (`rgb(0, 0, 0)`, `#000000`). Where an AC says "either look", loop both in the one test.

| Test | Type, fixture | Asserts |
|---|---|---|
| `F052_AC1_blackEverywhereBothLooks` | e2e, none + `two-pages.pdf` | computed background of `body`, reading area, toolbar, open Contents panel is `rgb(0, 0, 0)`; a screenshot pixel of the indicator row outside its controls is black; in Light and Sepia both looks `--bg`, `--surface`, `--reading-bg` equal the `JAPANESE` / `CLASSIC` tables of `helpers/look.ts` |
| `F052_AC2_windowBackgroundBlack` | unit, `src/shared/themes.test.ts` | both looks' `dark` is `#000000` and equals the `--bg` of its `styles.css` block; `windowBackground` with `theme: 'light'`, `eveningTheme: 'dark'` at 21:00 is `#000000` |
| `F052_AC2_blackBeforeFirstPaint` | e2e, none | relaunch with saved `theme: 'dark'`, each look: `getBackgroundColor()` is `#000000` |
| `F052_AC3_textPageBlackPaperAndEdge` | e2e, `one-page.pdf` | margin pixel channels at most 2; no page pixel channel above 224; text against paper at least 7:1; canvas `filter` equals `--page-filter`; the `spread-page` box-shadow is a 1px `--border` ring and a pixel just outside each of the four sides is `--border`; after zooming above fit both canvases (`page-backdrop`, `page-detail`) have the filter |
| `F052_AC4_scannedPagesInverted` | e2e, `mixed-scanned.pdf`, `scanned.pdf` | page 3 `filter` equals `--page-filter-scanned`, which equals `--page-filter`; paper channels at most 16; mean luminance of each of `scanned.pdf`'s 6 pages at most 0.10; MutationObserver records of visible canvases (pattern of `F005_AC5_scannedFirstPaintFilter`) all carry it; in Light and Sepia the two tokens equal their F-005 values |
| `F052_AC5_darkTokenContrast` | unit, `look-palette.test.ts` | both looks' Dark: `--surface-raised` not black, luminance at most 0.01; `--border` at least 1.5:1 on black; `--text` 12:1 to 18:1 and not `#ffffff`; `--text-muted` at least 7:1; `--focus-ring` at least 3:1 |
| `F052_AC5_floatingThingsHaveEdges` | e2e, `highlight-text.pdf`, a links fixture, a library folder | go-to dialog, note editor, highlight pill, toast, peek popup, search box, Library card: background `--surface-raised` and a 1px `--border` border or ring; Meaning card: `--surface` with a 1px `--border` line; open panel has a 1px `--border` left border. Loop the looks only over colours, reusing one opened set where possible |
| `F052_AC6_highlightsSearchSelection` | e2e, `highlight-text.pdf` | screenshot pixels, both looks: five highlight bands, a plain and the current search match, a selected sentence each at least 2:1 against the paper beside them; lightest text pixel at least 4.5:1 against the band; current match keeps its 2px `--coral` outline; current match's band contrast at least 0.15 above the plain match's; five different highlight colours |
| `F052_AC7_placeholders` | e2e, `broken-page.pdf` | page 7 error: background `rgb(0, 0, 0)`, `--danger` text/icon at least 4.5:1; page 8 loading (MutationObserver installed first): every record is `--surface-raised` and any visible canvas of the page has Dark's filter; both sit in a page box with the 1px `--border` ring |

Older tests, expected values only (spec, "Older specs and tests that change"):
`F033_AC1_windowBackgroundFollowsLookAndTheme`, `F033_AC3_japaneseBlocksHaveTableValues`, the
tables in `helpers/look.ts`, the Dark row in `link-dialog.spec.ts`, `F005_AC5_mixedScannedFilters`.
No test holds the old search or selection values as literals. Change no other test.

**e2e specs to run:** `black-dark` (owned), `themes`, `look`, `link-dialog`, `highlight-themes`,
`highlight-colors`, `area-highlighter`, `search`, `scrubber`, `meaning`, `notebook`,
`evening-theme`, `detail-drawing`, `link-peek`.

## 6. Dependencies
None.

## 7. Risks and unknowns
- **Spike 1, highlight visibility (done: 0.35 passes all three, see "Decided after the spike").** Set the black tokens and filters temporarily, run
  `F008_AC5_visibleAndReadableInEveryTheme`, F-016's colour test in `highlight-colors.spec.ts` and
  `F009_AC6_darkLuminanceDiffers` at 0.35, then 0.42. Limit: difference at least 0.05, heading
  contrast at least 4.5:1, each band at least 2:1. If no opacity passes all three, it goes to the
  product-owner.
- **Spike 2, search and selection (done, see "Decided after the spike"; only the current-match rule is left to measure).** On `highlight-text.pdf`'s 11 pt text at the default window
  size, measure band against paper (at least 2:1) and lightest text pixel against band (at least
  4.5:1) for both search fills and the selection in both looks. Hand figures are within 10% of the
  limits, and antialiasing of small text lowers them. Try the values of spec problem 2 first.
- Page ring clipping: none expected. The scroll content keeps a 24px margin around the spread
  (`SPREAD_LAYOUT.margin`), and `overflow: clip` is on that content box.
- Library cards, toasts and pills all use `shadow-page`, so they get the ring with no code change.

## 8. Shared surfaces
- **Dark tokens (`styles.css`)**: every spec that reads Dark colours or pixels. Literals:
  `look-palette.test.ts` (`F033_AC3`), `themes.test.ts` (`F033_AC1`), `link-dialog.spec.ts`.
  Pixel thresholds that depend on the paper: `themes.spec.ts` (`F005_AC3_*`),
  `highlight-themes.spec.ts` (`F008_AC5`), `highlight-colors.spec.ts` (colour test),
  `area-highlighter.spec.ts` (`F009_AC6`), `zoom-input.spec.ts` (scrollbar strip, under 234).
- **`e2e/helpers/look.ts`** (Dark rows): read by `look.spec.ts` (`F033_AC3`), `meaning.spec.ts`,
  `notebook.spec.ts`, `scrubber.spec.ts`. `look.spec.ts`'s pixel comparison of the two looks stays
  valid (filters and highlight tokens are inherited).
- **`LOOK_BACKGROUNDS`**: `src/main/window.ts` (unchanged code), `themes.test.ts`.
- Test hook, session behaviour, input map, components: none.
