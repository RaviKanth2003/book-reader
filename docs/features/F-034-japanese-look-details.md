---
id: F-034
title: Japanese look, step 2 (reading band, fonts, empty-state art)
release: v0.13
status: retired
depends_on: [F-033, F-001, F-005, F-018, F-032]
---

> **Not built (2026-12-25).** The learner chose one look, Margin ("one look is fine for me"). The
> Japanese look was removed at F-067 and F-068, and this spec fell away with it. **Retired at
> F-068's Gate 2 (2026-12-26);** the file stays as history, because old decision files point at it.

Drafted 2026-11-29 from `docs/reviews/ui-art-proposal-2026-11-29.md`, shorter than F-033 on
purpose: these are the later steps. Everything here applies only when the look is Japanese
(F-033). Spec review round 1 was decided by Fable in the learner's place on
2026-11-29 (`docs/reviews/fable-decisions-F-033-F-034.md`); the ACs are still an outline and get
their exact wording, and a full spec review, before Gate 1.

**Build order (decided):** piece A first, then piece B. If the learner places them in different
releases, the spec is split into two features at that point.
- **Piece A:** the reading band, the "Background art" switch, the memory check (AC-1, AC-2, AC-6)
- **Piece B:** the display font, the empty-state motif and toolbar seal (AC-3,
  AC-4)

