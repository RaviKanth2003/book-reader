# Book Reader

A free, local desktop PDF reader for Windows that shows books as **two-page spreads**, the way a
printed book lies open on a desk. It has reading themes, highlights with notes, a library, OCR for
scanned pages and an offline dictionary.

**Everything stays on your computer.** No account, no cloud, no tracking, and the app makes no
network requests. The one exception is a web search you start yourself; it opens in your own
browser.

> It is also a learning project: the app is built by a team of Claude Code agents (planner, tester,
> builder, code reviewer and others) working from written specs through a test-first pipeline.
> See [How it's built](#how-its-built).

---

## Contents

- [Features](#features)
- [Quick start](#quick-start)
- [Using the app](#using-the-app)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Your data and privacy](#your-data-and-privacy)
- [Build a portable app](#build-a-portable-app)
- [For developers](#for-developers)
- [Troubleshooting](#troubleshooting)
- [How it's built](#how-its-built)
- [License](#license)

---

## Features

### Reading
- **Two-page spreads** with the cover on its own, smooth paging, and the next spread prepared
  ahead of time.
- **Fit spread, fit width and zoom up to 400%.** High zoom uses tiled rendering to keep memory low.
- **Left-to-right or right-to-left** reading direction for each book (for manga and Hebrew or
  Arabic books).
- **Go to page** by number or by the book's own page label (`iv`, `12`, ...). If the printed numbers
  don't match, tell the app what is printed on the page and it counts from there.
- **Page track** along the bottom with your chapters, highlights and bookmarks on it: drag to move
  through the book. It also shows your chapter and how many pages are left in it.
- **Bookmarks** for pages you want to find again.
- **Back after a jump:** one key returns you to the page you came from.
- **Table of contents**, and **search inside the book** with every match in a list, shown with the
  words around it.
- **Fullscreen reading** with `F11`: the controls step aside until you need them.
- **Reopens your last book** at the page where you stopped.
- **Links inside PDFs** work: links within the book jump to their page, and web links ask before
  they open in your browser. Rest the pointer on a link inside the book to **peek** at its page.

### Highlights and notes
- **Text highlights** on normal pages and **area highlights** on scanned pages.
- Highlights can **cross from one page to the next**.
- **Five colours** and a **note** on any highlight.
- A **highlights panel**, grouped by chapter and filtered by colour, to jump to a highlight or
  delete it (with Undo). `J` and `K` walk through them one by one.
- A **Notebook** with the highlights and notes of all your books in one place. Type a few words to
  filter it, and click a highlight to open its book there.
- **Margin notes:** your highlights and notes stand in the margin beside the lines they belong to. Click
  one and write right there.
- **Export highlights to Markdown**, ready for Obsidian, Notion or any notes app.

### Look up
- **Search the web** for selected text: press **Search** in the pop-up bar or the `S` key, and your
  browser opens a search on Google, DuckDuckGo, Bing or Wikipedia (you choose which in Settings).
- **Meaning:** press **Meaning** or the `D` key for an offline dictionary entry for up to four
  selected words (English, from WordNet 3.1).

### Library and your data
- A **Library** where your books lie in piles on shelves. The book you are reading lies open on top
  at its two real pages, with **Continue reading**. One click on a book opens its record: cover,
  page and latest highlights.
- **Your own shelves:** make a shelf, name it and drag books onto it.
- **Readable book titles**, taken from the PDF's title or a tidied file name.
- **Relocate a book** you moved or renamed without losing its highlights and progress.
- **Backup and restore** of all your app data in one file.

### Scanned books (OCR)
- OCR runs **offline in the background**. Scanned pages become searchable, and you can select and
  highlight their text. Results are cached, so a page is only read once.

### Looks
- **Light, Sepia and Dark** reading themes. Dark is completely black, scanned pages included.
- An **evening theme** that switches to Sepia or Dark between two times you choose.
- One look, **Margin**: ink on paper, like a book on a desk. A narrow rail on the left holds every
  tool, and its panels open beside it. One **View** menu holds zoom, fit, theme, reading direction and
  fullscreen, and one bar under the pages has the arrows, title, chapter, marks and page number.
- The **Notebook** and **Settings** are calm screens of their own, so nothing pops up over your book.

[`ROADMAP.md`](ROADMAP.md) has every decision and what is still planned.

---

## Quick start

### What you need
- **Windows 10 or 11** (64-bit). The app is built and tested on Windows only.
- **[Node.js](https://nodejs.org/) 24 LTS** (the version it is built with), which includes `npm`.
- **[Git](https://git-scm.com/)** to clone the repository (or use GitHub's *Code → Download ZIP*).

### Install and run

```bash
git clone https://github.com/RaviKanth2003/book-reader.git
cd book-reader
npm install
npm start
```

`npm install` downloads the dependencies once, including Electron (a few hundred MB). The
app itself never goes online after that. `npm start` builds the app and opens it.

### Add a desktop shortcut (optional)

```bash
npm run build
npm run shortcut
```

This puts a **Book Reader** shortcut on your desktop. After you pull new changes, run
`npm run build` again so the shortcut opens the newest version.

---

## Using the app

1. **Open a book:** press `Ctrl+O` (or **Open a file** in the Library) and choose a PDF. It is added to your
   Library.
2. **Turn pages** with the arrow keys, `Space`/`PageDown`, the mouse wheel or the arrow buttons.
3. **Zoom** with `Ctrl` + mouse wheel, `Ctrl+=` and `Ctrl+-`. `Ctrl+0` goes back to fit spread.
4. **Highlight:** drag over text to select it. A small bar pops up above the selection:
   - **Highlight** (or `H`) saves it. Press `1`-`5` to change its colour and `N` to add a note.
   - **Search** (or `S`) looks the text up on the web, and **Meaning** (or `D`) in the offline
     dictionary.
   - On a scanned page, drag a box to make an area highlight.
5. **See all highlights:** `Ctrl+Shift+H` opens the highlights panel. Click a row to jump to it.
   The **Export** button saves them as a Markdown file.
6. **Bookmark a page:** `B` adds or removes a bookmark. `Ctrl+Shift+B` lists them.
7. **Find text:** `Ctrl+F` searches the whole book. `Ctrl+Shift+C` opens the table of contents. After
   a jump, `Alt+Left` takes you back.
8. **Library:** `Ctrl+L` switches between your book and the Library. Add the folders where you keep
   your PDFs, and see your progress in each book. Click a book once for its
   record and double-click to open it. **New shelf** makes a shelf of your own. **Notebook** shows the highlights of all your books.
9. **Settings:** `Ctrl+,` opens them. You can change the theme and the evening theme, the
   default zoom and reading direction, OCR for scanned pages, the web search site, and backup or
   restore.

---

## Keyboard shortcuts

| Keys | What it does |
|---|---|
| `→` / `←` | Next / previous spread (in reading direction); scrolls when zoomed in |
| `Space`, `PageDown` / `Shift+Space`, `PageUp` | Next / previous spread |
| `Home` / `End` | First / last spread |
| Mouse wheel | Turn spreads; scrolls when zoomed in |
| `Ctrl` + wheel, `Ctrl+=`, `Ctrl+-` | Zoom in / out |
| `Ctrl+0` | Fit spread |
| `Ctrl+O` | Open a book |
| `Ctrl+G` | Go to page |
| `Alt+Left` | Back to the page you came from |
| `F11` | Fullscreen on / off |
| `Ctrl+F` | Search in the book |
| `Ctrl+Shift+C` | Table of contents |
| `Ctrl+Shift+H` | Highlights panel |
| `B` | Bookmark this page, or remove the bookmark |
| `Ctrl+Shift+B` | Bookmarks panel |
| `M` | Margin notes on / off |
| `J` / `K` | Next / previous highlight |
| `Ctrl+L` | Library |
| `Ctrl+,` | Settings |
| `H` | Highlight the selected text or area |
| `1`-`5` | Colour of the selected highlight |
| `N` | Note on the selected highlight |
| `S` | Search the web for the selected text |
| `D` | Meaning of the selected words (offline) |
| `Alt` + click on a link | Peek at the linked page without going there |
| `Delete`, `Backspace` | Delete the selected highlight (Undo for 10 s) |
| `Escape` | Close / clear, one step at a time |

---

## Your data and privacy

- All app data lives in **`%APPDATA%\BookReader\`**: settings, library, highlights, reading
  progress, the OCR cache and logs. Your PDFs stay where you keep them; the app only remembers
  their paths.
- Saved files are written safely (to a temporary file first, then swapped in). If a file is
  damaged, the app sets it aside, starts with defaults and tells you.
- **Backup and restore** in Settings saves all of this to one file and brings it back.
- The app makes **no network requests**. Web links in a book and the web search open in your own
  browser, and only when you ask.
- To remove everything, delete the app folder and `%APPDATA%\BookReader\`.

---

## Build a portable app

To get a normal `Book Reader.exe` you can run without Node.js:

```bash
npm run package
```

This builds **`release\win-unpacked\Book Reader.exe`** fully offline (no installer, no code
signing). Copy the whole `win-unpacked` folder anywhere and run the exe. Windows SmartScreen may
warn on first start because the exe is not signed: choose *More info → Run anyway*.

---

## For developers

### Scripts

| Command | What it does |
|---|---|
| `npm start` | Build, then launch the app |
| `npm run dev` | Run with the electron-vite dev server (a code change reloads the page) |
| `npm run build` | Build the app into `out/` |
| `npm run package` | Build the portable Windows exe into `release/` |
| `npm run shortcut` | Create a desktop shortcut |
| `npm test` | Unit tests (Vitest) |
| `npm run test:regression` | The regression suite: the main app checks, in a few minutes |
| `npm run test:e2e` | All end-to-end tests (Playwright); add `-- --workers=1` on a low-memory machine |
| `npm run typecheck` / `npm run lint` | Type check and lint |
| `npm run fixtures` | Regenerate the generated test PDFs |

The end-to-end tests run the real app in quiet windows that don't take focus. A few of them use
real books placed in `test-fixtures/books/`. That folder is not in the repository (copyrighted
books); see [`test-fixtures/FIXTURES.md`](test-fixtures/FIXTURES.md).

### Tech stack

Electron 45, electron-vite, React 19, TypeScript, PDF.js, Tailwind 4, Zustand and tesseract.js
(OCR, with the language data bundled). Tests use Vitest and Playwright. Every package version is
pinned exactly.

### Security model

The window runs with `contextIsolation`, `sandbox` and no Node in the renderer, under a strict
Content Security Policy. The renderer talks to the main process only through a small, typed
preload API. Main checks every argument. It also builds any URL it opens itself, so text from a
page can never become a URL.

### Project layout

| Path | What it holds |
|---|---|
| `src/main` | Electron main process: windows, saved files, IPC, OCR cache |
| `src/preload` | The typed bridge between main and the UI |
| `src/renderer` | React UI: reader, library, settings, highlights |
| `src/shared` | Types and code used by both sides |
| `e2e/`, `test-utils/` | Playwright end-to-end tests and helpers |
| `test-fixtures/generated` | Small generated PDFs used by the tests |
| `docs/features` | One spec per feature (`F-XXX`): the source of truth for behaviour |
| `docs/plans`, `docs/reviews` | Build plans, code reviews and design decisions |
| `ROADMAP.md` | Decisions, releases and progress |
| `CLAUDE.md`, `.claude/` | Instructions, agents, skills and workflows for the Claude Code team |

---

## Troubleshooting

| Problem | Try this |
|---|---|
| `npm install` fails | Check `node -v` is 24 or newer, then delete `node_modules` and run `npm install` again |
| The shortcut opens an old version | Run `npm run build` after pulling changes |
| A book shows a message instead of pages | The file is damaged, password-protected or not a PDF; the app keeps your current book open |
| A moved book is marked **Missing** | Click the book in the Library and choose **Relocate book…** in its record, then pick the file |
| Scanned pages can't be selected | Check that the OCR setting is *Automatically* and give the page a moment |
| Something else went wrong | Logs are in `%APPDATA%\BookReader\logs\` |

---

## How it's built

Every feature goes through the same pipeline, run by Claude Code agents:

1. A **spec** in `docs/features` is written and reviewed until it is ready.
2. The **planner** writes a plan, the **tester** writes failing tests for each acceptance
   criterion, and the **builder** makes them pass.
3. A **code reviewer** checks the change (Opus for anything touching the main process or IPC).
4. The **product owner** checks it from the reader's side, and the feature's own app tests and the
   regression suite must pass before the merge. The full end-to-end suite runs from time to time,
   after several features.

For a new look, a **UI designer** draws options first and nothing is built until one is chosen.

The workflow scripts live in `.claude/workflows`, and `ROADMAP.md` records every decision along
the way.

---

## License

[MIT](LICENSE): free to use, change and share, including in other projects, as long as the
copyright notice stays. No warranty. The libraries it uses keep their own licences (Electron: MIT;
PDF.js and tesseract.js: Apache-2.0; the WordNet dictionary:
[its own licence](resources/dictionary/WORDNET-LICENSE.txt)).
