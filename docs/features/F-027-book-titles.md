---
id: F-027
title: Book titles
release: v0.4
status: done (gate v0.4 passed 2026-11-28; Fable for the learner)
depends_on: [F-011, F-012, F-026, F-023, F-001]
---

(Changed by F-067, 2026-12-26: the book's title stands on the bottom bar (F-061 AC-4) and on
spines and the record in the Library; there are no cards and no toolbar title.)

## User story
As a reader looking for a book on my shelf, I want each card to show the book's real title (or a
cleaned-up file name), so that I can find a book by name instead of reading codes, plus signs and
underscores (advisor ADV-09; product spec §5 v0.4, principle 1).

## Scope
In:
- A display title for every library and Recent card: the PDF's own title when sensible, else the
  file name cleaned up (rule in AC-2)
- Reading the PDF's title in the same pass that makes the cover (F-011's cover queue) and caching
  it in main
- Full file name in the card's tooltip; the title clamped to two lines with "…", broken
  mid-word only when one word is longer than the card
- The same title in the toolbar and the window title while reading (decision under "Data and
  interfaces")
- **Supersedes** F-011's Out line "PDF metadata titles". F-011 AC-1's card names ("a", "B", "c")
  still hold for books without a sensible title
Out (goes to docs/backlog.md):
- Sorting or searching by title (the library still sorts by file name, F-011 AC-1)
- Author, year or any other metadata; editing a title
- Writing anything into the PDF or renaming files

## Acceptance criteria
- AC-1: Given a library folder holding `rtl.pdf` and `cjk.pdf` (the generator gives them the
  titles "ספר בדיקה" and "中文测试书"), `Build+Your+API+with+Spring.pdf` and
  `Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf` (copies of `one-page.pdf`, no title inside), and
  `bad-title.pdf` (title "Microsoft Word - report.docx"), when the covers have been made, then
  the cards read "ספר בדיקה", "中文测试书", "Build Your API with Spring", "Dr Walpola Rahula What
  the Buddha Taught" and "bad-title" (the test checks one table row per card); the Recent card of
  an opened book shows the same title; each card's tooltip is its full file name with `.pdf`.
- AC-2: Given the sensible-title rule (unit table), then a metadata title is used only when,
  after removing control characters and U+FFFD, trimming and collapsing whitespace, it is 1 to
  120 characters, holds at least one letter or digit (any script), is not `untitled`,
  `untitled document`, `document` or `title` (any case), does not start with `Microsoft Word - `,
  `Microsoft PowerPoint - ` or `Microsoft Excel - `, and does not end in `.doc`, `.docx`, `.indd`,
  `.tex`, `.pdf` or `.qxd` (any case); otherwise the file name is used: without `.pdf` (any
  case), each `+` and `_` turned into a space, runs of spaces collapsed, trimmed (a name empty
  after that keeps the original). `1i3kWDCzNEnyAfXUTYnSbp` and `9780140449464` stay as they are
  (no guessing). A 121-character and a 400-character metadata title fall back to the file name.
- AC-3: Given `long-title.pdf` (a 120-character metadata title) and a copy of `one-page.pdf` with
  a 100-character file name and no title, when their cards are shown in a 140 px column, then each
  title takes at most two lines and the clamped one ends with "…", the card keeps its height, no
  card text overflows its box, and the tooltip holds the full file name; given `rtl.pdf`, the
  title has `dir="auto"`.
- AC-4: Given a card whose title is not read yet (state `unread`), then it shows the cleaned file
  name, and when the title arrives the text changes inside the same box (same card height, no
  overflow); a PDF whose title is literally "unread" shows "unread" as its title.
- AC-5: Given `corrupt.pdf` and `password.pdf` in the folder, then their cards show the cleaned
  file name with F-011's error cover, and after all steps `main.log` holds no title and no text
  from any PDF's metadata.
- AC-6: Given `two-pages.pdf` replaced by `bad-title.pdf`'s bytes under the same name, when the
  covers are made again, then its card shows the new result and `titles.json` holds no entry with
  the old stamp.
- AC-7: Given the library shown again after a restart, then every title is shown within 1 s and
  the count of `library:read` calls is 0, the same observable as F-011 AC-2.
- AC-8: Given a book opened from outside every library folder (F-012 AC-2), then its title from
  the open document is saved with `library:save-title` if `titles.json` has no entry for its
  stamp, and its Recent card shows that title; with no entry the card shows the cleaned file name.
- AC-9: Given `bad-title.pdf` and `rtl.pdf` opened, then the window title is "bad-title — Book
  Reader" and "ספר בדיקה — Book Reader", the toolbar shows the same title, and the loading
  indicator and the error for `corrupt.pdf` show the real file name.

## Data and interfaces
- **Reading:** `pdf/` gains `readTitle(doc) → string | null` using PDF.js `getMetadata()`
  (part of pdfjs-dist; no new dependency): XMP `dc:title` first, then Info `Title`. Only `pdf/`
  touches it. `renderCover` returns `{ blob, title }`, so one document load gives both. A book
  whose cover is cached but whose title isn't is queued as a title-only item (same queue, same
  one-at-a-time rule, F-011 AC-2)
  (changed by F-060, 2026-12-25: in the Margin look the queue reads titles only, for spines near
  the view, and makes no cover; a failed title read there sets the book's failure reason, as a
  failed cover does. In Classic and Japanese a title-only failure still changes nothing)
