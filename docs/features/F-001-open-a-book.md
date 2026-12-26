---
id: F-001
title: Open a book
release: v0.1a
status: done
depends_on: [F-000, F-002]
---

## User story
As a reader, I want to open a PDF from my PC quickly, with a button, a shortcut or drag-and-drop,
so that I can start reading without hunting through dialogs, and get a clear explanation when a
file can't be opened.

## Scope
In:
- Empty state when no book is open; the toolbar's Open button while a book is open (D18)
- Open with the button, `Ctrl+O`, and drag-and-drop of one PDF onto the window
- Opening a path handed over by a second app launch (F-000 AC-7)
- Error messages for files that aren't PDFs, damaged or password-protected PDFs, and unreadable
  files
- Replacing the open book with a new one (one book at a time, D11)
- The window title
- Showing storage notices from F-000
Out (goes to docs/backlog.md):
- Entering a password to open a protected PDF
- Recent books and the library (F-011, F-012)
- Reopening the last book on startup: a normal start opens the Library, the last book is first in Recent (F-026, F-012) (changed 2026-11-22, learner; built in batch-5)

## Input map
`Ctrl+O` opens the file dialog at any time, with or without a book open. The row is in F-004's
input map. Because F-001 is built before F-004, F-001 adds a minimal global key listener for
`Ctrl+O`; F-004 later moves it into `keyToAction` (action `'open'`), and F-001's AC-1 test must
still pass.

## Acceptance criteria
- AC-1: Given no book is open, when the app starts, then the window title is "Book Reader", the
  window shows an "Open a book" button and the text "or drop a PDF here"; when I click the button
  or press `Ctrl+O`, then `showOpenDialog` is called with the single filter
  `{ name: 'PDF', extensions: ['pdf'] }`.
  (Changed by F-067, 2026-12-26: the big button reads `Open a file` and stands on the empty
  Library (`Your shelf is empty.`); there is no toolbar and no button named `Open`.)
- AC-2: Given the file dialog, when I choose `Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf`, then
  the window title is "Dr Walpola Rahula What the Buddha Taught — Book Reader" (changed by F-027,
  2026-11-27: the title rule, not the raw file name; the PDF's own title when it has a sensible
  one), the open-book
  state reports 65 pages and current page 1, and the toolbar shows the Open button. While reading
  the file takes longer than 300 ms, a loading indicator with the file name is shown.
  (Changed by F-067, 2026-12-26: with a book open there is no Open button on screen: `Ctrl+O`
  opens the file dialog, and the Library (`Ctrl+L`) has `Open a file` (F-061).)
