# UI and background art proposal: a Japanese-themed look (2026-11-29)

For the learner to pick from. Nothing in the app changed. Mockup of all three directions, side by
side, with a Library and a reading view each: `docs/design/japanese-theme-mockup.html` (one file,
inline CSS and SVG, works on a phone).

**Short answer: yes.** The token system already carries almost everything a look needs, so a new
look is mostly new token values plus a few small vector art layers. The three directions below map
one-to-one onto the three reading themes, so you can pick one, or take all three as one family
(recommended).

## The three directions

| | Washi & Sumi | Aizome Night | Sakura Dusk |
|---|---|---|---|
| Reading theme it styles | Light | Dark | Sepia |
| Idea | Unbleached paper, ink-wash hills, one indigo accent, a vermilion seal | Indigo-dyed cloth, seigaiha waves under a pale moon | Blush paper at sunset, a blossom branch, mist bands |
| Motifs | washi fibres, sumi wash, a brush ring | seigaiha, asanoha, moon | sakura, kasumi (mist bands) |
| Mood | quietest; closest to a printed book | calm night reading | warmest and most decorative |

All motifs are public-domain traditional patterns, drawn from scratch as SVG. No studio's,
artist's or brand's look is copied, and no kanji is used as decoration in the app (the mockup shows
each name in Japanese once, as a label only).

### Palettes

Every value is a new value for an existing token. Colour names in brackets are the traditional
names the values sit near; they are not exact standards. Ratios are WCAG contrast, computed for
this proposal.

| Token | Washi & Sumi | Aizome Night | Sakura Dusk |
|---|---|---|---|
| `--bg` | `#F3EFE4` (kinari) | `#121826` (kachi) | `#F3E8E1` (usuzakura) |
| `--surface` | `#FAF7EF` | `#1A2233` | `#FAF1EB` |
| `--surface-raised` | `#FFFDF8` (gofun) | `#232D42` | `#FFF8F3` |
| `--reading-bg` | `#E7E1D2` | `#0C111B` | `#E9DAD1` |
| `--text` | `#26252A` (sumi) | `#E9E6DC` (shironeri) | `#3B2A2E` (azuki) |
| `--text-muted` | `#5F5A50` | `#9FA9BC` | `#6C5759` |
| `--border` | `#D9D2C1` | `#33405A` | `#E0CCC5` |
| `--accent` | `#165E83` (ai, indigo) | `#86B6DC` (hanada, lightened) | `#8E3B5C` (ume-murasaki, plum) |
| `--accent-hover` | `#0F4A69` | `#A8CDEB` | `#732A48` |
| `--accent-contrast` | `#FFFFFF` | `#0C111B` | `#FFFFFF` |
| `--accent-soft` | `#DCE8EE` | `#22344F` | `#F3DDE3` |
| `--coral` | `#D9482B` (shu, vermilion) | `#F2906F` (araishu) | `#D4577A` (momo) |
| `--success` | `#2F7A4D` | `#6FCF9B` | `#3F7A50` |
| `--warning` | `#B26A00` | `#F0B955` | `#A8660A` |
| `--warning-text` | `#855000` | `#F0B955` | `#825006` |
| `--danger` | `#B3243A` | `#FF8A93` | `#B02A3B` |
| `--focus-ring` | `#165E83` | `#A8CDEB` | `#8E3B5C` |
| `--scrim` | `#26252A66` | `#00000099` | `#3B2A2E66` |
| `--page-shadow` | `0 2px 6px #26252A1A, 0 12px 28px #165E831A` | `0 2px 8px #00000066, 0 12px 32px #00000080` | `0 2px 6px #3B2A2E1A, 0 12px 28px #8E3B5C1A` |
| `--page-filter`, `--page-filter-scanned` | unchanged from Light | unchanged from Dark | unchanged from Sepia |

Contrast of the pairs that carry text (AA needs 4.5:1; icons and large text 3:1):

