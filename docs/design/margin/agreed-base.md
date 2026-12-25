# Three joint designs (final after round 2, product owner leads)

## Shared rules
- **Dark:** #000000 for paper, surround, bars and panels. Text #D9D9D9 (14.88:1), muted #9A9A9A (7.46), lines #262626, page edge 1 px #5E5E5E (3.24). Chrome text is #9A9A9A until hover or focus.
- **Highlight ticks, Light and Sepia:** #A37A00, #D93F7C, #2A7FD0, #178A63, #8A5CF0 (3.09 or more on #FFFFFF, #F1E7D0, #EFE3C8, #F3EAD3). They are drawn only on paper-coloured surfaces. **Dark:** #F2C200, #FF6FA8, #5AAEFF, #3FD0A0, #A98BFF (7.82 or more).
- **Colour rule:** each design has one colour of its own, used only as a solid filled block outside the reading view (Library, Notebook, Settings). Inside the reader every mark, selected state and focus ring is ink (Light) or #FFFFFF (Dark), 2 px, offset 2 px. A highlight is a thin tick or a tint on a page; the design's colour is never either, and never sits on a line that carries ticks.
- **Hidden controls** open on hover and on keyboard focus (`Tab`). No `Alt` shortcuts.
- **Data:** no author anywhere. A book never opened shows "Not started", no page count, no progress.

## 1. Index (cheap: M)
**Pitch:** A card catalogue: one row design for books, highlights, contents and bookmarks.

**Whose:** builder's Index (table, shared row); owner's trace; advisor's regrouped toolbar.

**Type:** IBM Plex Sans 14/400 body, 14/600 titles, 28/600 heading; IBM Plex Sans Condensed 12/600 capitals, 0.08em, for labels; IBM Plex Mono 13/400 for numbers.
**Light:** background #FFFFFF, ink #111111, muted #5A5A5A (6.90), hairline #E4E4E4, control borders #111111, surround #F2F2F0, own colour cobalt #1F3BD6 under #FFFFFF text (7.91). **Dark:** shared; cobalt block #9DB0FF under #000000 text (10.09). **Sepia:** paper #F1E7D0, ink #2B2416 (12.50), muted #5C5240 (6.24), cobalt #1F3BD6.
**Shape:** 2 px corners, 1 px lines, no shadows, dense.

**Library:** today's 48 px top bar. 32 px side padding. Heading row: "Library", search field 220 px, Add folder, Rescan, Open a file. "Reading now" box, 1 px ink border, 150 px high: cover 84 x 120, title, "p. 212 of 635", the full trace, "14 highlights · 3 notes", cobalt button "Continue". Filter line of text tabs: All, Reading, To read, Finished, shelves, folders; the active tab is a cobalt block. Table, 56 px rows: cover 28 x 40, title, folder, status, a plain 3 px ink progress line, page. Rows / Covers switch.
**Reader:** layout unchanged: 48 px toolbar, spread, arrows, 320 px right panels, indicator pill. Toolbar order: Library, title, Search, Contents, Highlights, Bookmark, zoom, View (theme, direction), Settings. Active buttons are ink blocks.
**Signature:** the trace, one line for a book: 3 px ink for pages read, 1 px grey for the rest, coloured ticks for highlights, small ink flags for bookmarks, a hollow 8 px ink diamond for where you are. It is in "Reading now" and heads each book in the Notebook (76 px rows kept).

**Where:** search, contents, highlights with notes, bookmarks: toolbar, right panel. Notebook: top bar. Scrubber: as today. Theme, direction: View menu and Settings. Shelves, status: tabs and a column.
**Moves (2):** Library grid becomes rows; theme and direction go into View.
**Gives up:** covers as the default; the cozy colour; one-click theme switching.
**Effort:** M (builder): the table and the Rows / Covers switch.

## 2. Signal (M)
**Pitch:** Station signage: where you are in the book, in large black type.

**Whose:** builder's Signal; advisor's fore-edge marks, on the route line; owner's status bands.

**Type:** Archivo width 75, 800: 32 px page number and band headings; Archivo width 100: 15/400 body, 15/600 titles, 12/700 capitals for labels.
**Light:** background #FFFFFF, ink #000000, muted #555555 (7.46), rules 2 px #000000, surround #EDEDED, own colour yellow #FFD400, only as a block under #000000 text (14.67). **Dark:** shared; yellow blocks in the Library only; page number 500 weight, #9A9A9A. **Sepia:** paper #EFE3C8, ink #1E1A10 (13.62), muted #5C5240 (6.03), yellow #E8B800 (9.32 under ink).
**Shape:** square corners, 2 px rules, no shadows, roomy.

**Library:** 48 px top bar with an "Add books" menu (folders, Rescan, Open a file) and search. Shelves as text tabs; the active one is a yellow block. Three bands, each under a 2 px rule with a 32 px heading and a count in a yellow block. READING: cards 300 x 150 with cover 84 x 120, title, page, a 3 px progress line; the first card is 620 px wide and adds the full route line and the last highlight in two lines. TO READ: wrapping grid of covers 96 x 140 with titles. FINISHED: folded to one heading line with "Show".
**Reader:** 48 px toolbar ordered as in Index. The pill is replaced by a 56 px bottom band with a 2 px rule above: left, "42–43" at 32 px and "of 635" at 15 px; then the route line: chapter stops as 2 px upright bars, the current chapter named, highlight ticks, ink bookmark flags, search hits as hollow squares, a "back" mark, and the position as a 4 px full-height ink bar. Mirrored for right-to-left.
**Signature:** the route line: today's scrubber restyled to show chapters and everything you kept.

