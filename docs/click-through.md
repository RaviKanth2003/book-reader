# Click-through checklist (learner, separate session)

The advisor agent (Fable) runs these module by module in quick passes (learner, 2026-11-27;
before: the learner by hand, 2026-11-21). Failures become fast-lane fixes; "Decision:" lines and
checks that need a visible or packaged window stay for the learner. Start the app with `npm start` (or ask the main session to open it).

## v0.1b Read comfortably
- [ ] F-006 Zoom: − / + buttons, Ctrl+= / Ctrl+− / Ctrl+0, Ctrl + wheel zooms the page (not the
  window), Fit width (↔) scrolls; zoomed past the window, a page turn briefly shows the old page
  stretched before the new one draws (acceptable?); at 300–400% text is very slightly softer;
  touchpad: a light two-finger swipe turns one spread
  (Fable 2026-11-27: pass for buttons, keys, Ctrl + wheel, Fit width, 400% text, .advisor/shots/10-ct-02-fit-width-scrolled.png,
  10-ct-06-zoom-max.png; the stretched old page never showed in a screenshot taken right after a zoomed turn.
  Touchpad: needs the learner (real touchpad). Simulated: a 120 px swipe turned one spread, a 300 px swipe turned two)
- [x] F-022 Settings: Ctrl+, or the Settings button; theme, default zoom, default direction;
  the next opened book uses them; a right-to-left PDF opens right-to-left by itself
  (Fable 2026-11-27: pass, .advisor/shots/11-ct-01-settings-chosen.png, 11-ct-02-book-uses-defaults.png, 11-ct-03-rtl-book-by-itself.png)
- [ ] F-025 Links: in java precisely, a blue "section 9.5" link jumps there; a web link asks
  before opening the browser
  (Fable 2026-11-27: FAIL, the blue "section 9.5" on page 31 of java precisely is not a link: text cursor, a click does
  nothing, no link on the whole spread, .advisor/shots/11-ct-04-section-link-hover.png. The web link part passes:
  links.pdf asks "Open in your browser?" with Open / Cancel, .advisor/shots/10-ct-09-web-link.png)
- [ ] Decision: 400% zoom uses ~2.5 GB (accepted for now; the fix is tiled rendering)
  (Fable 2026-11-27, for the learner: 400% opened and drew sharp text on java precisely on a busy machine, Zoom in
  then greys out; memory not measured, .advisor/shots/10-ct-06-zoom-max.png)

## v0.2 Highlight
- [x] F-008 Text highlighter: select text, press H or click Highlight; the box covers the full
  line height (decision); survives zoom, themes and restart; select a highlight → Delete →
  Undo within 10 s; copy (Ctrl+C) still works
  (Fable 2026-11-27: pass, .advisor/shots/12-ct-01-text-two-highlights.png, 12-ct-02-text-zoomed-sepia.png,
  12-ct-03-text-deleted-undo-dark.png, 12-ct-04-text-after-restart.png; Ctrl+C over highlighted text copied the whole line)
- [x] F-009 Area highlighter: on a scanned page the cursor is a crosshair; drag a box, press H
  or click Highlight; a click selects it, Delete → Undo; survives zoom, themes and restart
  (Fable 2026-11-27: pass, .advisor/shots/12-ct-05-area-box-dragged.png, 12-ct-06-area-selected.png,
  12-ct-07-area-zoomed-sepia.png, 12-ct-08-area-after-restart-dark.png)
- [x] F-010 Highlights panel: the Highlighter button or Ctrl+Shift+H opens it on the right; it
  slides in and out (no slide with Windows "reduce motion"); looks right in Light, Sepia and
  Dark; rows highlight on hover and focus, the Trash button shows on hover; a row click jumps to
  the highlight (also zoomed in); Trash → Undo; Escape deselects, then closes; the wheel over the
  panel scrolls the list, not the book; a 640 px window keeps the toolbar on one row
  (Fable 2026-11-27: pass, .advisor/shots/13-ct-01-panel-light-row-hover.png, 13-ct-02-panel-sepia-row-focus.png,
  13-ct-03-panel-dark-jump-zoomed.png, 13-ct-04-640-panel-open.png. "Reduce motion" was set inside the app's page, not
  in Windows Settings: the learner may confirm with the real switch)

