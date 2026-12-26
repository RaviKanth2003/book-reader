---
id: F-012
title: Reading progress
release: v0.3
status: done (gate v0.4 passed 2026-11-28; Fable for the learner)
depends_on: [F-011, F-007, F-023, F-026]
---

## User story
As a reader who moves between several long books, I want each book to open at the page where I
stopped, whichever way I open it, and the books I read most recently to be first in my library, so
that I can carry on with any of them at once (product spec §5 v0.3 F-012; D16, D20).

## Scope
In:
- The per-book state file `books\<key>.json` with `book` and `page` (release doc "Saved-data
  contract"), its main-side module, notice wrapper and `book-state:load`
- Restoring the page on every open route except F-026's reopen (which keeps its own rule)
- Saving the page by copying F-026's `lastBook` patches into the book's file
- `session.json` → `recentBooks` (main only), `recent:remove`, and the Recent section of F-011's
  library with "Page n of N" and a progress bar
- The "changed file" case on any route (F-007's identity rule and `keepAside`)
- Wording updates at Gate 2: F-001 AC-6 and F-004 ("opening resets `currentPage` to 1" holds only
  for a book never read)
Out (goes to docs/backlog.md):
- Per-book zoom (release doc open question 5); bookmarks; a reading-time or "last read" display
- Progress on "All books" cards (only Recent cards show it)
- "Relocate book…" for moved files (their state stays orphaned, never deleted, D4)
- The direction field (F-021)

## Acceptance criteria
- AC-1: Given `DeepWork.pdf` open at page 120 and then `java precisely.pdf` opened (any route)
  and moved to page 50, when I open `DeepWork.pdf` again with the file dialog, then page 120 is
  shown and `books\<key>.json` still says 120 after the open patch (the open patch is sent only
  after `currentPage` is set from `book-state:load`); a page turned and another book opened
  within 100 ms, then the first book reopened: the turned page is shown; the same through a library card, a drop and a second launch; when the app is killed 1 s
  after a page turn and restarted, then F-026 reopens the last book at its page, and opening the
  other book shows its page; `books\<key>.json` (F-007's key) holds the book's identity and
  `page`. Given `session.json` with a `lastBook` from v0.2 and no `books\` folder, when the app
  starts, then the book reopens at `lastBook`'s page and its `books\` file is written with it.
- AC-2: Given books opened in the order A, B, C (`two-pages.pdf`, `DeepWork.pdf` at page 120,
  `one-page.pdf` from outside every library folder), when the library is shown, then "Recent"
  lists C, B, A with "Page 1 of 1", "Page 120 of 190" and "Page 1 of 2" and progress bars of
  100%, 63% and 50%; opening A moves it to the front; after 13 different books, 12 are listed and
  the oldest is gone, and opening that oldest book again still shows its saved page; clicking a
  Recent card opens the book at its page.
  (Changed by F-067, 2026-12-26: in Margin the Recent shelf shows progress as a line on the spine
  and as `Page n of m` in the record (F-069 AC-3, F-062); there are no cards and no progress bar
  role.)
- AC-3: Given a Recent book whose file was deleted, then its card shows a "Missing" badge and
  clicking it shows F-001's message `"<file name>" couldn't be read. It may have been moved,
  deleted or opened by another program.`; its "Remove from recent" button removes the card and
  leaves `books\<key>.json` untouched. Given `java precisely.pdf` saved at page 50 and its copy
  replaced by `one-page.pdf` under the same name, when it is opened with the file dialog, then
  page 1 is shown and the toast says `"java precisely.pdf" has changed since you last read it, so
  it opened at the first page.`; after the first page save the old file is kept as
  `<key>.changed-<YYYYMMDD-HHmmss>.json` with its content unchanged and `<key>.json` holds the new
  identity; on F-026's reopen of such a file only F-026's toast appears.
  (Changed by F-067, 2026-12-26: the book is a spine on the Recent shelf; "can't be found" and
  `Remove from recent` are in its record (F-062, F-069 AC-5). A cached cover that cannot be drawn
  is made again once by the record.)
- AC-4: Given a damaged `books\<key>.json` (`{broken`), when its book opens, then it opens at
  page 1, the file is kept as `<key>.corrupt-<YYYYMMDD-HHmmss>.json`, the toast says `Couldn't
  read the reading position and bookmarks for "<file name>". They were kept aside and the book opens at the first
  page.`, and other books' positions are unaffected; given `schemaVersion` 999, then the saved page
  is used, page changes aren't written, and the file is unchanged; given saves fail (the test
  makes `books\<key>.json.tmp` a folder), then one toast says `Couldn't save the reading position
  and bookmarks for "<file name>". Book Reader will keep trying.` (once per book per session, however many
  pages are turned); when `book-state:load` receives a path the reader didn't choose or a
  non-object, or `recent:remove` a non-string, then it rejects, nothing changes, and one log line
  names the channel and reason without the path.

## Data and interfaces
- **File, fields, identity, IPC:** exactly as in `docs/releases/v0.3.md`. Types in
  `src/shared/ipc.ts`: `BookState`, `BookStateLoadResult`, `RecentBook = { path, fileName, page,
  pageCount, exists }`
- **Main module** (`src/main/book-state/`, names may change in the plan), mirroring F-007's
  highlights module:
  - storage instance on `<storage dir>\books`; F-007's `bookKey`, `normalizeBookPath` and
    `compareIdentity` imported, not copied
  - one `createSavedFile<BookStateFile>` per loaded key (fields `book`, `page`, later `direction`, and
    `pageOffset` (changed by F-040, 2026-12-20: default 0, so a newly written file holds
    `pageOffset: 0`; `load` returns it, `0` for a `changed` book);
    `rendererFields: []`); a cross-field check on load: a `page` above `book.pageCount` counts as
    invalid (default 1)
  - `load(identity)`: checks the path against F-001's book-access list, loads, compares
    identity; `changed` → returns page 1; then moves the path to the front of `recentBooks`
    (de-duplicated by key, at most 12) with `patch` on `session` (main-side, F-023)
  - `setPage(identity, page)`: called by main's `saved:patch` and `saved:patch-sync` handlers after
    a `lastBook` patch is accepted, for the book loaded with that identity (otherwise one log line,
    nothing saved). On a `changed` book the first write runs F-007 AC-4's steps (`keepAside(key,
    'changed')`, fresh file) and saves the new identity. Uses F-023's default `patch` (memory
    keeps the change and the next patch retries); per-book queue
  - `recent()`: the `recentBooks` entries with `page`/`pageCount` read from each book's file (at
    most 12 small reads) and `exists` from `fs.stat`; added to `library:scan`'s result as `recent`
  - `remove(path)`: drops the entry from `recentBooks`; files untouched
  - `flushAll()` spread into F-026's `quitAfterFlush`
  - Startup: after `session.json` loads, each `recentBooks` path joins F-011's library allow-list
    (so `library:open` accepts a Recent card) and nothing else
- **Notice wrapper** (book-state files only):

  | F-000 kind | Toast |
  |---|---|
  | `recovered` | `Couldn't read the reading position and bookmarks for "<file name>". They were kept aside and the book opens at the first page.` |
  | `unreadable`, `migration-failed` | `Couldn't read the reading position and bookmarks for "<file name>". They were left unchanged; changes won't be saved.` |
  | `read-only` | `The reading position and bookmarks for "<file name>" were saved by a newer version of Book Reader. Changes won't be saved.` |
  | `save-failed` | `Couldn't save the reading position and bookmarks for "<file name>". Book Reader will keep trying.` (once per book per session) |

  (Changed by F-039, 2026-12-25: the file now also holds the bookmarks, so the four texts say
  "reading position and bookmarks", "They were" and "changes"; AC-4 above quotes the new texts. A
  read-only file also disables F-039's bookmark controls.)

- **Renderer:** the open flow (F-001) calls `bookState.load(identity)` after `loadDocument`, next
  to `highlights:load`, and before the first spread is shown sets `currentPage` from its `page`
  (not on F-026's reopen route, release doc "Opening a book"). F-026's patch on open is sent only
  after `currentPage` has been set from `book-state:load`; the first patch carries that page.
  Starting any open first flushes the pending `lastBook` patch of the book being left; `changed` on a non-reopen route →
  the toast. A newer open wins (F-001 AC-6): a stale result is dropped. Pure function
  `pageOnOpen(route, bookState, reopenTarget) → { page, toast: boolean }` (unit-tested)
- **Library:** F-011's view gains the Recent section above "All books" from `scan.recent`
- **Test hooks:** main's test hook gains `booksDir()`; `__bookReaderTest.libraryState()` gains
  `recent: { fileName, page, pageCount, exists }[]`
- **Logging:** `[book-state] <key first 8>: <event> (page <n>)`; never a path (D10)

## UI
(Changed by F-069, 2026-12-25: in the Margin look the recent books that are being read lie in
`Reading now`, the newest open with `Continue reading`; the other recent books, finished and
missing ones too, lie on the `Recent` shelf, newest on top, missing at the bottom. The list and
its limit of 12 are unchanged.)

- **Recent section** in F-011's library, above "All books": heading "Recent" (`--text-lg`, 800),
  one row of cards (wrapping), the same card as F-011 plus under the title "Page 120 of 190"
  (`--text-xs`, `--text-muted`, tabular numbers) and a 4 px progress bar (`--accent` on
  `--accent-soft`, `--radius-pill`, `role="progressbar"` with `aria-valuenow` in percent)
- **Missing:** the card's cover is dimmed (opacity 0.5), a "Missing" badge (`--warning` icon and
  text on `--surface-raised`, `--radius-pill`); still clickable
- **"Remove from recent":** an X icon button on the card's top-right corner, shown on hover and
  focus, always reachable with `Tab`; `aria-label` and tooltip "Remove from recent"
  (changed by F-060, 2026-12-25: in the Margin look it is a small button on every Recent spine, on
  hover and focus, with the same result; a book removed from Recent keeps its width and band in its
  folder row, because the scan now carries page and page count. It moves into the record with F-062)
  (changed by F-062, 2026-12-25: done. In Margin `Remove from recent` is the last, quiet button of
  the book's record and no longer on the spine; same result)
- **Empty:** with no recent books the section isn't shown
- Toasts use F-001's stack
- Follows the `ui-design` skill

## Edge cases
- (changed by F-050, 2026-12-21) `books\<key>.json` has one more reader: the Notebook reads
  `pageOffset` from it with `storage.peek` (read-only; a damaged or missing file means offset 0
  and is not touched). The Notebook's group header reuses this spec's `Missing` badge, and its
  path check is the Recent row's (at most 8 at a time, 1 s each); a share path that is in neither
  the scan nor Recent is never checked there (`Network drive` badge)
- The same book opened by two spellings (`D:\Books\x.pdf`, `d:/books/X.PDF`): one state file, one
  Recent entry (F-007's key)
- A saved page above the new page count (file replaced): `changed` by identity, page 1
- `session.json` read-only: Recent changes apply for this session only (F-023); positions still
  save in `books\`
- `books\` can't be created (permissions): the `save-failed` toast once per book; reading
  continues
- A Recent book on a drive that isn't connected: "Missing" until the drive is back
- A file replaced by another PDF: F-007's highlights toast and this toast both appear (two
  different saved things changed); accepted
- Right-to-left books: the page number is stored (D16), so direction never matters
- Fingerprint `''`: page count and file size decide (F-007's accepted rule)

## Test plan
Books are copied into the test's temp folder first, so tests can delete or replace them (as in
F-026 and F-007). Relaunches reuse the same `--user-data-dir`.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`pageOnOpen` table; open patch sent after `currentPage` is set; flush before a new open; `setPage` only for the loaded identity; cross-field page check) + e2e (each route; kill 1 s after a turn and relaunch; v0.2 `session.json` written by the test) | DeepWork.pdf, java precisely.pdf |
| AC-2 | unit (recent list: front, de-duplicate by key, cap 12) + e2e (order, labels, bars via `libraryState()`; 13 books built from copies of `two-pages.pdf` under different names) | two-pages.pdf, DeepWork.pdf, one-page.pdf |
| AC-3 | e2e (copy deleted before showing the library; remove; replaced copy; files on disk; reopen route shows one toast) | java precisely.pdf copy, one-page.pdf |
| AC-4 | unit (notice wrapper texts; save-failed once per book; IPC checks) + e2e (damaged and `schemaVersion` 999 files written before launch; `.tmp` folder; bad calls through the preload) | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf |

## Open questions
(none; release doc open question 2 decides the Recent count)

## Changed by F-057 (2026-12-26)
A book file has one more field, `shelfIds` (default `[]`, no `schemaVersion` bump). A never-opened book
put on a shelf gets a book file without an identity; opening it adds the identity and the page and keeps
its shelves. The first shelf change of a `changed` book keeps the old book file aside first, as a saved
page does. A damaged, newer or read-only book file is never written by a shelf change.
