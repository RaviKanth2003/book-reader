---
id: F-055
title: Export an annotated copy of the PDF
release: none
status: dropped
depends_on: [F-007, F-009, F-016, F-017, F-020, F-029, F-048]
---

> **Dropped (learner, 2026-12-26).** "Okay after this version 12. whatever features you have I think you
> can remove I don't require. Rather than adding new ideas or feature." Not built and no longer planned.
> The file is kept as history; nothing below is a plan. What follows v0.12 is the closing version,
> `docs/releases/v1.0-closing.md`.

## User story
As a reader, I want to save a copy of my book with my highlights and notes inside it as ordinary
PDF annotations, so that another PDF reader, another PC or my phone shows them, while my own book
file stays exactly as it is (learner's scope 2026-12-10, `docs/backlog.md` competitor gap 1:
"Today they live only in app data, so another reader or a phone doesn't show them"; learner
2026-12-25: "I am good with Annoted PDF Export"; product spec principle 4: the file goes only
where I put it; §6 as amended 2026-12-25).

**Revised for Margin on 2026-12-26** (product-owner agent; learner the same day: "Also for the
already existing features in the v13 you can do margin revision"). Margin is the only look
(F-067). What the export does, and every rule that protects the book file, is unchanged. Changed:
the `Export` control is a menu button in the header of the Highlights panel on the left (F-063),
built from **F-061's menu component, which this spec no longer builds**; the annotation colours
come from the Margin style sheet; "both looks" is gone. Touched: Build order, AC-1's first
sentence, the colour line in Data and interfaces, UI, Decision 8's note. `status` is back to
`draft`: **Gate 1 again before the build**, and the measuring spike stays its first step.

## Build order / shared files
- **After F-048 and F-063** (they shape the highlights panel's header, where the button lives).
- Files: new `src/main/export/annotated-copy.ts` (+ pure rules) and the utility-process entry it
  starts, `electron.vite.config` (one more build entry), `src/main/ipc/export-ipc.ts`,
  `src/main/highlights/highlights.ts` (the snapshot also says whether the book is `ok` or
  `changed`), `src/main/library/` (a "known book" check on normalized paths),
  `src/main/storage/atomic-write.ts` (bytes as well as text), `src/shared/ipc.ts` and the preload
  (own block), `features/highlights/export.ts`, `features/highlights-panel/highlights-panel.tsx`,
  `lib/export-messages.ts`, `docs/stack.md`, `package.json` (the library moves from a dev-only
  tool to one the app bundles).
- **The menu is F-061's shared menu component** (the View menu's; plain action items, a quiet
  header line, key capture). This spec uses it and adds only what it lacks; it builds no second
  menu. F-056 no longer waits for a menu from this spec.
- Never beside a feature that changes the Highlights panel's header.
- **Changes F-017:** its "Export" button becomes a menu; F-017's e2e tests gain the menu step
  (the Markdown export itself is unchanged).

## Hard rules and the library (read before the ACs)
- **The original PDF is never changed.** The book file is opened for reading only; the copy is
  built in memory and written to a different path the reader chooses. Main refuses to write over
  any book it knows. AC-3 proves it with a hash.
- **Library: `@cantoo/pdf-lib` 2.11.1, MIT.** Already in `package.json`, pinned, as a dev-only
  tool (it builds the test fixtures, `docs/stack.md`). This spec gives it a new role, **running
  inside the app**. **Approved by the learner on 2026-12-25** (decision 1). Checked in
  `node_modules` on 2026-12-25:
  - licence MIT; it brings `culori` 4.0.2 (MIT), `fflate` 0.8.3 (MIT),
    `node-html-better-parser` 1.5.9 (MIT), `tslib` 2.9.1 (0BSD) and `html-entities` 2.6.0 (MIT);
    its minified build is about 0.6 MB
  - it has **no ready-made highlight annotation call**: the annotation objects are built with its
    low-level API, the way `scripts/generate-fixtures.mjs` builds the link annotations of
    `links.pdf` today
  - its typings list `takeSnapshot()` / `saveIncremental()` (add to the end of the file, leaving
    the original bytes as they are), `isEncrypted` and a `password` load option
  - its plain string object writes text between brackets without escaping (code-reviewer,
    2026-12-25), so this spec requires hex strings (Data and interfaces)
  - **Not verified (spike):** that these calls work on the real books, how long they take, how
    much memory they need, and which other readers show the result.
- **No network, nothing paid.** Nothing is downloaded; the copy is written only where the reader
  says.
- **Product spec §6:** "Writing highlights into the PDF file itself" stays out of scope; since
  2026-12-25 it has the line that allows highlights and notes in an exported copy only
  (decision 2).

## Scope
In:
- **Step 0 spike** (below)
- "PDF copy with highlights" next to F-017's Markdown export in the highlights panel
- Text highlights (also on OCR pages, F-020) → PDF Highlight annotations; area highlights → PDF
  Square annotations; the five colours; notes as the annotation's comment; cross-page pairs
- Main's save dialog, the atomic write, the "never over a book" rule
- Success, cancel, empty, protected-book, changed-book, too-large and failure states
Out (goes to docs/backlog.md):
- Writing into the original file; "Save" instead of "Save a copy"
- Importing annotations from a PDF into Book Reader; showing a PDF's own annotations as highlights
- Bookmarks (F-039) as PDF outline entries; the page offset (F-040) as PDF page labels
- Exporting every book at once; a password or protection on the copy
- Protected books (AC-5 refuses them; decision 3); books over 128 MiB (AC-5 refuses them)
- Exporting only the colours F-048's filter shows (every highlight is always exported)
- Flattening (drawing the highlights into the page so they can't be removed)
- Keeping a digital signature valid in the copy

## Step 0: measuring spike (planner, before the plan is final)
Throw-away harness on a spike branch, report in `docs/reports/F-055-annotated-copy-spike.md`. Real
books are loaded by the harness only; nothing from them goes into the report but numbers. Files
the fixtures don't have (S4, S5) are made by the harness with `@cantoo/pdf-lib` and thrown away.
**If a threshold fails, the main session stops and brings the report to the product owner; the
"If it fails" column says what is on the table.** The spike may tighten an AC's numbers; only the
product owner loosens one.

| # | Question | Threshold to go on | If it fails |
|---|---|---|---|
| S1 | For every generated fixture that opens, and the real books in FIXTURES.md's Roles table: does the copy keep the page count, page labels, outline, links, form fields and the text of 12 sampled pages (read back with PDF.js 6.5.438 and the app's options)? Compare `saveIncremental` with a full `save()` | Equal for every file with one of the two ways; that way becomes the rule | Books that fail are refused with AC-5's "can't copy safely" message; if more than 2 of the 17 real books fail, stop |
| S2 | Time, peak memory and copy size for `javabook.pdf` (38 MB, 1313 pages), the alla-prima PDF (61 MB) and a harness-made file just under 128 MiB, each with 50 highlights, in a utility process; does the window keep answering? | Done in 30 s (the 128 MiB file: 60 s); a page turn during the export shows within 1 s; combined working set below 1.2 GB; the copy is at most 1 MB larger than the book | The size cap is lowered to the largest size that passes, and AC-5's message says that size |
| S3 | Which readers show the highlight, its colour and its note: PDF.js (automated), Microsoft Edge and one phone reader (the learner, by hand: one file, a visible window, announced first), with and without an appearance stream | Visible in all three with one of the two forms; that form becomes the rule | Stop: the feature's point is other readers |
| S4 | Do the rects need a change for `/Rotate` pages or pages whose box doesn't start at 0,0? (`highlight-text.pdf` page 4, `rotated.pdf`, a harness-made page with `/MediaBox [50 50 482 698]`) | The annotation covers the place the app draws, within 0.5 PDF units | The mapping gains the page-box shift and AC-2 gains that page |
| S5 | What happens with `owner-password.pdf`, a harness-made file with damage that PDF.js tolerates (a wrong `/Length`, a broken cross-reference entry), `scripted.pdf` (a form field and a script) and a harness-made signed file? | Protected: refused. Damaged: either a correct copy or a clean refusal with no file written. Form field: kept (AC-4). Signed: a copy is written; its signature may show as changed (Out) | Any case that writes a wrong or half-written file: that kind of book is refused before the save dialog |
| S6 | Does the utility process build and start under electron-vite 6 and inside the packaged app (F-018), and is it gone within 2 s of the export ending or being killed? | Yes | The work runs in main only if S2's numbers still pass there; otherwise stop |

## Acceptance criteria
- AC-1 (text highlights and notes): Given a copy of `highlight-text.pdf` with, written by the
  test before launch, a Sunny text highlight on S1 and a Sky text highlight on S2 with a two-line
  note (both page 2), when I open the Highlights panel (on the left, F-063) and choose `Export` → "PDF copy with
  highlights" in its header, then main's save dialog opens with the name `highlight-text - with highlights.pdf`
  in my Documents folder (F-017's test hooks). When the test answers it with a path in its temp
  folder, then the file there opens with PDF.js: it has 4 pages; page 2 has exactly two
  annotations of subtype Highlight whose quad points cover the saved rects within 0.5 PDF units;
  their colours are Sunny's and Sky's (Data and interfaces); the Sky one's contents are the note,
  both lines; each one's author is "Book Reader"; and the toast says `Saved a copy with 2
  highlights as "highlight-text - with highlights.pdf".` with F-017's "Show in folder" (the
  count is the panel's: a cross-page pair counts once; for one: `with 1 highlight`). With
  F-048's colour filter set to Sunny only, the copy still holds both. While the Export menu is
  open, `→`, `←`, `↑`, `↓`, `Home`, `End`, `PageDown` and `Escape` act on the menu only: the
  shown spread doesn't change and the panel stays open.
- AC-2 (area, pairs, rotated and OCR pages): Given the same book with a Mint area highlight on
  page 3, the cross-page pair S3 (pages 2 and 3, F-029) with a note, and a Pink text highlight on
  S4 (page 4, `/Rotate 90`), then the copy has one Square annotation on page 3 at the saved rect
  with Mint as its fill; one Highlight annotation on page 2 and one on page 3 for S3, the note on
  the first only; and the page-4 annotation covers S4's line box from `fixture-spec.mjs` within
  0.5 PDF units. Given `ocr-text.pdf` with a text highlight on S1 made on the OCR text (F-020),
  then its copy has that Highlight annotation at the saved rects.
- AC-3 (no book is ever written over): Given AC-1's export, then the original file's SHA-256,
  size and modified time are the same as before, and `highlights\<key>.json` is unchanged. When
  the dialog is answered with the original's own path (also in another letter case, and through a
  hard link to it made by the test), or with the path of another book in the latest library scan
  or in Recent (also in another letter case), then nothing is written and the toast says `Choose
  another name. Book Reader never saves over a book.` When a file named `<chosen name>.tmp`
  already exists in the folder, the export still succeeds and that file's bytes are unchanged
  (the temporary file has its own random name). When I cancel the dialog, nothing is written and no toast appears. When the write
  fails (a folder that doesn't exist), then F-017's failure toast shows and no file and no `.tmp`
  file is left. An existing other file at the chosen path is replaced only when the new file is
  complete.
- AC-4 (everything else in the book is kept): Given `links.pdf`, `outline.pdf` and
  `scripted.pdf`, each with one text highlight, then the copy read with PDF.js has the same links
  (targets and rects), the same outline entries and the same page labels as the original, the
  text of every page is the same, and `scripted.pdf`'s field `probe` still reads "untouched".
  Given `Effective Java (2017, Addison-Wesley).pdf` with one highlight on page 13, the copy has
  413 pages, page 13's label is "xii" and page 13 holds the one annotation.
- AC-5 (refusals and rules): Given `owner-password.pdf` with a highlight, then choosing the item
  says `"owner-password.pdf" is password-protected or restricted, so Book Reader can't save a
  copy of it with your highlights.` and no dialog opens. Given a book with no highlights or a
  `changed` book (F-007 AC-4), then "Export" is disabled as in F-017 AC-3. Given the book file
  was removed after it was opened, or now has another size or page count than when it was
  opened, then the toast says `Couldn't read "<file name>" to make the copy. It may have been
  moved or changed. Open it again and retry.` Given a book file over 128 MiB (the test hook sets
  the cap to 1 MB for `javabook.pdf`), then the toast says `"<file name>" is too large for a copy
  with highlights (over 128 MB).` Given the copy can't be built, or takes longer than 120 s
  (test hook: forced failure and a 1 s limit), then the helper process is ended and the toast
  says `Couldn't make a copy of "<file name>". Its structure can't be copied safely.` In each
  case nothing is written. When `highlights:export-pdf` receives a non-string, a `bookKey` that
  no book loaded in this session has, or a second call while one runs, then it shows no dialog,
  writes nothing and logs one line (field and reason). After AC-1's export, `main.log` holds the
  count and the file name but none of S1's words longer than 5 letters, no note text and no
  folder path (D10).
- AC-6 (large books stay calm): Given `javabook.pdf` with 50 highlights written by the test, when
  I export, then the Export button shows a spinner, is disabled and has the tooltip "Saving a
  copy…" until the export ends; the copy is written within 30 s; pressing `→` during the export
  shows the next spread within 1 s; the combined working set stays below 1.2 GB at every sample
  (every 2 s); and 2 s after the toast no helper process is alive. (`@slow`, run alone; the
  numbers are spike S2's thresholds.)

## Data and interfaces
- **IPC:** `highlights:export-pdf(bookKey: unknown) → ExportReply` (F-017's reply shape;
  `ExportReason` gains `'protected' | 'known-book' | 'book-unreadable' | 'too-large' |
  'cannot-copy'`). **The page sends only the book key.** Main already holds, per key loaded in
  this session, the book's path and size (`session-books.ts`) and its highlights
  (`highlights.snapshot(key)`), so no path, file name, highlight data or PDF bytes cross the
  bridge. Sender check as `highlights:export` (the main window's `webContents` only).
- **Main** (`src/main/export/annotated-copy.ts`; rules pure and unit-tested), in this order:
  1. checks: a key loaded in this session, status `ok` (not `changed`; `highlights.snapshot`
     gains the status, which it doesn't return today), at least one item that passes
     `isHighlight`, no export running
  2. `stat` of the book file: missing or a size other than the one it was opened with →
     `book-unreadable`; over 128 MiB → `too-large` (books open up to 512 MiB, F-001; the cap is
     this feature's, set by spike S2)
  3. the helper process reads the file (read-only), loads it with `updateMetadata: false` and
     never with `ignoreEncryption`; `isEncrypted` → `protected`; a page count other than the
     identity's → `book-unreadable`
  4. main shows its save dialog (`defaultPath` `<file name without .pdf> - with highlights.pdf`
     in the last export folder or Documents; filter PDF)
  5. the chosen path is refused (`known-book`) when its normalized form (F-007's
     `normalizeBookPath`) equals the book's or the normalized form of a path of the latest
     library scan or Recent (today's `isKnownPath` compares exact strings; this check compares
     normalized ones), or when the file there is the same file as the book (same volume and file
     id from `fs.stat` with `bigint: true`, which also catches hard links and other spellings)
  6. the helper builds the copy; main writes it with F-000's atomic write, extended to bytes and,
     **for this export only**, to a temporary file with a random name
     (`<name>.<8 hex>.tmp`) that is created exclusively: a file main didn't create is never
     opened, truncated or deleted. Then it is renamed over the target
- **The helper process** (Electron `utilityProcess`; spike S6): it gets the book's path and the
  annotation specs, returns the copy's bytes or a reason code, and is ended by main when it
  answers, after 120 s, or when the app quits. It uses pdf-lib only to load, add annotation
  objects and save: no drawing, no HTML or SVG parsing, no embedding, no form changes. A crash or
  a memory failure there is `cannot-copy`; main and the open book are not affected.
- **Mapping** (pure: `toAnnotations(highlights, pageBoxes) → AnnotationSpec[]`, unit-tested).
  Only items that pass `isHighlight` are exported (invalid items stay in the file, F-007):

  | Highlight | PDF annotation |
  |---|---|
  | `text`, one item | `/Highlight`; `/QuadPoints` one quad per rect; `/Rect` their union |
  | `text`, linked pair (F-029) | one `/Highlight` per page; the note on the first page's only |
  | `area` | `/Square`, no border, filled (`/IC`), 35% opacity (`/CA`) (decision 4) |
  | colour (`displayColor`) | `/C` (and `/IC`): the Light theme's `--highlight-<name>` value in the Margin style sheet, as RGB; one constant table in `src/shared/`, with a unit test that it equals the style sheet's values |
  | note (`displayNote`) | `/Contents` |
  | `id`, `createdAt` | `/NM` = the id; `/M` = the date; `/T` = `Book Reader` |

  **Every text value (`/Contents`, `/T`, `/NM`) is written as a PDF hex string** (pdf-lib's
  `PDFHexString.fromText`), never as a bracket string, so a note such as `) /A << /S /URI >> (`
  stays plain text. Before writing, control characters other than newline and tab are removed
  from a note. Rects are in the page's own PDF units (`HighlightRect`, "unrotated"); spike S4
  confirms or adds the page-box shift. Appearance streams and the save method: per spikes S3 and
  S1.
- **Renderer:** F-017's "Export" button becomes a menu button with two items; toasts through
  `lib/export-messages.ts`.
- **Logging:** `[export] saved a copy with <n> highlights as "<file name>"`, failures with the
  reason code; never text, notes or folder paths (D10).
- **Test hooks (test mode only):** F-017's `lastSaveDialog()` and `setNextSavePath()` serve both
  exports; main gains `setExportLimits({ maxBytes?, timeoutMs?, fail? })` and
  `exportHelperAlive()`. **No visible dialog in any automated test**: the dialog function is
  injected, as in F-017.

## UI
- Highlights panel header (F-010, F-048, in Margin the panel on the left of F-063, drawn in
  `DetailTools`): the Download icon button's label and tooltip become
  "Export highlights"; it opens a small menu. First a quiet line "All 5 highlights" ("1
  highlight" for one; the panel's count for the whole book, a pair counting once, whatever
  F-048's filter shows), then two items: "Text list (Markdown)" (F-017,
  unchanged) and "PDF copy with highlights". Keyboard: `Enter` / `Space` opens it, arrow keys
  move, `Enter` chooses, `Escape` or a click outside closes it and the focus returns to the
  button; `Escape` closes the menu before anything else in F-008's `Escape` order.
- **Input map (F-004):** new row: "Open menu (`components/ui/menu`): `↑` / `↓` / `Home` / `End`
  move inside it, `Enter` / `Space` choose, `Escape` closes it; while it is open no key or
  wheel turn reaches the page handler (as with `modalOpen`)". F-004's "a focused button keeps
  only `Space` and `Enter`" is unchanged for the closed button.
- States: loading (the button shows a spinner, is disabled with `aria-busy` and the tooltip
  "Saving a copy…"; no spinner motion under reduced motion); empty (disabled, tooltip "No
  highlights to export"); error (the toasts above, `--danger` icon, stay until dismissed);
  success (the toast with "Show in folder").
- The menu is F-061's menu component in the ink style (`docs/design/margin/buttons.md`); it opens
  inside the window, also at 640 × 480. Light, Sepia and Dark, focus ring, reduced motion.
  Follows the `ui-design` skill.

## Edge cases
- 5,000 highlights (F-007's limit): all are written; no AC on time beyond AC-6.
- A highlight on a page above the page count, or with rects outside the page: skipped and
  counted in the log line; the toast counts only what was written.
- A note of 2,000 characters, a note with Hebrew (`rtl.pdf`) or Chinese (`cjk.pdf`): written as
  Unicode text, unchanged.
- The copy opened in Book Reader: it is a new book (other path and fingerprint, D4). The
  annotations are drawn by PDF.js as part of the page; they are not Book Reader highlights and
  can't be edited there. Exporting from the copy again would add a second set: accepted.
- A book that already has annotations of its own: kept as they are; ours are added.
- A book replaced by another file of the same size and page count after it was opened: not
  detected; the highlights land where they were saved. Accepted (the next open shows it as
  `changed`, F-007).
- A signed PDF: a copy is written; another reader may show its signature as changed (Out).
- A page turned by hand (F-044): the turn is the app's own; the copy's pages are as in the file.
- Right-to-left books: nothing differs.
- Disk full, file locked, read-only folder: F-017's reasons and toasts.
- The book is closed or another opens during the export: the export of the first finishes or
  fails by itself; its toast still names the first book's file.
- The app is closed during the export: the helper is ended; a `<name>.<8 hex>.tmp` file may be
  left in the chosen folder. It is never the book and never blocks a later export.

## Test plan
No test opens a visible dialog or window beyond the quiet test window. The copy is read back with
PDF.js through `scripts/lib/pdfjs-node.mjs`. The learner's by-hand look in Edge and on a phone
(spike S3) is one line in `docs/click-through.md`.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`toAnnotations`: quads, colours, notes, hex strings, a note with brackets and control characters; menu key capture) + e2e | highlight-text.pdf |
| AC-2 | unit (area, pair, rotated rects) + e2e | highlight-text.pdf, ocr-text.pdf |
| AC-3 | unit (known-book rule: case, same file id, scan and Recent paths; exclusive temporary file) + e2e (hash before and after, hard link, another library book, existing `.tmp`, cancel, bad folder, replace) | highlight-text.pdf, two-pages.pdf |
| AC-4 | e2e | links.pdf, outline.pdf, scripted.pdf, Effective Java (2017, Addison-Wesley).pdf |
| AC-5 | unit (argument and state rules, reason codes) + e2e (protected book, removed file, changed size, cap and timeout hooks, refusals through the preload, log search) | owner-password.pdf, highlight-text.pdf, two-pages.pdf, javabook.pdf |
| AC-6 | e2e (`@slow`, run alone) | javabook.pdf |

## Open questions
None.

## Decisions
Learner, 2026-12-25 ("yes to all" to the product owner's recommendations):
1. `@cantoo/pdf-lib` 2.11.1 (MIT) may run inside the app, for this export.
2. Product spec §6 has one more line: highlights and notes may be written into an exported copy
   only; the book file itself is never written.
3. Protected books: the export is refused with AC-5's message.

Product owner, 2026-12-25 (reasons and whose advice: `docs/reviews/po-decisions-v0.12.md`):
4. An area highlight becomes a filled Square annotation: it is what other readers show as a
   coloured box. The picture under it is not copied out.
5. The PDF work runs in a helper process, not in main (code-reviewer and planner): a second PDF
   parser on a file from anywhere must not be able to freeze or crash the window that holds
   unsaved notes.
6. The item is called "PDF copy with highlights" and the file `<name> - with highlights.pdf`
   (advisor): a reader need not know the word "annotation".
7. Every highlight is exported, whatever F-048's colour filter shows.
8. This spec owns the shared menu component and F-056 builds after it (spec review): two teams
   must not both invent it. (2026-12-26, Margin revision: the component exists since F-061; this
   spec uses it and F-056 no longer waits for it.)