## v0.3 Library
- [x] D20 start (batch-5): start the app, see the Library with the last book first in Recent, open it, check it is on the saved page; press Ctrl+L, check the book tools and title are hidden; press Escape, check they are back
  (Fable 2026-11-28: pass, .advisor/shots/18-ct-12-restart-library.png; Recent showed the last book first, it reopened on its saved page 38, Ctrl+L hid the title and book tools, Escape brought them back)
- [x] F-011 Library: add a folder, see covers, open a book from the grid; Ctrl+L shows it over a
  book; Escape closes; Rescan; remove a folder
  (Fable 2026-11-28: pass, .advisor/shots/18-ct-01-library-covers.png, 18-ct-10-after-remove-folder.png. One click on the folder's x removes it with no question: ADV-04, already queued)
- [x] F-012 Reading progress: close a book on page 120, reopen it by any route → page 120;
  the library's Recent row shows it with a progress bar; "Remove from recent"; a deleted file shows
  "Missing"
  (Fable 2026-11-28: pass, .advisor/shots/19-ct-02-library-recent-progress.png, 19-ct-06-after-remove-recent.png, 19-ct-07-deepwork-after-restart.png; page 120 came back by the file dialog, a library card and Recent after a restart. "Missing" was seen on 2026-11-27, advice-2026-11-27-v0.3.md)
- [x] Decision (2026-11-22): "Missing" badge gets a darker colour (fast lane batch-2)
- [x] F-021 Direction per book: switch a book to Right to left, open another (Left to right), come
  back to the first by the file dialog, a library card and after a restart → it is Right to left
  again; the toggle's tooltip reads "Reading direction (remembered for this book)"; the library
  header button says "Open a file"; with no library folders but recent books the Recent row shows
  (Fable 2026-11-28: pass, .advisor/shots/19-ct-01-deepwork-120-rtl-tooltip.png, 19-ct-07-deepwork-after-restart.png, 18-ct-10-after-remove-folder.png; the tooltip text was read from the button, the tooltip itself is not in the screenshot)
- [x] F-013 Contents: the Contents button or Ctrl+Shift+C opens the chapter list on the right (it
  replaces the Highlights panel); click a chapter to jump; the current chapter is marked; collapse a
  level; below 800 px wide the theme buttons are gone from the toolbar (theme is in Settings)
  (Fable 2026-11-28: pass, .advisor/shots/22-ct-12-contents-collapsed.png; the theme buttons were gone at 780 px and back at 820 px)
- [x] F-014 Search: Ctrl+F or the Search button opens the box; type a word, the count grows page by
  page; Enter / F3 and Shift+F3 step through matches (the page turns); marks show on the page;
  scanned pages are skipped and counted; Escape closes
  (Fable 2026-11-28: pass, .advisor/shots/18-ct-04-search-marks.png; "singleton" in Effective Java went from 1 of 1 to 1 of 67 in under 2 s)

## v0.4 Ship it
- [x] F-018 Packaging: `npm run package`, then start `release\win-unpacked\Book Reader.exe`; the
  icon (violet square, white open book, coral ribbon) shows in Explorer, on the window and in the
  taskbar in Light, Sepia and Dark; Explorer → Properties → Details shows Book Reader 0.4.0
  (Fable 2026-11-28: pass in the packaged exe, .advisor/shots/pkg-01-first-start.png, pkg-11-taskbar.png, pkg-12-exe-icon.png; icon seen on the window in Light and Dark, in the taskbar and as the exe's own icon. Product name and version were read from the exe (Book Reader, 0.4.0), not in Explorer; the same details list "GitHub, Inc." as company and Electron's copyright: ADV-23)
- [ ] F-018 Open with: Settings → Windows → "Add to Open with"; Explorer → right-click a PDF →
  Open with → Book Reader opens it; "Remove from Open with" takes it out of the list again
  (Fable: needs the learner (a real Explorer right-click, and it changes the Windows "Open with" list). Fable 2026-11-28 saw in the packaged app: Settings says "Book Reader isn't in the Open with list yet." with an "Add to Open with" button, .advisor/shots/pkg-07-settings-dark.png)
- [ ] F-018 One instance: with `npm start` open, Open with → Book Reader from Explorer opens the
  PDF in the same window
  (Fable 2026-11-28: pass for the packaged exe: a second start with a PDF opened it in the first window, three times, .advisor/shots/pkg-02-book-open-second-launch.png. Fable: the Explorer "Open with" step with `npm start` open needs the learner)
- [x] F-018 Criterion 1 in the packaged app: `javabook.pdf` opens and turns pages smoothly
  (Fable 2026-11-28: pass, .advisor/shots/pkg-10-javabook-after-12-turns.png; the title showed 0.5 s after the start, 12 PageDown presses at 0.4 s each ended on page 13 of 1313 with sharp text. Smoothness was judged from that, not filmed)
- [ ] F-018 First run on Windows (`docs/releases/v0.4.md`): copy the zipped folder to another
  place, check the SmartScreen / Unblock steps and the default-app steps read right
  (Fable: needs the learner (another computer or a downloaded copy))
- [x] F-016 Colors and notes: select text → the pill shows "Highlight" and five swatches (Sunny has
  a check); pick Mint, then press `4` on another selection (Pink); select a highlight → swatches,
  "Add note", "Delete"; recolor it; `N` or "Add note" opens the editor beside it (it takes the pill's
  place; check it sits well below and above a highlight near the page edge, and at 640 px width);
  type, wait 1 s, the badge appears at the highlight's top-right corner; Escape, Done, a click
  elsewhere and a page turn all save and close it; the badge reopens it; open the panel: color dot
  in every row, a noted row shows the note's two lines (with a note the snippet shows one line, so
  rows keep their 76 px); look at all five colors in Light, Sepia and Dark (swatches, highlights,
  dots, badge)
  (Fable 2026-11-28: pass, .advisor/shots/20-ct-01-selection-pill.png, 20-ct-03-note-editor.png, 20-ct-04-panel-light.png, 20-ct-08-note-editor-640.png, 21-ct-05-cross-page-mint-note-editor-dark.png, 21-ct-07-cross-page-undone-panel-sepia.png. Not looked at: the swatches in Sepia and Dark, the panel dots in Dark)