| Pair | Washi & Sumi | Aizome Night | Sakura Dusk |
|---|---|---|---|
| `--text` on `--surface` / on `--reading-bg` | 14.2 / 11.7 | 12.7 / 15.1 | 12.1 / 9.9 |
| `--text-muted` on `--surface` / on `--reading-bg` | 6.4 / 5.3 | 6.7 / 8.0 | 6.0 / 4.9 |
| `--accent-contrast` on `--accent` / on `--accent-hover` | 7.1 / 9.5 | 8.8 / 11.3 | 7.2 / 9.8 |
| `--accent` on `--surface` / on `--accent-soft` | 6.6 / 5.7 | 7.4 / 5.8 | 6.4 / 5.6 |
| `--warning-text` on `--surface` | 6.2 | 8.9 | 6.1 |
| `--danger` on `--surface` | 6.1 | 7.1 | 5.8 |
| `--success` on `--surface` | 4.9 | 8.4 | 4.6 |
| `--warning` on `--surface` (icons, large text) | 4.0 | 8.9 | 4.1 |
| `--coral` on `--surface` (small accents, never text) | 4.0 | 6.8 | 3.5 |

All pass. The tightest are Sakura Dusk's `--success` (4.6) and `--text-muted` on `--reading-bg`
(4.9): fine, but with little room to lighten them later.

### Where the art appears

The rule for all three: **pages are opaque, and the look never touches them.** Art lives on
`--reading-bg` areas only, as one `aria-hidden`, `pointer-events: none` inline SVG per area,
coloured by the tokens (the same way `open-book-illustration.tsx` is built today).

| Place | Washi & Sumi | Aizome Night | Sakura Dusk |
|---|---|---|---|
| Library background | faint fibres all over; three layers of ink-wash hills along the bottom; a brush ring top right | seigaiha waves rising from the bottom, fading out; moon top right; a patch of asanoha top left | dusk gradient from the top; a blossom branch from the top right; mist bands; a few loose petals |
| Start screen (the Library with Recent) | the same scene; the Recent cards sit on solid `--surface` | same | same |
| Empty states | the open-book illustration with a brush ring behind it | the book with a small moon | the book with one blossom |
| Frame around the spread | fibres at about 10% and a low hill line in the bottom 10% of the reading area | a seigaiha band in the bottom 15%, fading up | two mist bands and four petals in the bottom corners |
| Dialogs and panels | no art; a 1 px `--border` and the new tokens. The scrim is the theme's ink colour | same | same |
| Toolbar | a small vermilion "seal" square with the book mark, left of the title; no pattern | same seal | same seal, in momo pink |
| App icon | indigo square, white book, vermilion ribbon, three wave arcs at the bottom | the same icon (an app has one icon) | the same icon |

One app icon is proposed for all three: the Washi & Sumi one (indigo `#165E83`, ribbon `#D9482B`).
The mockup shows a variant per direction only so you can compare.

While reading, the art is still (no animation anywhere in this proposal) and sits at the bottom
edge only. When you zoom in, the pages cover it. A Settings switch "Background art: on / off" is
part of the first step, so the reading area can be completely plain.

### Fonts

Interface text stays **Nunito** (already bundled, tested, has tabular numbers). A look adds one
display font for headings only (Library section titles, empty-state headings, dialog titles) through
a new `--font-display` token.

| Direction | Display font | Licence | Why |
|---|---|---|---|
| Washi & Sumi | Shippori Mincho (500, 700) | SIL Open Font License 1.1 | a classic mincho serif; reads as "printed book" |
| Aizome Night | Zen Maru Gothic (500, 700) | SIL Open Font License 1.1 | rounded like Nunito, so the dark theme stays soft |
| Sakura Dusk | Klee One (600) | SIL Open Font License 1.1 | a gentle textbook-hand feel |

- All three are on Fontsource (`@fontsource/shippori-mincho`, `@fontsource/zen-maru-gothic`,
  `@fontsource/klee-one`), the same source as Nunito. **I could not check the packages from here**
  (no network): the plan that adds a font must confirm the licence file inside the package and pin
  the exact version, as `docs/stack.md` requires.
- Import only the Latin subset files (`latin-500.css`, `latin-700.css`), about 20-40 KB each. The
  full packages hold the whole Japanese character set in many files; importing the default CSS
  would add several MB to the build for glyphs the interface never shows.
- If you take all three directions as one family, use **one** display font for all of them
  (Shippori Mincho) rather than three.
- The mockup shows system fallback fonts, because it may not load anything external.

### Highlight colours

