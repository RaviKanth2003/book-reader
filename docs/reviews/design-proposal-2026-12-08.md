# Design proposal: the next level of the look (2026-12-08)

Written by Fable as designer, at the learner's request: "I want even more better design. let fable
design it and opus decide the feel and add it." Nothing in the app changed. **No winner is picked
here: Opus decides the feel.**

Mockup: `docs/design/design-directions-2026-12-08.html` (one file, no outside resource; a copy is in
`artifacts/design-directions.html`). It shows the three directions side by side over the Library,
the reader (toolbar, Contents panel, a spread), the Settings dialog and the empty state with a
toast, with a Light / Dark / Sepia switch, a season switch for direction C and a "Replay motion"
button.

## What is the same in all three directions

F-033 gave the Japanese look its colours and the Library art. The rest of the chrome (type, shape,
shadows, motion, toolbar, panels, dialogs, cards) is still the Classic one with new colours. Each
direction below is a complete answer for that rest.

| Fixed | Why |
|---|---|
| Only the Japanese look changes; Classic keeps every value | F-033 AC-1 and AC-3; nobody loses today's look |
| F-033's three palettes stay as they are (Washi & Sumi, Aizome Night, Sakura Dusk) | They are tested (F-033 AC-4). Every direction only **adds** tokens |
| PDF pages, page filters, highlight colours and search marks are untouched | "The book is the hero"; F-033 AC-5's pixel test stays the proof |
| Nunito stays the interface font; nothing loads from the network | Hard rule 1; `ui-design` skill |
| The app icon stays as today | Learner, 2026-11-29 |
| Nothing moves while reading unless the reader caused it; reduced motion means fades only | `ui-design` principle 4 |
| Art keeps F-033's rules: inline SVG, art inks only, no bitmap, no SVG `filter`, no blend mode, no animation, hidden under forced colours | F-033 AC-7, F-032's memory limits |
| Components never read the look in code | `ui-design`, "Japanese look". So every direction is built as **look-scoped tokens**: Classic defines them with today's values, the Japanese blocks redefine them |

That last row is the main piece of engineering in every direction. Today radius, shadow and
duration are fixed values in Tailwind's `@theme`. They become variables (`--radius-*`,
`--shadow-chrome`, `--shadow-raised`, `--shadow-dialog`, `--duration-fast`, `--duration-slow`,
`--ease-soft`, `--font-display`) that Classic sets to exactly today's numbers. What breaks without
it: components would need `if (look === 'japanese')`, which the skill forbids and which doubles
every visual test.

## The three directions at a glance

| | A · Ma (quiet ink) | B · Kami (crafted paper) | C · Kisetsu (bold, seasonal) |
|---|---|---|---|
| Feel | Calm, minimal, a printed page. Hairlines and empty space do the work | Warm and tactile. Layered paper, soft shadows, small book-making details | Bolder and playful. Big headings and a season colour that follows the calendar |
| Closest to | a quiet reading app | a stationery shop | Classic's "cozy, colorful nook", in Japanese dress |
| New colours | none | 2 per theme (6) | 2 per season per theme (24) |
| New font | 1 (mincho serif), licence unconfirmed | 1 (textbook-hand face), licence unconfirmed | none |
| Art | less than F-033; no reading band | F-033's art plus paper grain on the chrome | Library hero motif per season; F-033's scene removed |
| While reading | the quietest of the three | quiet; soft shadows only | quiet, plus a 3 px season stripe under the toolbar |
| Effort | S to M | M to L | L |
| Main risk | may feel plain; serif at small sizes | many small details to test; grain and shadow cost | test matrix (seasons x themes); "quiet" is easiest to lose |

Contrast numbers below are WCAG 2.x ratios, computed for this proposal from the hex values. AA
needs 4.5:1 for text and 3:1 for large text and non-text marks. Columns are Light / Dark / Sepia.

---

## A · Ma (quiet ink)