- [ ] Decision: on list rows that have a note, the highlighted text shrinks to 1 line so 2 note lines
  fit (row height kept at 76 px). OK, or taller rows?
  (Fable 2026-11-28, for the learner: every row was 76 px; a noted row showed one line of the highlighted text and one short note line, .advisor/shots/20-ct-04-panel-light.png, 21-ct-07-cross-page-undone-panel-sepia.png)
- [x] F-017 Export: open a book with a few highlights (one with a note, one area highlight) →
  Highlights panel → "Export"; the Save dialog suggests `<book> - highlights.md` in Documents;
  save, then open the file in a Markdown viewer (VS Code preview): page headings, colours, notes
  and the order match the panel; the toast names the file; a second export starts in the same
  folder; cancel → nothing happens; a book with no highlights → "Export" is greyed with the
  tooltip "No highlights to export"
  (Fable 2026-11-28: pass, export text in .advisor/logs/20-ct.log and 22-ct.log; it suggested "Highlight text - highlights.md" in Documents, the second export started in the folder of the first, a cancel left no file and no message. The Save dialog was answered by the kit and the file was read as text, not in a Markdown viewer. The greyed button was seen on 2026-11-26)
- [x] F-028: open a book with an external link and click it: an in-app themed box asks "Open this link in your browser?" (light and dark theme both match); Cancel and Esc close it and nothing opens; Open opens the link in the default browser; while it is open, page keys, the wheel, zoom keys, Ctrl+O and Ctrl+, do nothing.
  (Fable 2026-11-28: pass in the packaged exe with real keys and clicks, .advisor/shots/pkg-06-link-question-light.png, pkg-08-link-question-dark.png, pkg-09-after-open.png; Edge opened example.com only after Open)
- [x] F-027: in the Library and Recent, books show their real title (from the PDF) or a tidied file name (no + or _, no ".pdf"); a long title wraps to two lines and ends with "…"; pointing at a card shows the file name; the window title and the "Back to <book>" button use the same title.
  (Fable 2026-11-28: pass, .advisor/shots/22-ct-11-library-titles.png)
- [x] F-029: select a sentence that runs from the bottom of one page onto the next and highlight it: it shows as one highlight (one row in the Highlights panel, one quote in the export); changing its colour, adding a note, deleting it and Undo all act on both pages at once.
  (Fable 2026-11-28: pass, .advisor/shots/21-ct-05-cross-page-mint-note-editor-dark.png, 21-ct-06-cross-page-deleted-sepia.png, 21-ct-07-cross-page-undone-panel-sepia.png)

## v0.5 Improve

