---
id: F-052
title: Dark theme goes completely black
release: v0.10
status: done (review)
depends_on: [F-005, F-033, F-043]
---

## User story
As a reader who reads at night, I want the Dark theme to be completely dark: black paper, black
around the page, black toolbar and panels, so that nothing on the screen glows grey in a dark room.

Learner, 2026-12-25: "night mode should be completely dark."

**What "night mode" is.** The app has no theme called Night. Its themes are Light, Sepia and Dark
(F-005); this spec reads "night mode" as **Dark**, in both looks (Classic, and Japanese, whose Dark
is named "Aizome Night"), and also when the evening theme (F-043) shows Dark.

**What is wrong today.** Dark is tinted, not black: the window is `#17141f` (Classic) or `#121826`
(Japanese), the toolbar `#211d2c` / `#1a2233`, and white paper becomes dark grey (about `#1f1f1f`)
because the text-page filter is `invert(0.88) hue-rotate(180deg)`. A scanned page is only dimmed
(`brightness(0.7) contrast(0.95)`), so its paper is light grey, the brightest thing on the screen.

## Build order and shared files
- Expected to be a **token change**: `src/renderer/src/styles.css` (the two Dark blocks),
  `src/shared/themes.ts` (`LOOK_BACKGROUNDS`, two values), `.claude/skills/ui-design/tokens.md`
  and the line "scanned pages are dimmed, not inverted" in `.claude/skills/ui-design/SKILL.md`,
  and the tests that hold today's values (`src/shared/themes.test.ts`,
  `src/renderer/src/lib/look-palette.test.ts`, `e2e/themes.spec.ts`, `e2e/helpers/look.ts`,
  `e2e/link-dialog.spec.ts`). No saved data, no IPC, no new setting, no component change expected.
  The planner confirms the file list.
- Suggested to the planner (the "how" is theirs): the thin edge line of AC-3 can come from Dark's
  `--page-shadow` token (a 1px ring in `--border` instead of a black shadow, which cannot be seen on
  black), set in the Classic Dark block and in the Japanese Dark block, which has its own copy.
  Every page, card, popup and pill already uses that token, so no component changes.
- **Shares files with:** F-034 (draft, Japanese look step 2: `styles.css`, `tokens.md`; its Dark
  reading band then sits on black). If the plan does touch `book-view.tsx` or `page-canvas.tsx`, it
  also shares with F-041, F-042, F-044 and F-046 and must not run beside them.
- **Place (learner, 2026-12-25, decision 5):** v0.10, step 4 of the build schedule, in the place of
  the backlog batch (which started early on Team C), beside F-051; before F-044 (which changes how
  every page is drawn).
- At merge the product owner updates F-005, F-033 and F-043 ("Older specs and tests that change").

## Scope
In:
- Dark itself changes, in both looks. No fourth theme, no new setting, nothing saved (decision 1)
- Black (`#000000`) for: the window before first paint, the app background, the area around the
  pages, the toolbar and indicator row, the side panels, and the paper of a white text page
