---
id: F-016
title: Highlight colors and notes
release: v0.4
status: done (gate v0.4 passed 2026-11-28; Fable for the learner)
depends_on: [F-007, F-008, F-009, F-010, F-023]
---

## User story
As a reader, I want to highlight in different colors and attach a short note to a highlight, so
that I can tell kinds of passages apart (a definition, a quote, a disagreement) and keep my
thoughts next to the words that caused them (product spec §5 v0.4 F-016, §10 "which highlight
colors"; principle 3: a note, once written, is as safe as a highlight).

## Scope
In:
- `color` and `note` on F-007's `Highlight` (release doc "Saved-data contract"), for text and area
  highlights; `highlightColor` in `settings.json`
- Choosing the color when making a highlight (swatches next to "Highlight", `1`–`5`); `H` uses
  the current color
- Recoloring a selected highlight; adding, editing and removing its note (`N`, a note editor)
- A note badge on the page for highlights with a note; color dot and note text in F-010's rows
- `highlights:update` IPC, the 32,768-character size cap on `restore` and `update` (backlog →
  F-016), the Input map rows and the note editor's place in `Escape` (release doc)
- `--highlight-<color>` tokens for all five colors in all three themes (`styles.css`, `ui-design`
  `tokens.md`); `tokens.md` holds one hex per color today, so the per-theme values are chosen by
  the builder and proven by AC-6
Out (goes to docs/backlog.md):
- Filtering or grouping the panel by color; showing notes in a tooltip on hover
  (changed by F-048, 2026-12-25: filtering the panel by colour is built, with this feature's five
  colours, names and swatch look, and `displayColor` decides a row's colour; grouping by colour
  stays out, F-048 Decisions 4)
- Rich text or Markdown in notes; notes without a highlight (bookmarks stay in the backlog)
- Custom colors or renaming colors
- Export (F-017)

## Acceptance criteria
- AC-1: Given `highlight-text.pdf` showing [2, 3] and a fresh settings file, when I select S1, then
  the floating pill shows "Highlight" and five swatches (Sunny, Mint, Sky, Pink, Lavender; Sunny
  marked current); when I click the Mint swatch, then S1 is highlighted in Mint, the saved item has
  `color: 'mint'`, and `settings.json` has `highlightColor: 'mint'`; when I then select S2 and
  press `H`, it is Mint too; when I select an area on `scanned.pdf` page 2 and press `4`, it is
  highlighted in Pink; after a restart both highlights are drawn in their colors and `H` still uses
  Pink; in both reading directions.
- AC-2: Given a selected Sunny highlight, then its pill shows the five swatches (Sunny marked),
  "Add note" and "Delete highlight"; when I click Sky (or press `3`), then it is redrawn in Sky
  within 100 ms of the save resolving, the saved item has `color: 'sky'` and the same `id`,
  `rects`, `text` and `createdAt`, and `highlightColor` is unchanged; F-010's row shows a Sky dot
  whose `aria-label` reads "Sky".
- AC-3: Given a selected highlight with no note, when I click "Add note" (or press `N`), then a
  note editor opens beside it with focus in its text box; when I type "First line", press `Enter`,
  type "second line" and wait 1 s, then the saved item has `note: "First line\nsecond line"`
  without the editor being closed; a note badge appears at the highlight and F-010's row shows the
  note's first 2 lines; when I press `Escape`, the editor closes; clicking the badge selects the
  highlight and reopens the editor; when I delete all the text and close the editor, then the
  saved item has no `note` key and the badge is gone; when I delete a highlight that has a note
  and color and click "Undo", then both come back; keys typed in the editor (`H`, `1`, `N`,
  `Delete`, `→`) type and change nothing else; the box stops at 2,000 characters and shows a count
  from 1,800 on.
- AC-4: Given a highlights file written in the v0.2 shape (no `color`, no `note`), when the book
  opens, then every highlight is drawn in Sunny and shows no badge, and after recoloring one only
  that item gains `color`; given stored items with `color: 'red'` and with `note: 42`, then they
  are drawn (as Sunny, without a note), and after any other change the file still holds
  `color: 'red'` and `note: 42` unchanged.
- AC-5: Given a book open, when `highlights:update` receives an unknown `id`, an unknown or missing
  `bookKey`, a color outside the five, a note of 0 or 2,001 characters or a non-string, no change
  key, an unknown key, or a note of 40,000 characters (the size check); or `highlights:add` an
  unknown color;
  or `highlights:restore` an item over 32,768 characters; or any of them on a `changed` book or a
  read-only file; then the call rejects, nothing changes in memory or on disk, and one log line
  names the field and reason. Given the save fails while I type a note (the test makes
  `highlights\<key>.json.tmp` a folder), then F-007's toast `Couldn't save the highlights for
  "<file name>". Your last change wasn't saved.` appears once, the editor stays open with my text
  and the line "Not saved yet" under it, the saved file keeps the old note, and when saving works
  again (folder removed) the next keystroke or closing the editor saves the text and the line goes
  away.
- AC-6: Given `one-page.pdf` with its heading highlighted, for each of the five colors in Light,
  Sepia and Dark, then F-008 AC-5's two checks hold (mean-colour luminance differs by at least
  0.05 from bare page; text contrast at least 4.5:1 against the highlighted background), and the
  layer's computed `background-color` equals the theme's `--highlight-<color>` token.
