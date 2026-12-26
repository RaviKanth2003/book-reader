---
id: F-005
title: Themes: Light, Sepia and Dark
release: v0.1b
status: done
depends_on: [F-023, F-024]
---

(Changed by F-067, 2026-12-26: one look. Margin's colours for the three themes are F-058's table;
the window's colour before the first paint is Margin's (`#d5d7d3`, `#d8cdb4`, black).)

## User story
As a reader who reads in the evening, I want Light, Sepia and Dark themes for both the interface
and the pages, remembered between sessions, so that bright white pages stop tiring my eyes at
night (product spec §1, criteria 6 and 7).

## Scope
In:
- The `theme` field of `settings.json` (this feature owns it: release doc "Saved-data contract")
- A theme control in the toolbar
- Applying the theme to the interface (`data-theme` on `<html>`, the tokens in the `ui-design`
  skill) and to the pages (`--page-filter`), including the window's background before the page
  paints
- The renderer's settings store (`stores/settings-store.ts`), reused by F-006 and F-022
- The Dark treatment of scanned pages: in Dark, scanned pages are inverted like text pages, so
  their paper is black too; photos in scans look like negatives and Sepia stays the theme for
  picture books (changed by F-052, learner decision 2026-12-25, decision 2; it replaces the
  learner's decision of 2026-11-21, option a: Dark inverts text pages and only dims scanned pages)
Out (goes to docs/backlog.md):
- Following the Windows light/dark setting automatically (backlog)
- Per-image treatment inside pages in Dark (photos on text pages, and since F-052 on scanned
  pages, are inverted with the page)
- Custom colors or brightness sliders (backlog)
- Highlight blending per theme (F-008)

## Acceptance criteria
- AC-1: Given the app in Light, when I click "Sepia" in the toolbar's theme control, then
  `<html>` has `data-theme="sepia"`, the toolbar's background is Sepia's `--surface` (`#FBF5E6`),
  the "Sepia" button has `aria-pressed="true"` and the other two `false`; the control is reachable
  with `Tab` and works with `Enter` and `Space`; the same holds for "Light" and "Dark", with or
  without a book open.
  (Changed by F-067, 2026-12-26: the control is the View menu's Theme group, read on the rail's
  background. With no book open the theme is Settings' `Theme` radio group: one `Tab` stop,
  chosen with the arrow keys or the mouse; `Enter` and `Space` apply to the View menu's buttons.)
- AC-2: Given I chose Sepia, when the app restarts, then Sepia is selected, `settings.json` holds
  `"theme": "sepia"`, and the window's background color is Sepia's `--bg` (`#F4ECD8`) from
  creation, so no Light frame is shown (product spec criterion 7); given `settings.json` holds
  `"theme": "purple"`, when the app starts, then Light is used and the other settings are kept.
- AC-3: Given Dark and `DeepWork.pdf`, when I page through 10 spreads, then on every spread each
  text page's canvas (F-024 kind `text`) has a mean luminance (WCAG relative luminance, as shown
  on screen) of at most 0.25 and each scanned page's canvas has `--page-filter-scanned` (AC-5;
  its luminance is only recorded), the toolbar and reading area
  use Dark's `--surface` and `--reading-bg`; and on `one-page.pdf` the shown text's contrast
  against the shown page background is at least 4.5:1 (product spec criterion 6).
  Changed by F-052 (2026-12-25): Dark's `--surface` and `--reading-bg` are black (`#000000`) in
  both looks, and a scanned page is inverted too. Its luminance stays "recorded only" here, because
  a picture page of a real book may be bright when inverted; F-052 AC-4 proves the darkness on
  `scanned.pdf` (mean luminance at most 0.10) and F-052 AC-3 raises the text contrast to 7:1.
- AC-4: Given a text page, when it is shown, then its canvas's computed CSS `filter` equals the
  active theme's `--page-filter` token (`none` in Light, `sepia(0.35) brightness(0.97)` in Sepia,
  the tuned value in Dark; the test reads the token, not a literal); the loading
  and error placeholders use the theme's tokens in all three themes.
- AC-5: Given Dark and `mixed-scanned.pdf`, when pages 2 (text) and 3 (scanned) are shown, then
  page 2's computed `filter` equals Dark's `--page-filter` token and page 3's equals Dark's
  `--page-filter-scanned` token (the test reads both tokens); every page of `scanned.pdf` uses
  `--page-filter-scanned`, including on its first paint (no frame with the text-page filter).
  Changed by F-032 once it ships (Fable for the learner, 2026-11-28): above fit spread a page has
  two canvases (backdrop and detail); "its canvas's `filter`" in AC-4 and AC-5 means both.
  Changed by F-052 (2026-12-25): in Dark the two tokens have one value, so page 3 still takes
  `--page-filter-scanned` (the choice by kind is unchanged) and looks like a text page; in Light
  and Sepia nothing changes.

## Data and interfaces
- `settings.json` → `theme: 'light' | 'sepia' | 'dark'`, default `'light'`; validator: one of the
  three strings. Registered with F-023's `settings` file; written only through
  `patchSaved('settings', { theme })`