- AC-3: Given the app is open, when I drop one PDF onto the window, then it opens exactly as in
  AC-2, and the window still shows the app (it doesn't navigate to the file).
- AC-4: Given the app is open, when I drop a file whose name doesn't end in `.pdf` (any case), a
  `.lnk` shortcut, a folder, or several files at once, then nothing opens and the message "Drop one
  PDF file to open it." appears.
- AC-5: Given a book is open at page 40, when I try to open a file that can't be used, then the
  message in the table below appears with the file's name, and the open book stays at page 40.
  `owner-password.pdf` (restrictions only) opens normally.
- AC-6: Given a book is open, when I open another book by any route (button, `Ctrl+O`, drop,
  second launch), then the title shows the new book's name, the new book is on page 1 (for a book never read; F-012 opens it at the saved page), and the
  previous document is destroyed. Choosing the book that is already open changes nothing (it
  stays on its current page). (changed by F-037, 2026-12-21: its jump history
  is kept too; the history is cleared only when the open document changes.) If a second open starts while one is still loading, the latest one
  wins and the earlier one is cancelled. (`destroy` is called once on the previous document,
  observed with a spy.)
  (Changed by F-067, 2026-12-26: the "button" route is the Library's `Open a file`.)
- AC-7: Given the window is open, when the main process sends a storage notice, then a message
  with the notice's text appears and stays until I dismiss it; several notices stack, newest on
  top.

### Messages (AC-5)
| Situation | Detected by | Message |
|---|---|---|
| First bytes aren't `%PDF-` (`not-a-pdf.pdf`) | main (`readBook`) | `"<file name>" isn't a PDF file.` |
| PDF.js says damaged (`corrupt.pdf`) | renderer (`loadDocument`) | `"<file name>" is damaged and can't be opened.` |
| Password required (`password.pdf`) | renderer (`loadDocument`) | `"<file name>" is password-protected. Password-protected PDFs aren't supported yet.` |
| File missing, locked, or unreadable | main (`readBook`) | `"<file name>" couldn't be read. It may have been moved, deleted or opened by another program.` |

`<file name>` includes the extension. The technical reason is kept for the log (F-023), never
shown.

## Data and interfaces
- Preload API (the renderer has no Node or file system access):
  - `openBookDialog() → Promise<string | null>` (the chosen path, or `null` when cancelled)
  - `readBook(path) → Promise<{ ok: true, path, fileName, bytes } | { ok: false, path, fileName,
    reason: 'not-pdf' | 'unreadable' }>`
  - `getDroppedFilePath(file: File) → string` (wraps Electron's `webUtils.getPathForFile`)
  - `onOpenPath(callback)` (paths from F-000's second launch), `onStorageNotice(callback)`
- Main reads only paths that came from the dialog, a drop reported by the preload, or a second
  launch, and only if they end in `.pdf` (any case), so a compromised renderer can't read other
  files
- Open flow (renderer): `readBook` → `pdf.loadDocument` (F-002) → open-book store
  `{ path, fileName, pageCount, currentPage: 1 }` → destroy the previous document
- **The open-book store** (Zustand) is created here and is the only place `currentPage` lives;
  F-003 and F-004 read and change it there. Opening a book resets `currentPage` to 1 for a book never read (F-012 sets the saved page).
- **Same book:** two paths are the same book when they are equal case-insensitively after
  `path.resolve`. The full identity rules (D4) come with F-007.
- **Test hook** (defined here once; F-002, F-003 and F-004 reuse it): in test builds only (env
  `BOOK_READER_E2E=1`), the renderer exposes
  `window.__bookReaderTest = { getOpenBook(), setCurrentPage(n), openPath(path) }`. It is never
  present in a normal build.
  (changed by F-037, 2026-12-21: later features added their own entries to the hook; F-037 adds
  `getJumpHistory()`, the stack of origin pages, test mode only.)
  (changed by F-050, 2026-12-21: `notebookState()`, `notebookRows()`, `setNotebookDelay(ms)` and
  `failNextNotebookLoad(reason?)`, test mode only, renderer only.)
- Window title: the book's title (F-027's `displayTitle`: the PDF's title when sensible, else the
  file name without `.pdf`, `_` and `+` as spaces) + " — Book Reader"; "Book Reader" when no book
  is open (changed by F-027, 2026-11-27)
- Nothing is saved by this feature

## UI
(Changed by F-061, 2026-12-25: in the Margin look there is no toolbar and so no Open button in it: a file is opened with `Open a file` in the Library header, `Ctrl+O` or a drop. Classic and Japanese: as below.)

- Empty state: friendly open-book illustration, the "Open a book" button, the drop hint
- Toolbar (D18): the Open button is always there; in the empty state the big button is the main
  action
- While dragging a file over the window: a highlighted drop zone
- Loading: if opening takes longer than 300 ms, a loading indicator with the file name
- Errors and storage notices: toasts (bottom-right) that stay until dismissed
- Once a book is open, the reading area shows its page 1 on its own, fitted to the area, with
  F-002's `PageCanvas` (a temporary view; F-003 replaces it with spreads). Learner decision
  2026-11-21 (plan P1)
- A file over 512 MiB gets the "couldn't be read" message (plan P4)
- A PDF on a network share (`\\server\share\...`) that the user picks or drops opens like any
  other file: the user chose it (plan R6, learner decision 2026-11-21)
- Follows the `ui-design` skill

## Edge cases
- File names with spaces and punctuation: `Effective Java (2017, Addison-Wesley).pdf`
- Large files: the 61 MB alla-prima PDF opens (329 pages, no error); the loading indicator shows
  if opening takes longer than 300 ms (learner decision 2026-11-21, code review F-001 finding 1)
- `.PDF` in capitals is accepted
- Cancelling the dialog: nothing changes, no message
- A drop or second launch while a book is loading: the latest request wins (AC-6)

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (dialog stubbed to record its options; title; text) | none |
| AC-2 | e2e (dialog stubbed to return the path; state read with `getOpenBook()`; loading indicator with a slow read stubbed, test `F001_AC2_loadingIndicator`) | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf |
| AC-3 | e2e (synthetic drop) | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf |
| AC-4 | e2e: `FIXTURES.md`, a `.lnk`, a folder, two PDFs at once | created by the test |
| AC-5 | unit (`%PDF-` check, message table) + e2e, one case per row (page 40 set with `setCurrentPage`) | not-a-pdf.pdf, corrupt.pdf, password.pdf, a deleted path; owner-password.pdf |
| AC-6 | e2e, one case per route (button, `Ctrl+O`, drop, second launch); same book again, also with a different letter case; second open while loading (slow read stubbed); `destroy` spy | java precisely.pdf, Build+Your+API+with+Spring.pdf |
| AC-7 | e2e (main sends two notices) | none |

## Open questions
(none)
