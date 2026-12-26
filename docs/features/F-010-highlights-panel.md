---
id: F-010
title: Highlights panel
release: v0.2
status: done (gate v0.4 passed 2026-11-28; Fable for the learner)
depends_on: [F-007, F-008, F-003, F-004, F-006]
---

(Changed by F-067, 2026-12-26: the Highlights panel is on the left, opened from the rail (F-063);
the 640 x 480 rule is F-063 AC-6.)

## User story
As a reader, I want a list of every highlight in the book that takes me to one with a click and
lets me delete one, so that I can find the passages I marked again (product spec §1 "find them
again", F-010).

## Scope
In:
- A side panel listing the open book's highlights (both kinds), opened from a toolbar button and
  with `Ctrl+Shift+H`
- Jumping to a highlight (its page shown, the highlight selected and scrolled into view)
- Deleting a highlight from its row with F-008's delete (toast with Undo, learner decision
  2026-11-21)
- Empty, loading, "changed file" (F-007 AC-4) and no-book states
- Live updates while open: a highlight made, deleted or restored on the page appears or disappears
- The Input map row `Ctrl+Shift+H` and the panel's part of `Escape` (release doc)
Out (goes to docs/backlog.md):
- Filtering, searching or sorting options; grouping by chapter (needs F-013's outline)
  (changed by F-048, 2026-12-25: grouping by chapter and a filter by colour are built, see "Chapter
  headers and colour filter" under Data and interfaces; searching and sorting stay out)
- Thumbnails of area highlights (backlog); notes and colors (F-016); export (F-017)
- Highlights of other books (F-011, F-017)
- Remembering whether the panel was open across restarts (backlog)

## Acceptance criteria
- AC-1: Given `Effective Java (2017, Addison-Wesley).pdf` with text highlights saved on pages 13
  and 30 and an area highlight on page 22 (written by the test before launch), when I click the
  toolbar's "Highlights" button (or press `Ctrl+Shift+H`, also with focus in the go-to input),
  then a panel titled "Highlights (3)" opens on the right with 3 rows in page order: "xii · page
  13" with its text, "1 · page 22" with "Area highlight", "9 · page 30" with its text; text longer
  than 2 lines ends in "…"; the reading area narrows by the panel's 320 px and the spread refits
  (F-003); pressing the button or `Ctrl+Shift+H` again closes it (changed by F-029, 2026-11-27: a
  cross-page linked pair is one row, labelled "Pages 2–3", and counts once in the title). In `DeepWork.pdf` (no labels),
  and in `java precisely.pdf` (labels equal to the numbers), a row reads "Page 13". In a 640 × 480
  window with the panel open, no toolbar control is clipped or wraps to a second row, and the
  part of the window left of the panel (the reading area with F-003's arrow strips) is 320 px
  wide.
- AC-2: Given the panel open on `Effective Java (2017, Addison-Wesley).pdf` showing [2, 3], when I
  click the "page 30" row (or focus it and press `Enter`), then the spread containing page 30 is
  shown, the current page is 30, and that highlight is selected (F-008 AC-4's outline and
  "Delete highlight" button); at 200% zoom the view scrolls so the highlight's first rect is
  fully visible; then, with focus still in the panel, the first `Escape` deselects the highlight
  and the second closes the panel; in both reading directions and in single-page mode.
- AC-3: Given the panel with 3 rows, when I click a row's "Delete highlight" button (Trash icon),
  then the row disappears, the highlight is gone from the page and the saved file, the title reads
  "Highlights (2)", focus moves to the next row (the previous one if it was last, the panel's
  close button if none is left), and F-008's "Highlight deleted." toast appears; when I click
  "Undo" within 10 s, then the row comes back in page order, the title reads "Highlights (3)",
  and the highlight is back on the page and in the saved file (learner decision 2026-11-21).
- AC-4: Given a book with no highlights, the panel shows "No highlights yet. Select text or drag
  a box on a page, then press Highlight." with the Highlighter icon; given a changed file with 3
  hidden highlights (F-007 AC-4), it shows "This file has changed since you highlighted it, so
  its 3 old highlights are hidden." with a `--warning` icon and no rows; while the highlights load
  for longer than 300 ms, 3 shimmer rows are shown; with no book open (the Library can't be closed then, D20), the
  toolbar button is hidden and `Ctrl+Shift+H` does nothing (criterion 13, panel half).
- AC-5: Given the panel open on `DeepWork.pdf` showing page 20, when I highlight a sentence on page
  20, then a row for it appears in page order without reopening the panel; when I delete a
  highlight on the page (F-008 AC-4), its row disappears; while the panel is open, `→`, the wheel
  and `Ctrl+G` keep working (the panel isn't modal and doesn't set `modalOpen`).
- AC-6: Given `DeepWork.pdf` with 5,000 saved highlights (the F-007 limit, written by the test),
  when I open the panel, then its first rows are shown within 1 s of the key press, the title
  reads "Highlights (5000)", and the last row (page order) can be scrolled to and opened; with
  nothing selected, `Tab` moves from the close button through the first rows' buttons (only the
  first rows are checked), and `Escape` with focus in the panel closes it and focus returns to
  the toolbar's "Highlights" button.
  (changed by F-041, 2026-12-25: while a book is shown in fullscreen the focus goes to the page
  instead, so the toolbar can step back; a normal window is unchanged.)

## Data and interfaces
- Reads F-007's `highlights-store` (`status`, `highlights`, `hiddenCount`, `readOnly`) and sets
  F-008's `selectedId`; deletes through F-008's delete function (store `remove` plus the Undo
  toast); nothing new is saved
- **Not modal:** the panel never sets F-006's `modalOpen` (release doc "Input map additions"), so
  page keys, the wheel, zoom and `Ctrl+G` keep working while it is open
- **Order** (pure, `lib/highlight-order.ts`, unit-tested): `sortHighlights(highlights,
  geometries) → Highlight[]` (`geometries`: F-008's `PageGeometry` per page): by `page`, then by
  the top edge of the first rect as shown (F-025's `linkBox` with the page's geometry at scale 1,
  so rotation and the box origin count), then by `createdAt`. Reading direction doesn't change the
  order
  (changed by F-047, 2026-12-25: the panel's order is also the order of `J`/`K`. Both read one
  always-on row source, `features/highlights-panel/row-order.ts`, which starts reading page
  geometries when the book's highlights load, not when the panel opens; a page whose geometry is
  not read yet counts as unrotated, as on the panel's first paint)
- **Row text** (pure, unit-tested): `rowLabel(page, labels) → string`: `"<label> · page <n>"`
  when the book has page labels and the page's label differs from `<n>` (F-004's label lookup),
  else `"Page <n>"` (D16: the page number is stored, the label is only shown).
  (changed by F-040, 2026-12-20: `labels` come from `usePageLabels(doc)`, so in a book with a saved
  page offset a row reads e.g. `1 · page 3`, and `Page 3` again after the offset is cleared;
  `rowLabel` itself is unchanged
- **Jump:** (changed by F-037, 2026-12-21: the page change goes through F-037's
  `jumpToPage(page, 'highlight')`, so a row on another spread leaves one Back entry; a row in the
  shown spread leaves none.) Sets `currentPage` through F-004's go-to rule (F-003 decides the spread), then
  `selectedId`; F-008 clears the selection on page change, so the panel sets `selectedId` after
  the page change; with an overflowing spread (F-006), scrolls the reading area so the
  highlight's first rect is inside it
- **Panel state** (renderer, `stores/panel-store.ts` or the highlights store): `open: boolean`
  (changed since v0.3, F-013: `sidePanel: 'none' | 'highlights' | 'contents'`, one panel at a
  time; since F-039, 2026-12-25, also `'bookmarks'`; since F-049, 2026-12-25, also `'search'`, the search result list, opened from the search box), `'none'` at start and when no book is open; not saved
- **Long lists:** rows outside the panel's scroll view aren't mounted (simple windowing over a
  fixed row height), so 5,000 rows stay within AC-6's 1 s
  (changed by F-048, 2026-12-25: the list holds items of two heights, rows 76 px and chapter
  headers 32 px, windowed by F-048's own function in `lib/panel-window.ts`; `visibleRange` is
  unchanged. At most 40 row or header elements are mounted at a time, headers included: F-048 AC-6)
- **Chapter headers and colour filter** (changed by F-048, 2026-12-25; the rules are in
  `docs/features/F-048-highlights-by-chapter-and-colour.md`): in a book with chapters by F-038's
  rule, each chapter that holds shown highlights gets a header `<chapter title> · <n>` above its
  rows; rows before the first chapter have none; a book without chapters shows the flat list as
  before. The rows keep the order above. Under the panel header sit five colour buttons (F-016's
  colours) and the line `J / K: next / previous highlight`; pressed colours limit the list, the
  header then reads `Highlights (<m> of <n>)`, and with no match the body reads
  `No <Colour> highlights in this book.` with a `Show all` button. The filter lives in memory while
  the book is open and changes only the panel: the page, the export, the scrubber dots and `J`/`K`
  use every highlight. With no highlights, while loading, for a `changed` book and after a failed
  load the colour row is not shown. `Tab` order: export, close, the five colour buttons, the list;
  the arrow keys in the list skip headers
- **Test hook:** `__bookReaderTest.panelRows() → { id, label, text }[]` (all rows, in order, not
  only mounted ones; changed by F-048, 2026-12-25: the rows shown after the colour filter, and
  `panelHeaders() → { title, count }[]` for the chapter headers); AC-4's slow load uses F-007's `setHighlightsLoadDelay(ms)`

## UI
- **Toolbar:** a "Highlights" icon button (Highlighter icon), `aria-label` and tooltip
  "Highlights (Ctrl+Shift+H)", `aria-pressed` while the panel is open; placed before F-006's zoom
  group
- **Panel:** docked on the right of the reading area, 320 px wide, full height under the toolbar,
  `--surface`, a `--border` divider on its left; header "Highlights (<n>)" and a close button (X
  icon, "Close highlights"); rows separated by `--border`
- **Row:** a button with the page text (`--text-muted`, tabular numbers) above the snippet
  (`--text`, 2 lines, ellipsis) or the area line (Square-dashed icon + "Area highlight"); hover
  and focus on `--accent-soft`; the row of the selected highlight also uses `--accent-soft`; a
  "Delete highlight" icon button (Trash) at its right end, shown on hover and focus, always
  reachable with `Tab`
- The panel stays on the right in both reading directions (it is app chrome, not reading order)
- Opening and closing slide over 200 ms; none with reduced motion
- States: AC-4's empty, changed and loading looks follow the `ui-design` "Required states"
- **Small windows (learner decision 2026-11-21, spike R1: 669 px needed at 640 px):** below 800 px
  window width every 40 px toolbar icon button is 32 px (the minimum click target in
  `tokens.md`); no control is hidden. Wider windows are unchanged.
- At the 640 × 480 minimum the toolbar stays on one row with no clipped control (release doc,
  AC-1); the panel leaves 320 px for the reading area with its arrow strips (single-page mode,
  F-003)
- Follows the `ui-design` skill (three themes, focus ring, `aria-label`s)

## Edge cases
- Two highlights at the same position on a page: ordered by `createdAt`
- A highlight on a page in the shown spread: the spread stays; the current page becomes that page
- A text highlight that F-008 split across pages 2 and 3: two rows
- Deleting the highlight that is currently selected on the page: it is deselected
- A read-only highlights file: rows are listed; their "Delete highlight" buttons are disabled
  with the tooltip "Highlights for this book can't be changed"
- A row's text with right-to-left script (`rtl.pdf`): the snippet uses `dir="auto"`
- A delete that fails (save failed): the row stays; F-007's toast explains
- Opening another book while the panel is open: the panel stays open and shows the new book's
  state (loading, then its rows); F-008 closes the Undo toast
- A very narrow window: the panel keeps 320 px; the spread goes to single-page mode (F-003)

## Test plan
Highlight files are written by the test before launch with F-007's `writeHighlightsFile` (the
book's real identity, so the book doesn't load as `changed`).

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`sortHighlights` incl. a rotated page; `rowLabel` with labels, without, and equal to numbers) + e2e (button and shortcut, also from the go-to input; rows via `panelRows()` and the DOM; reading-area width before and after; 640 × 480: every toolbar control's box inside the toolbar's single row, width left of the panel) | Effective Java (2017, Addison-Wesley).pdf, DeepWork.pdf, java precisely.pdf |
| AC-2 | e2e (click and `Enter`; current page; selected outline; 200% scroll check; two `Escape` presses; both directions; 800 px window) | Effective Java (2017, Addison-Wesley).pdf |
| AC-3 | e2e (delete from a row; saved file; title; focus target for middle, last and only row; Undo puts the row back in order) | Effective Java (2017, Addison-Wesley).pdf |
| AC-4 | e2e (no highlights; changed file via a replaced copy as in F-007 AC-4; slow load with `setHighlightsLoadDelay`; no book) | DeepWork.pdf, java precisely.pdf copy, one-page.pdf |
| AC-5 | e2e (highlight and delete on the page with the panel open; `→`, wheel, `Ctrl+G` while open) | DeepWork.pdf |
| AC-6 | e2e (5,000 highlights; time from the key press to the first row; scroll to the last; `Tab` over the first rows, `Escape`, focus return) | DeepWork.pdf |

## Open questions
(none)

## Changed by F-063 (2026-12-26)
In the Margin look the panel stands at the left, beside the rail, 320 px wide, with the shared header; a row keeps its text, note, `Page <label>` and delete, in the Margin style, 76 px high. Classic and Japanese: unchanged.