- AC-7: Given `DeepWork.pdf` page 20 with a highlight, when I add the note `zebra-quartz-7 note`,
  recolor the highlight to Lavender, and the main process is killed 1 s after typing stopped, then
  after a restart the highlight is Lavender with that note; given 1,000 highlights each with a
  2,000-character note (written by the test), `highlights:update` resolves within 500 ms; after
  the note is changed, removed and sent again with 2,001 characters (refused), `main.log` contains
  neither `zebra-quartz-7` nor the book's full path (D10, release E5).

## Data and interfaces
- **Shared types** (`src/shared/ipc.ts`): `HIGHLIGHT_COLORS = ['sunny', 'mint', 'sky', 'pink',
  'lavender'] as const`, `HighlightColor`, `Highlight` gains `color?: string` and `note?: unknown`
  as stored (the renderer narrows them with `displayColor(h) → HighlightColor` and
  `displayNote(h) → string | null`, pure and unit-tested: unknown color → `'sunny'`, invalid
  note → `null`), `NewHighlight` gains `color?: HighlightColor`, `HighlightChanges = { color?:
  HighlightColor, note?: string | null }`
- **Main** (`src/main/highlights/`):
  - `highlight-rules.ts`: `checkNewHighlight` allows the optional `color` (one of the five);
    `checkHighlight` (stored and restored items) accepts any `color` and `note` values, per the
    release doc's lenient rules; `checkChanges(value) → RuleCheck<HighlightChanges>` (at least one
    key, no unknown keys, color one of the five, note 1–2,000 characters or `null`; `\r\n` → `\n`
    before counting); `withinSizeCap(value)` (`JSON.stringify(value).length ≤ 32,768`; a value
    that can't be stringified is refused)
  - `update(bookKey, id, changes)`: in the per-book queue; refused on unknown key, `changed` book,
    read-only file, unknown id; applies the changes to a copy of the item (`note: null` deletes the
    key), keeps every other key of the item unchanged, `patch({ highlights }, {
    rejectOnSaveFailure: true })`, resolves with the updated item
  - `restore` and `update` check `withinSizeCap` first. For `update` it is a second line of defence
    (a `changes` object that passes `checkChanges` is under 4,100 characters, so the cap can never be
    the rule that fires there); the cap that matters is on `restore`
- **Preload:** `updateHighlight(bookKey, id, changes)`
- **Renderer store** (F-007's `highlights-store`): `update(id, changes)` changes the store only
  after main resolves (F-007's rule); `add(input)` passes `color`
- **Settings:** `highlightColor` added to F-023's field table (renderer field, default `'sunny'`,
  valid = one of the five); read and written through the existing settings store
- **Making a highlight** (F-008's action): takes an optional color, and selects the highlight it made (F-029: the group; ADV-25); `H` and the "Highlight" button
  use `highlightColor`; a swatch or digit passes its color and patches `highlightColor`
- **Note editor** (`features/highlights/note-editor.tsx`): holds the draft; saves 1 s after the
  last keystroke and when it closes (Escape, "Done", a click outside, page change, book change);
  one save in flight at a time, the newest draft wins; a save that rejects keeps the draft and
  shows "Not saved yet"; an unchanged draft sends nothing; an empty draft sends `note: null`
- **Highlight layer** (F-008): each rect's `background-color` is `var(--highlight-<displayColor>)`;
  a highlight with a `displayNote` gets a badge (below), drawn in the highlight layer of every
  rendered page like the rects
- **Test hooks:** `__bookReaderTest.highlightBoxes(page)` gains `color` and `hasNote`;
  `panelRows()` gains `color` and `note`

## UI
- **"Highlight" pill** (F-008's, with a selection): the Highlighter "Highlight" button, a 1 px
  `--border` divider, then five 20 px round swatches in a 32 px click target each, filled with the
  color token; the current color carries a Check icon (`--text` on the swatch). Each swatch is a
  button with `aria-label` "Sunny" … and tooltip "Highlight in Sunny (1)" …
- **Selected-highlight pill:** the five swatches (`aria-pressed` on the highlight's color, tooltip
  "Sunny (1)" …), then "Add note" / "Edit note" (StickyNote icon, tooltip "… (N)"), then F-008's
  "Delete highlight". Disabled with F-008's read-only tooltip when the file is read-only
- **Note editor:** a `--surface-raised` popover, 320 px wide (narrower windows: the reading area
  minus 16 px), `--radius-md`, toast shadow, placed beside the highlight inside the reading area
  (below it, or above if there is no room); header "Note" with a close button (X, "Close note");
  a `textarea` (Input styling, 4 rows growing to 10, `dir="auto"`, `maxlength` 2000, `aria-label`
  "Note"); a footer with the count ("1,950 / 2,000", `--text-muted`, shown from 1,800) or "Not
  saved yet" (`--danger` text with an AlertCircle icon) and a "Done" button. It doesn't set
  `modalOpen`: outside the text box, page keys still work and a page change saves and closes it
- **Note badge:** a 20 px round `--surface-raised` badge with a 12 px StickyNote icon in `--text`,
  just above the right end of the highlight's first line, clear of the text (below that line if
  there's no room above; inside the page box) (changed by batch-8, 2026-11-27), with a 1 px
  `--border`; clickable (`aria-label` "Note"), so the layer keeps `pointer-events: none` except on
  badges
- **Panel rows (F-010):** a 12 px dot in the highlight's color before the page text, vertically
  centred on the row's first text line (changed by batch-8, 2026-11-27) (`role="img"`,
  `aria-label` with the color name); under the snippet, the note's first 2 lines with a 12 px
  StickyNote icon in `--text-muted`, ellipsis after 2 lines
- Colors are never the only signal: swatches have names and a Check icon; the dot has a label
- Motion: the editor fades in over 150 ms; none with reduced motion
- Follows the `ui-design` skill (three themes, focus ring, `aria-label`s, `components/ui/`)

## Edge cases
- A text highlight split across pages 2 and 3 by F-008 is two highlights: recoloring or noting one
  changes only that one (accepted; the pill acts on the selected highlight)
- A recolor or note save while another change for the same book is in flight: F-007's per-book
  queue keeps the order; the store applies results in order
- Closing the app with the note editor open: the draft is saved by the close (F-026's flush also
  waits for pending highlight saves through F-007's `flushAll`); a draft typed less than a
  moment before a kill may be lost (AC-7 waits 1 s, like criterion 10)
- A `changed` book (F-007 AC-4): nothing old is drawn, so nothing can be recolored or noted
- Opening another book with the editor open: the draft is saved for the old book first (its
  `bookKey` is kept by the editor), then the editor closes
- Right-to-left notes: `dir="auto"` in the editor and the panel
- Undo of a delete restores the whole item, including unknown keys and a stored `color: 'red'`
- An item loaded from a hand-edited file that is over 32,768 characters can't be restored by Undo
  (the cap on `restore`); the toast is F-007's save-failure toast
- `rejectOnSaveFailure` rolls back only this change; an earlier saved note stays
- Single-page mode and wide pages: the badge and the editor follow the page box; the editor stays
  inside the reading area

## Test plan
Highlights files needed before launch are written with F-007's `writeHighlightsFile`.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (the action passes the color; swatch and digit patch `highlightColor`) + e2e (swatch, `H`, `4` on an area; saved items and `settings.json`; relaunch; both directions) | highlight-text.pdf, scanned.pdf |
| AC-2 | unit (`update`: keys kept, id unchanged) + e2e (swatch and `3` on a selected highlight; saved file; panel dot label) | highlight-text.pdf |
| AC-3 | unit (note editor: debounce with a fake clock, save on close, empty → `null`, unchanged → nothing, newest draft wins) + e2e (`N` and the button; wait 1 s; badge; panel; clear; delete + Undo; keys in the editor; 2,000 limit and count) | highlight-text.pdf |
| AC-4 | unit (`displayColor`, `displayNote`; stored lenient rules; unknown values written back) + e2e (v0.2-shape file and odd values written before launch) | DeepWork.pdf |
| AC-5 | unit (`checkChanges`, `withinSizeCap`, add color, restore cap, refusals on changed and read-only) + e2e (failed save via a `.tmp` folder while typing; toast once; "Not saved yet"; recovery) | DeepWork.pdf |
| AC-6 | e2e (screenshots per color and theme; F-008 AC-5's measurements; computed style vs tokens) | one-page.pdf |
| AC-7 | e2e (note + recolor, kill 1 s after typing stops, relaunch; 1,000 noted highlights timing; search `main.log`) | DeepWork.pdf |

## Open questions
(Decided at Gate 1, 2026-11-21: see `docs/releases/v0.4.md` open questions 1 and 2. Must be empty before
`ready`.)

## Changed by F-065 (2026-12-26)
In the Margin look while note margins show (F-065), no note badge is drawn on the pages: each highlight has a slip in the margin with a square in its mark colour and its note (or one line of its text), and a changed note or colour shows in the slip at once. The note is still written in this feature's editor (`N`, `Add note` / `Edit note`), which stays between the pages' outer edges; a press on a slip saves and closes an open editor as any press outside it. Where the margins cannot show (another zoom, a narrow window, one page, Classic and Japanese) the badge and the editor are as above.

## Changed by F-066 (2026-12-26)
In the Margin look while note margins show, the note editor is the highlight's slip itself (F-066): a click on a slip, `N` and `Add note` / `Edit note` turn the slip into the editor, in the margin, with the mark and one line of the highlight, the label `Note`, a box of two lines that grows to ten, and `Done`; it has no `Close note` button, and the count or `Not saved yet` stands on a line of its own above `Done`. No popover is drawn then (this replaces the F-065 note above: "which stays between the pages' outer edges"). Saving is this feature's rule, unchanged. A click on another slip opens that slip's editor only once this one's text is saved. When the margins start or stop showing while an editor is open, in either form, it closes and saves; the other form does not open by itself. Where the margins cannot show, and in Classic and Japanese, the popover is as above.

Known limit (found at F-066's Gate 2; fix ordered in the backlog, batch-22): "a save that rejects keeps the draft" holds while the editor is open. When saving is already failing and the editor is closed by a page change, a book change or the margins changing, the closing tries once more and, if that fails too, the text not yet saved is lost.