## User story
As a reader who chose the Japanese look, I want the same quiet art around my reading area,
matching headings and art in the empty screens, so that the whole app feels
like one calm place, while the pages stay exactly as they are (product spec principle "the book
is the hero").

## Scope
In:
- **Reading band:** one static decorative inline SVG band along the bottom edge of the reading
  area, per theme (Light: a low hill line and fibres; Dark: a seigaiha band in the bottom 15%,
  fading up; Sepia: two mist bands and four petals in the bottom corners). It sits on
  `--reading-bg` behind the spread and never over a page. If it does not fit the memory rule
  (AC-6), the band is dropped and the rest stays.
- **"Background art" switch** in Settings, shown only while the look is Japanese (on by default;
  off removes the Library art and the band and leaves the palettes). Saved as `settings.json`
  field `lookArt: boolean`, default `true`.
- **Display font** for headings only (Library section titles, empty-state headings, dialog
  titles including Settings and the link question) through a new `--font-display` token: one
  font for all three themes, Shippori Mincho 500 and 700, Latin subset files only; never below
  `--text-lg`; Nunito stays the interface font. It is added only if the plan's licence check
  passes (Data and interfaces); if not, the font piece is dropped and headings stay Nunito.
- **Empty states:** the open-book illustration gets a small motif per theme (a brush ring behind it
  in Light, a small moon in Dark, one blossom in Sepia), in `features/open-book/
  open-book-illustration.tsx`, inside the illustration's own box (no text over it). F-033's
  Library scene stays behind the empty state. Dialogs and panels get no art (a 1 px `--border`,
  the look's tokens, the look's `--scrim`).
- **Toolbar seal:** a small vermilion (`--coral`) square with the book mark, left of the title; no
  pattern; in the Japanese look only (Classic keeps today's toolbar). If the toolbar does not
  stay on one row at 640 x 480 with the seal, the seal is dropped; no other toolbar control
  changes.

Out:
- Art over or under a page, a tint on a page, art that moves (never, same rule as F-033)
- Art in the Library opened over a book (F-033's decision; the band stays mounted under that
  Library, inert, as the rest of the book view)
- Dyed highlight colours: Fable recommends leaving them out; they would need F-008 and F-016
  visibility tests run again. Only if the learner asks
- Kanji or any text as decoration; a flag-like red disc; a per-theme or per-look icon (an app has
  one icon, in the window and the taskbar alike)
- App icon stays as today in every look (learner, 2026-11-29)
- Fonts loaded from the internet; the full Japanese character sets of the font packages; a second
  or third display font
- Taskbar or installer art, a splash screen

## Acceptance criteria
Outline only; the exact wording is written before Gate 1.
- AC-1: Given the look is Japanese and a book is open, when it is shown at fit zoom in each theme,
  then the band is behind the spread, `aria-hidden`, `pointer-events: none`, at most 15% of the
  reading area's height, its opacity is `--art-opacity`; and the page boxes (canvas and
  highlights) are pixel-identical to the Classic look (F-033 AC-5's test, extended). Given the
  zoom is above fit (F-006), then the band is not mounted (the pages cover it anyway).
- AC-2: Given the look is Japanese, when I turn "Background art" off, then no art element is in
  the Library or the reading view, the palettes stay, the choice (`lookArt`) is saved and
  restored, and the default for new and existing installs is on (no `schemaVersion` bump). Given
  the look is Classic, then the switch is not shown. Given `settings.json` is read-only, then the
  switch still works for this session (F-022 AC-6).
- AC-3: Given the look is Japanese, when the Library, an empty state, Settings and the link
  question (F-028) are shown, then headings use `--font-display` and body text still uses Nunito;
  the font files load from the app's own files with 0 blocked requests; no heading is below
  `--text-lg`; a heading with characters outside the Latin subset (a book title with kanji)
  shows no missing-glyph box and falls back to Nunito and the system font; and contrast of every
  heading against its background is at least 4.5:1 (3:1 for large text) in each theme.
- AC-4: Given the look is Japanese, when the empty state is shown in each theme, then it has that
  theme's motif inside the illustration's box, the illustration stays `aria-hidden`, the "Open a
  book" button is still the only primary button, and the empty state's text keeps F-033 AC-4's
  contrast (no text sits over the motif). Given the look is Japanese at 640 x 480 with a book
  open, then the toolbar is on one row, no control is clipped (F-022's check) and the seal is
  `aria-hidden`; with the look Classic there is no seal and no motif.
- AC-6: Given the look is Japanese and the reading memory specs of F-032 (400% and the 200% text
  case), when they run alone with the band mounted, then each stays below F-032's own limit and
  its peak is at most 30 MB above the Classic run measured in the same way on the same day. If
  either part fails, the band is dropped (scope, "Reading band"). Also covers: no bitmap, no SVG
  `filter`, no blend mode, no animation, no network requests (as F-033 AC-7).

## Data and interfaces
- `settings.json`: `lookArt: boolean`, default `true`, through F-023's `createSavedFile` and
  `patchSaved`. No `schemaVersion` bump.
- **F-033 is amended at this feature's Gate 2:** F-033 AC-6 gains "and Background art is on", and
  "or Background art is off" in its last sentence; its e2e sets `lookArt`. F-033's tests change
  deliberately and in the plan, never weakened (hard rule 5).
- New `src/renderer/src/components/art/reading-art.tsx` (inline SVG, F-033's art ink tokens only),
  mounted in the `main` reading area in `app.tsx` as a sibling behind the spread, with the same
  rules as F-033's `library-art.tsx`.
- `--font-display` token in `styles.css` and the `@theme` mapping; font imports in
  `src/renderer/src/main.tsx` and in `link-dialog/main.tsx` (the link question is its own
  page); `docs/stack.md` gets the new row; `package.json` pins the exact version (hard rule 3).
- **Font licence check, a spike in the plan, before any font is added.** Fable named Shippori
  Mincho (said to be SIL Open Font License 1.1) and the package `@fontsource/shippori-mincho`
  **from memory, unconfirmed**. The plan must: confirm the package exists, open the licence file
  inside the package and confirm it is the OFL 1.1 (bundling and redistribution in the app
  allowed), pin the exact version, and import only the Latin 500 and 700 files (about 20-40 KB
  each), never the package's default CSS (several MB of Japanese glyphs). If any of this can't
  be confirmed, no font is added and no other font is substituted without asking.
- `docs/releases/<the release>.md` gets build-order rows.
- `.claude/skills/ui-design/tokens.md` and `SKILL.md`: the band, font and seal rules are added to
  F-033's "Japanese look" section, additions only, text in the plan, approved by Fable in the
  learner's place (the same rule as F-033).

## UI
Follows the `ui-design` skill and the mockup `docs/design/japanese-theme-mockup.html`. Settings:
a "Background art" switch in the Look group, under the Look radios, shown only while "Japanese"
is chosen. The art is static in every state; loading, empty and error screens keep their content
over it.

## Edge cases
- Window very small or very large: the band is clipped to the reading area, no scrollbar
- Both reading directions: the band is not mirrored (D12); decoration only
- Window is resized while a book is open: no re-render of pages because of the band
- The Library opened over a book: no art in it; the band under it is not unmounted
- Settings read-only: the switch applies for this session only (F-022 AC-6, F-023)
- A heading in a language the Latin subset lacks (a book title with kanji in a heading): falls
  back to Nunito and the system font, no missing-glyph boxes in app text (AC-3)

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (page-box pixels, placement, zoom above fit) | `highlight-text.pdf`, `two-pages.pdf` |
| AC-2 | unit (field default) + e2e (switch, hidden in Classic, read-only) | none |
| AC-3 | e2e (computed font families, blocked requests, a kanji title) + unit (contrast over the tokens) | none |
| AC-4 | e2e (motifs per theme; the toolbar at 640 x 480, as F-022's UI test) | F-022's toolbar fixture |
| AC-6 | e2e memory specs, run alone, one at a time (never next to another run) | the F-032 fixtures |

## Open questions
None. Questions 1 to 3 and 5 to 7 of the draft, and the review's missing questions, were decided by
Fable in the learner's place on 2026-11-29 (`docs/reviews/fable-decisions-F-033-F-034.md`) and
are now part of the spec. The learner decided the app icon (stays as today) and the release (v0.7) on
2026-11-29.
