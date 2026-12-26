---
id: F-030
title: Relocate book
release: v0.5
status: done (review)
depends_on: [F-000, F-001, F-007, F-011, F-012, F-023, F-026]
---

## User story
As a reader who tidies my PDF folders, I want to point Book Reader at a book I moved or renamed,
so that its highlights, notes and reading position come back instead of staying behind under the
old path (product spec §8.1 "Orphaned data"; D4's accepted cost; gap report 2026-11-20, finding 1;
stability triage 2026-11-27: one of the two parked ideas that protect a reader's highlights).

## Scope
In:
- A "Relocate book…" button on a Recent card that shows "Missing" (F-012 AC-3), and nowhere else
  (decision 1)
  (changed by F-060, 2026-12-25: in the Margin look a missing Recent book is a white spine with a
  dashed edge and a warning icon, and `Relocate book…` stands under that spine, with the same words
  and results. It moves into the record with F-062)
  (changed by F-062, 2026-12-25: done. In Margin a missing book's record shows the `Missing` badge
  and `Relocate book…` in place of the main button; nothing stands under the spine)
- Main's file dialog to choose the moved file; the identity check (F-007's `compareIdentity`
  rules without the path) against the old saved data
- Moving the book's saved data to the new path: `highlights\<key>.json` and `books\<key>.json`
  get the new key and `book.path`; the old files are kept aside, never deleted (D4)
- `session.json`: the Recent entry (F-012) and `lastBook` (F-026) follow the new path
- Toasts for success and every refusal

Out (the backlog lines are in `docs/backlog.md`; the rest go there when the spec is `ready`):
- Finding orphaned data automatically when a moved file is opened (decision 3, backlog)
- "Reconnect anyway" for a file that isn't the same book (other edition, re-download): refused
  (decision 2, backlog)
