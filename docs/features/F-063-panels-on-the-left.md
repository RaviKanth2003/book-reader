---
id: F-063
title: Panels on the left, one Search panel
release: v0.12
status: done (review)
depends_on: [F-010, F-013, F-014, F-039, F-047, F-048, F-049, F-058, F-059, F-061]
---

Written 2026-12-25 by the product-owner agent from `docs/design/margin/plan.md` (F-063), against
`main` with F-061 (`1680df8`) and F-069 merged. Gate 1: `ready` the same day, no spec-review round
(learner: "pushing this version as quickly as possible").

## User story
As a reader, I want Contents, Highlights, Bookmarks and Search to open beside the rail that opened
them, each looking the same, and search to be one panel with its field and its results, so that I
look in one place for every tool and nothing floats over my page.

Learner, 2026-12-25: "Yes I'm good with the UI design." Step 6 of the Margin plan. In the Margin
look only; Classic and Japanese keep the right-hand dock and the floating search box.

## Build order and shared files
- **Team B, starts now.** It runs beside F-070 and then F-057 (Team C: the Library, the cover
  queue, main). Shared with them: `styles.css` only, one block of its own at the end. Never beside
  F-064 or F-065 (`app.tsx`).
- **Not split** (the rule in `docs/orchestration.md`): "panels on the left" and "one Search panel"
  both change `app.tsx`, `stores/panel-store.ts` and the one dock rule, so two teams could not
  build them apart, and neither part is risky.
- Files (the planner confirms): `app.tsx` (where the panels stand), `features/contents-panel/`,
  `features/highlights-panel/`, `features/bookmarks/bookmarks-panel.tsx`, `features/search/*`
  (`search-box.tsx`, `results-panel.tsx`, `search-layer.tsx`), `stores/panel-store.ts`,
  `stores/search-store.ts`, one shared dock component or class in place of the copies in the
  panel files, `styles.css`, the e2e helpers `contents-panel.ts`, `highlights-panel.ts`,
  `bookmarks.ts`, `search.ts` (made to work in both looks). No main, preload, IPC or saved data.
- Design sources: the drawing `docs/design/margin/drawings/DetailPanels.dc.html` (it wins for
  sizes and colours; **its values are written into the ACs below**), `screens.md` part 5,
  `reading.md` ("Search"), `buttons.md`. **Words stay today's** (F-013, F-010, F-039, F-014,
  F-049) except where an AC gives a new one; the drawing's sample words (`Result 4, on page 43`)
  are not built. Drawn but not this feature: the `Export` menu button's new look and entry
  (F-055; today's Export control stays in the header), slips (F-065).

## Scope
In (Margin look):
- Contents, Highlights, Bookmarks and Search open at the left, between the rail and the pages, one
  at a time, with one header and one dock rule
- The rows of each panel in the Margin style; Highlights keeps F-048's chapter headers and five
  colour buttons
- Search as one panel: the field on top, the results under it; no floating box and no list button
- On the page a search match is an outline, never a tint
Out:
- Any change to what a panel lists, to search itself (matches, order, cap, OCR pages), to a key
- The Export menu (F-055); slips and margin notes (F-065); the Notebook and Settings (F-064)
- Classic and Japanese

## Acceptance criteria
- AC-1 (place and header): Given `outline.pdf` open in Margin at 1280 x 800, when I open Contents
  (the rail button or `Ctrl+Shift+C`), then the panel stands directly right of the 56 px rail:
  320 px wide, the full height of the window above nothing (the bar starts right of it), white
  (`--surface`), no shadow, a 1 px hairline (`#B9BCB6` in Light: the border token) at its right
  edge. Its header is 56 px high: the name at 15/600, 16 px from the left; a count in Mono, muted
  (`#4A4F4B` in Light), where the panel has one; a 36 px `Close` button 6 px from the right; a 1 px
  hairline under the header. The reading area starts right of the panel and the spread has F-006's
  fit size for it; the current page is kept. Highlights (`Ctrl+Shift+H`), Bookmarks
  (`Ctrl+Shift+B`) and Search (`Ctrl+F`) open in the same box with the same header; opening one
  closes the other; the rail button of the open one has its frame.
- AC-2 (rows): Given AC-1, then in **Contents** a row is 36 px high, its title 15 px, its page at
  the right in Mono 13 px muted, 16 px more indent for each level, the chevron as today; the
  current chapter's row is 600 with a 2 px ink bar at its left edge. In **Highlights**
  (`highlight-text.pdf` with highlights in two colours) the five colour buttons are 36 px with a
  16 px square each, 4 px apart, in the bar's mark colours (F-059's table), a chosen one framed;
  at the right of that line the hint `J / K to move`; chapter headers at 13/600; a row has its
  colour square, the text, the note and the page; the selected row has a 2 px ink ring with 4 px
  corners; delete shows on hover and focus. In **Bookmarks** a row is at least 44 px with the
  ribbon icon, the label at 15 px and the page in Mono muted; the current one has the 2 px ink
  ring; remove shows on hover and focus. Loading, empty and error states keep today's words.
  Every list scrolls inside its panel, and with a scrollbar showing (10 px in a real window) no
  row's text or button lies under it and the panel is still 320 px wide.