**Unchanged in all three directions**, and that is the recommendation. Highlights are drawn on the
page, the page belongs to the book, and the five fills with their per-theme blend and opacity are
already proven by tests (F-008 AC-5, F-016 AC-6, `e2e/highlight-themes.spec.ts`). The names saved
in highlight files (`sunny`, `mint`, ...) stay as they are.

An optional later step: slightly "dyed" fills for Washi & Sumi and Sakura Dusk (for example Sunny
`#F8C537` yamabuki, Pink `#F29CB7` momo), keeping the names and the swatch order. Aizome Night
should keep today's bright values, because Dark draws highlights unblended at 35%. These values are
not contrast-tested, so they would need the F-008 and F-016 visibility tests run again; I would
leave them out unless you miss them.

What does change around highlights: `--highlight-selected` and the search marks follow `--accent`
and `--coral`, so a selected highlight gets an indigo (or plum) outline and search hits become
vermilion-tinted. Vermilion search marks next to a Pink highlight in Sakura Dusk are the closest
pair; the 2 px outline on the current hit keeps them apart, but it is worth a look in review.

## What changes in the app

### New theme option or restyle?

Today a theme is one of exactly three strings (`THEMES` in `src/shared/themes.ts`), chosen with
three icon buttons in the toolbar, and the F-005 spec names today's hex values (AC-1 `#FBF5E6`,
AC-2 `#F4ECD8`).

| Option | What it means | Verdict |
|---|---|---|
| A. Restyle Light, Sepia and Dark | Replace today's values. Smallest code change, but the "cozy, colourful nook" look is gone, F-005's ACs and the ui-design skill must be rewritten, and there is no way back | no |
| B. Three more themes (six buttons) | `washi`, `aizome`, `sakura` beside the old three. The toolbar group doubles and breaks the 640 px toolbar layout; "theme" then mixes two questions (how bright, which style) | no |
| **C. A second setting: "Look"** | `look: 'classic' \| 'japanese'` in `settings.json`, set in the Settings dialog. The toolbar keeps its three buttons. Light + Japanese = Washi & Sumi, Dark + Japanese = Aizome Night, Sepia + Japanese = Sakura Dusk | **recommended** |

Why C: the three directions already map onto the three reading themes, the default stays
`classic` so every existing test and spec value holds, and a look can be removed by deleting one
CSS block. The trade-off is one more setting and a second attribute to test (`data-look`).

### Files and tokens (for option C, all three directions)

| File | Change |
|---|---|
| `src/shared/themes.ts` | `LOOKS`, `Look`, `isLook`; `THEME_BACKGROUNDS` becomes per look and theme (main needs the right `--bg` before first paint, F-005 AC-2) |
| `src/main/window.ts`, `src/main/index.ts` | read `look` with `theme` for the window's `backgroundColor` |
| settings registration and `src/shared/ipc.ts` | new `look` field with default `'classic'` and a validator. Adding a field with a default needs no `schemaVersion` bump. The link-question payload (`ipc.ts`, near line 354) also needs the look, or that dialog stays Classic |
| `src/renderer/src/stores/settings-store.ts`, `features/themes/apply-theme.ts` | set `data-look` on `<html>` next to `data-theme` |
| `src/renderer/src/styles.css` | three blocks `html[data-look='japanese'][data-theme='...']` with the values above; `--font-display` and `--art-opacity` tokens; map `--font-display` in `@theme` |
| `src/renderer/src/link-dialog/main.tsx` | apply `data-look` |
| `features/settings/settings-dialog.tsx` | a "Look" choice (Classic, Japanese) and the "Background art" switch |
| new `src/renderer/src/components/art/` | `library-art.tsx`, `reading-art.tsx`: inline SVG, tokens only, rendered only when the look has art |
| `features/library/library-view.tsx`, `app.tsx` (the `main` reading area) | mount the art layer behind the content |
| `features/open-book/open-book-illustration.tsx` | the small motif per look |
| `build/icon.svg`, `build/icon.ico` | optional new icon (`npm run icon`) |
| `.claude/skills/ui-design/tokens.md`, `SKILL.md` | the look's values and the art rules (learner approves: it is part of the agent system) |
| `package.json`, `src/renderer/src/main.tsx`, `docs/stack.md` | only if a display font is added |
| tests | theme tests gain a look dimension where they screenshot or read tokens; the `styles.css` vs `THEME_BACKGROUNDS` unit test covers six pairs |