- Merging with highlights the chosen file already has: refused (decision 4)
- An action on the "couldn't be read" toast (decision 1)
- Relocating a book that isn't in Recent (Recent keeps 12; older books have no Missing card)
- Relocating a book whose old file still exists (a copy)
- Relocating a whole folder at once (a renamed library folder)
- Moving the cover and OCR caches: both are made again for the new path; the old
  `ocr\<old key>\` folder stays ("forget OCR" is in the backlog). F-027's `titles.json` entry for
  the old key stays too (stale, harmless)

## Acceptance criteria
- AC-1: Given a copy of `highlight-text.pdf` at `<tmp>\a\book.pdf`, opened, with 2 highlights
  (one with a note) and saved at page 3, then the file moved to `<tmp>\b\renamed book.pdf` and the
  library shown, when I click the Missing card's "Relocate book…" button and choose the moved
  file, then the toast says `Reconnected "renamed book.pdf" to its highlights and reading
  position.`; the card is no longer Missing and shows "Page 3 of 4"; opening it shows page 3 with
  both highlights and the note; on disk `highlights\<new key>.json` and `books\<new key>.json`
  hold the old content with `book.path` set to the new path; the old files are now
  `<old key>.relocated-<YYYYMMDD-HHmmss>.json` with their content byte-identical; `session.json`
  `recentBooks` holds the new path and not the old one; 0 blocked requests.
- AC-2: Given the same Missing book, when I choose `one-page.pdf` instead, then the toast says
  `"one-page.pdf" isn't the same book as "book.pdf" (its pages or size differ), so nothing was
  changed.`; every file in `highlights\`, `books\` and `session.json` is byte-identical to before;
  the card is still Missing. When I cancel the dialog, nothing changes and no toast appears.
- AC-3: Given the moved file was already opened at its new place before relocating (so
  `books\<new key>.json` exists at page 1 with no highlights, and Recent has a second card for
  it), when I relocate the Missing card to it, then the old data moves in as in AC-1, the new
  key's earlier file is kept as `<new key>.replaced-<YYYYMMDD-HHmmss>.json`, and Recent shows one
  card for the book (the new path, page 3). Given the chosen file already has at least 1 highlight
  of its own, then the toast says `"renamed book.pdf" already has highlights of its own, so
  nothing was changed.` and every file is byte-identical to before.
- AC-4: Given writing the new key's `books\` file fails, after its `highlights\` file was written
  (test hook below, step `new-books`), then the toast says `Couldn't reconnect "book.pdf": a
  saved file couldn't be written. Its highlights and reading position are safe. Please try
  again.`; the old
  files are byte-identical and in place; no file this attempt wrote is left under the new key (an
  earlier file of the new key is back under its own name, unchanged); the card is still Missing
  and a second try works. Given the `session.json` patch fails (step `session`), then the same
  toast appears and the old files are in place; when I relocate again, it ends as in AC-1 and the
  card follows the new path. Given the old highlights file has `schemaVersion` 999, then the toast
  says `The saved data for "book.pdf" is from a newer version of Book Reader, so it can't be
  moved.` and nothing changes.
- AC-5: Given a page-side call to `book:relocate` with an old path that isn't a Missing Recent
  entry, a new path that didn't come from this relocate dialog, a `fileSize` other than the file's
  real size, a wrong type, or a path over 32,767 characters, then it rejects, writes nothing, and
  logs one line naming the channel, the field and the reason (never a path or a title).

## Data and interfaces
- **Saved data: no `schemaVersion` bump, no new field.** Files keep their shape; only `book.path`
  changes and the file name follows F-007's key of the new path. All reads and writes go through
  F-023's `createSavedFile` and `patch` and F-000's `keepAside` (new labels `relocated` and
  `replaced`, which match its `^[a-z]+$` rule).
- **IPC (`src/shared/ipc.ts`):**

  | Channel | Arguments → result |
  |---|---|
  | `book:relocate-dialog` | `(oldPath: unknown)` → `string \| null`: main checks `oldPath` (below), shows its open dialog (PDF filter, title `Find "<old file name>"`), adds the chosen path to F-001's book access and remembers it as the one allowed target for this `oldPath`; `null` on cancel |
  | `book:relocate` | `(oldPath: unknown, identity: unknown)` → `{ status: 'done', page: number, highlightCount: number } \| { status: 'different-book' \| 'has-highlights' \| 'read-only' }`; rejects on a refused argument or a failed save |

  The renderer reads the chosen file through `book:read` and gets its fingerprint and page count
  from `pdf/` (the document is destroyed right after), as the open flow does. Main can check only
  `fileSize` itself; the fingerprint and page count are the renderer's word. Accepted: the target
  can only be the file the reader just chose in main's dialog.
- **Main checks (both calls):** `oldPath` is a string of 1–32,767 characters whose F-007 key
  equals a `recentBooks` entry's key, and that file doesn't exist now (so a file reached by another
  spelling of an existing path is refused: it isn't Missing). `identity` is a `BookIdentity`
  (F-007's shape rules); `identity.path` is the target remembered for this `oldPath`;
  `identity.fileSize` equals main's own `stat` of it.
- **The move (main, one book at a time, in this order):**
  1. If the open book is the chosen file, the renderer closes it first (its changes flush).
     Main flushes and forgets any loaded saved file of either key.
  2. Load the old files. A `schemaVersion` newer than the app knows → `read-only`, stop. A damaged
     old file follows F-000 (kept aside as `.corrupt-`, its notice shown); the other file still
     moves. A file without a valid `book` isn't moved.
  3. Compare each stored `book` with `identity`: fingerprint, page count and file size equal
     (F-007's `compareIdentity` without the path) → else `different-book`, stop.
  4. Target, per file of the new key: equal to the old file apart from `book.path` (same
     highlight ids and content) → left by an interrupted relocate: kept as it is and not written
     in step 5. Otherwise a `highlights\<new key>.json` with at least 1 highlight →
     `has-highlights`, stop. Any other existing file of the new key is kept aside with label
     `replaced`.
  5. Write the new key's files not already equal (highlights first) with the old content and
     `book.path` = `identity.path` (as chosen, original case).
  6. Patch `session.json`: the old Recent entry takes the new path and keeps its `openedAt`;
     another entry with the new key is removed; `lastBook.path` becomes the new path if it was
     the old one.
  7. Keep the old files aside with label `relocated`. A file that doesn't exist is skipped
     (`keepAside` rejects an absent file). Skipped as a whole when step 6's patch came back
     `readOnly` (below).

  **Failures:**
  - Step 4 or 5 fails: main deletes the files step 5 wrote this time (copies; the originals are
    untouched) and renames each file step 4 kept aside back to its old name; the call rejects
    (AC-4).
  - Step 6 fails: the new key's files stay (equal copies) and the call rejects (AC-4); the next
    try finds them equal in step 4 and finishes. The card stays Missing until then.
  - Step 7 fails: Recent already follows the new path; an old file that couldn't be kept aside
    stays under the old key (a harmless duplicate); logged, the answer is still `done`.
  - The app stops mid-move: at worst both copies exist, never none; relocating the still-Missing
    card again finishes through step 4.
  - AC-4's toast is one fixed text (decision 6); it does not reuse F-000's `save-failed` text,
    which names a key file and says a change may be lost (not true here).
- **Test hook (test mode only):** `__bookReaderMainTest.setRelocateFailure(step: 'new-books' |
  'session' | null)` makes the next relocate's write of that step fail once, like the existing
  `setRegFailure`. The main-side hook object exists only when `BOOK_READER_E2E=1`.
- **Logging (D10):** `[relocate] <old key first 8> -> <new key first 8>: <result> (<n>
  highlights)`; never a path, file name or text.
- **Release doc:** `docs/releases/v0.5.md` has this feature's build-order row and IPC lines.

## UI
- **Missing card:** under the "Missing" badge, a small secondary Button "Relocate book…" (lucide
  `FolderSearch` icon, `--text-xs`), reachable with `Tab` after the card, visible focus ring. The
  card's own click keeps F-012's behavior (the "couldn't be read" toast)
- **While working** (dialog closed, file being checked): the button shows a spinner and is
  disabled; the rest of the library stays usable
- **Success:** F-001's toast stack; the card re-renders from a fresh scan (cover made again)
- **Refusals and errors:** toasts with the `--warning` icon (refusals) or `--danger` icon (failed
  save), naming the file and the reason, as in the ACs
- No new screen, no new key or mouse action (input map unchanged). Follows the `ui-design` skill
  (three themes, keyboard, reduced motion)

## Edge cases
- The moved file is on a drive that's not connected: the old file is still "missing", the dialog
  simply can't reach it; nothing changes
- PDF.js fingerprint `''`: page count and file size decide (F-007's accepted rule)
- Old data has only a `books\` file (no highlights ever) or only a `highlights\` file: whichever
  exists moves
- `session.json` read-only (newer version): the patch changes memory only (F-023), so the card
  follows the new path for this session; step 7 is skipped, so the old files stay and relocating
  again after a restart finishes through step 4
- The app quits during the move: F-026's quit flush waits for the queue; at worst both copies
  exist, never none (see Failures)
- Reading direction and page numbers: stored data is moved as it is (D12, D16); nothing to
  compute
- A password-protected book: the renderer asks for the password as in F-001 before it can read
  the fingerprint; cancel → nothing changes

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (dialog stubbed like F-001's; files read from disk) + unit (move steps with an injected storage) | `highlight-text.pdf` copied to a temp folder |
| AC-2 | e2e | `highlight-text.pdf` copy, `one-page.pdf` |
| AC-3 | e2e, two tests: `F030_AC3_replacesEarlierTargetFile` and `F030_AC3_refusesTargetWithHighlights` | `highlight-text.pdf` copy |
| AC-4 | unit (a failure at each step: deleting this attempt's copies, renaming a `replaced` file back, `keepAside` skipped for an absent file; a stop after each step, then a second relocate ends `done`) + e2e (hook steps `new-books` and `session`, the second followed by a retry; `schemaVersion` 999 file written by the test) | `highlight-text.pdf` copy |
| AC-5 | unit (argument checks table) + e2e (one refused call, log line has no path) | `two-pages.pdf` |

## Decisions (Fable for the learner, 2026-11-28)
1. Where the action lives: a button on the Missing card only.
2. A different file (other edition, re-download): refused; "Reconnect anyway" is in the backlog
   (it would weaken D4, which is the learner's to change).
3. Automatic match on open: backlog; the manual button comes first.
4. The chosen file already has its own highlights: refused, no merge (both stay on disk).
5. Still with the learner at Gate 1: F-012 shows `done (review)`; Gate 1 waits until it is `done`
   or the learner says that is enough for a dependency.
6. D1 failure reason wording: Fable for the learner, 2026-11-28. AC-4's toast is the fixed text
   `Couldn't reconnect "book.pdf": a saved file couldn't be written. Its highlights and reading
   position are safe. Please try again.` (plan problem 1: F-000's save-failed sentence reads
   broken inside the toast and says something may be lost, which is not true here).

## Gate 1
Gate 1: ready (Fable for the learner, 2026-11-28). F-012 shows `done (review)` and becomes `done` when
the v0.4 gate closes; that does not block Gate 1. Build after v0.4 closes.

## Changed by F-057 (2026-12-26)
Relocate carries the book's shelves (`shelfIds` is one more field of the book file; tested by
`F057_AC8_relocateFolderAndHandWritten`). It runs in the shelves' queue, so no shelf change is written
while relocate writes the same book's file. When the new place already has a book file (for example a
shelf mark made there), that file is kept aside as before and the old book's data, with its shelves,
is written. A never-opened book has no Recent entry and can't be relocated: put it on its shelf again.
