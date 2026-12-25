# Design tokens

CSS variables, defined per theme on `html[data-theme=...]`, and mapped to Tailwind utilities
(for example `--color-surface: var(--surface)` inside Tailwind's `@theme`) so classes like
`bg-surface` follow the active theme. Contrast ratios are against the background named.

## Colors

| Token | Light | Sepia | Dark | Used for |
|---|---|---|---|---|
| `--bg` | `#F7F5FF` | `#F4ECD8` | `#000000` | App background |
| `--surface` | `#FFFFFF` | `#FBF5E6` | `#000000` | Toolbar, panels |
| `--surface-raised` | `#FFFFFF` | `#FFFAEF` | `#131019` | Pills, menus, toasts, dialogs |
| `--reading-bg` | `#EDE9FB` | `#EADFC6` | `#000000` | Area around the pages |
| `--text` | `#2B2440` | `#3E2F1C` | `#EDE9F7` (17.6:1 on black) | Main text |
| `--text-muted` | `#6B6385` (5.6:1 on surface) | `#705E46` (5.7:1; 4.7:1 on `--reading-bg`) | `#A9A1C2` (8.6:1 on black) | Secondary text, hints |
| `--border` | `#E4DFF5` | `#E3D5B8` | `#3A3450` (1.8:1 on black) | Dividers, input borders |
| `--accent` | `#6D4AFF` | `#7A4FE0` | `#9B87FF` | Primary buttons, active items, links |
| `--accent-hover` | `#5A36F0` | `#6840CC` | `#B1A1FF` | Hover and pressed accent |
| `--accent-contrast` | `#FFFFFF` (5.2:1 on accent) | `#FFFFFF` | `#17141F` (6.3:1) | Text and icons on accent |
| `--accent-soft` | `#ECE6FF` | `#EEE3FA` | `#2F2852` | Selected rows, soft badges |
| `--coral` | `#FF7A59` | `#E8684A` | `#FF9478` | Small happy accents, illustration |
| `--success` | `#1F9D6B` | `#3C8A55` | `#5FD3A0` | Success icons |
| `--warning` | `#C27C0E` | `#A9690A` | `#F2B84B` | Warnings |
| `--warning-text` | `#946009` (5.3:1 on surface) | `#855508` (6.1:1 on surface-raised) | `#F2B84B` (8.1:1 on surface-raised) | Small warning text (badges at `--text-xs`); `--warning` stays for icons and large text |
| `--danger` | `#D33B4C` | `#B83A3A` | `#FF7A88` | Errors |
| `--focus-ring` | `#6D4AFF` | `#7A4FE0` | `#B1A1FF` | 2 px focus outline, 2 px offset |
| `--scrim` | `#2B244066` | `#3E2F1C66` | `#00000099` | Dimmed backdrop behind a dialog drawn over the window (F-028's link question) |
| `--page-shadow` | `0 2px 6px #2B244014, 0 12px 32px #6D4AFF1F` | `0 2px 6px #3E2F1A1A, 0 12px 28px #7A4FE014` | `0 0 0 1px var(--border)` (F-052: a 1px ring) | Shadow under pages |
| `--page-filter` | `none` | `sepia(0.35) brightness(0.97)` | `invert(1) hue-rotate(180deg) brightness(0.85)` (F-052) | Filter on text page canvases (F-024 kind `text`) |
| `--page-filter-scanned` | `none` | `sepia(0.35) brightness(0.97)` | the same as `--page-filter` (F-052: inverted too) | Filter on scanned page canvases (F-024 kind `scanned`) |

## Highlight colors (used from v0.2)

| Name | Color | Notes |
|---|---|---|
| Sunny | `#FFD84D` | Default highlighter |
| Mint | `#7EE0B5` | |
| Sky | `#7CC7FF` | |
| Pink | `#FF9BC8` | |
| Lavender | `#C3B1FF` | |

How a highlight is drawn per theme (F-008; these values pass AC-5's visibility and contrast
checks in all three themes):

| Token | Light | Sepia | Dark | Use |
|---|---|---|---|---|
| `--highlight-sunny` | `#FFD84D` | `#FFD84D` | `#FFD84D` | Fill of a highlight's rects |
| `--highlight-blend` | `multiply` | `multiply` | `normal` | `mix-blend-mode` of a page's highlight layer |
| `--highlight-opacity` | `0.45` | `0.45` | `0.35` | Opacity of a page's highlight layer |
| `--highlight-mint` | `#7EE0B5` | `#7EE0B5` | `#7EE0B5` | Fill for Mint (F-016; AC-6 proves it in all three themes) |
| `--highlight-sky` | `#7CC7FF` | `#7CC7FF` | `#7CC7FF` | Fill for Sky |
| `--highlight-pink` | `#FF9BC8` | `#FF9BC8` | `#FF9BC8` | Fill for Pink |
| `--highlight-lavender` | `#C3B1FF` | `#C3B1FF` | `#C3B1FF` | Fill for Lavender |
| `--highlight-selected` | `2px solid var(--accent)` | `2px solid var(--accent)` | `2px solid var(--accent)` | Outline of the selected highlight (drawn outside the blended layer) |

Search marks (F-014): drawn above the highlight layer, not blended or filtered; coral keeps them apart from the yellow Sunny highlights.

| Token | Light | Sepia | Dark | Use |
|---|---|---|---|---|
| `--search-hit` | `#FF7A5933` | `#E8684A33` | `#FF947863` | Fill of every match on the shown spread |
| `--search-hit-current` | `#FF7A5966` | `#E8684A66` | `#FF94786F` | Fill of the current match, with a 2 px `--coral` outline |

Dark (F-052, black paper, measured on `highlight-text.pdf`): a match's band is 2.16:1 against the paper with text
5.78:1 on it; the current match's band is 2.46:1 with text 4.97:1.

The text selection is `--accent` at 35 % in Light and Sepia and 42 % in Dark (F-052; band and text in Classic
2.02:1 and 5.52:1, in Aizome Night 2.36:1 and 5.28:1). Highlight bands on black paper are 2.04:1 to 2.47:1, text
6.00:1 to 6.45:1 (`--highlight-opacity` unchanged).

## Typography

- Family: `"Nunito Variable", system-ui, sans-serif`
- Weights: 400 body, 600 labels and buttons, 800 headings
- Sizes: `--text-xs` 12 px · `--text-sm` 14 px · `--text-base` 16 px · `--text-lg` 20 px ·
  `--text-xl` 24 px · `--text-2xl` 32 px
- Line height: 1.5 for text, 1.2 for headings
- Numbers that change (page indicator, counts): `font-variant-numeric: tabular-nums`

## Shape and space

- Spacing scale: 4 px steps (4, 8, 12, 16, 24, 32, 48)
- Radius: `--radius-sm` 8 px (inputs) · `--radius-md` 12 px (buttons, toasts) ·
  `--radius-lg` 20 px (panels, dialogs) · `--radius-pill` 999 px (indicator, badges)
- Toolbar height 48 px; IconButton 40 px (page arrows 56 px); minimum click target 32 px

## Motion

- Durations: 150 ms (hover, focus), 250 ms (panels, toasts)
- Easing: `cubic-bezier(0.2, 0.8, 0.2, 1)`
- With `prefers-reduced-motion: reduce`: fades only, no movement

## Japanese look (F-033, v0.7)

A second look, chosen in Settings (`settings.json` `look`: `classic` or `japanese`; `<html data-look>`). Classic is
the palette above and is never changed by the look. With `data-look="japanese"` three blocks,
`html[data-look='japanese'][data-theme='light' | 'sepia' | 'dark']`, redefine exactly the tokens below; every other
token (page filters, highlight colours, `--search-hit`, `--search-hit-current`, sizes, fonts) is inherited from the
theme's Classic block. Light is Washi & Sumi, Dark is Aizome Night, Sepia is Sakura Dusk.

| Token | Light: Washi & Sumi | Dark: Aizome Night | Sepia: Sakura Dusk |
|---|---|---|---|
| `--bg` | `#F3EFE4` | `#000000` | `#F3E8E1` |
| `--surface` | `#FAF7EF` | `#000000` | `#FAF1EB` |
| `--surface-raised` | `#FFFDF8` | `#0E1420` | `#FFF8F3` |
| `--reading-bg` | `#E7E1D2` | `#000000` | `#E9DAD1` |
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
| `--page-shadow` | `0 2px 6px #26252A1A, 0 12px 28px #165E831A` | `0 0 0 1px var(--border)` | `0 2px 6px #3B2A2E1A, 0 12px 28px #8E3B5C1A` |
| `--art-opacity` (new, Japanese only) | `0.08` | `0.15` | `0.1` |

`--art-opacity` is the opacity of the Library art layer; it may be tuned downward freely, upward only to `0.15`
and only while `--text` and `--text-muted` keep 4.5:1 against each art ink (`--text`, `--accent`, `--coral`)
blended at that opacity over `--reading-bg`. It is not defined in the Classic look. A unit test checks the
contrast table (text pairs 4.5:1, non-text 3:1) for the three Japanese blocks; the Classic blocks are outside it.