- [ ] F-030: move or rename a book that is in Recent, then open the Library: its Recent card shows Missing with a "Relocate book…" button; click it and choose the moved file → the toast says it was reconnected, the card is no longer Missing and shows its page, and opening it shows its highlights and notes; choosing a different PDF says it isn't the same book and changes nothing; cancelling the dialog changes nothing. Recent rows now sit 8 px further apart.
- [ ] F-019 OCR: turn OCR on in Settings first ("Read text on scanned pages" → Automatically; the default again since F-020, Off from batch-9 until then), then open scanned.pdf; the small "Reading text" chip appears and then goes away; Settings → "Read text on scanned pages" → Off stops it and Automatically starts it again; reopen the book and the pages are not read again (cached); paging stays smooth while it works
- [ ] F-031 Backup and restore: Settings → "Your data" → "Back up…", choose a folder → `Book Reader backup <YYYY-MM-DD>.json` is written there and the dialog says how many books and highlights it holds; then delete a highlight and change the theme, Settings → "Restore…", choose that backup → the confirm names its date and counts; "Restore and restart" → the app restarts on its own with the deleted highlight back and the old theme; Cancel changes nothing. With more saved data than a backup holds (over 25 MB or 2,000 entries), "Back up…" writes nothing and says "Your data is too big for one backup file (over 2,000 files or 25 MB). No backup was written."; "Restore…" refuses a backup file over 25 MB or with over 2,000 entries and changes nothing.
- [ ] F-020 Text on scanned pages: open `ocr-text.pdf` (Settings → "Read text on scanned pages" → Automatically, the default) and wait until the "Reading" chip goes; drag across a sentence on page 2 → it selects like text, `H` makes a highlight that sits on the words, `N` opens its note, `Ctrl+C` copies readable text; a drag that starts on blank page or a picture still draws an area box. `Ctrl+F` and a word from page 2 → the match is marked on the scanned page; open `mixed-scanned.pdf` and search "page" → matches on pages 3, 4 and 6 too and no note; with OCR Off the note says "3 scanned pages weren't searched because reading text on scanned pages is off. Turn it on in Settings."
- [ ] F-020 right-to-left: switch the reading direction to right-to-left and repeat the highlight and search on `ocr-text.pdf` → same results, spreads mirrored
- [ ] F-020 sideways page: `ocr-text.pdf` page 4 (shown turned 90°) → dragging across S4 follows the turned text, the highlight lies on the words, and search for a word of S4 marks it in the right place
- [ ] v0.5 gate, packaged (visible window: warn the learner first): in `release\win-unpacked\Book Reader.exe`, Restore… → "Restore and restart" → the packaged app closes and comes back on its own with the restored data (F-031 AC-2)
- [ ] Dialog dim (batch-16): open Settings in each theme (Light, Dark, Sepia) → the window behind is dimmed; Settings → "Restore…", pick a backup → Settings is dimmed behind the confirm.

## v0.9 Find my way
- [ ] F-040 Page number offset: open a book without page labels (DeepWork), go to a page with a printed number, Ctrl+G → "Set printed page number…" → type the printed number → Set: the indicator, a highlight's row in the panel and the Markdown export heading use the printed number; front pages read i, ii, …; Ctrl+G and a number from the book's index lands on that printed page; "Use PDF page numbers" puts it back; restart keeps it. In Effective Java (real labels) Ctrl+G shows no such button
- [ ] F-037 Back after a jump: open Effective Java (real labels), go to a page in the front matter, then click a Contents row → a small "Back to page xii" button appears left of the page indicator (its tooltip adds "(Alt+Left)"); click it → you are on the page you left and the button is gone. Do the same from a cross-reference link in the text, a search hit (Ctrl+F, Enter), Ctrl+G and a Highlights panel row. Jump three times in a row, then press Alt+Left three times → you walk back the same way. Turn pages with the arrow keys and the wheel → no button appears; turn back onto the page the button names → it hides, turn away → it is back. With Settings open Alt+Left does nothing. Ctrl+L (library) → no button; back to the book → the button is there again. Open another book → no button. Switch to right-to-left → the button sits right of the indicator. Each in Light, Sepia and Dark
- [ ] F-037 judge in use: step through many search hits with F3, then press Alt+Left a few times → Back goes one hit's page at a time (one entry per change of spread). Is that what you want, or should a run of search steps be one Back? (proposal in po-decisions-v0.9.md)
- [ ] F-038 Page scrubber, the indicator: open a book with a table of contents (Effective Java) → the page indicator starts with the chapter and what is left of it ("<chapter> · 9 pages left · …"); turn pages to the chapter's last spread → "ends here"; the next spread names the next chapter. Pages before the first chapter, and a book without contents (DeepWork), read as before. Make the window narrow → only the chapter title is cut with "…", the page numbers never; resting on the indicator shows the whole title. A click on it still opens go-to-page
- [ ] F-038 Page scrubber, the bar: move the pointer to the bottom of the reading area → a thin bar appears with a filled part up to your place, a short line per chapter and a dot per page with highlights; move along it → a small label names the chapter and page under the pointer. Press and drag across the whole book → the page does not move until you let go, then it jumps once and "Back to page …" returns in one step. Drag and press Escape → nothing moves. Click a place → one jump. Move the pointer away → the bar fades after a moment. Tab from the indicator → the bar has a focus ring; `→` / `←` step chapter by chapter in the label, Home / End, Enter jumps, Escape drops the preview. Add and delete a highlight → its dot comes and goes. Right-to-left → the bar runs from the right. A one-page book and the Library show no bar. Each in Light, Sepia and Dark, Classic and Japanese
- [ ] F-038 judge in use: after a few days: do you find the bar when you want it (it shows only when the pointer is at the bottom or with Tab; Decision 1), and is the chapter part in the indicator calm or too much text? (a setting to hide either is in the backlog)