- **Settings store** (`stores/settings-store.ts`, Zustand vanilla, like the other stores): filled
  once from `getSaved('settings')` before the app's first render and before F-026's reopen
  starts (spec-review-F-005 finding 3); `setTheme(theme)` updates the
  store at once, then patches; `readOnly` from the result is kept for F-022
- **Applying:** a subscription sets `document.documentElement.dataset.theme`; components never
  read the theme in code (`ui-design` skill). The shown theme is `settings.theme` unless the
  evening theme applies (F-043); the ACs here keep passing because its default is Off (changed by
  F-043)
- **Before first paint:** main reads `theme` at startup (F-023 loads `settings.json` before the
  window exists) and passes that theme's `--bg` as the window's `backgroundColor`. Main and the
  renderer read the three `--bg` values from one shared constant (`src/shared/themes.ts`) that
  `styles.css` must match (a unit test compares them). Amended by F-033 (Gate 2, 2026-12-08):
  the colour follows look and theme, `LOOK_BACKGROUNDS[look][theme]` (six values; it replaces
  `THEME_BACKGROUNDS`), picked by the pure function `windowBackground`; the Classic row holds
  this feature's Light and Sepia values unchanged; Dark is `#000000` in both looks (changed by
  F-052, 2026-12-25). (Changed by F-058, 2026-12-25: a third row, Margin, so nine values; its Dark
  is `#000000` too. Margin has its own token blocks in `styles.css` for the three themes; the
  Classic and Japanese tokens are unchanged.) Changed by F-043 (Gate 2, 2026-12-20):
  `windowBackground(settings, minutesOfDay)` takes this PC's local time and returns the `--bg` of
  the shown theme (the evening theme in its hours); the toolbar's theme control shows the shown
  theme, and a pick there during the evening is not saved (F-043, The rule)
- **Page filters:** tokens `--page-filter` (text pages) and `--page-filter-scanned` (scanned
  pages) per theme in `styles.css` and `tokens.md`; `PageCanvas` gets the page's kind from
  F-024's `getPageKind` and picks the token; F-024 asks for the kind before a page's first paint,
  so the right filter is set when the canvas is first shown (no flash of the inverted filter on a
  scanned page)
- Dark's filter is `invert(1) hue-rotate(180deg) brightness(0.85)` for both tokens: white paper
  becomes black and the brightness caps the glare of the text (changed by F-052, 2026-12-25;
  before it the text-page filter was `invert(0.88) hue-rotate(180deg)` and the scanned-page filter
  `brightness(0.7) contrast(0.95)`). Light and Sepia use the same value for both tokens too. The
  final values are in `tokens.md`. Tests read the tokens' computed values, never literals
  (spec-review-F-005 finding 2)
- Nothing else is saved

## UI
(Changed by F-061, 2026-12-25: in the Margin look `Light | Sepia | Dark` is a group in the rail's View menu, shown with a book open; the chosen one has a frame. Same function and saved value as the toolbar control; Settings has the theme as before.)

- Toolbar, right end, before the reading-direction toggle: a three-button group labelled
  "Theme", buttons "Light" (Sun icon), "Sepia" (Coffee icon), "Dark" (Moon icon); icon-only with
  `aria-label` and a tooltip with the same text; the active one highlighted like the direction
  toggle
- The change applies in one step; with `prefers-reduced-motion: no-preference` colors fade over
  150 ms, otherwise no transition
- The empty state's illustration, toasts, go-to-page and the indicator use the tokens, so they
  follow the theme
- Follows the `ui-design` skill (contrast pairs from `tokens.md`)

## Edge cases
- Read-only `settings.json` (newer version): the theme still changes for this session (F-023)
- A theme change while a page renders: only the CSS filter changes; nothing re-renders
- Wide pages and single-page mode: same filter rules
- `broken-page.pdf` page 7's error placeholder in Dark: a `--danger` icon and the sentence in
  `--text` on Dark's black `--surface` (F-052 AC-7)
- Photos and illustrations are inverted in Dark, on text pages and, since F-052, on scanned pages
  too: a scanned photo or colour plate looks like a negative (accepted; Sepia stays for
  illustrated books)

## Test plan
Visual checks run in all three themes from this feature on (`CLAUDE.md` Tests).

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (click and keyboard; computed toolbar color; no book and book open) | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf |
| AC-2 | unit (validator; shared `--bg` constant equals `styles.css`) + e2e (relaunch with the same `--user-data-dir`; `BrowserWindow.getBackgroundColor()`; `"purple"` written by the test) | none |
| AC-3 | e2e (screenshot of each page box, mean luminance; text/background contrast on `one-page.pdf`) | DeepWork.pdf, one-page.pdf |
| AC-4 | e2e (computed `filter` per theme; placeholder screenshots in three themes) | two-pages.pdf, broken-page.pdf |
| AC-5 | e2e (computed `filter` per page against the tokens; first-paint check with a MutationObserver) | mixed-scanned.pdf, scanned.pdf |

## Open questions
(none)
