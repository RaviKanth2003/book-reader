# Book Reader

A local Windows desktop PDF reader that shows books as two-page spreads, the way a printed book
lies open on a desk. It has reading themes, highlights with notes, a library, and OCR for scanned
pages. Everything stays on your computer: no accounts, no cloud, no tracking.

It is also a learning project: the app is built by a team of Claude Code agents (planner, tester,
builder, code reviewer, spec reviewer, advisor and others). They work from written specs through a
test-first pipeline, and the learner approves each step.

## Features

**Reading**
- Two-page spreads with a cover page, smooth paging and prefetching of the next spread
- Fit spread, fit width and zoom up to 400% (Ctrl + wheel), with tiled rendering at high zoom to
  keep memory low
- Left-to-right or right-to-left reading direction for each book
- Go to page by number or page label, table of contents sidebar, search in the book
- Reopens the last book at the last page

**Highlights**
- Text highlights, and area highlights on scanned pages
- Highlights that cross pages, in several colours, with notes
- Highlights panel to list, jump to and delete highlights
- Export highlights to Markdown

**Library and data**
- Library with folders, cover thumbnails, recent books and reading progress
- Readable book titles from the PDF title or a tidied file name
- Relocate a moved or renamed PDF without losing its highlights and progress
- Backup and restore of all app data

**Scanned books**
- OCR runs in the background and is cached, so scanned pages become searchable and highlightable

**Looks**
- Light, Sepia and Dark themes
- A Classic look and a Japanese look (Washi & Sumi, Aizome Night, Sakura Dusk palettes with
  soft Library art). PDF pages themselves are never recoloured except by the reading theme.

Planned next (v0.8 "Look up"): search selected text on the web, and a small dictionary popup
for the meaning of a selected word.

## Tech stack

Electron 45, electron-vite, React 19, TypeScript, PDF.js, Tailwind 4, Zustand. Tests use Vitest (unit) and Playwright
(end-to-end, with quiet test windows that don't take focus). All package versions are pinned.

## Getting started

Requirements: Windows 10 or 11 and Node.js (a current LTS release).

```bash
npm install
npm start          # build, then launch the app
```

Other scripts:

| Command | What it does |
|---|---|
| `npm run dev` | Run with the electron-vite dev server |
| `npm run build` | Build the app |
| `npm run package` | Build a portable Windows exe (electron-builder) |
| `npm run shortcut` | Create a desktop shortcut |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright; add `-- --workers=1` on a low-memory machine) |
| `npm run typecheck` / `npm run lint` | Type check and lint |
| `npm run fixtures` | Regenerate the generated test PDFs |

App data is stored in `%APPDATA%\BookReader\`.

## Project layout

| Path | What it holds |
|---|---|
| `src/main` | Electron main process: windows, saved files, IPC |
| `src/renderer` | React UI: reader, library, settings, highlights |
| `src/shared` | Types and code shared by both sides |
| `e2e/`, `test-utils/` | Playwright end-to-end tests and helpers |
| `test-fixtures/generated` | Small generated PDFs used by the tests |
| `docs/features` | One spec per feature (F-000 to F-036): the source of truth for behaviour |
| `docs/plans`, `docs/reviews` | Build plans, code reviews and design decisions |
| `ROADMAP.md` | Decisions, releases and progress |
| `CLAUDE.md`, `.claude/` | Instructions, agents, skills and workflows for the Claude Code team |

## How it's built

Each feature goes through the same pipeline:

1. A spec in `docs/features` is reviewed until it is ready.
2. The planner writes a plan, the tester writes failing tests, and the builder makes them pass.
3. A code reviewer checks the change, then the full end-to-end suite runs before the merge.

The workflow scripts for this live in `.claude/workflows`, and `ROADMAP.md` records every decision
along the way.
