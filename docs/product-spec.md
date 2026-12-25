---
title: Book Reader — Product Spec
status: draft
owner: me
last_updated: 2026-11-20
---

# Book Reader — Product Spec

## 1. Problem

I keep my books as PDF files on my PC. Today I read them in a browser or a generic PDF viewer, and
that feels like reading a document, not a book:

- The pages scroll in one long column; I lose the feeling of turning pages and of where I am in
  the book.
- Bright white pages tire my eyes at night, and the viewers' dark modes are missing or ugly.
- I can't highlight passages the way I would in a paper book and find them again later.
- Scanned books (pages that are only images) behave differently from text books, and most
  readers don't help with them at all.

## 2. Vision

A calm, friendly desktop app that opens my PDFs **like an open book**: two pages side by side,
in a reading theme that suits the time of day, with a highlighter that works on every book,
text-based or scanned. Everything stays on my PC.

## 3. User

- One person: me, on my own Windows 11 PC.
- I read long books (100 to 1,300+ pages): technical, non-fiction and illustrated.
- I read for long sessions, often in the evening.
- No accounts, no login, no sync, no other users.

## 4. Principles

These decide trade-offs when a feature could go either way.

1. **Feels like a book.** The two-page spread is the default view, not an option.
2. **Reading comes first.** The interface steps back while I read; controls appear when needed.
3. **My data is safe.** A highlight, once made, is never lost, not even when the app crashes.
4. **Offline and private.** The app never makes a network call. My books and highlights never
   leave my PC. A web link inside a book opens in my normal browser, and only after I confirm.