- **Rule** (pure, `lib/book-title.ts`): `displayTitle(metaTitle | null, fileName) → string`
  (AC-2). The renderer applies it, so a change of rule needs no new cache
- **Cache** (main): `titles.json`, a saved file through F-023's `createSavedFile` with
  `schemaVersion: 1`: `{ titles: { [bookKey]: { stamp, title } } }`. `title` is the raw
  metadata string, cut to 400 characters by main, or `null` for "read, none". `stamp` is F-011's cover
  stamp (`<size>-<floor(mtimeMs)>`); a stamp that doesn't match counts as no entry, and writing a
  new entry replaces the old one. Written only with `patch`, never a whole file; a damaged file
  is kept aside and rebuilt, a newer `schemaVersion` is read-only and titles are read again each
  session (F-023; product spec §8.1). Entries for moved or deleted books are kept (§8.1)
- **`library:save-title(path, title)`** (main): path in the allow-list (F-011 AC-5); `title` a
  string of at most 4,000 characters or `null`; main cuts a title to 400 characters (code points)
  before saving, and computes key and stamp itself. Anything else
  rejects, changes nothing, and logs one line naming the channel and reason, not the title.
  `library:scan` returns each book's `title` as `{ state: 'unread' } | { state: 'read', title: string | null }` (so a PDF titled "unread" can't collide with the unread state)
- **Preload:** `saveBookTitle(path, title)`
- **Logging (D10):** the title is never logged, not even on failure. Metadata can hold any text,
  so it is treated as book content. Cover failures keep logging file name and error name
- **Reading title (F-001; decided 2026-11-26, AC-9):** the toolbar title and the window title use
  `displayTitle` too ("<title> — Book Reader"). Interface changed: the open flow calls
  `readTitle(doc)` from `pdf/` on the open document and keeps the result in the open-book state;
  the toolbar and the window title read it from there. When a book is opened, that title is saved
  with `library:save-title` if there is no entry for its stamp; a Recent card outside the library
  uses `titles.json` or the cleaned file name (AC-8). The loading indicator and every error
  message keep the real file name. **Changed at Gate 2:** F-001 AC-2 and its "Window title"
  interface line (for `Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf` the expected title becomes
  "Dr Walpola Rahula What the Buddha Taught — Book Reader" unless the file has a sensible
  metadata title), F-011 AC-3 and F-026 AC-1 ("DeepWork — Book Reader" takes the value from the
  rule). Existing e2e tests locate cards by path or file-name attribute, or are updated at Gate 2
