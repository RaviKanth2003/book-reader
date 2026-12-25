# Margin: every screen (product owner, round 1)

Bar = the 48 px bottom bar; rail = the 56 px left rail.

## 1. Today -> Margin

| Today | In Margin |
|---|---|
| Top toolbar (D18) | Gone: rail + bar. Open a file: Library header, `Ctrl+O`, drop |
| Title, chapter progress, page indicator, page arrows, Back after a jump, bookmark ribbon, scrubber with label and marks | Bar, always shown (no 1.5 s hiding); arrows at its ends, following the reading direction |
| Go to page, printed-page offset (F-040) | Opens upward from the bar's page numbers |
| Zoom, fit, theme, direction, shift pages (F-042), fullscreen (F-041) | View menu |
| Floating search box, result list (F-049) | One Search panel; F-049 is built here |
| Contents, Highlights, Bookmarks panels | Left, beside the rail (were right); one at a time; over the page under 900 px |
| Selection buttons, selected-highlight buttons, meaning popup, link peek, link outline, turn-page button (F-046), area selection, search marks | Same places, ink style |
| Note editor, note badge | Margin slip (advisor); with margins closed, today's popover and badge |
| OCR chip, page and book loading, page error | Same; the chip sits above the bar |
| Library header, folder pills, Recent, "All books" grid, cards, progress, Missing badge, Relocate, Remove from recent, error cover | Shelf rows of spines + book record (2, 3) |
| `Books / Notebook` tabs | Two rail buttons |
| Library over a book, "Back to book" | Same; `Back to Moby-Dick` first in the header, `Esc`; reader buttons leave the rail (D20) |
| Status filter, Finished mark, More menu (F-056); Shelf menu, name box (F-057) | Status tabs, spine, record; shelf rows, record chips |
| Settings dialog | Settings screen (6) |
| Toasts: storage, changed book, undo, export, relocate, OCR, fullscreen hint, J/K | Same stack, bottom-right above the bar (7) |
| Link question, restore confirm, shelf name box | Same dialogs (7) |
| Export menu (F-055), More menu | One menu component, shared with View |
| Crash message box, Windows file dialogs | Unchanged: Windows draws them |
| Fullscreen (F-041) | Rail and bar step back; return at the left and bottom edges |
| Tooltips, read-only states | Same words; a rail label opens to the right |
| Japanese art, seal, reading band (F-033, F-034) | Removed (8) |

## 2. Library
- **Header:** `Library` 24/600; right: `New shelf`, `Add folder`, `Rescan`, `Open a file`. Below: tabs `All 9`, `Reading 3`, `Not started 4`, `Finished 2`, always shown; right: a 220 px title search.
- **Rows:** Recent (at most 12), shelves A to Z, folders. Label column 150 px: name 15/600, then `Shelf · 2 books` or `Folder · D:\Books\Classics` (middle-cut, full path on hover). More button: `Rename…`, `Delete shelf`; for a folder `Remove folder`. A book may stand in several rows.
- **Spine:** 150 px tall, 4 px gap, vertical title 13/600 on two lines (about 40 characters), then an ellipsis; full title on hover and focus; Chinese and Japanese titles upright. One of five colours, fixed by the title. Not started: 40 px, no band. Reading: 28 to 64 px, band from the bottom. Finished: full band, check at the foot.
- **Many books:** a row wraps; after two lines `Show all 212`. The header stays while the page scrolls.
- **Tab or search:** hides other spines and empty rows. Nothing left: `No book title has "whale".` or F-056's sentences.
- **No books:** one empty shelf line, `Your shelf is empty.`, `Open a file` (filled), `Add a library folder`, the drop hint. Empty folder: `No PDF files here yet.`, `Rescan`. Empty shelf: F-057's sentence. Unreachable folder: warning icon and F-011's message under the label.
- **Loading:** six grey spine blanks a row.
- **Missing file:** white spine, dashed ink edge, warning icon at the foot. **Unreadable file:** the same with the danger icon and reason word.
- **Drop zone:** 2 px dashed ink frame, `Drop to open`.

## 3. Book record (360 px, right; full width under 900 px)
One click on a spine selects it (ink ring) and opens the record; double-click, or `Enter` twice, opens the book.
Top to bottom: cover 96 x 136, the only cover in the app; full title, three lines at most; file name; `Page 42 of 635` or `Not started`; status button (F-056's one item); `Continue on page 42` or `Start reading` (filled). Missing: badge and `Relocate book…` instead. Shelves: chips, `Add to a shelf` (F-057's tick list). Highlights: the latest three, then `All 14 highlights in the Notebook`. Last: `Remove from recent`. Contents: question 6.

## 4. Notebook
A white 720 px column on the desk: `Notebook` 24/600, count line, filter box (F-051), groups. Group header: a 6 x 32 px block in the spine colour, title, count, `Missing` or `Network drive`. Row (a button, F-051): colour square, text on two lines, note on one, page right in Mono. States: F-050 AC-6.

## 5. Panels and View menu
- **All panels:** 320 px, white; 56 px header: name and count, actions, close. Current row bold with a 2 px ink bar; selected row a 2 px ink ring. Loading, empty and error as today.
- **Contents:** chevron, title, page right, 16 px indent a level.
- **Highlights:** Export menu in the header; five colour squares; `J / K` line; chapter headers (F-048); row: square, excerpt, note, page; delete on hover and focus.
- **Bookmarks:** label; remove on hover and focus.
- **Search:** as drawn; scanned-pages note under the count.
- **View** (280 px menu right of the rail): `− 100% +`; `Fit spread | Fit width`; `Light | Sepia | Dark` (`until 07:00` in the evening); `Left to right | Right to left`; `Shift pages by one`; `Fullscreen F11`.

## 6. Settings
A screen in the main area: one 640 px column of white blocks; `Esc` or a rail button leaves. Read-only note first. **Reading:** Theme, Evening theme (From, To), Default zoom, Default direction. **Scanned pages.** **Search site.** **Your data:** Back up…, Restore…, result line. **Windows:** Open with, hint. Version last. Segmented buttons; no Save.

## 7. Messages and questions
- **Message:** white slip, 1 px ink edge, 320 px, bottom-right, 16 px above the bar; icon and words for warning and danger; close button on those that stay.
- **Question:** 440 px, white, 1 px ink edge, dimmed back; `Cancel` (outline, focused first) and one filled ink button.

## 8. Classic, Japanese, Sepia
- **Retire Classic and Japanese.** Margin changes the layout; three looks triple every screen test. During the migration: `Look: Classic | Japanese | Margin (preview)`; at the end the group goes, F-034 is dropped, D14 and D18 are rewritten.
- **Keep Sepia.** The evening theme (F-043) uses it.

## 9. Questions for the learner
1. Retire Classic and Japanese, drop F-034? **Yes, after the migration.**
2. Keep Sepia? **Yes.**
3. One click opens the record, not the book? **Yes; double-click opens.**
4. Covers only in the record; folders as rows; no "All books" grid? **Yes.**
5. Tab `To read` (drawing) or `Not started` (F-056)? **`Not started` everywhere.**
6. Contents in the record (reads a closed book's file)? **Only if the builder sizes it S.**
7. Settings as a screen? **Yes.**
8. Build F-056 and F-057 directly as tabs and shelf rows, replacing their approved layouts? **Yes.**
9. Nunito -> Atkinson Hyperlegible Next (D14)? **Yes.**