**Where:** as Index, except: scrubber is the route line; shelves are tabs; status is the bands.
**Moves (2):** indicator and scrubber become the bottom band; Library grid becomes bands.
**Gives up:** a quiet Light look; folders as the main grouping; Finished books in view.
**Effort:** M: the band, in both directions.

## 3. Margin (most ambitious: L)
**Pitch:** A book on a desk: your notes in the margin beside their line, and a shelf of spines.

**Whose:** advisor's Marginalia; builder's Side Rail; owner's Spine.

**Type:** Atkinson Hyperlegible Next 15/400 body, 15/600 titles, 13/400 margin notes, 24/600 headings; Atkinson Hyperlegible Mono 13/400 numbers.
**Light:** desk #D5D7D3, paper, panels and note slips #FFFFFF, ink #14171A (12.41 on desk), muted #4A4F4B (5.77), hairline #B9BCB6, control borders #6F736D (3.33). **Dark:** shared. **Sepia:** desk #D8CDB4, paper #F3EAD3, ink #2B2416 (9.74), muted #5C5240 (4.87).
**Own colour:** the spines: #2F4A5C, #7A2E3A, #3D5A3A, #6B4E2E, #4B3F72, titles #FFFFFF (7.62 or more); in Dark each spine has a 1 px #5E5E5E edge.
**Shape:** 4 px corners, 1 px hairlines, no shadows, airy.

**Every screen:** a 56 px left rail replaces the top toolbar. Top: Library, Notebook. With a book open: Search, Contents, Highlights, Bookmark, Margin notes, View (zoom, fit, theme, direction). Bottom: Settings. Icons 24 px in 44 px targets; labels on hover and focus.
**Library:** status tabs (All, Reading, To read, Finished) and search above. Shelves are horizontal rows, name at the left, a 1 px line under each. Spines 150 px tall, title vertical at 13/600; 40 px wide until opened, then 28 to 64 px by page count, with a lighter band from the bottom for pages read. Picking a spine opens its record at the right, 360 px: cover, status, shelves, Continue, contents, highlights.
**Reader:** today's spread rule. Margins are closed by default and the spread fills the space. The rail button opens two 180 px outer margins, only at fit-spread zoom and only on spreads with highlights: each excerpt or note is a white slip at the height of its line with a 12 px colour square; crowded slips fold to "+3"; the note editor opens as a slip. Panels stay 320 px, beside the rail. The scrubber stays at the bottom on a paper-coloured bar.
**Signature:** margin notes: what you kept, beside the text it belongs to.

**Where:** every tool and the Notebook in the rail; scrubber at the bottom; shelves are rows; status is the tabs and the spine band.
**Moves (3):** toolbar to rail; note editor to margin; Library grid to spines.
**Gives up:** covers in the Library; some page size while margins are open (432 px a page at 1280, 437 today).
**Effort:** L: placing notes beside lines.

## Answers

### Shared
| Request | From | Result |
|---|---|---|
| New Light and Sepia tick values | advisor | Taken; recalculated, 3.09 to 4.33 on the four papers. They fail on the Margin desk (2.71 to 2.99), so ticks sit only on paper-coloured surfaces |
| 1 px ink outline on yellow and mint ticks | builder | Not taken: the new values pass, and an outline would cover most of a 3 px tick |
| Dark page edge #5E5E5E | advisor | Taken (3.24) |
| No `Alt` alone | builder | Taken: hover and `Tab` |
| Remove the author | builder | Taken; Index shows the folder instead |
| "Not started", no trace, for unopened books | builder | Taken |
| True black is F-052, not a cost | builder | Taken; removed from effort |
| Replace every accent with ink | advisor | Taken inside the reader and on every line with ticks. Not taken outside it: with ink only, the three designs look alike. Place and shape separate the two: the design's colour is a filled block on Library screens, a highlight is a tick or a page tint |

### Index
| Request | From | Result |
|---|---|---|
| Position mark a hollow 8 px ink diamond | advisor | Taken |
| Panel 280 px and two pages kept with a panel open | advisor | Not taken: it changes the spread rule and the panel width, a third move in the cheap design. **Still open** |
| Plain progress line in rows; trace and counts only in "Reading now" and Notebook | builder | Taken |
| Effort M | builder | Taken |

### Signal
| Request | From | Result |
|---|---|---|
| No yellow on the route line; 4 px ink position bar | advisor | Taken |
| Focus ring ink or white | advisor | Taken |
| Number 24 px, band 48 px | advisor | Half taken: 32 px in a 56 px band, grey and lighter in Dark. At 24 px the design loses its character. **Still open** |
| Wrapping grids; Finished folded | builder | Taken |
| Last highlight on the first card only | builder | Taken; the route line too |

### Margin
| Request | From | Result |
|---|---|---|
| Accent to ink | advisor | Taken; the spines carry the colour |
| Margins closed by default, only on spreads with notes | advisor | Taken |
| `N` opens the margins | advisor | Rail button only; a key is added if the builder names a free one |
| Fore-edge 16 px | advisor | Not taken: the builder keeps the bottom scrubber, and the fore-edge marks already live in Signal's route line |
| Panels 320 px beside the rail | builder | Taken |
| Today's spread rule | builder | Taken |
| Notes only at fit-spread; "+3" | builder | Taken |
| One spine width until opened | builder | Taken |

### Choices
- **Advisor: Margin.** The only one that changes the reading itself: notes beside their lines.
- **Builder: Signal.** The biggest visible change for M effort, on a scrubber that already works.
- **Product owner: Index.** Shelves and reading status drop in as tabs and a column, the reader's tests stay untouched, and margin notes can be proposed later on any look.