- AC-3 (the Search panel): Given `outline.pdf` open in Margin, when I press `Ctrl+F` or the rail's
  `Search`, then the Search panel opens with the cursor in its field and no floating box and no
  list button exist. Under the header: the label `Find in this book` (13 px, muted) tied to a
  36 px field as wide as the panel less 16 px at each side (1 px control border, 4 px corners);
  under it one line with F-014's count (`1 of 8`, `No matches`, the spinner while running) and, at
  its right, `Previous match` and `Next match` (36 px each); F-014's and F-020's notes about
  scanned, skipped or failed pages under that, with a hairline below; then the results. A result
  is a row at least 44 px high: the page's label at the left in Mono (a 24 px column, wider for a
  long label), then the snippet on at most two lines in muted text with the match in ink and
  underlined (no background). The rows, their order, the 1,000 cap and its last line, the
  no-query and no-match sentences are F-049's. Rows appear while the search runs.
- AC-4 (keys, focus, closing): Given AC-3 with the query `Page`, then `Enter` and `F3` go to the
  next match and `Shift+Enter` and `Shift+F3` to the previous, from the field and from the page;
  the current match's row has the 2 px ink ring and is kept in view; a click or `Enter` on a row
  makes it current and shows its page (one F-037 jump). `Ctrl+F` with the panel open puts the
  cursor back in the field with its text selected. With focus in the results, `Up`, `Down`,
  `Home` and `End` move between rows and `Escape` goes back to the field; `Escape` in the field,
  `Close`, the rail's `Search`, or opening another panel closes the panel, removes every mark from
  the pages and gives the focus to the page (a rail click: to that button), exactly as closing the
  search box does today. Page keys, the wheel, `Ctrl+G`, `J`/`K` and `Alt+Left` work beside the
  open panel.
- AC-5 (marks on the page): Given a search with matches on the shown pages in Margin, then every
  match is drawn as an outline in the theme's ink, 1 px, and the current match 2 px; no match has
  a background colour, in Light, Sepia and Dark (so a match never looks like a highlight). The
  outline is at least 3:1 against the page in each theme (unit, token table). Classic and
  Japanese keep their tint.
- AC-6 (narrow, fullscreen): Given a window under 900 px wide, then an open panel lies over the
  page, directly right of the rail, and the page under it does not change size; the rail is never
  covered; closing the panel shows the page as it was. Given fullscreen (F-041), then an open
  panel keeps the rail and the bar shown, as today, and closing it lets them step back.
- AC-7 (the other looks, and the drawing): Given Classic chosen again, then the panels open at
  the right and the floating search box with its list button is back (the existing Classic tests
  pass unedited). The e2e run saves four pictures (`test-results/margin-panel-contents.png`,
  `-highlights.png`, `-bookmarks.png`, `-search.png`; 1280 x 800, Light); at Gate 2 the
  ui-designer agent holds them beside `DetailPanels` and lists every difference, and the product
  owner decides each.
  (Changed by F-067, 2026-12-26: there is no Classic to choose. The panels open on the left and
  Search is one panel, always; the four pictures stand. The sentences in this spec about what
  Classic and Japanese keep no longer apply.)

## Data and interfaces
- No saved data, no IPC, no new setting, **no key gains or loses a meaning** (`Ctrl+F` still
  "opens search").
- `stores/panel-store.ts`: `sidePanel` keeps its five values. In Margin `'search'` is the whole
  Search panel and is set by `Ctrl+F` and the rail; opening it starts what opening the box starts
  today, and leaving it ends the search as closing the box does. F-049's `listOpen` memory is not
  used in Margin (there is no separate list to remember) and is left as it is for Classic.
- One dock rule for the four panels (a shared component or class), which takes its side from the
  look: left of the reading area in Margin, right in Classic and Japanese. The panels' own lists,
  stores and row code are not rewritten, only restyled.
