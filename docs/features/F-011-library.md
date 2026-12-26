---
id: F-011
title: Library
release: v0.3
status: done
depends_on: [F-001, F-002, F-007, F-023, F-024]
---

(Changed by F-067, 2026-12-26: the Library is Margin's shelves, piles and book record (F-060,
F-062, F-069, F-070); cards, folder pills and the toolbar are gone. Where this spec names a card
or a toolbar button, read the spine, the record and the rail. A cover is made when a book's record
opens. "Every control inside a 640 x 480 window" is F-061 AC-1 and AC-5.)

## User story
As a reader who keeps my books as PDF files in a few folders, I want to choose those folders once
and see every book in them as a cover, so that my books are one click away instead of a file
dialog away (product spec §5 v0.3 F-011, principle 1).

## Scope
In:
- Library folders: added with main's folder dialog, removed from the library, kept in
  `settings.json` → `libraryFolders` (main only; release doc "Saved-data contract")
- The folder scan in main (subfolders and limits: release doc open question 1) and the library
  allow-list for reading those files
- The library view: shown instead of F-001's empty state when no book is open, and over the
  reading area with the toolbar's "Library" button or `Ctrl+L`
- Cover images: page 1 of each book, made one at a time in the renderer, cached in `covers\`
- Error covers for files that can't be opened
Out (goes to docs/backlog.md):
- The Recent section and reading progress on cards (F-012)
- Live folder watching; sorting, filtering or searching the library; PDF metadata titles (done by
  F-027, 2026-11-27: cards show the PDF's title when sensible)
- Progress on "All books" cards; deleting, renaming or moving files from the library
- A page-image cache for reading (F-024 Out stays in the backlog)

## Acceptance criteria
- AC-1: Given no library folders and no book open, when the app starts, then F-001's empty state
  is shown (heading, "Open a book", "or drop a PDF here") with a second button "Add a library
  folder"; when I click it and choose a folder holding `a.pdf`, `B.PDF`, `sub\c.pdf`,
  `notes.txt` and `shortcut.lnk` (main's folder dialog, stubbed), then the library shows the
  folder's path and "All books (3)" with cards titled "a", "B", "c" in that order (file name
  without `.pdf`, case-insensitive, numbers in natural order); `settings.json` holds the folder in
  `libraryFolders`; after a restart with no book to reopen, the same library is shown.
- AC-2: Given a library folder with `DeepWork.pdf`, `java precisely.pdf` and `two-pages.pdf`, when
  the library is shown, then the cards appear within 1 s with shimmer covers, and each card then
  shows its book's page 1 as an image; at no moment is more than one cover document loaded; each
  cover is saved as `covers\<key>.<size>-<mtime>.webp` (F-007's book key); when the library is
  shown again (also after a restart), every cover is shown within 1 s and no book file is read;
  when `two-pages.pdf` is replaced by a copy of `one-page.pdf` under the same name, its cover is
  made again and the old cover file is gone. Given a folder holding every book in
  `test-fixtures/books/` and `javabook.pdf` open behind the library, while all covers are made,
  the combined working set stays below 1 GB at every sample (taken every 2 s).
- AC-3: Given the library shown with no book open, when I click the `DeepWork.pdf` card (or focus
  it and press `Enter`), then it opens through F-001's open flow (title "DeepWork — Book Reader",
  page 1 painted within 3 s); when I press `Ctrl+L` or the toolbar's "Library" button, then the
  library covers the reading area, the toolbar hides Search, Contents, Highlights, zoom, reading direction
  and the book title (the title reads "Book Reader"; Open, Library, the theme buttons and Settings stay) (changed 2026-11-22, learner; built in batch-5),
  `→`, `PageDown` and the wheel don't change the page, `Ctrl+F`
  and `Ctrl+Shift+C` open nothing, and `Escape`, `Ctrl+L` or the button again returns to `DeepWork.pdf` at the same page with the hidden tools and title back; when I click
  the `java precisely.pdf` card there, then that book opens and the library closes. With the
  library shown, in a 640 × 480 window, the toolbar stays on one row with no clipped control.
- AC-4: Given a library folder, when a PDF is added to it and I press "Rescan" (or show the
  library again), then its card appears; when I remove the folder with its "Remove folder" button,
  then its books leave "All books", and `books\`, `highlights\` and the PDFs are untouched; given a
  folder that is missing or on a drive that isn't connected, then it shows "Can't open this
  folder. It may have been moved or be on a drive that isn't connected." and the books of the
  other folders are still listed; given two library folders where one is inside the other, each
  book has one card.
- AC-5: Given a library folder holding `corrupt.pdf`, `password.pdf` and `not-a-pdf.pdf` next to
  `two-pages.pdf`, then their cards show an error cover with "Damaged", "Password-protected" and
  "Not a PDF", `two-pages.pdf` shows its cover, and clicking an error card shows F-001's message
  for that file; when `library:read`, `library:open`, `library:get-cover`, `library:save-cover` or
  `library:remove-folder` receives a path that the latest scan didn't return (for
  `library:remove-folder`: an unlisted folder or a non-string) (including `..` spellings, a file reached
  through a junction inside the folder that points outside it, and a non-string), or
  `library:save-cover` receives bytes that aren't WebP or are larger than 512 KB, or
  `saved:patch` receives `libraryFolders` from the page, then the call rejects, nothing changes in
  memory or on disk, and one log line names the channel and the reason; when `library:read` is
  asked for a file over 128 MiB, it rejects and the card shows the `unreadable` error cover;
  after these steps,
  `main.log` contains no folder path and no full book path.

## Data and interfaces
- (Changed by F-069, 2026-12-25.) In the Margin look the Library's body is F-069's piles: `Reading
  now` with the open book and `Continue reading`, a `Recent` shelf for the recent books not shown
  there, then one shelf a folder, books lying flat in piles of at most 8 in the scan's order. One
  `Tab` stop a shelf, arrow keys inside. Classic and Japanese: unchanged.
- (Changed by F-062, 2026-12-25.) In the Margin look one click or `Enter` on a spine selects the
  book and opens its record at the right (360 px; full width under 900 px); a double-click, or
  `Enter` again, opens it. The record is the only place a cover is drawn in Margin, and a cover is
  made for the selected book only. `library:get-cover` answers the book's saved cover when its
  file is gone (it reads only `covers\`), instead of nothing. A row longer than two lines shows
  `Show all <n>`. The `Books / Notebook` choice lives in `stores/library-store.ts` (`tab`,
  `setTab`, `showNotebook`). Classic and Japanese: unchanged.
- (Changed by F-060, 2026-12-25.) `LibraryBook` has two optional fields, `page` and `pageCount`,
  set for every scanned book with a saved position (read-only in main: the loaded entry, else a
  peek; no `schemaVersion` bump). In the Margin look the Library's body is rows of spines (`Recent`,
  then one row a library folder; no cards, covers or folder pills; `Remove folder` is an icon
  button beside the folder's label, with today's Undo), and no covers are made there. Classic and
  Japanese keep the card grid. In all three looks, opening a book from the Library hides the
  Library once: the opener itself hides it only when that book was already open.
- **`libraryFolders`**, the `library:*` IPC, the allow-list and `covers\`: exactly as in
  `docs/releases/v0.3.md`. Types in `src/shared/ipc.ts`: `LibraryScan`, `LibraryBook`
- **Folder dialog** (main): `dialog.showOpenDialog(win, { properties: ['openDirectory'] })`; the
  chosen folder is added unless its normalized path is already listed; at most 20 folders (a 21st
  shows the toast "Book Reader can show up to 20 library folders.")
- **Scan** (main, `src/main/library/`): async (`fs.promises.opendir`), never blocking the window.
  Rules (open question 1): files ending in `.pdf` (any case) that are regular files; subfolders
  up to 5 levels; entries that are symbolic links or junctions (`lstat`) are skipped, so a link
  can't lead outside the folder or into a loop; hidden and system folders are skipped; at most
  5,000 PDFs per scan (`truncated: true` and the note "Showing the first 5,000 books."). Books are
  de-duplicated by F-007's `bookKey`; a folder that can't be opened is `unreachable`. The result
  replaces the *scan part* of the allow-list; the allow-list is that set plus the `recentBooks`
  paths (F-012). Pure parts (`sortBooks` with
  `Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })`, de-duplication, limits) are
  unit-tested; the walk takes an injected file system
- **When it scans:** when the library is shown, after adding or removing a folder, and on
  "Rescan". The renderer keeps the last result for the session and shows it at once while the
  new scan runs
- **Cover stamp:** main computes `<fileSize>-<floor(mtimeMs)>` with its own `fs.stat`;
  `cover: 'cached'` when `covers\<key>.<stamp>.webp` exists
- **Cover queue** (renderer, `features/library/`): one book at a time, only while the library is
  shown, only for cards with `cover: 'missing'` in or next to the view (IntersectionObserver):
  `library:read(path)` → `pdf.renderCover(bytes)` → `library:save-cover(path, webpBytes)`.
  Hiding the library or opening a book cancels the running item (its document destroyed). A
  failure gives the card an error cover for this session (tried again at the next scan)
- **`pdf/` addition:** `renderCover(bytes, { maxWidth: 320, maxHeight: 480 }) → Promise<Blob>`:
  loads the document with the usual safe options, renders page 1 to fit the box into its own
  canvas, encodes `toBlob('image/webp', 0.8)`, then frees the canvas (0 × 0) and destroys the
  document, also when it fails; rejects with F-002's `PdfLoadError` or `PageRenderError`
- **`library:save-cover`** (main): path in the allow-list; bytes a `Uint8Array` of at most
  512 KB starting with `RIFF....WEBP`; main computes the name from the path's key and a fresh
  stamp, writes `.tmp` then renames, then deletes other `covers\<key>.*.webp` files
- **`library:get-cover`**: the cached image's bytes or `null`; the renderer makes a `blob:` URL
  (allowed by the CSP's `img-src`) and revokes it when the card unmounts
- **`library:read`** (main): path in the allow-list; refuses files over 128 MiB (rejects; the
  card gets the `unreadable` error cover; opening the book by click still works through F-001)
- **`library:remove-folder`** (main): accepts only a path equal (normalized) to an entry of
  `libraryFolders`; anything else rejects, changes nothing, logs one line
- **`library:open(path)`**: path in the allow-list → F-001's `bookAccess.allow(path)` → `true`;
  the renderer then runs F-001's open flow with that path (so highlights, F-026 and every later
  check work unchanged)
- **Library store** (renderer, `stores/library-store.ts`): `{ shown, scan, scanning, covers:
  Record<path, 'loading' | 'shown' | { error: 'damaged' | 'password' | 'not-pdf' | 'unreadable' }> }`.
  `shown` is true whenever no book is open; while it is true over a book, F-006's `modalOpen`
  is set (release doc)
- **Test hooks:** `__bookReaderTest.libraryState() → { shown, folders, books: { fileName, cover
  }[] }` and `coverStats() → { made, maxLoadedAtOnce }`; main's test hook gains `coversDir()`
  and `setFolderDialogResult(path | null)` (stubs main's dialog, like F-001's file dialog)
- **Logging:** `[library] scan: <n> books, <m> folders unreachable (<ms> ms)`, cover failures by
  file name and error name; never a folder path or a full book path (D10)

## UI
(Changed by F-061, 2026-12-25: in the Margin look the Library is reached with the rail's `Library` button or `Ctrl+L`; over an open book the header starts with `Back to <title>`, and the rail shows only `Library`, `Notebook` and `Settings` (AC-3's hidden toolbar controls are the rail's reader buttons there). `Library` on the books returns to the open book. Classic and Japanese: as below.)

```
┌ toolbar: [Open] [Library] Book title …              … [Highlights] [zoom] [theme] [⚙] ┐
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Library                                 [Add folder] [⟳ Rescan] [Open a book]          │
│ (D:\Books  ×)  (E:\Scans  ×)                                                           │
│ Recent ── (F-012)                                                                      │
│ All books (17)                                                                         │
│ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐                                           │
│ │cover │ │cover │ │ ░░░░ │ │  ⚠   │ │cover │      cover 140 × 200, title 2 lines       │
│ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘                                           │
│ DeepWork  java…    Atomic…  corrupt  …                                                 │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
- **Where:** fills the reading area under the toolbar on `--reading-bg`; scrolls by itself (the
  wheel scrolls the grid, never pages a book)