*Ma* is the pause, the empty space. The chrome steps back: the toolbar takes the window's colour,
shadows go away, lines get thin, and headings use a book serif.

### Tokens

**Colours: no new values.** A uses existing tokens in new places. The pairs that are new:

| Pair | Light | Dark | Sepia | Where |
|---|---|---|---|---|
| `--text` on `--bg` | 13.2 | 14.2 | 11.2 | toolbar and panels now sit on `--bg` |
| `--text-muted` on `--bg` | 6.0 | 7.5 | 6.2 | section labels, page numbers in panels |
| `--accent` on `--bg` | 6.2 | 8.2 | 6.0 | the current row and pressed icon (text and a 2 px bar) |

| Group | Values |
|---|---|
| Type | Display: a mincho serif, weight 500 (700 for emphasis), tracking 0.01em, line height 1.25. Sizes: 12 · 14 · 16 · 20 · `--text-title` 24 · `--text-display` 36. Section labels: Nunito 12 px, weight 700, tracking 0.08em, `--text-muted`, sentence case |
| Radius | sm 4 · md 6 · lg 10 · covers 2 · pill stays 999 |
| Shadow | chrome: none · raised: `0 1px 0 var(--border)` · dialog and toast: `0 12px 32px` of `--text` at 14% (black in Dark) · `--page-shadow` unchanged |
| Motion | 120 ms (hover, focus) · 200 ms (panels, dialogs, toasts) · `cubic-bezier(0.2, 0, 0, 1)` · dialogs and toasts rise 4 px while fading · reduced motion: fade only |
| Space | Library padding 28 to 48 px by window width; section gap 32; a hairline under the Library heading |

### What changes on each screen

- **Toolbar:** `--bg` instead of `--surface`, one hairline below. Buttons lose their border until
  hovered. A pressed icon (open panel, current theme) shows a 2 px `--accent` underline, not a
  soft fill. Seal 22 px, nearly square (F-034).
- **Library:** heading at 36 px in the serif with the book count above it; folder pills become
  outlined tags; section titles become small tracked labels with a hairline running to the edge.
  Covers get a 1 px outline and no shadow; progress is a 2 px line.
- **Reader:** no reading band (A drops that part of F-034). Page arrows are bare icons until
  hovered. The indicator is a small outlined tag.
- **Side panels (Contents, Highlights, Search):** on `--bg`; the current row is marked by a 2 px
  accent bar at its left edge and accent text.
- **Dialogs:** radius 10, the serif title, groups separated by hairlines, group labels in the
  small tracked style.
- **Empty states and toasts:** F-034's motif behind the open book, the serif heading; toast with
  the one soft dialog shadow.
- **Art:** thinner than F-033: the wave field (Dark) and loose petals (Sepia) go; the ring, moon,
  one hill line and the branch stay.

### Effort and risk

- **Effort: S to M.** Almost all CSS under the Japanese blocks once the tokens are look-scoped;
  no new component, no new setting.
- **Risks:** (1) it can read as "plain" next to the learner's wish for "even more"; (2) the pressed
  state is an underline, not a fill: it needs 3:1 against `--bg` (it has 6.0 or more) and must not
  be the only sign (it keeps `aria-pressed`); (3) a serif at 20 px on a low-density screen can
  look thin: never below `--text-lg`, as F-034 already says; (4) removing art changes F-033 AC-6's
  motif list, a deliberate test change in the plan.

### F-034 or new work

| Part | Where |
|---|---|
| Display font (F-034 already names Shippori Mincho 500 and 700), empty-state motif, seal, "Background art" switch | **F-034** as drafted |
| Reading band | **F-034, removed** from scope for this direction |
| Look-scoped radius, shadow and motion tokens; toolbar, panel, dialog, card and indicator restyle; thinner Library art | **new feature** ("Japanese look, step 3: chrome") |

---

## B · Kami (crafted paper)

