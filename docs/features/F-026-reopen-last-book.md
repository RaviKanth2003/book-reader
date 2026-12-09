---
id: F-026
title: Reopen the last book at the last page (a normal start opens the Library)
release: v0.1b
status: done
depends_on: [F-023, F-001]
---

## User story
As a reader of long books in long evening sessions, I want the app to start at the Library with the
book I was reading first in Recent, so that one click carries me on at the page where I stopped
instead of finding the file and remembering the page number (gap report 2026-11-21 finding 2, D20).
Changed 2026-11-22, learner; built in batch-5: a normal start opens the Library, not the book.

## Scope
In:
- `session.json` → `lastBook` (release doc "Saved-data contract"): saved whenever the open book
  or its current page changes
- On start (changed 2026-11-22, learner; built in batch-5): the Library opens and nothing is
  reopened; the last book is first in Recent and opens at its saved page from its card, through
  F-001's open flow. A PDF passed on the command line still opens that book; a second launch with
  a PDF is unchanged
- v0.2 upgrade: at start main copies a v0.2 `lastBook` page into the book's own books file and
  lists the book first in Recent
- A file that is missing, unreadable, damaged, password-protected or changed since last time
- Backlog items for this feature (F-001 polish, code-review-F-001.md round 2): (1)
  `F001_ui_loadingDoesNotCoverHeading` asserts the heading is visible before the slow open; (2)
  a second open during a slow open switches the loading indicator to the new file at once
  instead of flashing the empty state; (3) focus returns to "Open a book" when the empty state
  comes back after a failed open; (4) the `checkBookPath` doc comment lists the
  rooted-without-drive rule
Out (goes to docs/backlog.md):
- Recent books and per-book positions (F-012, v0.3)
- Remembering the direction (F-022 default, F-021 per book) or the zoom per book
- "Relocate book…" for a moved file (backlog)
- Opening a PDF passed on the first launch's command line ("Open with", F-018)

## Acceptance criteria
- AC-1: Given `DeepWork.pdf` open on page 120 for at least 1 s, when the app process is killed
  and started again, then the Library shows with `DeepWork.pdf` first in Recent and no book open, and when I click that card, `DeepWork.pdf` is open, the current page is 120, the spread containing
  page 120 is shown, and the title is "DeepWork — Book Reader"; the same holds after a normal
  close (also one made right after the last page turn), and after reaching page 120 by `→` or
  go-to; when the page was reached with `End` (then `Home`), the reopened page is the one `End`
  (then `Home`) reached. Learner decision 2026-11-21 (F-026 plan spec problem)
- AC-2: Given a book was open last time, when the app starts normally, then the Library is shown,
  no book opens, and neither the empty state ("Open a book") nor a loading indicator appears;
  when I click the first Recent card and the read takes longer than 300 ms, then the loading
  indicator with the file name is shown and the book opens at its saved page.
- AC-3: Given `lastBook` points to a file that is now missing, when the app starts, then the start
  screen is shown (F-012's Recent row with the book's "Missing" card when it has any recent book;
  learner decision 2026-11-22, backlog batch-1/2; otherwise the empty state) with no message; when I click the Missing card, F-001's message `"<file name>" couldn't be read. It may have been moved,
  deleted or opened by another program.`; `lastBook` is kept unchanged, so the next start tries
  again; a file that is now damaged, not a PDF or password-protected shows F-001's message for
  that case in the same way.
- AC-4: Given `lastBook` points to a path whose file was replaced by another PDF (fingerprint,
  page count or file size differ), when the app starts and I click its Recent card, then that file opens at page 1 and the
  toast says `"<file name>" has changed since you last read it, so it opened at the first page.`;
  `lastBook` then holds the new file's fingerprint and page.
- AC-5: Given `java precisely.pdf` was the last book, when I open `Build+Your+API+with+Spring.pdf`
  (any route) and go to page 50, then after a restart `Build+Your+API+with+Spring.pdf` is first in Recent and opens at
  page 50 from its card; given there is no `session.json`, or `lastBook` is `null` or invalid, when the app
  starts, then the empty state is shown with no message.

## Data and interfaces
- `lastBook = { path, page, pageCount, fingerprint, fileSize } | null` with the validation rules in
  the release doc; written only through `patchSaved('session', { lastBook })`
- **When it is saved:** when a book opens (page 1, or the reopened page), and 300 ms after the last
  change of `currentPage` (a burst of page turns makes one save). A pending save is flushed when
  the window closes (learner decision 2026-11-21, spec-review-F-026 finding 2). A failed open
  never changes it
- **Main side:** `saved:patch` accepts `lastBook.path` only if it is in F-001's book-access list.
  At startup, after loading `session.json`, main adds a valid `lastBook.path` to that list, so
  `readBook` may read it
- **Renderer start flow** (changed 2026-11-22, learner; built in batch-5): a normal start opens nothing and shows the Library; `lastBook` only orders Recent. `opener.reopen(lastBook)` runs when I click the card (once F-005 exists, its settings store is filled before the start, see F-005 Data): the F-001
  open flow with the target page; after `loadDocument`, compare `fingerprint`, `pageCount` and
  `fileSize` (`bytes.byteLength` before the bytes are handed to PDF.js) → equal: set
  `currentPage = page`; different: page 1 plus AC-4's toast
- If the reader opens another book while the reopen is still loading, the newer open wins
  (F-001 AC-6) and no AC-4 toast appears
- A pure function `reopenTarget(saved, opened) → { page, changed: boolean }` (unit-tested)
- The direction and zoom for the reopened book follow the release doc's "Opening a book" rule
  (left to right and fit spread until F-022 and F-006 exist)

## UI
- While opening from Recent: the reading area shows only `--reading-bg` for up to 300 ms, then F-001's
  loading indicator; never the empty state (AC-2)
- Messages are toasts in F-001's stack (bottom-right, stay until dismissed)
- Follows the `ui-design` skill

## Edge cases
- The file is on a removable drive that isn't connected: missing (AC-3); it opens again once the
  drive is back
- The file is locked by another program: "couldn't be read" (AC-3)
- `session.json` read-only (newer version): reopen works; page changes are remembered only for
  this session (F-023)
- The saved page is valid for the old file but larger than the new file's page count: handled by
  AC-4 (page count differs)
- A second launch with a PDF path arriving during the reopen: latest wins (F-001 AC-6)
- Right-to-left: the page number is stored, not a spread (D16), so the direction never matters

## Test plan
e2e tests relaunch with the same `--user-data-dir`. Books used for AC-3 and AC-4 are copied into
the test's temp folder first, so the test can delete or replace them.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (go to 120, wait 1 s, kill the process, relaunch; normal close; one route per run; turn a page and close at once, then relaunch: the new page is shown) | DeepWork.pdf |
| AC-2 | e2e (slow read stubbed with `setReadDelay` before the reopen; the empty state never appears) | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf |
| AC-3 | e2e (copy deleted before relaunch; `lastBook` still in `session.json`); unit (damaged, not-PDF, password mapped to F-001's messages) | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf copy, corrupt.pdf, not-a-pdf.pdf, password.pdf |
| AC-4 | unit (`reopenTarget` table) + e2e (copy replaced by `one-page.pdf` under the same name before relaunch) | java precisely.pdf copy, one-page.pdf |
| AC-5 | e2e (switch books, relaunch); unit (invalid `lastBook` → null) | java precisely.pdf, Build+Your+API+with+Spring.pdf |
| Backlog (1)–(3) | e2e in `open-ui.spec.ts` | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf |

## Open questions
(none)
