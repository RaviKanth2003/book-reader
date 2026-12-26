---
id: F-022
title: Settings screen
release: v0.1b
status: done
depends_on: [F-005, F-006]
---

## User story
As a reader, I want one place to choose my theme, my default reading direction and my default
zoom, so that every book opens the way I like without setting it again each session (D13;
gap report 2026-11-21 finding 9).

## Scope
In:
- A settings panel opened from the toolbar and with `Ctrl+,`
- Three settings: Theme (F-005's field), Default zoom (F-006's field) and Default reading
  direction (`defaultDirection`, the one field this feature owns: release doc "Saved-data
  contract")
- Added by F-033 (Gate 2, 2026-12-08): a fourth setting, Look (F-033's field `look`), shown and
  written here like Theme; its behaviour and tests are F-033's (AC-2)
  (changed by F-058, 2026-12-25: the Look group has a third choice, `Margin (preview)`. In Margin
  the dialog is drawn in that look: the chosen value of each group has a 2 px ink frame on paper,
  never an ink fill; every control is 36 px high; focus is a dashed 2 px ring. The groups, their
  keys and what they save are unchanged)
- Applying the direction when a book opens: the book's own `/ViewerPreferences /Direction` hint
  first, else `defaultDirection` (backlog item → F-022)
- The read-only case (settings can't be saved)
Out (goes to docs/backlog.md):
- Per-book direction (F-021, v0.3) and per-book zoom (F-012)
- An "Open log folder" button, a "Reset to defaults" button (backlog)
- A switch to ignore the book's own direction hint (the toolbar toggle already overrides it for
  the open book)

## Acceptance criteria
- AC-1: Given the app with or without a book open, when I click the toolbar's "Settings" button
  or press `Ctrl+,`, then a panel titled "Settings" opens showing the current theme, default zoom
  and default reading direction, with focus on its first control; `Escape` or its "Close" button
  closes it and focus returns to the "Settings" button; while it is open, `→`, `PageDown` and the
  wheel don't change the page.
  (Changed by F-067, 2026-12-26: Settings is a screen (F-064 AC-3), not a dialog: the rail's
  `Settings` or `Ctrl+,` opens it; `Escape`, `Ctrl+,` or the rail leaves it. There is no Close
  button and no backdrop. Keys and the wheel still do nothing to the book behind it.)
- AC-2: Given the panel is open, when I choose "Dark", then the theme changes at once, the
  toolbar's theme control shows Dark, and after a restart Dark is still used; when I change the
  theme with the toolbar control while the panel is closed and reopen it, then it shows the new
  theme. This holds with the evening theme Off or outside its hours; the panel also has F-043's
  evening theme row (changed by F-043).
  (Changed by F-067, 2026-12-26: the control that shows the theme in the reader is the View menu's
  Theme group, which needs an open book.)
- AC-3: Given `defaultDirection` is "Left to right" and `DeepWork.pdf` is open, when I choose
  "Right to left" as the default, then the open book's direction doesn't change; when I then open
  `java precisely.pdf` (no direction hint), then it opens right to left; after a restart the
  default is still "Right to left".
- AC-4: Given `defaultDirection` is "Left to right", when I open `rtl.pdf` (hint `/R2L`), then it
  opens right to left; when I switch the toolbar toggle to "Left to right" and then open
  `DeepWork.pdf`, then `DeepWork.pdf` opens left to right (the default) and opening `rtl.pdf`
  again gives left to right, the saved choice beating the hint (changed by F-021, 2026-11-27; was
  "gives right to left"); the same rule applies to the book F-026 reopens.
- AC-5: Given the panel, when I choose "Fit width" as the default zoom, then the open book's zoom
  doesn't change, the next book I open starts in fit width, and the choice survives a restart.
- AC-6: Given `settings.json` has a `schemaVersion` newer than the app knows, when I open the panel,
  then it shows the note "settings.json was made by a newer version of Book Reader. Changes here
  apply until you close the app and won't be saved."; a change still applies at once, and
  `settings.json` is unchanged on disk afterwards.
  (Changed by F-067, 2026-12-26: the same holds for a newer file that holds an old look: Margin is
  shown and the file is never written (F-067 AC-3).)

## Data and interfaces
- `settings.json` → `defaultDirection: 'ltr' | 'rtl'`, default `'ltr'`; validator: one of the two
  strings. `theme` (F-005) and `defaultZoom` (F-006) are only shown and written here, through the
  settings store's setters; their rules stay in their owners' specs
- Settings store (F-005) gains `setDefaultZoom` and `setDefaultDirection`; each updates the store at
  once, then calls `patchSaved('settings', …)`; `readOnly` comes from the store
- `pdf/`: `PdfDocument.getDirectionHint(): Promise<'ltr' | 'rtl' | null>` from PDF.js
  `getViewerPreferences()` (`Direction` `R2L` → `'rtl'`, `L2R` → `'ltr'`, missing or anything
  else → `null`)
- Pure function `directionForBook(saved, hint, defaultDirection) → 'ltr' | 'rtl'` (unit-tested;
  changed by F-021, 2026-11-27: was `(hint, defaultDirection)`; `saved ?? hint ?? defaultDirection`). The
  open flow (F-001, also F-026's reopen) sets the reading-direction store (F-003) with it once
  the document has loaded, before the first spread is shown. The toolbar toggle changes the
  direction of the open book only, until the next book opens (F-003's session setting now resets
  on every open). F-003's spec (Scope: "session setting") is updated at this feature's Gate 2;
  existing F-001 and F-003 tests that expect the toggle to persist across opens change with it,
  deliberately and in the plan, never weakened (`CLAUDE.md` hard rule 5; learner decision
  2026-11-21, spec-review-F-022 finding 2)
- **Input map:** this feature adds the row `Ctrl+,` → "Open settings" (both directions, any state,
  also with focus in a text input) to F-004's Input map at its own Gate 2 (F-006 is done first and
  doesn't carry it). While the panel is open it sets F-006's `modalOpen` flag, so page keys, the
  wheel and zoom keys do nothing; `Ctrl+O` doesn't open the file dialog over the panel (learner
  decision 2026-11-21, spec-review-F-022 finding 1)

## UI
(Changed by F-061, 2026-12-25: in the Margin look `Settings` is the button at the foot of the rail, with the same dialog and `Ctrl+,`; its frame shows while the dialog is open.)

- Toolbar: a "Settings" icon button (Settings/gear icon) at the right end, `aria-label` and tooltip
  "Settings (Ctrl+,)"
  (changed by F-041, 2026-12-25: the `Fullscreen (F11)` button sits just before it, on every
  screen. While a book is shown in fullscreen, closing Settings gives the focus to the page, not
  to the "Settings" button, so the toolbar can step back; `F11` works while Settings is open and
  `Escape` closes Settings before it leaves fullscreen. A normal window is unchanged.)
- The panel: a modal native `<dialog>` (the `ui-design` Dialog component), `--radius-lg`, on
  `--surface-raised`; title "Settings"; three groups, each a labelled set of radio buttons:
  - Theme: Light, Sepia, Dark
  - Look (a fourth group, added by F-033, directly below Theme): Classic, Japanese; help text in
    `--text-muted`: "Japanese changes the colours and adds soft art to the Library. Pages stay as
    they are."
  - Default zoom: Fit spread, Fit width
  - Default reading direction: Left to right, Right to left; help text in `--text-muted`: "Books
    that say their own direction open that way."
- Changes apply and save immediately; there is no Save button. A "Close" button at the bottom
- The read-only note (AC-6) sits at the top with a `--warning` icon
- No loading or empty state: settings are loaded before the first render (F-023)
- Follows the `ui-design` skill (three themes, keyboard, focus ring, reduced motion)
- At the 640 × 480 minimum window the toolbar stays on one row with no clipped control (release
  doc "Shared rules"); this feature adds the last toolbar button, so it checks it

## Edge cases
- A save fails (disk full): F-000's `save-failed` toast; the change still applies this session
- `settings.json` damaged at start: defaults are shown (F-023 AC-4)
- `rtl.pdf` reopened by F-026: right to left from its hint (AC-4)
- A book whose hint is `/L2R` with default right to left: left to right
- Opening the panel during a book load: allowed; the load continues behind it

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (button and `Ctrl+,`, with and without a book; focus; `Escape`; keys and wheel blocked while open through `modalOpen`) | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf |
| UI | e2e (window 640 × 480 with a book open: every toolbar control inside the toolbar's box, one row) | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf |
| AC-2 | e2e (panel ↔ toolbar control; relaunch with the same `--user-data-dir`) | none |
| AC-3 | e2e (relaunch) | DeepWork.pdf, java precisely.pdf |
| AC-4 | unit (`directionForBook` table; `getDirectionHint` mapping with the fake engine) + e2e | rtl.pdf, DeepWork.pdf |
| AC-5 | e2e (relaunch) | two-pages.pdf, java precisely.pdf |
| AC-6 | e2e (`settings.json` with `schemaVersion: 999` written by the test; file bytes compared after a change) | none |

## Open questions
(none)

## Changed by F-064 (2026-12-26)
In the Margin look Settings is a screen in the main area, not a dialog: the rail's `Settings` or `Ctrl+,` shows it and, like `Escape`, leaves it again, back to the book, the Library or the Notebook, with the focus on the rail's `Settings`; there is no `Close` button. It is one 760 px column of blocks in this order: the read-only note, `Reading` (Theme, Look, Evening theme, Default zoom, Default reading direction), `Scanned pages`, `Look up` (the row `Search site`), `Your data`, `Windows`, the version line. The controls, their words and what they save are unchanged; page keys, the wheel and `Ctrl+F` are blocked as with the dialog. Classic and Japanese keep the dialog.