*Kami* is paper. Surfaces are sheets lying on a desk: each has an edge and a soft warm shadow.
Small book-making details carry the look: a band across the dialog title like the paper band on a
Japanese book, a stitched (dashed) line, a spine shade on covers.

### Tokens

| New token | Light | Dark | Sepia | Use |
|---|---|---|---|---|
| `--surface-sunken` | `#EDE8DA` | `#141B2A` | `#EFE1D9` | wells: setting groups, inputs, progress track |
| `--paper-edge` | `#CFC6B0` | `#0C111B` | `#D6BDB5` | the 1 px underside of buttons, pills and covers (decoration) |
| `--grain-opacity` | `0.05` | `0.06` | `0.05` | opacity of the paper-fibre tile on toolbar, panels and dialogs |

| Pair | Light | Dark | Sepia |
|---|---|---|---|
| `--text` on `--surface-sunken` | 12.4 | 13.8 | 10.6 |
| `--text-muted` on `--surface-sunken` | 5.6 | 7.3 | 5.8 |
| `--accent` on `--surface-sunken` | 5.8 | 8.0 | 5.6 |
| `--text` / `--text-muted` on `--accent-soft` (the dialog band) | 12.2 / 5.5 | 10.1 / 5.3 | 10.4 / 5.8 |
| `--text-muted` on `--surface-raised` (cards) | 6.7 | 5.8 | 7.1 |

