---
id: F-017
title: Export highlights
release: v0.4
status: done (gate v0.4 passed 2026-11-28; Fable for the learner)
depends_on: [F-016, F-010, F-004]
---

## User story
As a reader, I want to save a book's highlights and notes as a Markdown file, so that I can keep
them with my other notes, search them with other tools and still have them if I stop using Book
Reader (product spec §5 v0.4 F-017; principle 4: the file goes only where I put it).

## Scope
In:
- An "Export" button in the highlights panel's header (F-010)
- Building the Markdown for the open book in the renderer (pure function) in F-010's order, with
  F-004's page labels, F-016's colors and notes
- `highlights:export`: main shows its save dialog, then writes the file atomically
- Success, cancel, empty, `changed`-book and failure states
Out (goes to docs/backlog.md):
- Exporting all books at once; other formats (HTML, PDF, CSV); importing
- Images of area highlights in the export
- "Show in folder" after saving; remembering the export folder across restarts

## Acceptance criteria
- AC-1: Given `Effective Java (2017, Addison-Wesley).pdf` with, written by the test before launch,
  a Sunny text highlight on page 13 with a two-line note, a Mint area highlight on page 22 and a
  Sky text highlight on page 30, when I open the panel and click "Export", then main's save dialog
  opens with the name `Effective Java (2017, Addison-Wesley) - highlights.md` in my Documents
  folder (the test hook `lastSaveDialog()` reports its `defaultPath`; `setNextSavePath` answers the
  dialog with a path in the test's temp folder); the file then
  equals, byte for byte, the expected text in the test (format below, with the export date from
  the test clock), UTF-8 without BOM, `\n` line ends; the toast says `Saved 3 highlights to
  "Effective Java (2017, Addison-Wesley) - highlights.md".`; a second export in the same session
  opens the dialog in the folder of the first (`lastSaveDialog().defaultPath` is in that folder). Given `DeepWork.pdf` (no labels) the headings read
  `## Page 13`.
- AC-2: Given highlights whose text starts with `# `, `> `, `- `, `1. ` or `|`, contains `*`, `_`,
  `` ` ``, `[x](y)`, `<script>` or `\`, and a note with three lines, one empty, then
  `highlightsToMarkdown` escapes them so each stays plain text in a CommonMark reader (the expected
  strings are in the unit test), every note line stays inside that highlight's note, and a Hebrew
  text from `rtl.pdf` is written unchanged.
- AC-3: Given a book with no highlights, or a `changed` book (F-007 AC-4), then "Export" is
  disabled with the tooltip "No highlights to export"; with no book open the panel can't be opened
  (F-010 AC-4); when I cancel the save dialog, then nothing is written and no toast appears; when
  the write fails (the test answers the dialog with a path inside a folder that doesn't exist), then
  the toast says `Couldn't save "<file name>". The folder couldn't be written to.` and no file or
  `.tmp` file is left behind; an existing file at the chosen path (Windows asked to replace it) is
  replaced only when the new file is complete.
- AC-4: Given a book open, when `highlights:export` receives a non-string or empty file name, a
  file name with a path separator or not ending in `.md`, a Markdown value that isn't a string or
  is longer than 50,000,000 characters, then it rejects without showing a dialog and writes one log
  line (field and reason); after an export of a highlight with the text `zebra-quartz-7` and a note,
  `main.log` holds the count and the file name but neither `zebra-quartz-7`, the note, nor the
  chosen folder path (D10, release E5).

## Data and interfaces
- **Markdown** (pure, `lib/highlights-markdown.ts`, unit-tested):
  `highlightsToMarkdown({ title, highlights, labels, geometries, exportedOn }) → string`
  - order: F-010's `sortHighlights(highlights, geometries)`
  - page headings: F-010's `rowLabel(page, labels)` (`xii · page 13`, or `Page 13`; (changed by F-040, 2026-12-20: with a
    saved page offset the heading uses the offset label, e.g. `## 1 · page 3`), one `##`
    heading per page that has highlights
  - colors and notes through F-016's `displayColor` / `displayNote`
  - text: escaped by one function, `escapeMarkdown`, so nothing becomes markup while the raw file
    stays readable: a backslash before every `\`, `` ` ``, `*`, `_`, `[`, `]`, `<`, `>`, `&`, `|`
    and `~` anywhere, before a line-start `#`, `+`, `-` or `=`, and before the `.` or `)` that
    follows a line-start number (`1\.`, not `\1.`, which CommonMark reads as a literal
    backslash); whitespace runs are already one space (F-008)
  - the same function escapes the `title` and the page labels in the `## <label> · page <n>`
    headings (labels come from the PDF and are untrusted)
  - notes: each line escaped the same way; lines joined with a Markdown hard line break (a trailing
    `\` before `\n`, which survives editors that trim trailing whitespace); an empty line becomes a
    lone `\` hard break so the note stays one paragraph; the last line has no trailing `\`
  - format (open question 3 of the release doc):

    ```
    # Effective Java (2017, Addison-Wesley)

    3 highlights, exported from Book Reader on 2026-11-21.

    ## xii · page 13

    > The highlighted text, with \*stars\* escaped.

    *Sunny* — First line of the note\
    second line of the note

    ## 1 · page 22

    > *Area highlight*

    *Mint*

    ## 9 · page 30

    > Another highlighted text.

    *Sky*
    ```

    `title` = the book's title as the cards show it (F-027's rule: the PDF's own title when sensible, else the cleaned file name; escaped); "1 highlight" for one; the date is
    the local date `YYYY-MM-DD`; the file ends with one `\n`
- **Export flow** (renderer, `features/highlights/export.ts`): builds the Markdown from the store
  (status `ok`, at least one valid highlight), the labels (F-004; (changed by F-040, 2026-12-20: loaded by
  `loadLabelsWithOffset` with the open book's `pageOffset`) and geometries (F-008), then
  calls `exportHighlights(fileName, markdown)`; the file name is `<book title as above> -
  highlights.md` with Windows-invalid characters (`<>:"/\|?*` and control characters) replaced by
  `_`, at most 200 characters
- **Main** (`src/main/ipc/export-ipc.ts`): checks the arguments (AC-4), then
  `dialog.showSaveDialog(window, { defaultPath: join(lastFolder ?? app.getPath('documents'),
  fileName), filters: [{ name: 'Markdown', extensions: ['md'] }] })`; cancelled → `{ saved: false
  }`; otherwise writes `<path>.tmp` then renames it over `<path>` (rename retried like F-000's; the
  `.tmp` deleted on failure), remembers the folder in memory (not saved), resolves `{ saved: true,
  fileName: basename(path) }`; a failure rejects with a reason code (`folder-not-writable`,
  `file-locked`, `disk-full`, `other`) that the renderer turns into the toast's reason
- **Preload:** `exportHighlights(fileName, markdown)`
- **Test hooks (main, test mode only):** `setNextSavePath(path | null)` answers the next save
  dialog without showing it (`null` = cancelled); `lastSaveDialog() → { defaultPath }` reports the
  `defaultPath` the last dialog was given (AC-1's two folder checks); the renderer test clock sets
  `exportedOn`
- Nothing is saved in `%APPDATA%\BookReader\` by this feature

## UI
- **"Export" button** in the highlights panel header, left of the close button: an IconButton
  (Download icon), `aria-label` and tooltip "Export highlights to Markdown"; disabled with "No
  highlights to export" when there is nothing to export
- **Toasts** (F-001's stack): success `Saved <n> highlights to "<file name>".` (closes after 10 s,
  F-008's timeout option); failure `Couldn't save "<file name>". <reason sentence>` with the
  `--danger` icon, staying until dismissed. Reason sentences: `The folder couldn't be written
  to.`, `Another program is using the file.`, `The disk is full.`, `Something on this PC stopped
  the file from being written.`
- While the dialog is open the app waits for it (the dialog is modal to the window)
- Follows the `ui-design` skill

## Edge cases
- 5,000 highlights with long notes: the Markdown is about 21 million characters before escaping
  and about 40 million in the worst case once every character is escaped; built in one pass (no
  layout work), sent once; AC-4's cap of 50,000,000 is above both
- A highlight split across two pages by F-008: two quotes under two headings (as in the panel)
- A read-only highlights file (F-007 AC-6): exporting still works (it only reads)
- Invalid stored items (F-007's item rules) are never exported, like they are never shown
- A book file name with characters Windows doesn't allow in names can't exist; the replacement
  rule is for safety only
- The chosen file is on a network or removable drive that disappears: the write fails with the
  `other` reason; nothing is left behind if the rename never happened
- Both reading directions: the export follows page order, not the direction

## Test plan
Highlights files are written before launch with F-007's `writeHighlightsFile` (F-016's keys
included).

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`highlightsToMarkdown` golden string: headings with and without labels, colors, note, area, singular count) + e2e (button; dialog answered by `setNextSavePath`, `lastSaveDialog()` for the default folders; file compared byte for byte; toast) | Effective Java (2017, Addison-Wesley).pdf, DeepWork.pdf |
| AC-2 | unit (escaping table including `~`, `1\.` and a page label with markup; multi-line and empty-line notes; Hebrew text unchanged) | rtl.pdf (text taken from `fixture-spec.mjs`) |
| AC-3 | unit (file name rule; atomic write: `.tmp` removed on failure, old file kept until rename) + e2e (empty and changed book: disabled; cancel; missing folder → toast, nothing left) | DeepWork.pdf, java precisely.pdf copy |
| AC-4 | unit (argument checks) + e2e (bad arguments through the preload: no dialog; `zebra-quartz-7` export; search `main.log`) | DeepWork.pdf |

## Open questions
(Decided at Gate 1, 2026-11-21: see `docs/releases/v0.4.md` open question 3. Must be empty before `ready`.)