### Size and tier

| Piece | Size | Tier | Note |
|---|---|---|---|
| Look setting + all three palettes + window background | M | ordinary; Opus review, because it changes `src/main` | no art yet; the bulk is plumbing and tests |
| Library art for the three themes | S-M | simple | pure renderer, three SVG components |
| Reading-area art + "Background art" switch | S | simple, plus one memory check | see risks |
| Empty-state motif, toolbar seal | S | simple | |
| Display font | S | simple | adds a dependency: needs the stack table and a pin |
| App icon | S | simple | F-018's packaged test only checks that an icon exists |
| Dyed highlight colours (optional) | S | ordinary | re-proves F-008 and F-016 visibility |

Everything together is **L**: too much for one feature, so it is split below.

### Risks

| Risk | How serious | Guard |
|---|---|---|
| **Memory.** A full-window art layer becomes one more compositor texture (about 8 MB at 1920 x 1080, more on a high-DPI screen). Small next to the page canvases, but the app is close to its limits at high zoom (F-032) | low in the Library, medium while reading | Vector only, no bitmaps, no SVG `filter` (no `feTurbulence` paper grain: it is slow to raster), no `background-attachment: fixed`, no blend modes on the art. Don't mount the reading art above fit zoom, where pages cover it anyway. Run the existing memory specs with the look on, alone, as the one-e2e-at-a-time rule says |
| **Readability of pages.** Art showing through or tinting a page | must not happen | Art is a sibling behind the spread, pages keep an opaque background, the art never gets `mix-blend-mode`. An e2e can prove it: the page box's pixels are identical with art on and off |
| **Highlights.** The highlight layer uses `mix-blend-mode: multiply` | low | It blends only inside the page box; the opaque page stops it reaching the art. Covered by the same pixel test |
| **Contrast of text over art.** Library headings and folder pills sit on the scene | medium | Art stays under about 15% of the ink colour behind any text; cards, pills and the indicator keep solid `--surface` backgrounds; the review checks the heading against the busiest spot (Sakura's branch, Aizome's waves) |
| **Dark first paint.** A wrong `--bg` flashes at start | low | the per-look background map and its unit test |
| **Fonts.** Build size, and a serif that reads worse at small sizes | low | headings only, Latin subset only, never below `--text-lg` |
| **Calm.** Sakura Dusk is the busiest and may stop feeling calm over long sessions | taste | the "Background art" switch; petals and branch are the first things to thin out |
| **Test cost.** "Visual tests in all themes" becomes themes times looks | medium | keep full three-theme runs on Classic; for Japanese run the token, contrast and no-tint tests, plus one screenshot per theme |
| **Cultural care.** Motifs used as wallpaper | low | traditional patterns only, drawn originally, no kanji decoration, no flag-like red disc (the mockup uses a brush ring and a seal square instead) |

## Recommended first step (one feature)

**"Japanese look, step 1": the `look` setting and the three palettes, with one art layer: the
Library background.** Size M, ordinary tier with an Opus review (it touches `src/main`).

- In: `look` in `settings.json` (default `classic`), the "Look" choice in Settings, `data-look`,
  the three token blocks above, the window background before first paint, the link-question dialog
  following the look, `library-art.tsx` for the three themes, a "Background art" switch, and
  `tokens.md` updated.
- Out, each a small follow-up: reading-area art, the empty-state motif and toolbar seal, the
  display font, the app icon, dyed highlight colours.
- Why this cut: it gives the whole feeling at once (colours everywhere, art on the screen you see
  at every start), it never draws anything near a page, so the readability and memory risks stay
  out of the first step, and the reading-area art can then be judged on its own with a memory
  measurement.

If you want something smaller still: palettes and the setting only (no art), then the Library art
as a second feature of size S.

## Decisions for the learner

1. Which direction or directions: one, or all three as one "Japanese" look (recommended)?
2. Option C, a separate "Look" setting, or one of the others?
3. Display font: none for now (recommended for step 1), or Shippori Mincho for headings?
4. Should the app icon change to the indigo and vermilion one?
5. Is the first-step cut right, or do you want the smaller one?

These are new scope and a `ROADMAP.md` decision, so they stay with you.
