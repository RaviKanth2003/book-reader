---
id: F-033
title: Japanese look, step 1 (look setting, palettes, Library art)
release: v0.7
status: retired
depends_on: [F-005, F-011, F-022, F-023, F-028]
---

Drafted 2026-11-29 from Fable's proposal `docs/reviews/ui-art-proposal-2026-11-29.md` (option C and
"Recommended first step"), at the learner's request ("get those specs drafted"). Size **M**, tier
**ordinary** with an Opus review, because it changes `src/main` (the window's background colour).
F-034 holds the later steps. Spec review round 1 was decided by Fable in the learner's place on
2026-11-29: `docs/reviews/fable-decisions-F-033-F-034.md`.

## User story
As a reader who spends long evenings in the app, I want a second "Japanese" look, with its own
calm palette for each reading theme and quiet art on the Library screen, so that the app feels
like a pleasant place to return to, while my pages and highlights look exactly as they do now
(product spec principle "the book is the hero"; `ui-design` skill: "a cozy, colorful reading
nook").

## Scope
In:
- A new `look` field of `settings.json`: `'classic'` (default) or `'japanese'`; a "Look" choice in
  the Settings dialog (F-022's dialog, a radio group like Theme)
  (changed by F-058, 2026-12-25: a third value, `'margin'`, shown as `Margin (preview)`; no
  `schemaVersion` bump; `LOOKS` has three entries and `LOOK_BACKGROUNDS` nine values. Classic stays
  the default, and a `look` that is none of the three shows Classic. This spec's Japanese rules,
  its AC-4 token set and the Nunito font for Classic and Japanese are unchanged; Margin's tokens and
  fonts are F-058's)
- `data-look` on `<html>` of the main window and of the link question's view (F-028), next to
  `data-theme`
- The three palettes, applied per reading theme when the look is Japanese: Light is **Washi &
  Sumi**, Dark is **Aizome Night**, Sepia is **Sakura Dusk** (values below)
- The window's background colour before first paint follows look and theme
- Library background art only: one decorative inline SVG layer per theme behind the Library
  screen shown when no book is open (F-011's `LibraryScreen`: the Library with Recent, and the
  empty state). The Library opened over a book (`Ctrl+L`, the Library button) gets the palette
  but no art
- `.claude/skills/ui-design/tokens.md` and `SKILL.md` gain one added section each, "Japanese
  look": the palette table and the art rules of this spec. Additions only; no existing line of
  either file is changed or removed. The planner writes the exact text in the plan; Fable
  approves it there in the learner's place (agent-system files; `docs/orchestration.md`, "Fable
  reviews for the learner"). If an existing rule would have to change, the builder stops and
  reports it

Out (all of it comes in F-034, `docs/features/F-034-japanese-look-details.md`):
- Art in the reading view (the bottom band), and the "Background art" switch (field `lookArt`).
  In this step the Classic look is the way to have no art. F-034 amends AC-6 when it adds the
  switch
- Art in the Library opened over a book (not planned: the book stays mounted under it, and
  F-032's memory limits are close)
- Display fonts (`--font-display`)
- Art in empty states and dialogs, and the toolbar seal
- The app icon variant
- Dyed highlight colours (Fable's optional later step; not planned, see F-034)
- A toolbar control for the look (it lives in Settings only; the toolbar keeps its three theme
  buttons)
- Following the Windows setting, custom colours, a per-theme look (one `look` for all three themes)

## Acceptance criteria
- AC-1: Given a new install (no `settings.json`), when the app starts, then `<html>` has
  `data-look="classic"` and every token has its Classic value. Given an existing `settings.json`
  without a `look` field, when the app starts, then the same holds and the file on disk is
  byte-identical until a setting is changed (no `schemaVersion` bump: it stays 1). Given
  `settings.json` holds `"look": "zen"` (or a non-string), when the app starts, then Classic is
  used and the other settings are kept. Given `settings.json` holds `"look": "japanese"` and each
  theme in turn, when the app starts, then `<html>` has `data-look="japanese"` and the main
  window's `backgroundColor` is `LOOK_BACKGROUNDS.japanese[theme]`, the `--bg` of that look and
  theme (no Classic frame first). The colour is observed in a unit test of the pure function that
  picks it from the saved settings, together with the unit test that compares `LOOK_BACKGROUNDS`
  with `styles.css`; no new test hook.
- AC-2: Given Settings is open, when I choose "Japanese", then `<html>` has `data-look="japanese"`
  at once (no restart), `settings.json` holds `"look": "japanese"`, the "Japanese" radio is
  checked and "Classic" is not, and the choice works with the keyboard (arrow keys move it,
  `Space` selects). When the app restarts, then Japanese is still chosen; when I choose
  "Classic", then `data-look="classic"`, `settings.json` holds `"look": "classic"` and the
  Classic values are back. Given `settings.json` has a `schemaVersion` newer than the app knows
  (F-022 AC-6), when I choose "Japanese", then `data-look="japanese"` at once, the radios stay
  usable, F-022's read-only note is shown, and `settings.json` is byte-identical on disk
  afterwards.
- AC-3: Given the look is Japanese, when I switch the reading theme to Light, Sepia and Dark in
  turn (with and without a book open), then each of the tokens in the palette table below has the
  value of the matching column (Light: Washi & Sumi, Sepia: Sakura Dusk, Dark: Aizome Night), read
  as computed values from `<html>` and compared after trimming and lower-casing; `--art-opacity`
  is a number above `0` and at most `0.15`; `--page-filter`, `--page-filter-scanned`, the
  highlight tokens and `--search-hit`, `--search-hit-current` equal the Classic value of the same
  theme; and with the look Classic every token equals its F-005 value and `--art-opacity` is not
  defined. Given the link question (F-028) opens while the look is Japanese, then its view's
  `<html>` has `data-look="japanese"` and the same token values.
- AC-4: Given the three Japanese blocks of `styles.css` (one per theme), when the contrast of
  every pair in the contrast table below is computed from their token values (a unit test, WCAG
  2.x relative luminance), then each text pair is at least 4.5:1 and each non-text pair at least
  3:1 in all three themes. Given each art ink token (`--text`, `--accent`, `--coral`) blended at
  that theme's `--art-opacity` over `--reading-bg`, then `--text` and `--text-muted` each keep at
  least 4.5:1 against the blend (the worst the art can put behind Library text). The same test
  fails if a Japanese block defines a token other than those of the palette table, or leaves one
  of them undefined. The Classic blocks are not part of this test and are not changed by this
  feature.
- AC-5: Given `highlight-text.pdf` with a highlight of each of the five colours, in each theme,
  with no highlight selected, no search active and no popover open,
  when the look is Japanese instead of Classic, then (a) the five highlight swatch values and
  the saved colour names are unchanged, (b) the page canvases' computed `filter` equals the
  Classic one, (c) a screenshot of each page box (the canvas and its highlight layer, without the
  reading area around it) is pixel-identical in Classic and Japanese, and (d) the document holds
  no art layer while the book is shown, nor while the Library is shown over it (`Ctrl+L`), in
  either look.
- AC-6: Given the look is Japanese and no book is open, when the Library (with a Recent card) and
  the empty state are shown in Light, Sepia and Dark, then exactly one art layer
  (`[data-art-layer]`) is in the document, it is a sibling placed before the content,
  `aria-hidden="true"`, `pointer-events: none`, holds no focusable element, and its computed
  `opacity` equals that theme's `--art-opacity`; the motif groups of the active theme are
  displayed and those of the other two themes have `display: none` (Light: `fibres`, `hills`,
  `ring`; Dark: `waves`, `moon`, `asanoha`; Sepia: `dusk`, `branch`, `mist`, `petals`, each a
  `<g data-art="...">`); and the Recent cards, folder pills and the indicator have an opaque
  `--surface-raised` background. When the look is Classic, when a book is open, or when the Library is
  shown over an open book, then no art layer is in the document.
- AC-7: Given the look is Japanese, when the Library is shown in each theme, then there are 0
  blocked requests, and the art layer's markup holds no `<image>`, `<img>`, `<foreignObject>`,
  `<filter>`, `<animate*>`, `<set>`, `url(` pointing outside the document, `data:` bitmap or
  `@keyframes`, and no colour other than `none`, `currentColor`, `var(--text)`, `var(--accent)`
  and `var(--coral)` (`white` and `black` are allowed inside a `<mask>` only); its computed
  `animation-name` is `none` and its `transition-duration` is `0s` on every element (a unit test
  over the component's markup, plus one e2e). Under forced colours the layer is hidden
  (`display: none`).

## Data and interfaces
- **Saved data: no `schemaVersion` bump.** `settings.json` gains `look: 'classic' | 'japanese'`,
  default `'classic'`, in F-023's `createSavedFile` field list (`src/main/saved/app-files.ts`,
  both the normal and the test-mode list) and in its `rendererFields`. Validator: exactly one of
  the two strings. Written only through `patchSaved('settings', { look })`. An older app opening
  a newer file ignores the field (F-000's unknown-field rule).
- **`src/shared/themes.ts`:** `LOOKS = ['classic', 'japanese'] as const`, `Look`, `DEFAULT_LOOK`,
  `isLook`; `THEME_BACKGROUNDS` becomes per look and theme (`LOOK_BACKGROUNDS[look][theme]`, six
  lower-case `#rrggbb`). The existing unit test that compares `styles.css` with it covers six
  pairs. A pure function picks the window colour from the saved `look` and `theme` (AC-1's unit
  test).
- **`src/shared/ipc.ts`:** `Settings` gains `look: Look`; `LinkQuestionData` gains `look: Look`
  (main fills it from the saved settings when it opens the question).
- **Main:** `src/main/window.ts` and `src/main/index.ts` read `look` and `theme` together for the
  window's `backgroundColor`, as F-005 does for `theme` alone.
- **Renderer:** `stores/settings-store.ts` gains `setLook(look)` (store first, then patch, as
  `setTheme`); `features/themes/apply-theme.ts` sets `document.documentElement.dataset.look`;
  `link-dialog/main.tsx` applies `data-look` too; components never read the look in code
  (`ui-design` skill), only CSS does.
- **Tokens (`src/renderer/src/styles.css`):** three blocks
  `html[data-look='japanese'][data-theme='light' | 'sepia' | 'dark']` that define exactly the
  tokens of the palette table (`--art-opacity` is its last row). Every other token (page filters,
  highlights, search mark fills, sizes, fonts) is inherited from the theme's Classic block.
  Classic blocks are untouched.
- **Art:** new `src/renderer/src/components/art/library-art.tsx`: one component, a `theme`-free
  inline SVG whose root has `data-art-layer` and `opacity: var(--art-opacity)`. Each motif is a
  `<g data-art="fibres | hills | ring | waves | moon | asanoha | dusk | branch | mist | petals">`;
  CSS (`[data-theme]` selectors on `<html>`) displays the active theme's groups and sets
  `display: none` on the others. Coloured only with the art ink tokens (`currentColor`,
  `var(--text)`, `var(--accent)`, `var(--coral)`), the same way `open-book-illustration.tsx` is
  built. A shape may have its own `opacity` below 1 for a lighter tone (the three hill layers);
  the layer's `--art-opacity` is the ceiling. No bitmap, no SVG `filter`, no `mix-blend-mode`, no
  `background-attachment: fixed`, no animation. It is clipped to the Library's box and scales with
  `preserveAspectRatio="xMidYMax slice"`, so there is no scrollbar at 640 px wide.
- **Art mount point:** `LibraryScreen` in `features/library/library-screen.tsx`, in both of its
  rendered branches (the empty state and `LibraryView`), only when the look is Japanese (an
  app-level check of the look is allowed here to skip mounting, not to style). `LibraryScreen`
  paints `--reading-bg`, then the art, then the content; the art does not scroll with the
  content. In that place `LibraryView`'s own opaque `--reading-bg` background must not cover the
  art (the plan says how). `LibraryOverlay` (the Library over an open book) is not changed: no
  art, and its opaque background still covers the book. While the first scan is not back,
  `LibraryScreen` renders nothing, as today, so there is no art either.
- **Specs updated at Gate 2:** F-022's Scope and UI (a fourth group, "Look") and F-005's window
  background rule (look and theme). Existing tests that count the Settings groups or read
  `THEME_BACKGROUNDS` change deliberately and in the plan, never weakened (hard rule 5).
- **Logging:** none added.
- **Release doc:** the release the learner places this in gets a build-order row.

### Palette table (new values for existing tokens, from the proposal)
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
| `--art-opacity` (new token; start value) | `0.08` | `0.15` | `0.1` |

Changed by F-052 (2026-12-25, learner: "night mode should be completely dark"): five Aizome Night
values in the table are F-052's. Before it they were `--bg` `#121826`, `--surface` `#1A2233`,
`--surface-raised` `#232D42`, `--reading-bg` `#0C111B` and `--page-shadow`
`0 2px 8px #00000066, 0 12px 32px #00000080`. The window's colour before first paint
(`LOOK_BACKGROUNDS.japanese.dark`) is `#000000` with them. Aizome Night keeps its indigo in the
accent, the text and line tints, the raised grey and the art; `--accent-contrast` stays
`#0C111B`. Classic Dark's same five tokens are black too, with `--surface-raised` `#131019`.

Two Sakura Dusk values differ from the proposal (Fable, 2026-11-29, computed for this review):
`--coral` was `#D4577A`, which gives 2.83:1 on `--reading-bg` (needs 3; now 3.22), and
`--text-muted` was `#6C5759`, which left no room for art behind muted text (4.90:1 on
`--reading-bg` before any art; now 5.48).

`--art-opacity` is the one value that may be tuned in review without a spec change: downward
freely, upward only to `0.15` and only while AC-4's art ink rule passes. The start values pass it
(the tightest is Light, `--text-muted` over `--text` ink: 4.55). AC-3 therefore checks its range,
not one number.

The page filters, the highlight colour tokens and the search mark fills (`--search-hit`,
`--search-hit-current`) are not in the table and are not redefined (AC-3, AC-5).
`--highlight-selected` and the current search match's outline already follow `--accent` and
`--coral`, so they change with the look; that is intended.

### Contrast table (AC-4)
| Pair | Needs |
|---|---|
| `--text` on `--bg`, `--surface`, `--surface-raised`, `--reading-bg` | 4.5 |
| `--text-muted` on `--bg`, `--surface`, `--surface-raised`, `--reading-bg` | 4.5 |
| `--accent-contrast` on `--accent` and on `--accent-hover` | 4.5 |
| `--accent` on `--surface` and on `--accent-soft` | 4.5 |
| `--warning-text`, `--danger`, `--success` on `--surface` | 4.5 |
| `--warning`, `--coral`, `--focus-ring` on `--surface` and `--reading-bg` | 3 |

Fable computed every pair of this table for the three Japanese palettes on 2026-11-29; all pass
with the values above. The tightest are Sakura Dusk's `--coral` on `--reading-bg` (3.22) and
Washi & Sumi's `--warning` on `--reading-bg` (3.25) for non-text, and Sakura Dusk's `--success`
on `--surface` (4.58) for text. If the test disagrees, the builder stops and reports it; a value
is changed in this spec, never in the test. The Classic palettes are outside this test: by this
table five pairs of Classic Light and four of Classic Sepia are below the thresholds today (for
example `--success` on `--surface`, 3.45). F-005 owns those values; the list is in the decisions
file.

## UI
Follows the `ui-design` skill (three themes, keyboard, reduced motion). Mockup:
`docs/design/japanese-theme-mockup.html` (the Library of each theme).
- **Settings dialog:** a new group "Look" with radios "Classic" and "Japanese", built like the
  Theme group (same component, same spacing), below Theme. A line in `--text-muted` under the
  group: "Japanese changes the colours and adds soft art to the Library. Pages stay as they are."
  When `settings.json` is read-only (a newer `schemaVersion`), the group stays usable and F-022's
  note is shown; the change lasts for this session only (F-022 AC-6; AC-2 here).
- **Toolbar:** unchanged. Three theme buttons; the look follows whichever theme is active.
- **Library (no book open):** the art sits behind everything (below the content, no layout
  effect, it does not scroll). Headings and section captions sit directly on the scene; cards,
  folder pills and the indicator keep a solid `--surface-raised` background. Nothing moves.
- **Library over an open book:** the look's palette, no art.
- **Pages and the reading view:** untouched in this feature (AC-5).
- **States:** every state `LibraryScreen` renders with no book open shows the art behind its
  content: the empty state (no folder, no recent books), and `LibraryView`'s loading, "no
  folders" and error states. Nothing else changes in them. Before the first scan is back the
  screen is the plain reading background, as today. There is no state of its own for the art: it
  is static markup.
- **Reduced motion:** no effect, nothing animates.
- **Accessibility:** the art layer is `aria-hidden` and not focusable; the focus ring is always
  `--focus-ring` of the active look; the radio group has a visible label.

## Edge cases
- The theme changes while the look is Japanese: tokens and the art group switch at once; a book
  that is open is not redrawn (its filters don't change)
- The look changes while a book is open: same, the pages don't redraw (AC-5)
- `settings.json` read-only (newer version): F-022 AC-6 and F-023's rule, the choice applies in
  memory only (AC-2)
- `settings.json` damaged: F-000 rule, defaults, so Classic
- Window narrower than 640 px or very wide: the art is clipped, never scrolls, never moves layout
- Library with no folder and no recent books: the empty state shows over the art
- The Library opened over a book (`Ctrl+L`, the Library button): no art (AC-6); closing it
  changes nothing
- High-contrast (forced colours) mode: the art is hidden, tokens follow the system
- Right-to-left books: the Library is not mirrored by the reading direction; the art is
  decorative and is not mirrored either
- A look value written by a later version of the app: treated as invalid, Classic is used, the
  file is not rewritten until a setting changes
- Memory: the art is vector only and is never in the document while a book is open, not even
  under the Library overlay (AC-5, AC-6), so F-032's memory specs are not affected; they are not
  part of this feature's run

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (field validator and default in `app-files`, the invalid and missing cases; the window colour function for both looks and three themes; the six-pair `LOOK_BACKGROUNDS` check against `styles.css`) + e2e (`settings.json` written by the test before start: missing field, invalid value, `japanese`; file bytes compared) | none |
| AC-2 | e2e (Settings radios with the keyboard, restart, back to Classic; `schemaVersion: 999` as in F-022 AC-6, file bytes compared) | none |
| AC-3 | unit (every Japanese block in `styles.css` has the table's values; Classic blocks unchanged) + e2e (computed values per theme with and without a book; the link question view) | `two-pages.pdf` |
| AC-4 | unit (WCAG contrast over the parsed `styles.css` tokens: the contrast table, the art ink rule, the exact token set of each Japanese block) | none |
| AC-5 | e2e (the test makes one highlight of each colour; page-box screenshot compare, filters, no art layer with the book shown and with the Library over it) + unit (highlight swatches unchanged) | `highlight-text.pdf` |
| AC-6 | e2e (art layer per theme in the Library and in the empty state: attributes, computed opacity, displayed motif groups, opaque cards and pills; absent in Classic, while reading and in the Library over a book) | `highlight-text.pdf` (a Recent card) |
| AC-7 | unit (markup scan of `library-art.tsx`) + e2e (0 blocked requests, by the session block's counter the existing e2e specs read; no animation or transition; forced colours with `page.emulateMedia({ forcedColors: 'active' })`) | none |

Per Fable's cost advice (proposal, "Test cost"): the full three-theme visual runs stay on
Classic; Japanese gets the token, contrast and no-tint tests above plus one screenshot per theme.

## Open questions
Questions 1 to 3 of the draft were decided by Fable in the learner's place on 2026-11-29
(`docs/reviews/fable-decisions-F-033-F-034.md`) and are now part of the spec. One is left, and it
is the learner's (a ROADMAP decision):
1. **Release placement.** `release:` is `unplaced`; ROADMAP is not touched. The learner places
   it.

## Changed by F-064 (2026-12-26)
In the Margin look the Look group stands in the `Reading` block of the Settings screen (until F-067), as three equal parts; `Margin (preview)` may wrap to two lines. Choosing `Classic` or `Japanese` there shows the Settings dialog at once; choosing `Margin (preview)` in the dialog shows the screen, with the focus on its first control.