- Search runner, matches, snippets and the jump point: F-014 and F-049 as built.
- Test hook: unchanged (`searchState()`, `searchRows()`, the panels' row hooks); `searchRows()`
  answers while the Search panel is open.

## UI
The drawing `DetailPanels` and the values in the ACs. Tokens, not literal colours: the hex values
above are Light's and name the token to use (surface, border, muted text, ink, control border);
Sepia and Dark follow the same tokens. Focus is the stitched ring. No animation beyond today's
panel slide, which comes from the left in Margin (none with reduced motion).
States: for each panel loading, empty, error and success as today; Search also no query, running,
no match, capped, pages skipped or failed.

## Edge cases
- Right-to-left books: the panel stays at the left beside the rail; rows are as today
  (`dir="auto"` for titles and snippets).
- F-059's bar spans the reading view right of the panel; under 900 px the panel covers the bar's
  left end while open (it was the right end): the keys still work.
- The Library over a book hides the panel with the reading view, as today; `Ctrl+F` there does
  what it does today. (Changed by F-051, 2026-12-26: on the Notebook it goes to the filter box.)
- A long chapter title or bookmark label: one line with an ellipsis, the full text on hover.
- A book without highlights, contents or bookmarks: today's empty states in the new box.
- The View menu (F-061) and a panel: opening the menu leaves the panel; the menu lies over it.
- 5,000 highlights or 1,000 results: the windowed lists of F-010 and F-049 with their bounds.

## Test plan
Lighter rule: one e2e test per AC in one new spec file (`e2e/margin-panels.spec.ts`), plus the
unit table of AC-5. The Classic specs (`contents-panel`, `highlights-panel`, `highlights-chapters`,
`bookmarks`, `search`, `search-list`) stay unedited: they run in Classic. **Merged Margin tests
that this feature changes, for the tester to update in this feature** (the builder edits no test):
`F061_AC2_railButtons` (the Search entry is a panel, not `search-box`; "opens in the same place"
becomes "opens beside the rail"), `F061_AC6_fullscreenRail` (its panel and search steps),
`F058_AC7_nothingMoves` (the panel is no longer where Classic's is; it keeps comparing Classic
before and after), `F059_AC4_goToAndBack` and any other step in `margin-bar.spec.ts` that opens
Contents in Margin, and the Margin steps of `margin-look.spec.ts` that open a panel. The tester
names each changed test in the report and weakens nothing for Classic or Japanese.

| AC | Test type (unit / e2e / manual) | Fixture from test-fixtures/FIXTURES.md |
|---|---|---|
| AC-1 | e2e (box, header values, fit size, one at a time, frame) | `outline.pdf` |
| AC-2 | e2e (row values of the three panels; a scrollbar forced by a short window) | `outline.pdf`, `highlight-text.pdf` |
| AC-3 | e2e (no box, field, count line, notes, rows) | `outline.pdf`, `mixed-scanned.pdf` |
| AC-4 | e2e (keys, row click and Back, `Ctrl+F` again, the four ways to close, marks gone) | `outline.pdf` |
| AC-5 | unit (outline contrast, three themes) + e2e (computed style of a match and the current match, Light) | `outline.pdf` |
| AC-6 | e2e (860 px: over the page, rail free; fullscreen holds the rail) | `outline.pdf` |
| AC-7 | e2e (Classic again: right dock and box; saves the four pictures) + manual (ui-designer) | `outline.pdf`, `highlight-text.pdf` |

Light only in e2e. Regression case: AC-4's test.

## Specs updated at Gate 2
F-010, F-013, F-039 (where the panel is in Margin; row looks), F-048 (colour buttons, headers),
F-014 and F-049 (one Search panel in Margin; marks as outlines; `listOpen` Classic only), F-059
(the bar beside a panel), F-061 (AC-2's "same place"), F-004's input map (no key changes; the
note that `Ctrl+F` opens the panel in Margin).

## Decisions (Gate 1, 2026-12-25)
Decided by the product-owner agent; checked against `docs/process.md` §4, every dependency done.
1. **Kept whole** (Build order).
2. **Today's words stay.** The drawing wins for sizes and colours; its sample sentences would
   change the count line and the buttons' names for no gain and break every search helper.
   New words are only the field's label `Find in this book` and the hint `J / K to move`.
3. **Closing the Search panel ends the search**, as closing the box does. One rule, and no match
   stays outlined on the page with no way to see why.
4. **A result row shows the page's label alone** at the left (the drawing); the full F-040 form
   stays in the row's name for screen readers and on hover.
5. **The scrollbar is inside the 320 px** (AC-2): real windows have one, the drawing does not.
6. Checked against `main`: the four panels are siblings in `app.tsx` after `<main>`, each with
   its own copy of the dock class (`w-80`, `border-l`, `max-[899px]:right-0`); the search box is
   a child of the reading area; the rail carries `data-overlay="toolbar"`; `sidePanel` has
   `'search'` since F-049. F-070 and F-057 touch none of these files.

## As built (Gate 2, product owner, 2026-12-26)
- **A bookmark row shows its ribbon and one label** (`i · page 2`, F-039's `rowLabel`), at 15 px,
  with no second page column: AC-2's "the page in Mono muted" could not be met, because a bookmark
  has one string and no name (F-039 decision 6).
- **`Escape` in the field and `Close` leave the focus on the page; a rail click leaves it on that
  button.** AC-4's "exactly as closing the search box does today" was wrong: the box gives the
  focus to its button. Classic keeps that.
- **`Enter` and `Shift+Enter` step through the matches from the page too**, in Margin, while the
  Search panel is open and the focus is not on a button, link, field or slider (AC-4; F-004's
  input map has the row).
- **A highlight row says `Page 2`** (F-040's form, as today) and is 76 px high whatever it holds
  (the windowed list); chapter headers keep F-048's `· n`; the count line keeps F-014's words.
  The header keeps today's Export control, an icon button, until F-055.
- Known, not blocking: the rail button's hover tip lies over the open panel's rows while the
  pointer rests on the button (backlog, fast lane).

## Open questions
None.
