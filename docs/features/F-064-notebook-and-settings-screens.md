---
id: F-064
title: Notebook and Settings as screens
release: v0.12
status: done (review)
depends_on: [F-022, F-031, F-033, F-043, F-050, F-058, F-061, F-063, F-069]
---

Written 2026-12-25 by the product-owner agent from `docs/design/margin/plan.md` (F-064), against
`main` with F-061 and F-069 merged. Gate 1: `ready` the same day, no spec-review round (learner:
"pushing this version as quickly as possible").

## User story
As a reader, I want my Notebook to read like a page of notes and Settings to be a calm screen of
its own, so that both look like the rest of the app and nothing pops up over my book.

Learner, 2026-12-25: "Yes I'm good with the UI design"; `screens.md` question 7 ("Settings as a
screen? Yes"). Step 7 of the Margin plan. In the Margin look only; Classic and Japanese keep the
Notebook's look and the Settings dialog.

## Build order and shared files
- **Team B, after F-063 has merged; not beside it.** Both change `app.tsx` (F-063 where the panels
  stand, this the main area's screens) and `features/rail/rail.tsx` (which buttons show and which
  is framed), so "no shared file beyond `styles.css`" cannot be shown. It may run beside Team C's
  F-070 and F-057: shared with them `styles.css` only (one block at the end); `lib/spine.ts` is
  read here (`spineColour`), not changed.
- **Not split** (`docs/orchestration.md`): the two screens are each useful alone, but both go
  through `app.tsx` and the rail, no second team is free for one of them, and neither is risky.
- Files (the planner confirms): `features/notebook/notebook-view.tsx` (and its row heights for
  the windowed list), `features/settings/*` (a screen beside `settings-dialog.tsx`, which stays
  for Classic; the sections are shared), `stores/settings-panel-store.ts`, `app.tsx`,
  `features/rail/rail.tsx`, `app-events.ts` (`Escape`, `Ctrl+,`), `styles.css`, the e2e helpers
  `settings.ts`, `look.ts`, `notebook.ts` (made to work in both looks). No main, preload, IPC or
  saved data.
- Design sources: the drawings `DetailNotebook` and `DetailSettings` (they win for sizes and
  colours; **their values are written into the ACs**; `screens.md` says a 640 px Settings column,
  the drawing 760: 760), `screens.md` parts 4 and 6, `buttons.md`, `library-piles.md` part 11
  (the cloth block's edge). Words stay today's (F-050, F-022, F-031, F-043). Drawn but not this
  feature: the Notebook's filter box and rows that open the book (F-051).

## Scope
In (Margin look):
- The Notebook as a white 720 px column on the desk: heading, count line, a cloth-coloured block
  before each book's name, rows with hairlines
- Settings as a screen in the main area: one column of white blocks; `Escape`, `Ctrl+,` or the
  rail leaves it
- Every state of both, as today
Out:
- The filter box, opening a row, the record's link to one book: F-051 (v0.13) (changed by F-051, 2026-12-26: the box and opening a row are built, in v0.12; the record's link to one book is a backlog line)
- Any new setting, any change to what a setting does or saves; removing the Look group (F-067)
- Restore's confirm question and the link question: they stay dialogs
- Classic and Japanese

## Acceptance criteria
- AC-1 (the Notebook's column): Given highlights in two books, when I open the Notebook from the
  rail in Margin at 1280 x 800, then it is a white column 720 px wide, centred in the main area on
  the desk colour, with a 1 px hairline at its left and right and 32 px of padding at each side;
  the heading `Notebook` (the `h1`, 24/600, in a line 44 px high); under it F-050's count line
  (13 px, muted). The column runs the full height and the page scrolls; with the window's
  scrollbar showing (10 px) the column is still 720 px and centred in the room left of it. No
  filter box is drawn. (Changed by F-051, 2026-12-26: F-051's filter box stands under the count
  line, above the first group.)
- AC-2 (groups and rows): Given AC-1, then each book's group starts 14 px below the one before
  with a header: a block 6 x 32 px in the book's cloth colour (`spineColour` of the title the Library shows for it; the group's own title text stays F-050's,
  the same cloth as its book in the Library; for the two light cloths a 1 px edge in the control
  border colour), the title (`h2`, 15/600), and at the right the group's count (13 px, muted) and
  `Missing` or `Network drive` where F-050 shows them; a hairline under the header. A row is at
  least 44 px high with 8 px above and below: a 12 px square in the highlight's mark colour
  (F-059's table), the text at 15 px (`Area highlight` for an area), a note on its own line at
  13 px muted with the note icon, the page at the right in Mono 13 px muted (F-040's form as
  today); a hairline under each row. Rows are text, not buttons. (Changed by F-051, 2026-12-26:
  each row is one button with these same values; click or `Enter` opens its book at the highlight.) Loading, empty, failed and "too
  many" states keep F-050 AC-6's words, inside the column. With 5,000 highlights at most the
  number of rows F-050 allows is mounted (its bound, with the new row height).
- AC-3 (Settings is a screen): Given `outline.pdf` open in Margin, when I press the rail's
  `Settings` or `Ctrl+,`, then no dialog opens: the main area shows the screen `Settings` (the
  `h1`, 24/600), the book stays open behind it, the bar is hidden, and the rail shows `Library`,
  `Notebook` and `Settings` with `Settings` framed. Focus is on the first control. `Escape`,
  `Ctrl+,` or `Settings` again returns to where I was (the book at its page, the Library or the
  Notebook) with the focus on the rail's `Settings`; `Library` and `Notebook` go to those screens.
  While it shows, page keys, the wheel and `Ctrl+F` do nothing to the book, as with the dialog
  today. With no book open it works the same from the Library.
- AC-4 (the blocks): Given AC-3 at 1280 x 800, then under the heading stands one column, 760 px
  wide and centred, of white blocks 12 px apart, each with a 1 px hairline border, 4 px corners
  and 16 px padding, in this order: F-022's read-only note when it applies; **Reading** (Theme,
  Look, Evening theme with `From` and `To`, Default zoom, Default reading direction); **Scanned
  pages**; **Look up** (its one row keeps the label `Search site`); **Your data** (`Back up…`, `Restore…`, the result line); **Windows**
  (`Open with`, its hint); the version line last. In a block: its name at the left (15/600, a
  116 px column), then rows 16 px apart; a row has its label (15 px, in a line 36 px high) and
  help text (13/18, muted) at the left and its control in a 300 px column at the right; every
  control is 36 px high; a choice group fills the 300 px with equal parts, the chosen part with a
  2 px ink frame and 600, never an ink fill; time fields are Mono 13 px.
  (Changed by F-067, 2026-12-26: the Look group and its help line are gone. The Reading block
  holds Theme, Evening theme, Default zoom and Default reading direction, in that order (F-067
  AC-4); rows stand 16 px apart, with and without help. Decisions 6 and 10 no longer apply.)
- AC-5 (everything still works): Given AC-4, when I choose `Dark`, `Fit width`, `Right to left`,
  an evening time and a search site, then each applies at once and is saved as from the dialog
  today (`settings.json` read back); `Margin (preview)`, `Classic` and `Japanese` are still
  offered, and choosing `Classic` shows the Settings **dialog** over the Classic app at once.
  `Back up…` and `Restore…` do what F-031 says, the restore question is still a dialog, and the
  result line shows in the block. With read-only settings the note shows first and the controls
  behave as F-022 and F-033 say. The groups keep their native radio inputs, so the arrow keys
  work as today.
  (Changed by F-067, 2026-12-26: no Look radios, and no change to Classic and back.)
- AC-6 (narrow, scrolling, fullscreen): Given a 640 x 480 window, then both columns take the
  width left beside the rail (no sideways scrolling); in Settings a row's control stands under
  its label and help, at most 300 px wide; every control can be reached by scrolling and by
  `Tab`, and the focused one is scrolled into view. Given fullscreen, then the rail stays visible
  on both screens (they are not "reading", F-041) and `F11` works.
- AC-7 (the other looks, and the drawings): Given Classic, then Settings is the dialog and the
  Notebook looks as before (the existing Classic tests pass unedited). The e2e run saves
  `test-results/margin-notebook.png` and `margin-settings.png` (1280 x 800, Light) and
  `margin-settings-dark.png`; at Gate 2 the ui-designer agent holds them beside `DetailNotebook`
  and `DetailSettings` and lists every difference, and the product owner decides each.
  (Changed by F-067, 2026-12-26: Settings is always the screen and the Notebook always the Margin
  column; the dialog and the tab form can no longer be reached (they are deleted in F-068). The
  pictures stand.)

## Data and interfaces
- No saved data, no IPC, no new setting, no new key: `Ctrl+,` still "opens settings" (and now
  also leaves the screen), `Escape` gains one step in Margin: "leaves the Settings screen", after
  every step that closes something inside it (the restore question).
- `stores/settings-panel-store.ts`: `open` stays the one truth; in Margin it shows the screen, in
  Classic and Japanese the dialog. The screen is not a modal for the rail, but it blocks the
  book's keys as the dialog does (the same guard).
- The settings sections (`data-section.tsx`, `windows-section.tsx`, the groups of
  `settings-dialog.tsx`) are used by both the dialog and the screen: one set of controls, two
  frames.
- The Notebook's data, order and caps are F-050's; only its drawing and row heights change.
- Test hooks: unchanged.

## UI
The drawings and the values in the ACs. Tokens, not literal colours (surface, desk, border, muted
text, ink, control border); Sepia and Dark follow them. Focus is the stitched ring. No animation.
States: Notebook loading, empty, failed, too many, a missing book, a network drive; Settings
read-only, a backup or restore running, done or failed, the evening theme in force (`Theme
(daytime)` and its line, F-043): all with today's words.

## Edge cases
- A book whose title is not read yet: the cloth of its file name's title, as in the Library; it
  may change once (F-069's rule).
- A group of a missing book has no book in the Library: its cloth still comes from its title.
- Right-to-left titles and notes: `dir="auto"`, as today.
- Switching the look inside Settings: Margin → Classic turns the screen into the dialog, Classic
  → Margin the dialog into the screen, both still open (AC-5).
- Settings opened from the Library or the Notebook returns there; opened over a loading book it
  returns to the book.
- A message (toast) while Settings shows: in its usual place.
- The link question, a renderer crash message, Windows' file dialogs: unchanged.

## Test plan
Lighter rule: one e2e test per AC in one new spec file (`e2e/margin-screens.spec.ts`). The
Classic specs (`settings`, `notebook`, `notebook-many`, `backup-restore`, `evening-theme`, `look`)
stay unedited: they run in Classic. **Merged Margin tests that this feature changes, for the
tester to update in this feature** (the builder edits no test): in `e2e/margin-look.spec.ts`
`F058_AC1_chooseMarginAndRestart`, `F058_AC4_chosenIsFramedNotFilled` and
`F058_AC5_stitchedFocusRing` (they use the Settings dialog in Margin); in
`e2e/margin-rail.spec.ts` `F061_AC2_railButtons` (Settings no longer covers the rail: a second
click leaves it), `F061_AC5_libraryAndNotebook` (the Notebook's look), `F061_AC6_fullscreenRail`
(Settings holding the rail) and `F061_AC7_classicToolbarBack` (it chooses Classic in Settings);
and any Margin test that opens Settings through `e2e/helpers/settings.ts` or `look.ts`. The
tester names each in the report and weakens nothing for Classic or Japanese.

| AC | Test type (unit / e2e / manual) | Fixture from test-fixtures/FIXTURES.md |
|---|---|---|
| AC-1 | e2e (column box, heading, count line, scrollbar) | `highlight-text.pdf`, `outline.pdf` with highlights written before launch |
| AC-2 | e2e (cloth block and its edge for a light cloth, row values, a note, a missing book) + the mounted-rows bound | as AC-1; F-050's 5,000-highlight setup |
| AC-3 | e2e (no dialog, rail, focus, the three ways back, keys blocked) | `outline.pdf` |
| AC-4 | e2e (column, blocks in order, row and control values) | none |
| AC-5 | e2e (one of each kind saved; look switch; backup and restore steps of F-031) | `outline.pdf` |
| AC-6 | e2e (640 x 480 both screens; fullscreen rail) | `outline.pdf` |
| AC-7 | e2e (Classic again; saves the three pictures) + manual (ui-designer) | as AC-1 |

Light only in e2e, except the Dark picture. Regression case: AC-3's test.

## Specs updated at Gate 2
F-022 (a screen in Margin; the order of blocks), F-031 and F-043 (where their controls are),
F-033 (the Look group on the screen), F-050 (the Notebook's look), F-058 (AC-4, AC-5), F-061
(AC-2's Settings line), F-004's input map and `docs/releases/v0.2.md` (the `Escape` step;
`Ctrl+,` leaves too).

## Decisions (Gate 1, 2026-12-25)
Decided by the product-owner agent; checked against `docs/process.md` §4, every dependency done
or building (F-063).
1. **After F-063, not beside it** (Build order).
2. **Kept whole** (Build order).
3. **The Settings column is 760 px** (the drawing), not `screens.md`'s 640.
4. **The rail on the Settings screen shows `Library`, `Notebook`, `Settings`**, as over the
   Library: the book's tools make no sense while the book is not shown.
5. **`Ctrl+,` and `Settings` toggle** the screen and `Escape` leaves it: three plain ways back to
   exactly where I was.
6. **The Look group stays** in the Reading block until F-067; choosing Classic there shows the
   dialog at once, so the reader is never without Settings.
7. **Native radio inputs stay** under the framed choices (F-058's rule), though the drawing marks
   them as pressed buttons: the arrow keys and the existing helpers keep working.
8. **The cloth block has a 1 px edge for the two light cloths** (`library-piles.md` part 11): on
   a white column a pale block would vanish.
9. Checked against `main`: `SettingsDialog` is mounted once in `app.tsx`; the rail reads
   `useSettingsPanel` for the frame; `notebook-view.tsx` has the group title, count, badge, dot,
   text, note and page as separate elements with test ids, which stay.

## Decisions on the plan (product owner, 2026-12-26)
10. **`Margin (preview)` may wrap to two lines** inside its 36 px part, at 13/16, in the Look
    group only; the words and the three equal parts stay (AC-4). The group leaves at F-067.
11. **The Notebook keeps the Library header's buttons** (`Back to <title>`, `Add folder`,
    `Rescan`, `Open a file`), at the right of the heading's 44 px line, though the drawing has
    none: the header is `features/library/library-view.tsx`, which F-057 is changing now, and
    taking a button away is a change of behaviour. Hiding all but `Back to <title>` on the
    Notebook is a backlog line for after F-057. (Changed by F-051, 2026-12-26: done there. The
    Notebook's heading line holds only `Back to <title>`; `Ctrl+O` and a drop still open a file.)
12. **The block is named `Look up`** (the drawing), not `Search site`: the row inside it is
    already `Search site`, and the same words twice read as a mistake. AC-4 is corrected.
13. **An untitled book's cloth is the Library's** (from the cleaned file name), so a book has one
    colour everywhere; its title text in the Notebook is unchanged (AC-2 is worded so now).

## As built (Gate 2, product owner, 2026-12-26)
**Accepted 2026-12-26; merged fb7f9eb.** `po-decisions-margin.md`, "F-064 Gate 2".
- **Different from the drawings, accepted:** `Search site` is the native select (no divided arrow
  box); the Look group stands in Reading until F-067 and `Margin (preview)` wraps to two lines;
  the Notebook's heading line keeps `Back to <title>`, `Add folder` and `Open a file` (decision
  11; changed by F-051, 2026-12-26: only `Back to <title>` now); a row says `Page 3` (F-040's form), not a bare number.
- **The group's count is in the body font** (13 px, muted), as AC-2 says; Mono is for page numbers.
- **Margin rows have their real, measured height** (44 px or more; two lines of text, a note on
  its own line); the estimates only choose which rows are mounted.
- **`Ctrl+,` and the rail's `Settings` do nothing while the restore question is open**: the
  question is answered first (`Escape` closes only the question, AC-5).
- **Fullscreen:** the rail stays on both screens; the reading area is measured for hiding the
  controls only while a book is being read in fullscreen.
- **Choosing `Margin (preview)` in the Settings dialog** turns it into the screen with the focus
  on its first control (`Light` in Theme), as when Settings opens; the dialog reads the Margin
  fonts while it is open, so the change is drawn within F-058 AC-1's 200 ms. Nothing looks
  different and nothing is loaded from outside the app.

## Open questions
None.
