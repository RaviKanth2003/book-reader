# Design tokens

CSS variables, defined per theme on `html[data-theme=...]`, and mapped to Tailwind utilities
(for example `--color-surface: var(--surface)` inside Tailwind's `@theme`) so classes like
`bg-surface` follow the active theme. Contrast ratios are against the background named.

> These are the **base** values. Margin, the only look, overrides many of them (colours, radii, sizes) in the
> `html[data-look='margin']` blocks of `styles.css`: read the value there first. A token those blocks don't
> set keeps the value below.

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

The text selection is `--accent` at 35 % in Light and Sepia and 42 % in Dark (F-052; band and text on the base
tokens 2.02:1 and 5.52:1). Highlight bands on black paper are 2.04:1 to 2.47:1, text
6.00:1 to 6.45:1 (`--highlight-opacity` unchanged).

## Typography

- Family: `"Atkinson Hyperlegible Next Variable"` for text, `"Atkinson Hyperlegible Mono Variable"` for numbers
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
