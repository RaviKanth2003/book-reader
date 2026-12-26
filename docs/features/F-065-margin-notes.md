---
id: F-065
title: Margin notes
release: v0.12
status: done (review)
depends_on: [F-003, F-006, F-008, F-009, F-016, F-029, F-047, F-058, F-059, F-061, F-063, F-064]
---

Written 2026-12-26 by the product-owner agent from `docs/design/margin/plan.md` (F-065), against
`main` at `703e2ae` (F-061 and F-069 merged; F-063 and F-070 being built, F-064 and F-057 waiting).
Gate 1: `ready` the same day, no spec-review round (learner: "pushing this version as quickly as
possible"). **F-063 and F-064 must merge first: "Check again before the build" at the end.**

## User story
As a reader who highlights and writes notes, I want what I kept to stand in the margin beside the
line it belongs to, so that I read my notes with the text and not in a popup or a list.

Learner, 2026-12-25: "Yes I'm good with the UI design" (`agreed-base.md` part 3: "Signature: margin
notes: what you kept, beside the text it belongs to"). Step 8 of the Margin plan. In the Margin
look only; Classic and Japanese have no button, no key and no margins. This feature **shows** the
slips; writing in a slip is F-066.

## Build order and shared files
- **Team B, after F-063 and F-064 have merged; not beside either.** With F-063 it shares
  `features/rail/rail.tsx`, `styles.css` and the reading area's left edge (a panel now stands at
  the left and narrows the area, which AC-6 relies on); with F-064 `features/rail/rail.tsx`,
  `app-events.ts` (the `Escape` steps) and `styles.css`.
- **It may run beside F-057 (Team C)** if the planner confirms the shared files are a line each:
  `src/shared/ipc.ts` (one `Settings` field here, F-057's own block), `src/main/saved/app-files.ts`
  and `saved-fields.ts` (one settings field each), `styles.css` (one block each at the end). The
  second to merge takes `main` first. With F-070 it shares `src/shared/ipc.ts` (other lines) and
  `styles.css` only; F-070 will have merged before this starts.
- **F-051 (Team C, added to v0.12 on 2026-12-26) may run beside it:** shared `app-events.ts` or
  `lib/input-map.ts` (own lines) and `styles.css`.
- **Never beside F-066** (`features/highlights/`, `lib/margin-slips.ts`). Never beside anything
  that changes `book-view.tsx`.
- **Not split** (`docs/orchestration.md`): "margins that change the page size" and "slips in the
  margins" are not useful apart, and both go through `book-view.tsx`.
- Files (the planner confirms): `features/book-spread/book-view.tsx` (the area the spread is laid
  out in; the two margins), `lib/spread-layout.ts` or a small new pure rule beside it (no change to
  `layoutSpread`'s results when margins are off), new pure `lib/margin-slips.ts` (placing, pushing,
  folding), new `features/highlights/margin-slips.tsx`, `features/highlights/highlight-layer.tsx`
  and `note-badge.tsx` (badges hidden while slips show; the hover outline),
  `features/rail/rail.tsx`, `app-events.ts` or `lib/input-map.ts` (`M`, one `Escape` step),
  `stores/settings-store.ts`, `src/shared/ipc.ts`, `src/main/saved/app-files.ts`,
  `saved-fields.ts`, `styles.css`. No preload change, no new IPC channel.
- Design sources: the drawings `docs/design/margin/drawings/DetailNotes.dc.html` and
  `DetailNotesDark.dc.html` (they win for sizes and colours; **their values are written into the
  ACs**), `reading.md` "Margin notes" except "Editing" and the `Tab` order (F-066), "Dark at hour
  two" point 1, `buttons.md`. Drawn but not this feature: the slip as an editor with `Done`
  (F-066).

## Scope
In (Margin look):
- The rail button `Margin notes` and the key `M`; the choice is remembered
- Two 180 px margins beside the spread at Fit spread in a wide enough window, kept on every spread
  while the choice is on
- One slip for each highlight of the shown pages, level with its first line: the note, or one line
  of the excerpt; crowded slips fold into `+3`
- Slip and highlight point at each other (outline, ring); the note badge where margins cannot show
Out:
- Writing or editing in a slip, `Add note` turning a slip into the editor, the `Tab` order across
  margins and pages, the place of `Highlight deleted.`: F-066
- Slips that follow a turned page: F-044 (v0.13)
- Any change to highlights, notes, colours, `J`/`K`, delete and Undo, the selection buttons
- Margins at Fit width or a percent, in single-page mode, or in a narrow window
- Classic and Japanese

## Acceptance criteria
- AC-1 (button, key, memory): Given `highlight-text.pdf` open in Margin at 1280 x 800, then the
  rail shows `Margin notes` between `Bookmarks` and `View`, not pressed. When I click it or press
  `M`, then it is pressed (`aria-pressed`, the 2 px ink frame) and `settings.json` holds
  `marginNotes: true`; clicking or pressing again turns it off and saves `false`. After a restart
  and in another book it is as I left it. `M` types an `m` in a text field, and does nothing while
  a dialog or the Settings screen is open, over the Library, with `Ctrl`, `Alt` or `Meta` held, or
  in Classic or Japanese; `Shift+M` acts as `M`. Over the Library the button is hidden with the
  other reader buttons.
- AC-2 (the margins and the page size): Given AC-1 with Margin notes on, Fit spread and no panel
  open, then the spread is laid out in the reading area less 180 px at its left and 180 px at its
  right: each page of spread 2-3 is 404 px wide (469 px with Margin notes off), the pair centred
  as today, the margins in the desk colour with no edge. The shown page is kept when I toggle.
  The pages have the same size on every spread, with or without highlights (the cover alone and
  spread 2-3 give the same page height), so a page turn, a new highlight or a deleted
  one never changes the page size. Whether one page or two are shown is still decided by the
  area's full width (F-003's 900 px rule), before the margins are taken off.
- AC-3 (slips): Given page 2 with S1 highlighted with the note `Why he goes to sea.`, S2
  highlighted without a note, and an area highlight with a note on page 3, and AC-2, then each
  highlight has one slip in the outer margin of its own page (page 2's at the left of the spread,
  page 3's at the right): 160 px wide, centred in the 180 px beside the page's outer edge (10 px
  from the page; Gate 2), its first text line level
  with the highlight's first line (the slip's top 6 px above the top of the highlight's first
  box, kept inside the page's top and bottom). A slip has 6 px padding above and below and 8 px at
  the sides, a 12 px square in the highlight's mark colour (F-059's table), then, 6 px on, text at
  13/17: **with a note** the note in ink, at most 4 lines, then an ellipsis, and no excerpt;
  **without a note** one line of the highlight's text, muted, cut with an ellipsis, the slip
  32 px high; **an area highlight** `Area · page <label>` (F-040's label), then its note if it
  has one. In Light and Sepia a slip is the surface colour with a 1 px hairline and 4 px corners;
  in Dark it has no box and no edge and its text is muted, in ink only when hovered, focused or
  selected. While slips show, no note badge is drawn on the pages. Slip text has `dir="auto"`.
- AC-4 (slip and highlight belong together): Given AC-3, when I point at a slip or focus it, then
  every box of its highlight has a 2 px ink outline; when I click it or press `Enter` on it, then
  its highlight is selected exactly as by a click on the page (today's buttons beside it; `N` and
  `Edit note` open today's note editor). A selected highlight, whether chosen on the page, by a
  slip or with `J`/`K`, has a 2 px ink ring round its slip, and the slip shows its note up to 12
  lines and scrolls inside itself beyond that. A new highlight gets its slip at once; a changed
  note or colour shows in the slip at once; `Delete` removes the slip and Undo brings it back.
- AC-5 (crowding): Given six highlights on neighbouring lines of page 2, three with notes
  (written before launch), then the slips stand in the order of their highlights from top to
  bottom, at least 8 px apart, none pushed more than 48 px from its line (down, or up at the foot
  of a page; the selected slip and `+3` may move further; Gate 2), none over a page or
  outside the margin's height. Those that do not fit fold into one button `+3` (the number
  folded; 36 px high, 2 px ink frame, name `3 more notes`) at the height where they would stand.
  Note slips take room before excerpt slips, and the selected highlight's slip is never folded:
  `J` to a folded one brings its slip out and folds another. A click or `Enter` on `+3` opens the
  folded slips as a list in that margin, under the button and over the slips there, or above the
  button when there is more room above (Gate 2), scrolling inside the margin
  when it is longer; choosing a row selects that highlight, closes the list and puts the focus
  on its slip (Gate 2); `Escape` or a click outside closes the list and `Escape` puts the focus back
  on `+3`. The rule (place, push, fold, who goes first) is a pure function with unit tests.
- AC-6 (when the margins cannot show): Given Margin notes on, when I choose Fit width or a
  percent, or the reading area is under 1,220 px wide (a 1100 px window; or Contents open at
  1280 px), or one page is shown (area under 900 px), then there are no margins and no slips, the
  pages have F-006's size for the whole area, and today's note badge and editor are used. The
  rail button stays pressed and focusable, its name stays `Margin notes`, and its hint reads
  `Margin notes show at Fit spread` (other zoom) or `Margin notes show in a wider window`
  (narrow). `Ctrl+0`, closing the panel or widening the window brings the margins back with the
  shown page kept. In fullscreen (F-041) the rule is the same for the area as it then is.
- AC-7 (direction, lone pages, across pages, other looks, the drawings): Given `rtl.pdf` with a
  highlight on each page of a spread, then each slip is in the outer margin of its own page (the
  sides mirror). Given S3, which runs from page 2 to page 3, then it has one slip, in the margin
  of page 2, and pointing at it outlines both parts. Given a lone page (the cover), then both
  margins are kept and its slips stand in the margin on its own side; a centred wide page has its
  slips at the reading-end side (right; left in a right-to-left book). Given Classic chosen with
  `marginNotes: true` saved, then there is no button, `M` does nothing and the pages are as in
  Classic today (the existing Classic tests pass unedited). The e2e run saves
  `test-results/margin-notes.png` (1280 x 800, Light, AC-5's page) and `margin-notes-dark.png`;
  at Gate 2 the ui-designer agent holds them beside `DetailNotes` and `DetailNotesDark` and lists
  every difference, and the product owner decides each.
  (Changed by F-067, 2026-12-26: the Classic part is gone: Margin is the only look. Direction,
  lone pages, across pages and the pictures stand. The sentences in this spec about Classic and
  Japanese no longer apply.)

## Data and interfaces
- **Saved:** `settings.json` → `marginNotes: boolean`, default `false`; anything else in the file
  counts as `false`. A field with a default: no `schemaVersion` bump (F-023's `patch`). With
  read-only settings the toggle works for the session and is not saved, as the Look does (F-033).
  Backup and restore carry the whole file. Nothing else is saved; highlights and notes are read
  from the highlights store as it is.
- **Input map** (rows added to F-004's table at Gate 2; both checked free on `main`: the letters
  in use are `B`, `D`, `H`, `J`, `K`, `N`, `S` and `1`-`5`):
  - `M`: turns Margin notes on or off (Margin look, a book shown; no `Ctrl`, `Alt` or `Meta`;
    `Shift+M` acts as `M`; typing in a text input keeps `M`; works on a focused button). Not
    mirrored in right-to-left.
  - `Escape` (a `+3` list open): closes the list. It comes before "deselect" and after the note
    editor, the meaning popup and the link preview.
- **The size rule:** margins show when the look is Margin, `marginNotes` is on, the zoom is Fit
  spread, two-page mode holds, and the reading area is at least 1,220 px wide. Then the spread
  (and every page of F-024's render window) is laid out in the area less 180 px at each side; in
  every other case `layoutSpread` gets what it gets today. The pages never depend on whether the
  spread has a highlight.
- **`lib/margin-slips.ts`:** pure: from the highlights' first-line tops, their kinds (note,
  excerpt), the selected id and the margin's height to placed slips and at most one fold button a
  cluster. No DOM, no PDF.js.
- Logs never hold slip text (D10). Test hook: none new; a slip carries `data-testid="margin-slip"`
  and `data-highlight-id`.

## UI
The drawings and the values in the ACs. Tokens, not literal colours (surface, desk, hairline, muted
text, ink); Sepia follows Light's rule. Focus is the stitched ring. No animation: the pages take
their new size at once.
States: Margin notes off; on with slips; on with empty margins (a spread without highlights); on
but not showing (AC-6); highlights still loading or kept aside (`changed`, F-012): empty margins,
as the page shows no highlights then; a `+3` list open.
The meaning popup (F-036), the link preview (F-045) and the selection buttons are drawn above the
slips; the selection buttons stay beside the selection, never in a margin.

## Edge cases
- Right-to-left: AC-7. `J`/`K` stay in page order.
- Pages of different heights in one spread (`mixed-sizes.pdf`): a slip follows its own page's box.
- A rotated page, a scanned page with OCR text (F-019): the slip stands level with the first box
  as drawn on screen; its excerpt is the saved text.
- A highlight with an empty excerpt (an area, or text that could not be read): the area form, or
  `Highlight · page <label>`.
- A note of 2,000 characters: 4 lines, 12 when selected, then it scrolls.
- 5,000 highlights in a book: slips exist only for the shown pages.
- The window is resized across 1,220 px or 900 px, or a panel opens: AC-6's rule at once, the
  shown page kept, an open `+3` list closed.
- Margin notes on and the Library, the Notebook or Settings shown: nothing of it is visible.
- Read-only highlights file: slips show; what cannot be changed is as today.
- First use: off. Nobody's pages change size until they press the button.

## Test plan
Lighter rule: one e2e test per AC in one new spec file (`e2e/margin-notes.spec.ts`), plus unit
tests for `lib/margin-slips.ts`, the size rule and the settings field's validator, and the slip
colours in the token table (Dark's muted text on the desk at least 4.5:1). The Classic specs
(`highlights`, `highlight-notes`, `highlight-keys`, `cross-page-highlights`, `zoom`,
`smooth-paging`) stay unedited: they run in Classic, and Margin notes is off by default.
**Merged Margin test that this feature changes, for the tester to update** (the builder edits no
test): `F061_AC2_railButtons` (the rail has one more button). The tester names any other.

| AC | Test type (unit / e2e / manual) | Fixture from test-fixtures/FIXTURES.md |
|---|---|---|
| AC-1 | e2e (button, `M`, `settings.json` read back, restart, a text field, Classic) | `highlight-text.pdf`, `outline.pdf` |
| AC-2 | unit (the size rule) + e2e (page widths on and off, two spreads, page kept) | `highlight-text.pdf` |
| AC-3 | e2e (slip boxes, sides, the three kinds, no badge; one Dark check of the box) | `highlight-text.pdf` with highlights written before launch |
| AC-4 | e2e (hover outline, click selects, ring, `J`, new, delete and Undo) | as AC-3 |
| AC-5 | unit (`margin-slips`: push, fold, order, selected kept) + e2e (`+3`, the list, `Escape`) | `highlight-text.pdf` with six highlights written before launch |
| AC-6 | e2e (Fit width, 1100 px, a panel, single page: no margins, badge, the hints, `Ctrl+0`) | `highlight-text.pdf` |
| AC-7 | e2e (right-to-left sides, S3's one slip, the cover; Classic; saves the pictures) + manual (ui-designer) | `rtl.pdf`, `highlight-text.pdf` |

Light only in e2e, except AC-3's Dark check and the Dark picture. Regression case: AC-3's test.

## Specs updated at Gate 2
F-003 and F-006 (the area a spread is laid out in when margins show), F-009 and F-016 (the slip in
place of the badge when margins show), F-029 (one slip for a pair), F-047 (`J`/`K` ring the slip),
F-061 (AC-2's list of rail buttons), F-004's input map (`M`, the `Escape` step), `docs/releases/v0.2.md`
if it lists the keys.

## Check again before the build (F-063 and F-064 merged)
1. `features/rail/rail.tsx` as F-063 and F-064 left it: where the button goes and how the framed
   state is drawn.
2. The reading area with a panel open: F-063 AC-1 says it starts right of the panel, so the
   1,220 px rule can read the area's own width; under 900 px the panel lies over the page and
   single-page mode already rules the margins out.
3. `app-events.ts` after F-064: the order of the `Escape` steps, and that the Settings screen
   blocks the book's keys (so `M` is blocked with them).
4. In `book-view.tsx` the name `margin` is already the look's flag (`look === 'margin'`) and
   `SPREAD_LAYOUT.margin` the 24 px rim: the new 180 px needs a name of its own.
5. If F-057 merged first: the settings field stands beside its `shelves` in `saved-fields.ts`.
6. The numbers 404 and 469 hold for a 432 x 648 pt page in a 1224 px area with the 48 px bar; the
   planner confirms them and the 1,220 px limit against the built app's sizes and says so if they
   differ.

## Decisions (Gate 1, 2026-12-26)
Decided by the product-owner agent; checked against `docs/process.md` §4. Dependencies: all done
except F-063 (building) and F-064 (`ready`).
1. **The margins stay while Margin notes is on; they do not open and close spread by spread.**
   The plan's Step 0 was a trial of pages jumping between 469 and 404 px, with this as the
   fallback. Decided without the trial: a page that changes size when I turn it, and again under
   my hand the moment I make a spread's first highlight, is the opposite of calm, and it is the
   part that made this feature "the riskiest". Kept margins give one size rule, the same area for
   every page of the render window, and no trial run. Cost: with the choice on, a spread without
   highlights has smaller pages and empty margins; `M` gives the room back. This departs from
   `reading.md` ("the spread has a highlight"). **Accepted by the learner on 2026-12-26** ("yes
   to all three, go with your recommendations").
2. **`M` is the key** (free on `main`; `reading.md` asked the builder to confirm).
3. **The limit is 1,220 px of reading area** (`reading.md`): at 1280 px without a panel the area
   is 1224 px; with a panel it is 904 px and the badge is used.
4. **Excerpt slips are one line** and note slips show no excerpt (`reading.md`, where it differs
   from the drawing): the line is right beside the slip.
5. **`+3` is 36 px high** (the drawing), not 32.
6. **Until F-066 a slip only selects.** The note is written in today's editor, reached by `N` or
   the selection's `Add note` / `Edit note`, so nothing is unreachable (plan rule 1).
7. **Slips can take focus, in page order; the full `Tab` order of `reading.md` is F-066's.**
8. **A lone page keeps both margins** (decision 1: one size everywhere); `reading.md`'s "one
   margin if 180 px is free" falls away.
9. **The rail button's name never changes**; the reason it shows nothing is its hint. One name
   for the helpers and for a screen reader.
10. Checked against `main`: `book-view.tsx` lays every page of the window out with `layoutAtZoom`
    for one `area` and decides the mode with `spreadModeFor(area.width)`; `highlight-layer.tsx`
    draws `NoteBadges` for a row's first shown part (F-029) and the selected outline outside the
    blended layer; `Settings` in `src/shared/ipc.ts` has no margin field; the rail has no such
    button; `lib/highlight-keys.ts` and the input map do not use `M`.

## As built (Gate 2, product owner, 2026-12-26)
**Accepted 2026-12-26; merged c9ccda1.** `po-decisions-v0.12.md`, "F-065 Gate 2".
- **The 180 px stand beside the pages, not at the window's edges.** The page size comes from the
  area less 180 px a side (AC-2); each slip stands in the 180 px next to its page's outer edge,
  10 px from the page, so on a wide screen a slip is still beside its line.
- **A crowded slip may also move up**, at most 48 px, at the foot of a page. The selected slip
  and a `+n` button have no 48 px limit: they are never dropped.
- **`+n`:** one button a cluster of crowded slips. When a cluster's button has no place, the
  cluster's last excerpt slip (else its last note slip, never the selected one) is folded too;
  only if the margin is still too full is a slip of another cluster folded. The button's name
  stays `3 more notes` while its list is open (`aria-expanded` says it is open). The list opens
  under the button, or above it when there is more room there; rows are 32 px, a square and one
  line. Choosing a row selects that highlight, closes the list and puts the focus on its slip.
  A page turn, a resize or a panel closes an open list.
- **Rings:** the selected slip's ring and the `+n` frame use the look's focus-ring token, which
  in Margin is the ink colour in Light, Sepia and Dark (2 px, as AC-4 and AC-5 say). The selected
  highlight on the page keeps today's outline; only a pointed or focused slip adds the 2 px ink
  outline, and a selected highlight gets no second one.
- **While margins show, the selection buttons and the note editor stay between the pages' outer
  edges**, never over a margin.
- **A wheel turn over a long selected note or an open list scrolls it** and does not turn the
  page (`Ctrl` + wheel still zooms). With keys a long note is read in the editor (`N`) until
  F-066.
- **Known, older fault (backlog, fast lane):** a text drag that ends past the page's outer edge
  selects on to the next page; with slips showing it takes slip words into the selection. A
  highlight made from it holds page text only.

## Changed by F-066 (2026-12-26)
- **AC-4's click:** a mouse click on a slip selects its highlight and turns the slip into the
  note editor; `Enter` or `Space` on a focused slip only selects. `N` and `Add note` / `Edit
  note` open the editor in the slip, not today's popover, while the margins show. Decision 6
  ("until F-066 a slip only selects") has ended.
- **Decision 7:** the `Tab` order is now the rail, the first page's margin, the pages and the
  selection's buttons, the second page's margin, the bottom bar; a `+n` button stands at its
  place among the slips. The margins are mounted one before and one after the pages.
- **The accepted gap "a long selected note scrolls with the wheel, not with keys"** has ended:
  the note is read and scrolled with keys in the slip's editor (`N`).
- **Placing:** the edited slip keeps its top (`pinned` in `placeSlips`); other slips are placed
  as before.
- **"The note editor stays between the pages' outer edges"** (As built) now holds only for the
  selection's buttons: while margins show, the editor is in the margin.
- A row of the `+n` list still only selects.

## Open questions
None.
