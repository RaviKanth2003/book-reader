# Margin: the reading view (advisor, round 1)

**Differs** marks where I depart from the drawings.

## Margin notes

**Open and close.** Closed by default. The rail button "Margin notes" (`aria-pressed`) or `M` (builder: confirm it is free; `N` is "Add note") toggles them; the choice is remembered across books and restarts. When on, the two 180 px margins show only if all three hold: Fit spread; the spread has a highlight; the area left for the book is at least 1,220 px (builder to confirm the number). At 1280 px an open panel hides them, as in MarginDark. Otherwise the spread keeps its full size and today's note badge and editor beside the highlight are used. The page size changes only with a page turn, a toggle, or a spread's first highlight.

**When they cannot show** (other zoom, one page, narrow, panel open): the rail button stays pressed and focusable, its label reads "Margin notes show at Fit spread" or "…in a wider window". `Ctrl+0` brings them back.

**Slips.** A slip sits in the outer margin of its own page, its top level with the highlight's first line; order is top to bottom. In Light and Sepia a slip is paper-coloured with a hairline, so the 12 px colour square always sits on paper (the squares fail on the desk).
- With a note: square + the note, up to 4 lines, in ink. **Differs:** no excerpt; the line is right beside it.
- Without a note: square + one line of excerpt, muted, 32 px tall. **Differs:** the drawing gives these two or three lines; they only echo the page.
- Hover or focus on a slip outlines its highlight (2 px ink), and a selected highlight rings its slip. A pushed slip is not exactly level, so this link is required.

**Crowding and "+3".** 8 px between slips. A slip may be pushed down at most 48 px from its line; the ones that still do not fit fold into one "+3" button (32 px target) at that height. Note slips take space before excerpt slips; the selected highlight's slip is never folded. "+3" opens the folded slips as a list inside the margin, scrolling if needed; `Escape` closes it.

**Across two pages.** One slip, in the margin of the first part's page (F-029: the note shows once). Selecting it outlines both parts.

**Area highlights.** Square + "Area · page 43", then the note. No picture.

**Long notes.** 4 lines, then an ellipsis. Selected: up to 12 lines, then the slip scrolls. The 2,000 limit and the count from 1,800 stay.

**Editing.** A click on a slip, "Add note" in the pill, or `N` on a selected highlight turns the slip into the editor, in place, focus in the box. Saves as today; "Done" or `Escape` closes. It grows downward over the slips below (they fold), never over the page. Emptying the note turns it back into an excerpt slip. Badges on the page are hidden while slips show.

**Delete and undo.** `Delete` on a selected highlight, or the pill's button: the slip goes, the toast "Highlight deleted." with Undo (10 s) sits centred above the bottom bar, never over a margin. Undo puts everything back, the slip too.

**Keyboard.** `J`/`K` walk highlights as today and ring the slip; `N` edits; `1`–`5` recolour; `Delete` deletes. `Tab` order follows reading order: rail, first page's margin, the pages, second page's margin, bottom bar. `Enter` on a slip selects its highlight. `Escape`: editor, then popup or preview, then selection.

**One page.** A lone page (cover, last page, landscape) gets one margin on its outer side if 180 px is free. Single-page mode (area under 900 px): no margins.

**Right to left.** Nothing special: each slip follows its page, so sides mirror. Slip text uses `dir="auto"`. `J`/`K` stay in page order.

## The other tools

- **Selection buttons:** today's pill beside the selection, never in a margin. Paper, 1 px control border, ink; the swatches are its only colour.
- **Meaning popup and link preview:** behaviour unchanged (F-036, F-045). They are drawn above margin slips. No shadow: 1 px ink border in Light, #5E5E5E in Dark.
- **Search:** the 320 px panel beside the rail. On the page the current match has a 2 px ink outline, others 1 px; no tint, so a match never looks like a highlight.
- **Back after a jump:** "Back to page 212" at the reading-start end of the bottom bar, shown whenever there is a target; `Alt+Left`.
- **Scrubber:** **Differs from today:** the bottom bar and its track are always drawn, at rest in muted; hover or focus adds the label. Nothing slides in at the edge of sight.
- **Hidden and focused controls:** rail icons muted until hover or focus; labels on both. Focus ring 2 px ink (white in Dark), offset 2 px.

## Dark at hour two

1. Slips in #D9D9D9 are as bright as the page and pull the eye sideways. In Dark a slip has no box: muted #9A9A9A text and its square; #D9D9D9 only on hover, focus or selection.
2. MarginDark draws about twenty white search boxes. Other matches get a 1 px #9A9A9A outline; only the current one is #FFFFFF, 2 px.

## Open for round 2
`M` free? The 1,220 px threshold. Excerpt slips: one line or as drawn. Scrubber: always drawn or hover-only.