| Group | Values |
|---|---|
| Type | Display: a textbook-hand face (candidate: Klee One 600), tracking 0, line height 1.2. Sizes: 12 · 14 · 16 · 20 · `--text-title` 24 · `--text-display` 30 |
| Radius | sm 10 · md 14 · lg 22 · covers 4 · pill 999 |
| Shadow | `--shadow-chrome`: `0 1px 2px` at 10% + `0 6px 16px` at 8% · `--shadow-raised`: `0 2px 4px` at 12% + `0 14px 32px` at 12% · `--shadow-dialog`: `0 4px 8px` at 12% + `0 24px 56px` at 18% (the theme's `--text` colour in Light and Sepia, black in Dark) |
| Motion | 160 ms · 260 ms · today's `cubic-bezier(0.2, 0.8, 0.2, 1)` · cards lift 2 px on hover, buttons press 1 px, dialogs and toasts rise 8 px while fading · reduced motion: fade only, no lift |
| Space | today's 4 px scale; cards get 10 px inner padding; setting groups 10 x 12 px in a well |

### What changes on each screen

- **Toolbar:** `--surface` with the grain tile, no border, a soft shadow below it. Buttons are
  small raised sheets with a `--paper-edge` underside. Seal 26 px, rounded (F-034).
- **Library:** F-033's scene stays. Each book is a raised paper card: cover with a spine shade and
  a stacked-page edge, title, page line, a 5 px progress bar in a sunken track. Section titles in
  the display face with a short `--coral` thread before them.
- **Reader:** F-034's reading band as drafted. Page arrows and indicator are raised sheets with
  the soft shadow.
- **Side panels:** `--surface` with grain and a shadow on the reading side instead of a border;
  a stitched line under the panel title; the current row is an `--accent-soft` pill.
- **Dialogs:** radius 22; the title sits on an `--accent-soft` band with a 5 px `--accent` top
  edge and a stitched line under it; each setting group is a sunken well.
- **Empty states and toasts:** F-034's motif; the primary button has a pressed-paper underside;
  toasts are raised sheets.
- **Texture:** one 120 px fibre tile (the pattern F-033 already draws), static.

### Effort and risk

- **Effort: M to L.** The shared components change shape (Dialog gets a title band, cards get a
  frame, the settings groups get wells), all through CSS and tokens, but each needs its three-theme
  check.
- **Risks:** (1) **texture delivery:** the mockup uses a CSS `background-image` with an inline SVG
  `data:` URI; the CSP allows `img-src data:`, but F-033 AC-7 forbids `data:` bitmaps in art, so
  the plan must say this is vector and where it may sit, or draw it as an inline SVG layer;
  (2) **paint cost:** large blurred shadows on the toolbar and panels repaint when panels slide;
  keep them off the reading area's children and measure with F-032's memory specs, alone;
  (3) **small window:** card frames cost about 20 px per column at 640 x 480; (4) the display
  face is the least "serious" of the three and the least certain to pass a licence check;
  (5) the most details, so the most review rounds.

### F-034 or new work

| Part | Where |
|---|---|
| Reading band, "Background art" switch, empty-state motif, seal | **F-034** as drafted |
| Display font | **F-034**, but the font named there changes (Shippori Mincho to Klee One), or B keeps Shippori Mincho to stay inside F-034's one licence check. A spec decision |
| `--surface-sunken`, `--paper-edge`, grain, shadows, dialog band, card frames, panel and toolbar restyle, motion | **new feature** |

---

## C · Kisetsu (bold, seasonal)

*Kisetsu* is the season. The palettes stay, and one extra colour pair changes four times a year,
taken from the computer's own clock at start (no network). Headings are large and heavy in Nunito
itself, so no new font is needed. The Library gets a coloured hero band with one season motif.

### Tokens

`--season` (marks, the seal, progress, the stripe, the small label in the hero) and `--season-soft`
(the hero band):

| Season | Light | Dark | Sepia |
|---|---|---|---|
| Spring (Mar to May), blossom | `#A83A63` / `#F6E1E8` | `#F2A0BC` / `#3A2231` | `#A8385F` / `#F5DCE3` |
| Summer (Jun to Aug), waves | `#0F6E7A` / `#D9ECEC` | `#7FCFD6` / `#17333A` | `#1F6B72` / `#DDE9E4` |
| Autumn (Sep to Nov), ginkgo | `#A63F18` / `#F6E3D3` | `#F0A070` / `#3A2618` | `#A04318` / `#F4DFCF` |
| Winter (Dec to Feb), pine and snow | `#2F6B4F` / `#DFEBE1` | `#9FD3B4` / `#1B3327` | `#3A6650` / `#E2E8DA` |

| Pair (worst season first) | Light | Dark | Sepia |
|---|---|---|---|
| `--season` on `--season-soft` (the hero's small label) | 4.9 to 5.1 | 6.8 to 8.0 | 4.8 to 5.3 |
| `--season` on `--surface` (stripe, toast edge) | 5.6 to 5.9 | 7.5 to 9.4 | 5.5 to 5.9 |
| `--season` on `--bg` | 5.2 to 5.5 | 8.4 to 10.5 | 5.1 to 5.5 |
| `--accent-contrast` on `--season` (the seal's mark) | 5.9 to 6.3 | 9.0 to 11.2 | 6.2 to 6.6 |
| `--text` on `--season-soft` (the hero heading) | 12.2 to 12.4 | 10.7 to 11.6 | 10.4 to 10.8 |
| `--text-muted` on `--season-soft` | 5.5 to 5.6 | 5.6 to 6.1 | 5.8 to 6.0 |
| `--accent-contrast` on `--accent` (filled current row, segments) | 7.1 | 8.8 | 7.2 |

| Group | Values |
|---|---|
| Type | Display: Nunito 900, tracking -0.02em, line height 1.1. Sizes: 12 · 14 · 16 · 20 · `--text-title` 28 · `--text-display` 44 |
| Radius | sm 12 · md 16 · lg 24 · covers 10 · buttons and icon buttons fully round |
| Shadow | `--shadow-chrome`: `0 2px 6px` at 10% · `--shadow-raised`: `0 8px 24px` of `--season` at 22% · `--shadow-dialog`: `0 24px 64px`, `--season` at 26% mixed into the ink |
| Motion | 180 ms · 300 ms · `cubic-bezier(0.2, 0.8, 0.2, 1)` · covers grow to 1.03 on hover, dialogs and toasts rise 12 px while fading, segment choices slide their fill · reduced motion: fade only, no scale |
| Space | today's scale; hero band padding 16 x 20, minimum height 108 px |

### What changes on each screen

- **Toolbar:** `--surface` with a 3 px `--season` stripe as its bottom edge; round buttons; the
  pressed icon is filled with `--accent`. Seal in `--season` (F-034's seal, recoloured).
- **Library:** a hero band (`--season-soft`, radius 24) holds a small season label, the 44 px
  heading, the folder pills and one motif on the right at half strength (no text sits over it).
  F-033's full-screen scene is removed in this direction: the band replaces it. Covers get round
  corners and a season-tinted shadow on hover; progress is 6 px in `--season`.
- **Reader:** the stripe and the seal are the only season marks; F-034's band as drafted; the
  indicator gets a 6 px season dot.
- **Side panels:** the current row is filled with `--accent`.
- **Dialogs:** radius 24, a heavy title with a season dot, choices as segmented pills instead of
  radios (still a radio group for the keyboard and screen readers). Settings gains "Season: follow
  the calendar / pick one".
- **Empty states and toasts:** heavy heading, a glowing primary button, toasts with a 4 px season
  edge.

### Effort and risk

- **Effort: L.** A new setting (`season`, saved through F-023, no `schemaVersion` bump), a pure
  function from the date to a season with unit tests, `data-season` on `<html>` of the main window
  and of the link question, 24 colour values with contrast tests, four motifs, the hero, and the
  segmented control as a new shared component.
- **Risks:** (1) **test matrix:** 3 themes x 4 seasons; keep full runs on one season and test the
  others by tokens and contrast only; (2) **calm:** the stripe is always visible while reading; it
  must be the only season mark there, and the season must change only at app start, never during a
  session; (3) rounded cover corners clip the corners of real cover images: 10 px may be too much
  on small covers; (4) removing F-033's Library scene throws away merged, tested work and changes
  F-033 AC-6 deliberately; (5) coloured shadows are easy to overdo in Dark, where the mockup's
  glow is the loudest thing on the screen; (6) cultural care: season motifs are common traditional
  ones (blossom, waves, ginkgo, pine and snow), drawn from scratch, no kanji, no flag-like disc.

### F-034 or new work

| Part | Where |
|---|---|
| Reading band, "Background art" switch, empty-state motif, seal | **F-034** as drafted (seal colour becomes `--season`) |
| Display font | **F-034, removed**: C uses Nunito, so the font piece and its licence check are dropped |
| Season tokens, setting and `data-season`; hero band and motifs; segmented control; stripe; restyle; motion | **new feature**, large enough to split in two: (a) chrome and type, (b) seasons |

---

## Open points for whoever decides

1. **Fonts are unconfirmed.** I could not check any font package from here. Shippori Mincho (A) and
   Klee One (B) are named from memory as SIL Open Font License 1.1; F-034's licence spike applies
   unchanged, and only one font should be added. The mockup shows stand-ins from fonts installed on
   Windows (Yu Mincho, UD Digi Kyokasho), so the real letterforms will differ a little. C needs no
   font.
2. **F-033's token test** fails when a Japanese block defines a token outside its palette table
   (AC-4). Every direction adds tokens, so that test's list changes deliberately, in the plan
   (hard rule 5: changed, never weakened).
3. **Mixing is possible** but has a cost: A's type with B's dialog band, or C's seasons as an
   option on top of A or B. Each mix is a new combination to test in three themes.
4. **New scope.** The new feature, its id and its release are a `ROADMAP.md` decision, which stays
   with the learner.
5. **What the mockup does not prove:** real covers, real book titles in other scripts, the 640 x 480
   window, forced colours, and the memory cost of shadows and texture. Those belong to the spec's
   test plan.