- The Dark page filters: text pages and scanned pages are both inverted (decision 2, which
  replaces the learner's decision of 2026-11-21 in F-005)
- Edge lines and floating surfaces, so that things can still be told apart on black (decision 3)
- Text brightness on black: the glare cap (decision 4)
- Highlights, search matches and the text selection on black paper
- Loading and error placeholders in Dark
Out (goes to docs/backlog.md):
- A second, softer dark theme beside the black one (today's tinted Dark is gone; decision 1)
- Per-image treatment: photos and drawings on a page are inverted with the page, as today (backlog
  line of 2026-11-21 stays)
- Brightness or colour sliders; following the Windows dark setting (backlog, 2026-11-21)
- Light and Sepia: unchanged, in both looks

## What stays not black (accepted by the learner, decision 3)
1. **Text, icons, the accent colour, warnings and errors:** they are what you read.
2. **Thin lines** (1px, the `--border` colour) around each page, under the toolbar, beside panels
   and around floating things. Without them a black page on black has no edge.
3. **Floating things** (dialogs, popups, menus, the highlight pill, toasts, Library cards, the
   search box, the page pill in the indicator row): a near-black grey, so they read as "on top".
   The Meaning card is black with an edge line (it uses the toolbar's colour today; no change).
   **A page that is still loading** shows the same near-black grey, pulsing, until it is drawn
   (product owner, Gate 1: it is the tone the learner accepted for floating things, it lasts a
   moment, and a black pulse on black would show nothing).
4. **Highlights, search matches, the selection:** coloured bands, as today.
5. **Pictures:** photos on a text page or a scanned page (shown inverted, like negatives), Library
   cover pictures, and the Japanese look's Library art (faint lines at 15% opacity).
6. **Books whose paper is not white** (cream or coloured page backgrounds): the filter turns them
   very dark, not exactly black. The same holds for scans of yellowed paper.

## Acceptance criteria
- AC-1 (black everywhere, both looks): Given Dark, in the Classic look and in the Japanese look,
  with no book and with `two-pages.pdf` open, when the app is shown, then the computed background
  colour of `body`, the reading area, the toolbar and an open Contents panel is `rgb(0, 0, 0)`, and
  a screenshot pixel of the indicator row outside its controls is `rgb(0, 0, 0)`; Light and Sepia keep their F-005 and F-033 values in both looks.
  (Changed by F-067, 2026-12-26: one look.)
- AC-2 (before first paint): Given `settings.json` holds `"theme": "dark"` with either look, when
  the app starts, then the window's `backgroundColor` is `#000000` from creation;
  `LOOK_BACKGROUNDS.classic.dark` and `LOOK_BACKGROUNDS.japanese.dark` are `#000000` and equal
  `styles.css`'s `--bg`; given the evening theme is Dark and the clock is inside its hours (F-043),
  then `windowBackground` returns `#000000` although `theme` is `light`.
  (Changed by F-067, 2026-12-26: also with an old look saved: black before the first paint.)
- AC-3 (text pages: black paper, no glare, a visible edge): Given Dark and `one-page.pdf`, when the
  page is shown, then a pixel of blank paper in the page's margin has every colour channel at most
  2 (of 255); no pixel of the page has a channel above 224; the text's contrast against the paper
  is at least 7:1; the canvas's computed `filter` equals Dark's `--page-filter` token (the test
  reads the token; start value `invert(1) hue-rotate(180deg) brightness(0.85)`); and the page box
  has a 1px line in `--border` on all four sides, so the page's edge shows on the black reading
  area. Above fit spread (F-032) both canvases carry the filter.
- AC-4 (scanned pages are inverted too; decision 2): Given Dark and `mixed-scanned.pdf`, when pages 2
  (text) and 3 (scanned) are shown, then page 3's computed `filter` equals Dark's
  `--page-filter-scanned` token, that token's value equals `--page-filter`'s, a pixel of blank
  paper on page 3 has every channel at most 16 (JPEG noise), and the mean luminance of each page
  of `scanned.pdf` is at most 0.10; on the first paint too, every record of a visible canvas (the
  MutationObserver of `F005_AC5_scannedFirstPaintFilter`) carries Dark's `--page-filter-scanned`. F-045's
  peek picture of a scanned page follows the same token. In Light and Sepia the two tokens keep
  their F-005 values.
- AC-5 (telling things apart on black): Given Dark in either look, then `--surface-raised` is not
  `#000000`, its relative luminance is at most 0.01, and every floating thing in this list has
  that background and a 1px `--border` line or ring: the go-to dialog, the note editor, the
  highlight pill, a toast, the link peek popup, the search box, a Library card; the Meaning card
  has `--surface` (black) and a 1px `--border` line; `--border` has a contrast of at
  least 1.5:1 against `#000000`; an open side panel has a `--border` line on its reading-area side;
  `--text` on `#000000` has a contrast between 12:1 and 18:1 (off-white, never `#ffffff`) and
  `--text-muted` at least 7:1; the focus ring is `--focus-ring` with at least 3:1 against black.
  (Changed by F-067, 2026-12-26: in Margin's Dark the raised surface is black too; a floating
  thing is told apart by its line (a toast: 1 px white on all four sides, no shadow; panels by the
  line on their inner side). The focus ring is 2 px dashed.)
- AC-6 (highlights, search, selection): Given Dark and `highlight-text.pdf` with one highlight in
  each of the five colours, a search with at least two matches, and one selected sentence, then
  each highlight band, each search match and the selection have a contrast of at least 2:1 against
  the black paper beside them; the current search match keeps its 2px coral outline; the text
  inside each band keeps at least 4.5:1 against the band; and the five highlight bands have five
  different computed colours; and the current match's band has a contrast against the paper at
  least 0.15 higher than an other match's band, so the two fills differ as well as the outline.
  To reach 2:1, `--search-hit` and `--search-hit-current` are raised in Dark and the text selection
  gets a Dark-only strength (set under `html[data-theme='dark']`), so Light and Sepia are
  unchanged; the values are in "Values decided after the measuring spike" below. A new token, if
  one is needed, goes into the Classic Dark block only (F-033's test compares the exact token set
  of the Japanese blocks). The highlight tokens are not re-tuned: no number here fails at today's
  `--highlight-opacity` of 0.35.
  (Changed by F-067, 2026-12-26: search matches are outlines in `--text`, 1 px and 2 px for the
  current one, with no fill (F-063 AC-5), at least 3:1 on the paper. Highlights and the selection
  are unchanged.)
- AC-7 (placeholders): Given Dark and `broken-page.pdf`, when page 7 fails, then its placeholder
  has a `rgb(0, 0, 0)` background (`--surface`), its warning icon is `--danger` and its sentence is
  `--text`, each with at least 4.5:1 against black (the app's error-state rule: a `--danger` icon,
  the words in the text colour; no component change); while page 8 loads, its placeholder has `--surface-raised` (AC-5's
  near-black grey; "What stays not black", item 3); both have the same 1px `--border` edge as a
  page; and on every DOM change while page 8 loads (MutationObserver), the placeholder's computed
  background is Dark's `--surface-raised` and any visible canvas of the page carries Dark's page
  filter, so nothing white is painted.

## Data and interfaces
- Nothing saved, no IPC, no schema change. `theme: 'dark'` keeps its meaning; F-043's
  `eveningTheme: 'dark'` shows the new black Dark without any change of its own.
- Tokens (start values; final values go into `tokens.md`, tests read tokens, never literals):

| Token (Dark) | Classic | Japanese (Aizome Night) |
|---|---|---|
| `--bg`, `--surface`, `--reading-bg` | `#000000` | `#000000` |
| `--surface-raised` | `#131019` | `#0e1420` |
| `--border`, `--text`, `--text-muted`, accent, status colours | as today | as today |
| `--highlight-opacity` | `0.35` (as today) | inherited |
| `--search-hit` | `#ff947863` | inherited |
| `--search-hit-current` | by the rule below: `#ff947873`, `#ff94786f`, `#ff94786b` | inherited |
| text selection | 42% of `--accent` (Dark only) | same rule, its own accent |
| `--page-shadow` | 1px ring in `--border` | same |
| `--page-filter` | `invert(1) hue-rotate(180deg) brightness(0.85)` | inherited |
| `--page-filter-scanned` | same as `--page-filter` (decision 2) | inherited |
| `--scrim` | as today (a dialog is set apart by its edge line) | as today |

- **Values decided after the measuring spike (product owner, 2026-12-25).** These replace the
  start values of the draft (`#ff947866`, `#ff947899`, 45%); measured on black paper with
  `highlight-text.pdf`, limits band at least 2:1 and text at least 4.5:1.
  - `--highlight-opacity` stays `0.35`: all five colours pass (bands 2.04 to 2.47, text 6.00 to
    6.44) and the older checks `F008_AC5`, F-016's colour test and `F009_AC6` pass unchanged.
  - `--search-hit` is `#ff947863` (band 2.157, text 5.775). `#ff947859` fails the band.
  - `--search-hit-current`: the builder measures the text inside the current match in both looks
    for `#ff947873`, `#ff94786f`, `#ff94786b`, in this order, and takes the first whose text is
    at least 4.7:1 in both looks (the 4.5:1 limit plus a margin for the antialiasing of small
    text). `#ff94786b` is measured (band 2.360, text 5.205) and is the floor; `#ff947899` fails
    (text 2.945) and nothing above `#ff947873` is tried. Reason: between 2:1 for the band and
    4.5:1 for the text the two fills can only differ a little, so the current match gets the
    strongest fill that keeps its words readable; the 2px coral outline stays its main mark.
  - Text selection is 42% of `--accent` in both looks (Classic band 2.077, text 5.377; Japanese
    2.424 and 5.136). 40% fails the band, 48% fails the text; 45% leaves the Japanese text at
    4.630, too close to the limit for a figure that moves with antialiasing, while a band's
    figure is a flat colour and does not move.
- The two looks' Dark then differ by accent, text tint, line tint, the raised grey's tint and art:
  Classic stays violet, Japanese stays indigo.

## UI
- No new control. The toolbar's "Dark" button, the Settings screen and F-043's evening choice keep
  their names and places.
- States: loading (near-black grey, pulsing) and error (black) placeholders per AC-7; the empty state (no book) is black with its
  illustration in token colours; success is the black page of AC-3.
- The 150 ms colour fade of a theme change (F-005) is unchanged; page filters still switch in one
  step.
- Follows the `ui-design` skill; `tokens.md` gets the new Dark column values and contrast pairs.

## Edge cases
- Scanned and mixed books: AC-4. A scanned photo or a colour plate looks like a negative in Dark
  (as photos on text pages already do); Sepia stays the theme for illustrated books.
- Cream or coloured paper: very dark, not exactly black (item 6).
- Two-canvas pages above fit (F-032), the stale copy during a re-render, wide pages, single-page
  mode, both reading directions: same filter rules, nothing mirrored.
- OCR words on scanned pages (F-019, F-020): selection and highlights sit above the filtered page
  and follow AC-6.
- Fullscreen (F-041) and the scrubber (F-038): they use the same tokens, so they turn black too.
- F-034's Dark reading band (draft): it then sits on black; its spec checks its own contrast.
- A read-only `settings.json`: no effect, nothing is written.

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (computed colours, both looks, three themes) | two-pages.pdf |
| AC-2 | unit (`LOOK_BACKGROUNDS` equals `styles.css`; `windowBackground` by time) + e2e (relaunch, `getBackgroundColor()`) | none |
| AC-3 | e2e (page screenshot: margin pixel, brightest pixel, contrast; computed `filter`; edge line) | one-page.pdf |
| AC-4 | e2e (computed `filter` against the tokens; paper pixel; mean luminance; first-paint MutationObserver) + the existing `peekFilter` unit rows for the peek picture | mixed-scanned.pdf, scanned.pdf |
| AC-5 | unit (token contrast in `look-palette.test.ts`, both looks) + e2e (each listed surface's background and edge) | two-pages.pdf |
| AC-6 | e2e (screenshot pixels of bands, matches and selection against paper) | highlight-text.pdf |
| AC-7 | e2e (placeholder colours and edge; MutationObserver while page 8 loads) | broken-page.pdf |

## Older specs and tests that change
The learner changed the behaviour on 2026-12-25 (decisions 1 to 4), so these tests of older features
change with it. No other existing test may be changed; one that fails and is not in this list is
reported, not edited (`CLAUDE.md` hard rule 5).

Because scanned pages are now inverted in Dark (decision 2, replacing the 2026-11-21 decision):
- `e2e/themes.spec.ts` `F005_AC5_mixedScannedFilters`: its check "the two tokens differ in Dark"
  becomes "the two tokens are equal in Dark". Page 3 still gets the `--page-filter-scanned` token.
- Not changed, and must keep passing as written: `F005_AC3_darkPagesAndInterface` (a scanned-kind
  page's luminance stays "recorded only" there, because a picture page of the real book may be
  bright when inverted; AC-4 proves the darkness on `scanned.pdf`; only its code comment naming the
  2026-11-21 decision is updated), `F005_AC4_placeholdersUseThemeTokens` (the loading placeholder
  stays `--surface-raised`), `F005_AC5_scannedFirstPaintFilter`,
  `e2e/detail-drawing.spec.ts`'s filter check on `mixed-scanned.pdf`, and
  `peek-controller.test.ts`'s `peekFilter` rows (scanned pages still use the scanned token).

Because Dark's colours are now black (decisions 1 and 3); only the expected values change:
- `src/shared/themes.test.ts` `F033_AC1_windowBackgroundFollowsLookAndTheme`: the two `dark` values
  become `#000000`.
- `src/renderer/src/lib/look-palette.test.ts` `F033_AC3_japaneseBlocksHaveTableValues`: the Dark
  rows of its Japanese and Classic tables: `--bg`, `--surface`, `--surface-raised`, `--reading-bg`,
  `--page-shadow`.
- `e2e/helpers/look.ts`: the Dark rows of its `JAPANESE` and `CLASSIC` tables (the same five
  tokens). The specs that read this helper (`look.spec.ts`, `meaning.spec.ts`, `notebook.spec.ts`,
  `scrubber.spec.ts`) change only through it.
- `e2e/link-dialog.spec.ts`: the Dark row of its colour table, `surfaceRaised` and `surface` only
  (`accentContrast` stays).
- A test that holds today's Dark `--search-hit` values or the 35% selection as a literal, if the
  planner finds one: its Dark expected value only, named in the plan.

Spec updates at merge (product owner; **done at Gate 2, 2026-12-25**, with F-008 as the selection
rule's home spec):
- **F-005:** the Scope line "Dark inverts text pages and only dims scanned pages" is replaced by
  decision 2; AC-3 (`--reading-bg` and `--surface` are black; the scanned-page luminance stays
  recorded only); AC-5 (in Dark the two tokens have one value); "Data and interfaces" (the Dark filter
  start values); the edge case about photos (scans too).
- **F-033:** Aizome Night's values for the four background tokens and `--page-shadow`. **F-014**
  and the selection rule's home spec: the Dark values of AC-6. F-008, F-016 and F-009 need no
  update (`--highlight-opacity` is unchanged). **F-043:** none of its rules
  change; its Dark window colour is `#000000`.

## Learner decisions (2026-12-25)
The learner answered the five questions of the draft with: "okay go with the recommendations".

1. **Dark itself changes; no fourth theme.** Three themes stay, the evening theme keeps working.
   Today's softer, tinted Dark is gone (a softer dark as a fourth theme: backlog).
2. **In Dark, scanned pages are inverted like text pages.** This replaces the learner's decision
   of 2026-11-21 (option a: Dark only dims scans). Photos in scans look like negatives; Sepia stays
   the theme for picture books.
3. **What stays not black is accepted** (the list above): thin lines around pages and panels, a
   near-black grey for dialogs, popups and Library cards.
4. **Page text is soft white, not pure white:** about 85% brightness, to avoid glare.
5. **Release v0.10 Reading comfort, step 4 of the build schedule.**

## Gate 2 (product acceptance, 2026-12-25)
**Accept** (product-owner agent; `docs/reviews/po-decisions-F-052.md`, "F-052 Gate 2"). Merged as
`b61f55a`. Built values: `--search-hit-current` is `#ff94786f` (the second of the three, by the
rule above); every other value is the table's. The full e2e waits for the learner's next full run
and is not a condition.

6. **Floating things with a border and the ring: accepted as built.** In Dark a toast, the note
   editor, the search box, the link peek, the Meaning card and the link question have their own
   1px `--border` line and the 1px ring of `--page-shadow`, so their edge can be 2px. AC-5 asks
   for "a 1px `--border` line or ring" and each has one; whether 2px looks heavy is judged in the
   click-through (backlog line of 2026-12-25).
7. **AC-1's test reads computed backgrounds**, as AC-1 words it. A screenshot pixel beside the
   pages is added as a test (backlog, fast lane), before F-034 draws on that area.

## Open questions
(none)