5. **Calm and friendly.** A book on a desk: quiet ink-on-paper styling around the pages, colour only
   on the book spines and my highlights; the pages themselves stay easy to read. (Learner,
   2026-12-25: "Yes I'm good with the UI design", "one look is fine for me". It describes the Margin
   look: a preview from F-058, the only look from F-067. Was: "Friendly and colorful. Warm, playful
   styling around the pages".)
6. **Every book works.** Text-based, scanned, mixed, portrait, landscape, left-to-right and
   right-to-left books all open, and every page is shown whole: not cropped, stretched or
   rotated the wrong way.

## 5. Features

Feature IDs match `ROADMAP.md`. Each feature gets its own spec in `docs/features/`.

### v0.1a Read: I can open a PDF and read it like a book

- **F-000 Local storage:** one safe way to save and load the app's files (section 8.1). Every
  later feature that saves something uses it. Only one copy of the app runs at a time.
- **F-001 Open a book:** open a PDF with a file dialog or by dropping it onto the window. A broken
  file, a file that isn't a PDF, or a password-protected PDF shows a message naming the file and
  the reason, and the book I was reading stays open.
- **F-002 Render pipeline:** pages render sharply on high-DPI screens, for text and scanned pages,
  with everything PDF.js needs bundled for offline use and PDF scripting switched off.
- **F-003 Book spread:** the cover is shown alone, then pages are shown in pairs (2–3, 4–5, ...).
  A wide (landscape) page is always shown alone, and pairing restarts after it. A narrow window
  switches to single-page view. Works for left-to-right and right-to-left books.
- **F-004 Navigation:** next/previous spread with keys, buttons and the mouse; go to a page by its
  printed label or its number; always show where I am, e.g. "xii (12 of 340)". In a
  right-to-left book, the arrow keys follow the reading direction. When zoomed in, the wheel and
  arrow keys move around the page instead of turning it.

### v0.1b Read comfortably

- **F-024 Render window and page type:** only the visible spread and up to 2 spreads on each side
  are kept rendered, so memory stays bounded in any book. Each page is marked as text or scanned
  for later features.
- **F-023 Window and logs:** the window reopens at its last size and position (moved back
  on-screen if a monitor was removed). The app writes local log files to help diagnose bugs.
- **F-025 Links in books:** clicking a link to another page jumps there. Clicking a web link asks
  "Open in your browser?" and, on yes, opens it in my default browser.
- **F-005 Reading themes:** Light, Sepia and Dark for both the interface and the pages; my choice
  is remembered.
- **F-006 Zoom and fit:** fit the spread to the window, fit to width, zoom in and out between a
  minimum and a maximum, Ctrl + mouse wheel.
- **F-022 Settings screen:** theme, default reading direction and default zoom in one place.

### v0.2 Highlight: I can mark passages and find them again

- **F-007 Highlight data:** highlights are saved per book as soon as I make them, using F-000 and
  the identity rules in section 8.1.
- **F-008 Text highlighter:** select text on a text page and highlight it; highlights stay in the
  right place at any zoom; I can delete a highlight.
- **F-009 Area highlighter:** on a scanned page, drag a rectangle to highlight an area. The app
  picks text or area highlighting automatically for each page.
- **F-010 Highlights panel:** a list of all highlights in the book; clicking one jumps to it.

### v0.3 Library: my books are one click away

- **F-011 Library:** choose folders; see my PDFs as covers.
- **F-012 Reading progress:** each book opens at the page where I stopped, and a normal start shows the Library with the last book first in Recent (D20 (changed 2026-11-22, learner; built in batch-5)); recently read books
  are listed first.
- **F-013 Table of contents:** a sidebar with the book's chapters; click to jump.
- **F-014 Search:** find words in the book (text pages).
- **F-021 Reading direction per book:** mark a book as right-to-left; the setting is remembered
  for that book.

### v0.4 Polish

- **F-016 Highlight colors and notes:** several highlight colors; attach a note to a highlight.
- **F-017 Export highlights:** export a book's highlights and notes to a Markdown file.
- **F-018 Packaging:** a portable `.exe`, an app icon, and "Open with Book Reader" for PDFs.

### v0.5 Improve

- **F-019 OCR for scanned pages:** recognize the text on scanned pages in the background and
  remember the result.
- **F-020 Text features on scanned pages:** text highlighting and search also work on pages
  that have been through OCR.

### Later

- **F-015 Page-flip animation:** pages turn like paper (only during the turn; respects the
  Windows "reduce motion" setting).

## 6. Out of scope

Deliberately not built. Ideas outside this list go to `docs/backlog.md`.

- Formats other than PDF (EPUB, MOBI, CBZ, ...)
- Editing PDFs: changing text, merging, splitting, filling forms, signing
- Writing highlights into the PDF file itself (highlights live in the app's own files). The one
  exception: highlights and notes can be written into an exported **copy** of the book (F-055); the
  book file itself is never written (learner 2026-12-25)
- More than one book open at a time (no tabs, no split view)
- Accounts, cloud sync, sharing, multiple users
- Mobile, macOS and Linux versions
- Auto-update and code signing
- Text-to-speech and translation
- Any network access by the app itself, including telemetry and crash reporting (web links in
  books open in the system browser after confirmation, see F-025)
- Unscheduled ideas: see `docs/backlog.md`

## 7. Success criteria

The product does its job when all of these are true. Each one becomes a test or a manual check.
Book names refer to `test-fixtures/FIXTURES.md`.

**Reading**
1. Given any book in `test-fixtures/books/`, when I choose it in the file dialog, then the cover
   (page 1) is painted, shown alone, within 3 seconds on my PC.
2. Given `javabook.pdf` (1313 pages), when I go to page 1200, then that spread is painted within
   1 second, and the combined memory (working set) of all the app's processes stays below 1 GB.
3. Given a book with an odd page count, when I go to the last spread, then the last page is shown
   correctly with no empty or duplicated page.
4. Given `buffalo-nationalism-1.pdf`, when I reach a landscape page, then it is fully visible and
   not cropped or stretched.
5. Given a right-to-left book, when I press the left arrow key, then I move forward in the book.

**Themes**
6. Given Dark theme, when I read any text-based book for 10 spreads, then the interface and the
   page backgrounds are dark. (How photos and scanned pages look in Dark theme is decided in
   F-005.)
7. Given I choose Sepia and restart the app, when it opens, then Sepia is still selected.

**Highlights** (from v0.2)
8. Given a text page, when I select a sentence and highlight it, then the highlight covers
   exactly that sentence at 50%, 100% and 200% zoom.
9. Given a scanned page, when I open the highlighter, then it offers area highlighting without me
   choosing it.
10. Given I made a highlight, when the app is killed with Task Manager one second later, then the
    highlight is still there when I reopen the book.

**Robustness and privacy**
11. Given a broken file, a non-PDF file renamed `.pdf`, or a password-protected PDF, when I open
    it, then a message names the file and the reason, and the book I had open stays open.
12. Given any use of the app, when network traffic is monitored, then the app makes no network
    requests.
13. Given a book with saved highlights, when a different PDF is put at the same path and I open
    it, then the app warns me and does not draw the old highlights on the new file.
14. Given a damaged `settings.json`, when the app starts, then it starts with default settings,
    keeps the damaged file as `settings.corrupt-<date>.json`, and tells me.
15. Given a book with a web link, when I click it, then I am asked before anything opens, and
    the app itself makes no network request.

## 8. Constraints

Summarized from the decisions in `ROADMAP.md` (D1–D19):

- Windows 11, local only; no GitHub, no cloud services.
- Free and open-source tools and libraries only; exact version pins.
- Electron + electron-vite + React + TypeScript + PDF.js + Tailwind + Zustand.
- Local log files only, rotated, never containing book text or highlight text.
- One book open at a time, in a single app instance.
- About 5 hours a week of my time: features are built by agents and reviewed by me.

### 8.1 Storage and identity rules

These apply to every feature that saves data. F-000 implements them.

- All data lives in JSON files in `%APPDATA%\BookReader\`; each file has a `schemaVersion`.
- **Saving:** write to a temporary file, then rename it over the old one; retry if Windows
  briefly locks the file (antivirus, search indexer).
- **Damaged file:** keep it aside as `<name>.corrupt-<date>.json`, never overwrite it, start from
  defaults and tell me.
- **Older format:** keep a `.bak` copy, then migrate. **Newer format** than this app version
  knows: open read-only and tell me.
- **Book identity:** a book is the file path I selected, normalized (full path, case-folded,
  short names expanded). Its data also stores a fingerprint (PDF.js fingerprint, page count,
  file size). If the fingerprint doesn't match, the app warns and doesn't draw the old data on
  the new file.
- **Orphaned data** (the file was moved, renamed or deleted) is never deleted automatically.
  ("Relocate book…" is in the backlog.)
- **Reading position** is always stored as a PDF page index; printed page labels are only for
  display and input.

## 9. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Highlights drift out of place at other zoom levels | Highlighting feels broken | Store positions in PDF coordinates, not screen pixels; test at several zoom levels (criterion 8) |
| Large books use too much memory | App slows down or crashes | Render only the visible spread ± 2; criterion 2 tests it |
| Dark mode inverts photos and diagrams | Illustrated books look wrong | Try a smarter page treatment in F-005; Sepia stays available |
| Scanned pages have no text | No text highlighting or search on scans until v0.5 | Area highlighter in v0.2; OCR in v0.5 |
| PDFs can contain malicious content | Security issue | PDF scripting off, `isEvalSupported: false`, strict CSP, pinned and updated PDF.js |
| Agents write code I can't fully judge | Hidden bugs | Acceptance criteria → tests with AC ids, the reviewer agent, the Done gate |

## 10. Open questions

- Which highlight colors, and how many? (Decide in F-016.)
- Can Dark theme keep photos looking natural while darkening the page? (Prototype in F-005.)
