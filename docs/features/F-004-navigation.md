---
id: F-004
title: Navigation
release: v0.1a
status: done
depends_on: [F-003]
---

## User story
As a reader, I want to turn pages with the keyboard, mouse or buttons, jump to any page by its
printed label or number, and always see where I am, so that moving through a book is effortless
in either reading direction.

## Scope
In:
- Next and previous spread by keyboard, mouse wheel and on-screen buttons
- First and last spread
- Go to a page by printed label or number
- A page indicator that always matches what is shown
- The input map: the single source for keys and mouse (`CLAUDE.md` points here)
Out (goes to docs/backlog.md):
- Panning a zoomed page with the wheel or arrows (product spec F-004's zoomed-in behavior
  arrives with F-006, which adds it to this map)
- Saving the reading position between sessions (F-012)
- Table of contents (F-013), search (F-014), bookmarks (F-039)

## Input map

| Input | Left-to-right book | Right-to-left book |
|---|---|---|
| `→` | Fits: next spread. Overflows sideways: scroll right 10% of the area width (nothing more at the edge) | Fits: previous spread. Overflows sideways: scroll right, same |
| `←` | Fits: previous spread. Overflows sideways: scroll left 10% of the area width | Fits: next spread. Overflows sideways: scroll left, same |
| `PageDown`, `Space` | Next spread (starts at its top and reading-start edge) | Next spread |
| `PageUp`, `Shift+Space` | Previous spread | Previous spread |
| `Home` / `End` | First / last spread | First / last spread |
| `↑` / `↓` | Fits vertically: not used. Overflows vertically: scroll up / down 10% of the area height | Same |
| Wheel `deltaY` | Fits: accumulated, next / previous spread when the total reaches 100. Overflows vertically: scroll by `deltaY`, never turns the spread | Same |
| Wheel `deltaX`, `Shift` + wheel | Ignored when fitting; scrolls sideways when it overflows | Same |
| `Ctrl` + wheel, pinch | Zoom one step per 100 of accumulated delta (`deltaY` < 0 → in); prevented in every state | Same |
| `Ctrl+=`, `Ctrl++` / `Ctrl+-` / `Ctrl+0` | Zoom in / zoom out / fit spread (F-006) | Same |
| Click on a link area | Follow the link (F-025); a click outside every link area does nothing | Same |
| Pointer rests 500 ms on a link to another page (it moved onto the link; no button down) | Shows a preview of that page beside the link (F-045; not for a web link or a link to a page now shown; nothing while `modalOpen` or the link question is open) (changed by F-045, 2026-12-23: new row) | Same; the preview's placement mirrors |
| `Alt` + click on such a link | Shows the preview at once without jumping (F-045; with `Ctrl`, `Shift` or `Meta` also held: nothing; on a link that cannot preview: a plain click) (changed by F-045, 2026-12-23: new row) | Same |
| `Ctrl+,` | Open settings (F-022), any state, also in a text input. In the Margin look Settings is a screen and the same key also leaves it, back to where I was; nothing while the restore question is open (changed by F-064, 2026-12-26) | Same |
| `Escape` (Margin, the Settings screen showing) | Leaves the Settings screen and gives the focus to the rail's `Settings` (F-064): after every step that closes something on the screen (the restore question), before "leaves fullscreen"; nothing under the screen takes the press (changed by F-064, 2026-12-26: new row) | Same |
| `Ctrl+G` | Open go-to-page | Open go-to-page |
| `Alt+Left` | Back to the page you came from (F-037; nothing without a Back target; works in a text input and on a button; nothing while `modalOpen`, the link question or the library is open; not with `Shift`, `Ctrl` or `Meta`; a repeat does nothing; the browser default is always prevented, also for `Alt+Right`, also with no book open) (changed by F-037, 2026-12-21: new row) | Same key, same result (not mirrored) |
| `B` | Bookmarks the shown spread's first page in reading order (the lower page number), or removes the shown pages' bookmarks (F-039; no `Ctrl`, `Alt` or `Meta`; `Shift+B` acts as `B`; typing in a text input keeps `B`; works on a focused button or panel row; one toggle per press, a repeat does nothing; nothing with no book open, while the book's saved state loads, while `modalOpen` or the link question is open) (changed by F-039, 2026-12-25: new row) | Same key; the first page is the right-hand page of the spread |
| `Ctrl+Shift+B` | Opens or closes the bookmarks panel (F-039; also with focus in a text input; nothing with no book open, while `modalOpen` or the link question is open) (changed by F-039, 2026-12-25: new row) | Same; the panel is on the right in both directions |
| `J` | Goes to the next highlight in page order and selects it (F-047; a toast at the last one and in a book with none; no `Ctrl`, `Alt` or `Meta`; `Shift+J` acts as `J`; typing in a text input keeps `J`; works on a focused button or panel row; a repeat does nothing; nothing with no book open, while the highlights load, while `modalOpen` or the link question is open) (changed by F-047, 2026-12-25: new row) | Same: page order, not mirrored |
| `K` | Goes to the previous highlight in page order and selects it (F-047; a toast at the first one; otherwise as `J`) (changed by F-047, 2026-12-25: new row) | Same: page order, not mirrored |
| `Escape` (in go-to-page) | Close go-to-page | Close go-to-page |
| `F11` | Enters or leaves fullscreen (F-041; any focus, also in a text input; with or without a book; not with `Ctrl`, `Alt`, `Shift` or `Meta`; a repeat does nothing; nothing while the link question is open; with Settings open it still toggles the window) (changed by F-041, 2026-12-25: new row) | Same |
| `Escape` (fullscreen, nothing else for `Escape` to do) | Leaves fullscreen (F-041): the last `Escape` step, after every step in `docs/releases/v0.2.md` and after "closes the library"; a press that another step used does not leave. In a normal window `Escape` is unchanged (changed by F-041, 2026-12-25: new row) | Same |
| `Escape` (Library in Margin, a book's record open) | Closes the record only and gives the focus back to its spine (F-062): before "closes the library" and before "leaves fullscreen"; the next `Escape` returns to the book (changed by F-062, 2026-12-25: new row) | Same |
| Click, or `Enter`, on a spine (Library in Margin) | Selects the book and opens its record (F-062); the book is not opened. On the selected spine a single click keeps the record and `Enter` opens the book. Classic and Japanese: a click or `Enter` on a card opens the book, as before (changed by F-062, 2026-12-25: new row) | Same |
| `Tab` in the Library (Margin) | Stops once at each shelf, on the book last focused there (else its first), then at the shelf name's buttons; before the shelves: the header, `Continue reading`, the open book, the pile beside it (F-069). With a record open, `Tab` after the last shelf control goes on to the rail and the header (F-057) (changed by F-069, 2026-12-25: new row; by F-057, 2026-12-26) | Same |
| `↑` `↓` `←` `→` `Home` `End` on a book in the Library (Margin) | `↑` / `↓` along the pile and on into the pile before or after; `←` / `→` to the next pile at about the same height; `Home` / `End` the first / last book shown of the shelf; nothing at the ends. They turn no page and scroll no book behind the Library (F-069) (changed by F-069, 2026-12-25: new row) | Same: piles run left to right in both directions |
| Press on a book in the Library and move more than 6 px (Margin) | Drags the book (F-057): let go on a shelf of mine to put it there (from another shelf of mine it moves; with `Ctrl` held it is added), on a folder's shelf to take it off the shelf it came from, on `Drop here for a new shelf` to name a new one. `Escape`, a drop elsewhere, or leaving the window ends the drag with nothing changed; that `Escape` does nothing else. Within 48 px of the top or bottom the Library scrolls; the wheel scrolls too. A press and release within 6 px is still a click (changed by F-057, 2026-12-26: new row) | Same |
| Double-click on a spine (Library in Margin) | Opens the book at its saved page (F-062); the second click counts wherever it lands (changed by F-062, 2026-12-25: new row) | Same |
| `Enter` or a click on the rail's `View` (Margin, a book shown) | Opens the View menu with focus on its first control; `Tab` and the arrow keys move inside it; `Escape`, a click outside or `View` again closes it and gives the focus back to `View` (while reading in fullscreen: to the page). While it is open no key turns a page and the other app shortcuts wait (F-061) (changed by F-061, 2026-12-25: new row) | Same; the rail stays at the left |
| Pointer within 48 px of the left edge (fullscreen, Margin, a book shown) | Shows the rail (F-061; in Classic and Japanese the top 48 px show the toolbar, F-041) (changed by F-061, 2026-12-25: new row) | Same |
| `Escape` (link preview open) | Closes the link preview only (F-045): after "closes go-to-page" and "closes the meaning popup", before every later `Escape` step (`docs/releases/v0.2.md`) (changed by F-045, 2026-12-23: new row) | Same |
| Pointer on the scrubber track (F-038): press, drag, release | Jumps once, on release, to the page under the pointer (one F-037 jump; nothing when that page is already shown); the page does not move during the drag; `Escape` during a drag cancels it and is consumed; a click is a press and release in one place (changed by F-038, 2026-12-25: new row) | Same; the track runs right to left (page 1 at the right) |
| Focused scrubber (F-038; reached with `Tab` after the page indicator): `←` / `→`, `Home` / `End`, `Enter`, `Escape` | `→` / `←` move a preview to the next / previous chapter start (a book without chapters: 5% of the pages, at least 1); with no further chapter start the preview stays; `Home` / `End` preview the first / last page; `Enter` jumps to the preview (one F-037 jump); `Escape` drops the preview, a second `Escape` acts as everywhere. Every other key acts as in this table. Nothing while `modalOpen` or the link question is open (changed by F-038, 2026-12-25: new row) | `←` moves the preview forward, `→` back; the rest is the same |
| `Enter` / `Shift+Enter` (Margin, the Search panel open, focus on the page) | Next / previous search match, as in the field (F-063; not on a focused button, link, field or slider) (changed by F-063, 2026-12-26: new row) | Same |
| `M` | Turns Margin notes on or off and saves the choice (F-065; Margin look only, a book shown; no `Ctrl`, `Alt` or `Meta`; `Shift+M` acts as `M`; typing in a text input keeps `M`; works on a focused button; a repeat does nothing; nothing while `modalOpen`, over the Library, or on the Notebook or Settings screen; nothing in Classic or Japanese) (changed by F-065, 2026-12-26: new row) | Same, not mirrored |
| `Escape` (Margin, a `+n` list of folded margin notes open) | Closes the list only and gives the focus back to its `+n` button (F-065): after the note editor, the link preview and the meaning popup, before "clears the selection" and "deselects the highlight" (`docs/releases/v0.2.md`); nothing with the focus in a text input (changed by F-065, 2026-12-26: new row) | Same |
| Click on a margin slip; `Enter` / `Space` on a focused slip; `N` (Margin, note margins showing) | A mouse click selects the slip's highlight and turns the slip into its note editor; `Enter` or `Space` only selects; `N` on the selected highlight opens the editor in its slip, not the popover (F-066). In the editor `Escape` and `Done` save and close it and give the focus back to the slip, a second `Escape` deselects; `Tab` goes from the box to `Done`; every other key types (changed by F-066, 2026-12-26: new row) | Same; each editor is in its own page's margin |
| `Tab` on a book (Margin, note margins showing) | The rail, then the slips of the lower-numbered page from top to bottom (a `+n` button at its place), then what takes focus on the pages and the selection's buttons, then the other page's slips, then the bottom bar; `Shift+Tab` the same way back (F-066) (changed by F-066, 2026-12-26: new row) | The right page's margin comes first (it holds the lower page number) |
| `Ctrl+O` | Open a book (F-001) | Open a book |
| `Tab` / `Enter` / `Space` on a button | Focus / press that button only (other keys still work) | Same |
| "Next spread" button | Right edge, arrow points right | Left edge, arrow points left |
| "Previous spread" button | Left edge, arrow points left | Right edge, arrow points right |

- **Jumps and Back (changed by F-037, 2026-12-21):** entering a page in go-to-page is a jump: it
  goes through F-037's `jumpToPage(page, 'goto')`, which remembers the page it left unless the
  target is in the shown spread. The indicator row holds F-037's "Back to page <label>" button at
  the reading-start side of the indicator when there is a Back target. Page keys, the wheel,
  `Home` and `End` are not jumps. `Alt+Right` is reserved (always prevented, does nothing): no
  later feature may take `Alt+Left` or `Alt+Right`.
- **Scrubber (changed by F-038, 2026-12-25):** the indicator row also holds F-038's bar along its
  bottom edge, for a book with more than one spread while the Library is closed; only then does
  the row itself take pointer events (the pill and the Back button always do). A scrub is a jump
  (`jumpToPage(page, 'scrubber')`). The wheel over the bar keeps the wheel rows above. The focused
  bar keeps only the six keys of its row, the same pattern as go-to-page's text input.
- **Highlight inputs (v0.2, same in both directions):** drag on a text or scanned page, `H`,
  click on a highlight, `Delete`/`Backspace`, the `Escape` order, `Ctrl+A`, `Ctrl+C` and
  `Ctrl+Shift+H` (highlights panel) are in `docs/releases/v0.2.md` "Input map additions" (F-008,
  F-009, F-010). The side panel is not modal: it doesn't set `modalOpen`.
- "Fits" = the shown spread is no larger than the reading area; "overflows" = it is wider or
  taller (F-006 has the full rules). With no book open, loading, or while a dialog or panel is
  open (`modalOpen`; the Margin Settings screen counts, F-064), page keys, the wheel and zoom keys do nothing; `Ctrl+,` still opens
  settings, except while the link question is open (F-028 AC-5): then `Ctrl+,` and `Ctrl+O` are
  blocked too. Accumulated wheel paging: `|deltaY|` adds up while the sign stays the same, the
  spread turns at 100, the total restarts after 300 ms idle or on a sign change.
- In single-page mode (F-003) a spread is one page.
- The reading-direction toggle (F-003) has no shortcut.
- A focused button keeps only `Space` and `Enter` for itself; every other key still goes to the
  global handler. A focused text input (go-to-page) keeps typing keys, `Escape` and `Enter`;
  `Ctrl+O` and `Ctrl+G` still work there. The reading-direction toggle (F-003) is two buttons, so
  the same rule applies.
- The arrows are 56 px round buttons centered in the 80 px strips beside the reading area
  (F-003), so they never cover a page.
  (changed by F-041, 2026-12-25: while a book is shown in fullscreen the reading area is the whole
  window, and the arrows and the indicator row are hidden and lie over the pages when they return:
  an arrow while the pointer is in its 80 px strip or it has keyboard focus, the row at the bottom
  48 px, after a jump, or while something is open. Keys and the wheel work while they are hidden.
  The rules are F-041's; a normal window is as above.)
  (changed by F-059, 2026-12-25: in the Margin look there are no side strips. The arrows are 44 px
  buttons at the two ends of a 48 px bar under the pages, which is always drawn and also holds
  Back, the chapter line, the track, the ribbon and the page numbers; the pages take the full
  width. Go to page opens upward from the page numbers. No key, wheel or direction rule changes;
  Classic and Japanese are as above.)
- **Rate limit:** wheel events and held-down (`repeat`) key events share one limit of one spread
  change per 200 ms. Separate key presses and button clicks are not limited. `deltaX` is ignored.
- With no book open, or while a book is loading: navigation keys and the wheel do nothing,
  `Ctrl+G` doesn't open go-to-page, and the arrows and indicator are hidden.

## Acceptance criteria
- AC-1: Given left-to-right `DeepWork.pdf` showing [2, 3], when I press `→`, `PageDown` or
  `Space`, then [4, 5] is shown; when I then press `←`, `PageUp` or `Shift+Space`, then [2, 3] is
  shown again.
  (Changed by F-067, 2026-12-26: the arrows are 44 x 44 px buttons at the two ends of the bottom
  bar (F-059 AC-1), not 56 px strips beside the pages. They cover no page.)
- AC-2: Given `rtl.pdf` with the toolbar's reading direction set to Right to left (the file's own
  `/ViewerPreferences` is ignored in v0.1a) showing [2, 3], when I press `←`, then [4, 5] is
  shown, and
  `→` goes back; `PageDown` and `Space` move forward; the "Next spread" button is on the left edge
  and "Previous spread" on the right.
  (Changed by F-067, 2026-12-26: the direction is set in the View menu; in a right-to-left book
  `Next spread` is at the bar's left end (F-059 AC-2).)
- AC-3: Given the first spread, when I go back by any input, then nothing changes and "Previous
  spread" is disabled; given the last spread, going forward changes nothing and "Next spread" is
  disabled; `Home` and `End` show the first and last spread; with no book open, the keys do
  nothing and the arrows are hidden. In both directions.
  (Changed by F-067, 2026-12-26: with no book open the screen is the Library with `Open a file`.)
- AC-4: Given fit zoom, when a wheel event with `deltaY` 100 arrives, then the next spread is
  shown; when 10 such events arrive within 150 ms, then exactly one spread change happens, and an
  event 200 ms after the first moves one more; held-down `→` follows the same limit, while two
  separate quick presses move two spreads.
- AC-5: Given `DeepWork.pdf` (190 pages, no page labels), when I press `Ctrl+G` and enter "120",
  then the spread containing page 120 is shown and go-to-page closes; when I enter "0", "191",
  "abc" or "12.5", then the message "Enter a page from 1 to 190." appears, go-to-page stays open
  and the view doesn't move; `Escape` closes it.
- AC-6: Given `Effective Java (2017, Addison-Wesley).pdf` (413 pages, labels "Cover", "i" to "xx",
  then "1" to "392"), when I enter "xii" or "XII", then page 13 is shown in spread [12, 13] and the
  indicator's page part reads exactly "xi–xii (12–13 of 413)"; when I enter "1", then the page labelled 1
  (page 22) is shown and the page part reads "1–2 (22–23 of 413)"; when I enter "zzz", then the
  message is "Enter a printed page number or a page from 1 to 413.". (Changed by F-038,
  2026-12-25: "the indicator reads" became "the page part reads"; in a book with chapters F-038
  puts a chapter part in front, see "Indicator format".)
- AC-7: Given any book, when the view changes by any route (key, wheel, button, go-to, resize into
  single-page mode), then the indicator matches the pages shown; with `Tab` I can reach "Previous
  spread" and "Next spread", and `Enter` or `Space` on a focused button moves exactly one spread;
  when the focused button becomes disabled, focus moves to the other arrow.
  (Changed by F-067, 2026-12-26: single-page mode starts when the reading area is under 900 px,
  which is a window under 956 px wide (the rail takes 56 px). The focus ring is 2 px dashed (F-058
  AC-5).)

## Indicator format
- With labels, when any label shown differs from its page number:
  `<first label>–<last label> (<first>–<last> of <count>)`; for one page:
  `<label> (<number> of <count>)`, e.g. "Cover (1 of 413)"
- Otherwise: `<first>–<last> of <count>`; for one page: `<number> of <count>`
- The separator is an en dash (U+2013)
- "Labels" (changed by F-040, 2026-12-20) are the PDF's own labels or, for a book without usable labels that
  has a saved page offset above 0, F-040's offset labels (`i`, `ii`, ... for the pages before the
  first numbered page, then `1`, `2`, ...): with offset 2, `highlight-text.pdf` reads
  `ii–1 (2–3 of 4)`. With no offset the plain form is unchanged
- **Page part and chapter part (changed by F-038, 2026-12-25):** the text above is the
  indicator's **page part** (its own element, `indicator-page`; still `formatIndicator`'s text,
  byte for byte). In a book with chapters, on a spread inside a chapter, F-038 puts
  `<chapter title> · <pages left> · ` in front: `Part One · 2 pages left · 1–2 (4–5 of 8)`. Only
  the chapter title is shortened in a narrow window; the page part never is. The button's `title`
  is then `<chapter title> — Go to page (Ctrl+G)`. Rules: F-038 "Chapters"

## Go-to rule
1. Trim spaces.
2. If the text equals a page label (ignoring case), go to the first page with that label.
3. Otherwise, if it is a whole number from 1 to the page count, go to that page. A whole number
   is digits `0`–`9` only; leading zeros are allowed (`012` is page 12); `+12`, `1e2` and `12.5`
   are not whole numbers.
4. Otherwise show: "Enter a page from 1 to <count>." for a book without labels, or "Enter a
   printed page number or a page from 1 to <count>." for a book with labels
   (changed by F-040, 2026-12-20: a saved page offset counts as labels, in steps 2 and 4. A
   number that is no offset label still goes to that PDF page by step 3).

After a successful jump go-to-page closes; after an error it stays open with the message.

## Data and interfaces
- `currentPage` (1-based, D16) is the field of F-001's open-book store; opening a book never read resets it
  to 1 (F-001 AC-6). The shown spread is derived with `spreadIndexForPage` (F-003); the
  current-page rule is in F-003
- Pure functions (unit-tested):
  - `keyToAction({ key, shiftKey, ctrlKey, altKey, repeat }, direction)
    → 'next' | 'previous' | 'first' | 'last' | 'goto' | 'open' | null`
  - `nextPage(spreads, currentPage) → number` and `previousPage(...)`: return `currentPage`
    unchanged at the ends
  - `resolveGoTo(input, pageCount, labels: string[] | null)
    → { ok: true, page: number } | { ok: false, message: string }`
  - `formatIndicator(spread, pageCount, labels: string[] | null) → string`
- Page labels come from `PdfDocument.getPageLabels()` (F-002); `null` when the book has none
  (changed by F-040, 2026-12-20: every display reads them through F-040's `usePageLabels(doc)`,
  which gives the PDF's labels, else the offset labels from the book's saved `pageOffset`, else
  `null`; `resolveGoTo` and `formatIndicator` are unchanged)
- Nothing is saved by this feature (the page offset set in the go-to panel is saved by F-040)

## UI
- "Previous spread" and "Next spread": large round IconButtons at the reading area's edges
- The indicator: a pill below the spread, tabular numbers; clicking it opens go-to-page
- Go-to-page: a small panel with a visible "Go to page" label, an input with a placeholder, a
  primary "Go" button (so mouse users can submit), and its message below it; an error message
  has a `--danger` icon and is linked to the input (`aria-invalid`, `aria-describedby`). Added at
  Gate 2, learner decision 2026-11-21 (code-review-F-004.md finding 4). Under the input
  (changed by F-040, 2026-12-20), only for a book without usable labels: `Set printed page number…`,
  or `Page numbers start at PDF page <n>` with `Use PDF page numbers` when an offset is saved
  (F-040 UI)
- Follows the `ui-design` skill

## Edge cases
- `one-page.pdf`, `two-pages.pdf`: buttons disabled correctly
- Spreads with one page (wide pages, the cover): single-page indicator form
- `java precisely.pdf`: labels equal the numbers, so the indicator uses the plain form
- `Java SE 17 BOOK.pdf`: labels without a "1"; typing "1" goes to page 1

## Test plan
AC-3 to AC-7 run in both directions (direction is a setting, so the same fixture is used;
`rtl.pdf` is for AC-2).

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`keyToAction`, `nextPage`, `previousPage`) + e2e | DeepWork.pdf |
| AC-2 | unit + e2e (keys, button positions) | rtl.pdf |
| AC-3 | unit (ends) + e2e (both directions; no book open) | two-pages.pdf, java precisely.pdf |
| AC-4 | unit (rate limit with a fake clock) + e2e (synthetic wheel and key events) | Atomic Habits by James Clear.pdf |
| AC-5 | unit (`resolveGoTo` table) + e2e | DeepWork.pdf |
| AC-6 | unit (`formatIndicator` table: all four forms, "Cover", labels equal to numbers) + e2e | Effective Java (2017, Addison-Wesley).pdf, java precisely.pdf, Java SE 17 BOOK.pdf |
| AC-7 | e2e (keyboard only; focus moves when a button is disabled; single-page indicator; click "Next spread" with the mouse, then `→`, `Home` and `Ctrl+G` still work; `Ctrl+O` works while go-to-page has focus) | buffalo-nationalism-1.pdf |

## Open questions
(none)