- **Toolbar:** a "Library" icon button (Library icon) right after Open, `aria-label` and tooltip
  "Library (Ctrl+L)", `aria-pressed` while the library is shown; with no book open it shows as
  pressed and a click does nothing (the library is already shown)
- **Header:** heading "Library" (`--text-xl`, 800); "Add folder" (FolderPlus icon), "Rescan"
  (RefreshCw icon, spins only while a scan takes over 300 ms, no spin with reduced motion) and
  "Open a book" as secondary buttons. Folders are pills on `--surface-raised` with the path
  (middle-truncated, full path in the tooltip) and an X button "Remove folder"; an unreachable
  folder's pill has a `--warning` icon and AC-4's message below it
- **Card:** a button (`components/ui/`), the cover box 140 × 200 px on `--surface-raised`,
  `--radius-md`, `--page-shadow`, the image `object-fit: contain`; the title below in `--text-sm`
  600, 2 lines with ellipsis, full file name in the tooltip; hover and focus lift the shadow and
  show `--focus-ring`; the grid is `repeat(auto-fill, minmax(140px, 1fr))`, gap 24 px
- **States:**
  - Loading: shimmer cards (6) before the first scan result; a shimmer cover box per card until its
    cover arrives
  - Empty, no folders: F-001's empty state plus "Add a library folder" (secondary; "Open a file"
    stays the one primary button). With no folders but any recent book (even all Missing), the
    library view with F-012's Recent row shows instead (learner decisions 2026-11-21/22)
  - Empty folder(s): "No PDF files in these folders yet." (`--text-muted`, BookOpen icon) with
    "Rescan"
  - Error cover: the cover box with a FileWarning icon in `--danger` and the reason word; the
    card stays clickable (F-001's message explains)
- Follows the `ui-design` skill (three themes, keyboard: every card and button reachable with
  `Tab`, visible focus, `Escape` closes the library over a book, reduced motion)

## Edge cases
- (changed by F-050, 2026-12-21) The Library's visible heading is now a `Books | Notebook` tab
  list (`role="tablist"`), pinned with the header buttons at the top of the Library's scroll area.
  `Books` shows everything this spec describes (folder chips, Recent, the grid), unchanged, and is
  the tab after every app start. `Notebook` shows F-050's list in their place and hides `Rescan`;
  `Add folder` and `Open a book` stay. The `Library` heading (`h2#library-heading`) is kept,
  visually hidden: it is still the screen-reader heading and the focus target when the Library is
  shown over a book. The UI sketch below shows the Books tab with the old heading text. With no
  folder and no Recent book (F-001's empty state) there is no switch
- (changed by F-037, 2026-12-21) The library shown over an open book: F-037's Back button is hidden
  with the other reading tools and `Alt+Left` does nothing; the jump history is kept, so returning
  to the same book (`Ctrl+L`, `Escape`, the button, or its own card) shows the Back button again.
  Opening another book clears it
- Start with F-026's `lastBook`: the Library opens with that book first in Recent; the book opens from its card (D20 (changed 2026-11-22, learner; built in batch-5))
- A book open from outside every library folder: works as before; it isn't listed in "All books"
- A file that changes between the scan and the click: F-001's open flow reports it (missing,
  damaged)
- A 61 MB book (the alla-prima PDF): its cover is made like any other; reading it whole is within
  `library:read`'s 128 MiB limit; a file over the limit gets the `unreadable` error cover
  (opening the book by click still works through F-001)
- A folder on a network share: scanned like any other; slow shares keep "Rescan" spinning, the
  other folders' books are already shown
- Two spellings of the same folder (`D:\Books`, `d:/books/`): one entry
- `settings.json` read-only (newer version): folders added this session work until the app
  closes; F-023's rule
- Right-to-left books: covers and titles don't depend on reading direction; a title in Hebrew uses
  `dir="auto"`
- `covers\` can't be written (disk full): covers are made again each time; one log line per
  session, no toast (nothing the reader made is lost)

## Test plan
Library folders are built by each test in its temp folder from copies of fixtures; main's folder
dialog is stubbed with `setFolderDialogResult`.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`sortBooks`, scan filter with an injected file system: `.PDF`, `.txt`, `.lnk`, subfolder) + e2e (empty state; add folder; cards; `settings.json`; relaunch) | one-page.pdf, two-pages.pdf, rtl.pdf copies |
| AC-2 | unit (stamp; queue: one at a time, cancel on hide; save-cover deletes old stamps) + e2e (shimmer then covers; `coverStats().maxLoadedAtOnce` is 1; second show: no `library:read` calls; replaced file). Memory part tagged `@slow` (`BOOK_READER_FULL=1`), samples via `app.getAppMetrics()` | DeepWork.pdf, java precisely.pdf, two-pages.pdf, one-page.pdf; all books (slow) |
| AC-3 | e2e (card click and `Enter`; `Ctrl+L`, button, `Escape`; keys and wheel blocked; `Ctrl+F` and `Ctrl+Shift+C` open nothing; 640 × 480 toolbar) | DeepWork.pdf, java precisely.pdf |
| AC-4 | unit (de-duplication of nested folders, unreachable folder) + e2e (add a file, Rescan; remove folder: other files untouched; folder deleted before relaunch) | two-pages.pdf, one-page.pdf copies |
| AC-5 | unit (allow-list checks table incl. `library:remove-folder`; scan part plus `recentBooks` paths; `library:read` over 128 MiB with an injected `stat`, no big fixture; WebP magic and size; junction skipped via an injected `lstat`; `libraryFolders` not renderer-writable) + e2e (error covers, click messages, bad IPC calls through the preload; real junction made with `fs.symlink(…, 'junction')`; search `main.log`) | corrupt.pdf, password.pdf, not-a-pdf.pdf, two-pages.pdf |

## Open questions
(none; release doc open question 1 decides the scan rules)

## Changed by F-057 (2026-12-26)
`saved:patch` from the page refuses `shelves` as it refuses `libraryFolders` (AC-5): only main's
`shelves:*` channels write it. The "Deleted the shelf" message stays as long as "folder removed" does
(one shared time). The scan result also holds my shelves and each book's `shelfIds`. A path may be put
on a shelf only if the latest scan or Recent returned it and its file exists.

## Changed by F-051 (2026-12-26)
`library:open` also accepts the exact `path` strings of the latest `notebook:load` answer (a list of its own in main, empty at start, never a network share path; F-051 "The allow rule"). That list serves opening only: `library:read`, covers, titles and shelves keep the scan and Recent. AC-3's "`Ctrl+F` opens nothing" on the Library holds on the books; on the Margin Notebook `Ctrl+F` puts the focus in the filter box, and `Escape` in that box with text in it clears the box before it returns to the book. The tab is not remembered: `show()` and `hide()` still start on the books.
