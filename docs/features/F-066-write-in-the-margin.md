---
id: F-066
title: Write in the margin
release: v0.12
status: done (review)
depends_on: [F-008, F-009, F-016, F-029, F-047, F-058, F-059, F-065]
---

Written 2026-12-26 by the product-owner agent from `docs/design/margin/plan.md` (F-066) and
`reading.md` ("Editing", "Delete and undo", "Keyboard"), against `main` at `dcdbb51` and F-065 as
built in Team B's branch (`2ed09a7`, code review approved, not merged yet). Gate 1: `ready` the
same day, no spec-review round (learner: "pushing this version as quickly as possible").
**F-065 must merge first: "Check again before the build" at the end.**

## User story
As a reader who writes notes, I want to write a note in its slip, in the margin beside the line,
so that the note is written where it will stand and no popup lies over the page I am reading.

Learner, 2026-12-25: "Yes I'm good with the UI design" (`agreed-base.md` part 3: "Signature: margin
notes: what you kept, beside the text it belongs to"). Step 9 of the Margin plan. In the Margin
look only, and only while the margins show; Classic and Japanese keep today's note editor (F-016).
A note is saved data (product spec principle 3: "a note, once written, is as safe as a
highlight"): **no way of closing, moving or replacing the editor may lose typed text.**
One known limit, found at Gate 2 and written in "As built": while saving is already failing, a
page turn or a change of form still drops the text not yet saved, as F-016 did before; its fix is
ordered in the backlog.

## Build order and shared files
- **Team B, after F-065 has merged; never beside it.** Every file below except the last line is
  F-065's or was changed by it.
- **It may run beside F-051's leftovers or the backlog lane** only where they touch none of the
  files below; `styles.css` is shared as one block each at the end.
- **Not split:** "the slip becomes the editor" is one thing; the toast's place and the `Tab` order
  are a few lines each and ride along.
- Files (the planner confirms). **Shared with F-065:**
  `features/highlights/margin-slips.tsx` (the edited slip draws the editor),
  `features/highlights/note-editor.tsx` (a margin form of the same editor; the popover form's
  output is unchanged), `features/highlights/floating-buttons.tsx` (the popover is not drawn while
  the margins show), `lib/margin-slips.ts` (reused; a change only if the editor's height needs
  one), `stores/margin-notes-store.ts`, `features/highlights/use-highlight-input.ts`,
  `features/book-spread/book-view.tsx` (only if the `Tab` order needs the margins mounted in
  another order), `styles.css` (one block at the end, under `html[data-look='margin']`),
  `e2e/margin-notes.spec.ts` (its tests of a click on a slip). **Not F-065's:**
  `features/notices/notice-stack.tsx` or its one Margin rule in `styles.css` (the toast's place).
- **Not changed:** `features/highlights/note-draft.ts` (the saving rule is reused as it is),
  `note-badge.tsx`, `stores/highlights-store.ts`'s saving, `src/main/`, `src/shared/ipc.ts`, the
  preload. No new IPC channel, no new saved field, no package.
- Design sources: the drawing `docs/design/margin/drawings/DetailNotes.dc.html` (the slip with
  `Note`, the box and `Done`; it wins for sizes and colours, **its values are written into AC-2**),
  `reading.md` as named above. `DetailNotesDark` draws no editor: Dark follows the tokens (AC-2).

## Scope
In (Margin look, margins showing):
- A click on a slip, `N` on a selected highlight, and the selection's `Add note` / `Edit note`
  turn that highlight's slip into the note editor, in place
- The editor grows downward; the slips below move or fold by F-065's rule; nothing over a page
- Saving exactly as today (F-016); closing by `Done`, `Escape`, a click outside
- Emptying a note leaves an excerpt slip
- `Highlight deleted.` with Undo centred above the bottom bar while the margins show
- The `Tab` order: rail, first page's margin, the pages, second page's margin, bottom bar
Out:
- Anything new in notes (formatting, a longer limit, notes without a highlight, a new key)
- Any change to how or when a note is saved, to `highlights:update`, to delete and Undo themselves
- The note editor where the margins do not show (Fit width, a percent, one page, a narrow area)
  and in Classic and Japanese: today's popover, unchanged
- Writing from a row of the `+3` list (a row selects, as F-065 built it), slips on a turned page
  (F-044)

## Acceptance criteria
- AC-1 (the slip becomes the editor): Given `highlight-text.pdf` in Margin at 1280 x 800, Fit
  spread, Margin notes on, S1 highlighted with the note `Why he goes to sea.` and S2 highlighted
  without a note, when I click S2's slip, or select S2 and press `N`, or select S2 and click
  `Add note`, then S2's slip is the note editor: in the same margin, 160 px wide, its top where
  the slip's top was (1 px), the focus in its text box, the box empty; S2 is selected; no popover
  editor is drawn beside the highlight and the selection's buttons are hidden while the editor is
  open (as today). The same on S1 gives a box holding `Why he goes to sea.` with the caret at its
  end. `Enter` on a focused slip only selects its highlight (ring, buttons; `N` then opens the
  editor). One editor is open at a time.
- AC-2 (how it looks and grows): Given AC-1's editor, then it has the surface colour, a 2 px ink
  frame, 4 px corners and 8 px padding, and holds, 6 px apart from top to bottom: the 12 px mark
  square with one line of the highlight's text, muted, cut with an ellipsis (an area highlight:
  `Area · page <label>`); the label `Note` in semi-bold; a text box at 13/17 with a 1 px border,
  46 px high (two lines); and `Done`, 36 px high, ink-filled, at the right. The same in Sepia by
  tokens; in Dark it keeps a fill and the ink frame (it is not a quiet slip). When I type more
  lines, the box grows to 10 lines and then scrolls inside itself; the editor's top stays where
  it is and it grows downward. It is placed by F-065's rule as the selected slip: never folded,
  the slips below pushed or folded into `+n`, their order kept, every highlight of the page still
  either a slip or in a fold; no part of the editor or of a slip is over a page or outside the
  margin's height. Given S3 (near the foot of page 2), then its editor is moved up so that its
  bottom is inside the margin. When the editor closes, the slips stand as before it opened.
- AC-3 (typed text is saved, as today): Given AC-1's editor on S2, when I type `First line`,
  press `Enter`, type `second line` and wait 1 s, then the saved item has
  `note: "First line\nsecond line"`, the editor is still open, the focus and the caret are where
  they were and the box holds the same text. When I then click `Done` or press `Escape`, the
  editor closes, S2's slip shows the note, S2 stays selected and the focus is on its slip; a
  second `Escape` deselects. Keys typed in the box (`H`, `1`, `N`, `M`, `J`, `K`, `Delete`, `→`)
  type or move the caret and change nothing else. Given I type `tide` in S2's editor and, within
  300 ms, (a) click S1's slip, then S1's editor opens and the file holds `tide` on S2 and S1's
  note unchanged; (b) click on a page, then the editor closes and the file holds it; (c) turn the
  page with the bar's arrow, then the file holds it and no editor is open; (d) close the window,
  then after a restart S2's note is `tide`.
- AC-4 (when the margins go, a failed save, read-only): Given AC-1's editor on S2 with `tide`
  typed less than 300 ms ago, when the margins stop showing (`Ctrl+1` or another zoom, the
  Contents panel opened, the window made 1100 px wide, or Margin notes turned off with the rail
  button), then the editor closes, the file holds `note: "tide"`, the note badge shows it, and
  `N` opens today's popover holding `tide`. Given today's popover open at Fit width with text
  typed less than 300 ms ago, when I press `Ctrl+0`, then it closes, the file holds the text and
  S2's slip shows it. Given the save fails while I type in the slip (the test makes
  `highlights\<key>.json.tmp` a folder), then F-007's toast appears once, the editor stays open
  with my text and the line `Not saved yet` above `Done`, `Done` and `Escape` do not close it,
  the file keeps the old note, and when saving works again the next keystroke or `Done` saves the
  text and the line goes. Given a read-only highlights file, then a click on a slip only selects
  its highlight and no editor opens (as `Add note` is disabled today).
- AC-5 (emptying, delete and Undo): Given S1's editor, when I delete all its text and click
  `Done`, then the saved item has no `note` key and S1's slip is an excerpt slip, 32 px high.
  Given S1 selected with a note and the margins showing, when I press `Delete` or click `Delete
  highlight`, then its slip is gone and the toast `Highlight deleted.` with `Undo` stands centred
  on the spread (its middle within 2 px of the middle between the pages' outer edges), 16 px
  above the bottom bar, no part of it over a margin; `Undo` within 10 s brings back the
  highlight, its note and its slip. While the margins do not show, and in Classic and Japanese,
  the toast stands where it stands today.
  (Changed by F-067, 2026-12-26: the popover is shown only while the margins do not show; there is
  no other look.)
- AC-6 (`Tab`, direction, other looks, the picture): Given AC-1's book with S1, S2 and a noted
  area highlight on page 3, when I press `Tab` from the rail's last button on, then the focus
  goes through page 2's slips from top to bottom (a `+n` button at its place), then whatever can
  take focus on the pages and the selection's buttons, then page 3's slips, then the bottom bar's
  first control; `Shift+Tab` goes back the same way. In an open editor `Tab` goes from the box to
  `Done` and types nothing. Given `rtl.pdf` with a highlight on each page of a spread, then each
  editor opens in the margin of its own page and `Tab` reaches the right page's margin first.
  Given S3, which runs from page 2 to page 3, then it has one editor, in page 2's margin. Given
  Classic chosen with `marginNotes: true` saved, then `N` opens today's popover and the existing
  Classic note tests pass unedited. The e2e run saves `test-results/margin-note-editor.png`
  (1280 x 800, Light, an editor open above a `+n`) and `margin-note-editor-dark.png`; at Gate 2
  the ui-designer agent holds the first beside `DetailNotes` and lists every difference, and the
  product owner decides each.
  (Changed by F-067, 2026-12-26: the Classic part is gone. `Tab`, direction, S3's one editor and
  the picture stand.)

## Data and interfaces
- **Saved: nothing new.** The note is written through F-016's `highlights:update` by the unchanged
  `note-draft.ts`: 1 s after the last keystroke and on closing; one save in flight, the newest
  text wins; an unchanged text sends nothing; an empty text sends `note: null`; a rejected save
  keeps the text and shows `Not saved yet`; `beforeunload` sends what is not saved yet. The
  2,000-character limit and the count from 1,800 stay.
- **One draft from opening to closing.** The editor is not created again while it is open: not
  when it grows, when the slips are placed again, when a font arrives late, or when its own save
  comes back from the store. A new draft made from the store's note while an older draft's save
  is still on its way would write the older text over the newer one, so:
- **Changing form closes.** When the margins start or stop showing while an editor is open
  (either form), the editor is closed and its text saved by the closing, as a page turn does
  today; the other form is never opened with the same highlight by itself.
- **Opening:** `openNoteEditor(id)` stays the one way in (`N`, the selection's button, the badge);
  a click on a slip selects its highlight and calls it. Where the editor is drawn (slip or
  popover) follows from F-065's `state === 'shown'`.
- **Placing:** the editor is the selected slip of F-065's `placeSlips` with its measured height;
  heights are read the way F-065 reads them (one `ResizeObserver`, no measuring in a loop that
  also writes styles: the freeze lesson of F-064).
- **Input map:** no new key. Rows changed at Gate 2: `N` and `Escape` (the editor may be the
  slip), `Enter` on a slip (selects), `Tab` (AC-6). `Escape` order unchanged: link preview, note
  editor, meaning popup, `+n` list, deselect.
- Logs never hold note text (D10). Test hook: none new. The margin editor keeps the popover's
  names (`role="group"` named `Note editor`, the box named `Note`, `dir="auto"`, `maxlength`
  2000, the button `Done`); it has no `Close note` button (the drawing has none; `Done` and
  `Escape` close).

## UI
The drawing and the values in AC-2; tokens, not literal colours. Focus is the stitched ring. No
animation. The count (`1,950 / 2,000`, muted) or `Not saved yet` (danger colour with its icon)
stands on a line of its own between the box and `Done`, only when there is one to show.
States: slip; editor empty; editor with text; growing; at the foot of a page; `Not saved yet`;
count shown; read-only (no editor); margins not showing (today's popover).
The meaning popup, the link preview and the selection's buttons are drawn above the editor, as
above slips. A wheel over the box scrolls the box and does not turn the page.

## Edge cases
- Right-to-left: AC-6; the note's own direction is `dir="auto"`.
- A page shorter than the full editor (a low window): the editor is never taller than the
  margin; the box gets smaller, at least two lines, and scrolls.
- The highlight being edited was folded: it is selected, so F-065's rule brings its slip out.
- `J` / `K` typed in the box type; with the focus on `Done` they do nothing (the editor keeps
  its keys, as today).
- The highlight is deleted from elsewhere or the highlights are reloaded while the editor is
  open: the editor closes, as today.
- Another book opens with the editor open: the text is saved for the old book first (the draft
  keeps its `bookKey`), as today.
- A `changed` book (F-012) or highlights still loading: no slips, so no editor.
- A 2,000-character note: the box scrolls from 10 lines on; the slip afterwards shows 4 lines.
- An area highlight: the heading line, then `Note` and the box.
- Fullscreen: the same rule for the area as it then is; an open editor holds the controls as the
  popover does today.

## Test plan
Lighter rule, strict for the typed text: e2e tests in `e2e/margin-notes.spec.ts` (new tests, one
an AC), a unit test where the rule is pure. The saving rule itself is already covered by
`note-draft.test.ts` and stays unedited. The Classic specs (`highlight-notes`, `text-highlighter`,
`highlight-keys`, `cross-page-highlights`) stay unedited.
**Merged tests this feature changes, for the tester to update** (the builder edits no test):
F-065's tests where a click on a slip only selects or `N` opens the popover while margins show
(`F065_AC4_slipAndHighlight`, and `F065_AC5_crowdedFold` if it clicks a slip). The tester names
any other.

| AC | Test type (unit / e2e / manual) | Fixture from test-fixtures/FIXTURES.md |
|---|---|---|
| AC-1 | e2e (click, `N`, `Add note`; place, focus, caret; no popover; `Enter` selects) | `highlight-text.pdf` with highlights written before launch |
| AC-2 | unit (`placeSlips` with a tall selected slip: order kept, every id in slips or folds, inside the height) + e2e (sizes and frame, growth to 10 lines, top kept, S3 at the foot, nothing over a page; one Dark check) | `highlight-text.pdf`, six highlights as F-065 AC-5 |
| AC-3 | e2e (1 s save read from the file with the editor open; `Done`, `Escape`, focus; keys in the box; the four ways out within 300 ms, each read back from the file; restart) | `highlight-text.pdf` |
| AC-4 | e2e (zoom, panel, width, rail button: closed and saved; popover then `Ctrl+0`; failed save via a `.tmp` folder; read-only file) | `highlight-text.pdf` |
| AC-5 | e2e (empty note: no `note` key, 32 px slip; toast box against the pages and the bar; Undo; toast place with margins off) | `highlight-text.pdf` |
| AC-6 | e2e (`Tab` and `Shift+Tab` order; right-to-left; S3's one editor; Classic; saves the pictures) + manual (ui-designer) | `highlight-text.pdf`, `rtl.pdf` |

No accepted gap in AC-3 and AC-4: each way out is tested. Regression case: AC-3's test.

## Specs updated at Gate 2
F-016 (the editor is the slip while margins show; no `Close note` there), F-009 (area highlights),
F-008 (the toast's place while margins show), F-065 (AC-4's click, decisions 6 and 7, the accepted
gap "a long selected note scrolls with the wheel"), F-029 (one editor for a pair), F-047 (`N`),
F-004's input map and `docs/releases/v0.2.md` if it lists the `Escape` order or `Tab`.

## Check again before the build (F-065 merged)
1. `features/highlights/margin-slips.tsx` as merged: the slip is a `<button>`; an editor cannot
   be inside a button, so the edited slip is drawn as another element in the same place.
2. `placeSlips` takes each slip's measured height and never holds the selected one to 48 px: the
   planner confirms a 300 px selected slip needs no change of the rule, or names the change.
3. Where `MarginSlips` is mounted in `book-view.tsx` and what can take focus on the pages, for
   AC-6's order (a DOM order or `tabindex` answer is the planner's; no positive `tabindex`).
4. `floating-buttons.tsx` passes `bounds` to `NoteEditor`: the popover form keeps it.
5. The pointer-down-outside rule of `note-editor.tsx` excepts the note badge; with slips it must
   let a click on another slip close this editor (saved) and open that one (AC-3 a).
6. The Margin rule for `[aria-label='Notifications']` (`bottom: 64px`) in `styles.css`.
7. F-065's Gate 2 notes and its "Gaps for the QA team": anything accepted there that this spec
   assumes otherwise is told to the product owner before the build.

## Decisions (Gate 1, 2026-12-26)
Decided by the product-owner agent; checked against `docs/process.md` §4. Dependencies: all done
except F-065 (code review approved, merge pending).
1. **A click on a slip opens the editor; `Enter` on it only selects** (`reading.md`, "Editing"
   and "Keyboard"). This changes F-065's "a slip only selects" (its decision 6, written as
   "until F-066").
2. **The saving rule is not touched.** `note-draft.ts` is reused; the spec adds only the two
   rules that keep it safe in a slip (one draft from opening to closing; changing form closes).
   Learner: strict for saved data.
3. **Changing form closes the editor, it does not move it.** Moving it would need a second draft
   while the first one's save is on its way: the one place typed text could be lost. Cost: after
   a resize the reader presses `N` again.
4. **While the margins show, the whole toast stack is centred above the bar**, not only
   `Highlight deleted.`. One stack and one rule; a toast at the bottom right would lie over the
   right margin's slips (`reading.md`: "never over a margin"). Elsewhere `screens.md` holds:
   bottom right.
5. **The selection's buttons stay hidden while the editor is open**, as today: no change for the
   reader's habits and none in `floating-buttons.tsx` beyond the popover.
6. **No `Close note` X in the slip** (the drawing); the count or `Not saved yet` gets a line of
   its own (140 px is too narrow to share `Done`'s line).
7. **The box: two lines growing to ten** (the drawing's 46 px; F-016's ten-line limit).
8. **A row of the `+3` list still only selects.** Smaller; the slip that comes out is one click
   or `N` away.
9. **Dark's editor has a fill and the frame.** Not drawn; a text box without an edge cannot be
   found, and the tokens give the contrast.
10. Checked in Team B's branch: `note-editor.tsx` saves on unmount, on `beforeunload` and on
    closing and takes `bounds`; `floating-buttons.tsx` draws it for `editingNoteId`; the slip's
    click calls `select`; `NoticeStack` is `fixed right-4` with the Margin rule `bottom: 64px`;
    `startSelectionWatch` closes the editor at a page turn.

## As built (Gate 2, product owner, 2026-12-26)
**Accepted 2026-12-26; merged as 46528a5, final test run passed.** `po-decisions-margin.md`, "F-066 Gate 2".
- **The editor keeps its top.** The slips below it are pushed down or folded into `+n`. It moves
  up only to end inside the page (S3 at the foot), or by at most a `+n` button's room (36 px and
  its gap) when that button has no place below it. A slip that stood lifted at a crowded foot may
  open its editor a few pixels from where the slip stood.
- **A click on another slip** opens that slip's editor only after this one's text is saved. While
  saving fails, this editor stays with its text and `Not saved yet`, and the other does not open.
- **A click on `+n` leaves the editor open** and opens the list. Choosing a row saves and closes
  the editor, then selects that highlight and puts the focus on its slip; while saving fails the
  list closes, the editor stays and nothing is selected. `Escape` with the focus in the list
  closes the list first.
- **The editor points at its highlight** as its slip did: with the pointer or the focus in it,
  every box of the highlight has the 2 px ink outline.
- **`Enter` and `Space` on a focused slip only select**; a mouse click opens the editor.
- **The toast stack is centred on the reading area** (the spread, when two pages show), 16 px
  above the bar, while the margins show; at 1280 x 800 its top edge lies over the last 4 px of
  the pages. With a lone or centred page it is centred on the area, not on that page.
- **`Tab`:** the margin of the lower page number stands before the pages and the other after
  them; a `+n` button is reached at its place among the slips.
- **Known limit, saved text (not accepted as a gap; a fix is ordered, backlog batch-22).** While
  saving is already failing (F-007's toast was shown and the editor says `Not saved yet`),
  `Done`, `Escape`, a click outside, a click on another slip and a row of the `+n` list all keep
  the editor and the text. But a way out that cannot be refused closes it: a page turn, another
  book, the margins starting or stopping to show (a zoom, a panel, the window's width, `Margin
  notes` off), the highlight deleted or reloaded. The closing tries the save once more; if that
  fails too, the text typed since the last good save is gone. This is F-016's rule since v0.4
  ("a page change saves and closes it"); F-066 adds the change of form to the ways it can
  happen. Closing the window in that state loses it too and cannot be helped (the disk refuses).

## Open questions
None.