## v0.10 Reading comfort
- [ ] F-043 Evening theme: Settings → "Evening theme" → Dark; set "From" to a minute or two from now and wait → within a minute the app fades to Dark with no toast and the page stays where it is; Settings now says "Theme (daytime)" and "Dark is shown until <To>."; click Sepia in the toolbar → Sepia shows, its tooltip adds "(until <To>)", and the Settings line says Sepia; choosing a daytime theme in Settings changes nothing on screen; set "To" to a minute from now → the daytime theme comes back; From equal to To → "Pick two different times."; with the evening on, restart → the window opens Dark at once (no light flash); Off → the two time fields go away. Each in Classic and Japanese look.
- [ ] F-045 Link peek: open a book with cross-references (Effective Java: a cross-reference link in the text) and rest the pointer on the link for half a second → a small picture of the target page appears beside the link with "Page <label>" and a "Go to page <label>" button; the page you are reading has not moved and no Back button appeared. Move the pointer onto the preview → it stays; move away → it goes after a moment. Alt + click a link → the preview is there at once, no jump. Each of these closes it: Escape (a text selection stays; the second Escape clears it), a page key, the wheel, Ctrl+=, Ctrl+G, a click on the page. Click the link, or "Go to page" → you jump once and "Back to page <label>" brings you back. A web link shows no preview and still asks the question. A link near the window's bottom or right edge → the preview goes above or beside it, never over the link or off the window. In Dark and Sepia the picture has the page's colours. At 200% zoom the preview is the same small size. Each in Classic and Japanese
- [ ] F-045 judge in use: after a few days with a book full of cross-references: does the peek save you jumps, or is Back (F-037) enough? Is half a second right, or does the preview appear when you only moved across a link? (Gate 1 Decision 1: "whether it earned its place is judged at Gate 2 and in use"; a setting to turn it off is in the backlog)

## v0.11 Study
- [ ] F-050 Notebook: with highlights and notes in two or three books, open the Library (Ctrl+L) → the heading is two tabs, `Books | Notebook`; click `Notebook` → every book that has highlights is a group (the book you highlighted in last comes first) with its count, and under it its highlights in page order: colour dot, page, the text (or "Area highlight") and the note on its own line with a note icon; the line under the tabs reads "<n> highlights in <m> books"; `Rescan` is hidden. Scroll a long list → the tabs stay in view. Arrow keys move between the two tabs. `Books` → folders, Recent and the grid as before. Add a highlight, Ctrl+L, Notebook → it is there; delete it → it is gone. Rename or move a highlighted book's file → its group shows "Missing" and still lists its highlights. A book with a printed-page offset (F-040) shows "1 · page 3". Each in Light, Sepia and Dark, and in the Japanese look; narrow the window → title, count and badge stay on one line
- [ ] F-050 judge in use: rows are plain text until F-051 (no click, no filter). Is page order inside a book and "newest book first" the order you want when reading back your notes?