- **Retries:** books whose cover fails (corrupt, password) have no entry and are retried each
  session, like F-011's error covers
- **Decisions (learner, 2026-11-26):** (1) toolbar and window title show the book's title (PDF
  title when sensible, else the cleaned file name). (2) The 1-120 character limit and the short
  producer/generic list stay; anything over the limit falls back to the cleaned file name, and the
  list can grow later

## UI
(Changed by F-069, 2026-12-25: in the Margin look a title lies on one line along its book, in its
own direction; a book's cloth, length and binding follow the shown title, so they may change once
when the PDF's title is first read.)

- Card: title in `--text-sm` 600 as in F-011 with a two-line clamp (`-webkit-line-clamp: 2`),
  `overflow-wrap: break-word` so only an overlong word breaks; the `title` attribute holds the
  file name with extension. F-012's "Page 120 of 190" line is unchanged. Error cards use the same
  title rule. An unread title shows the cleaned file name (AC-4)
- No new controls. Follows the `ui-design` skill

## Edge cases
- (changed by F-050, 2026-12-21) The Notebook's group names use the same title: main reads
  `titles.json` with `storage.peek` (read-only, never written by the Notebook) and applies this
  spec's sensible-title rule. A book with no cached title (the Library never showed it) reads as
  its file name without `.pdf`
- No metadata, an empty or whitespace title, or an unreadable XMP block: file-name fallback
- Garbage title (`Microsoft Word - …`, `untitled`, only punctuation): file-name fallback
- Right-to-left and CJK titles (`rtl.pdf`, `cjk.pdf`): kept as they are, `dir="auto"`; the 120
  limit counts characters (code points), not bytes
- Password-protected book (`password.pdf`): metadata can't be read; file name; nothing cached
- `owner-password.pdf`: opens without a password, so its title is read like any other
- Damaged book (`corrupt.pdf`, `not-a-pdf.pdf`): file name; nothing cached
- A very long title (up to 120 characters): two lines in the card; the toolbar cuts it with "…" by F-001's existing rule
- A file replaced under the same name: new stamp, title read again, old entry replaced
- Two files with the same title: both are shown; the tooltips tell them apart
- `titles.json` can't be written: titles are read again each session; one log line, no toast
- The same book in two library folders: one card (F-011), one title
- A Recent book outside the library folders: title from the open document, `titles.json` or the cleaned file name (AC-8)

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (cards via `libraryState()`, Recent card, tooltips) | rtl.pdf, cjk.pdf, bad-title.pdf (new), one-page.pdf copies |
| AC-2 | unit (`displayTitle` table: empty, spaces, producer strings, `.docx`, control characters, 121 and 400 characters, RTL, CJK, `+`/`_` names, codes) | none |
| AC-3 | e2e (line count, `scrollWidth`, tooltip, `dir`) | long-title.pdf (new), rtl.pdf, one-page.pdf copy (100-character name, made in the test) |
| AC-4 | e2e (card text and box before and after the title arrives; a PDF titled "unread") | one-page.pdf copies, a PDF titled "unread" made in the test |
| AC-5 | e2e (cards, search `main.log`) | corrupt.pdf, password.pdf |
| AC-6 | unit (`library:save-title` checks, 400-character cut, stamp replace) + e2e (replaced copy) | two-pages.pdf, bad-title.pdf |
| AC-7 | e2e (relaunch, count `library:read` calls) | any library |
| AC-8 | e2e (open a book outside the folders; Recent card) | one-page.pdf copy, rtl.pdf |
| AC-9 | e2e (window title, toolbar, loading indicator, error) | bad-title.pdf, rtl.pdf, corrupt.pdf |

`npm run fixtures` adds the titles to `rtl.pdf` and `cjk.pdf` and writes `bad-title.pdf` and
`long-title.pdf` (a 120-character title); `FIXTURES.md` and `verify-fixtures` list them.
At merge, F-011's Out line is edited to "PDF metadata titles (see F-027)".
