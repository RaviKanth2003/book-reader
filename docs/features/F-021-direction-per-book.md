---
id: F-021
title: Reading direction per book
release: v0.3
status: done (gate v0.4 passed 2026-11-28; Fable for the learner)
depends_on: [F-012, F-022, F-003]
---

## User story
As a reader of right-to-left books, I want the reading direction I set for a book to be
remembered for that book, so that it always opens the right way without my switching it again,
even when the PDF doesn't say its own direction (product spec §5 v0.3 F-021; D12).

## Scope
In:
- `books\<key>.json` → `direction: 'ltr' | 'rtl' | null` (release doc "Saved-data contract"),
  written by `book-state:set-direction`
- The toolbar's reading-direction toggle (F-003) saves its choice for the open book (release doc
  open question 3)
- The direction rule on every open route: saved direction → the PDF's hint → `defaultDirection`
  (F-022's `directionForBook` gains a first argument)
- Changing F-022 AC-4's last clause and its test deliberately, and F-022's and F-003's wording, at
  this feature's Gate 2 (release doc "Earlier specs these features change")
Out (goes to docs/backlog.md):
- A "forget the saved direction" control (toggling back to the other direction is enough)
- Per-book zoom (release doc open question 5)
- Setting a direction from the library without opening the book

## Acceptance criteria
- AC-1: Given `defaultDirection` "Left to right" and `DeepWork.pdf` open (no hint), when I switch
  the toolbar toggle to "Right to left", then `books\<key>.json` holds `"direction": "rtl"`; when I
  open `java precisely.pdf`, then it opens left to right; when I open `DeepWork.pdf` again (file
  dialog or library card), then it opens right to left and `←` moves forward (criterion 5); after a
  restart where F-026 reopens `DeepWork.pdf`, it is right to left.
  (Changed by F-067, 2026-12-26: the direction buttons are in the View menu; each carries the
  tooltip `Reading direction (remembered for this book)`.)
- AC-2: Given `rtl.pdf` (hint `/R2L`) opened right to left, when I switch it to "Left to right" and
  open it again, then it opens left to right (the saved choice beats the hint); given
  `defaultDirection` "Right to left" and `DeepWork.pdf` saved as `ltr`, then it opens left to right;
  a book never toggled still follows F-022's rule (hint, then default).
- AC-3: Given `DeepWork.pdf` saved as `rtl` and its copy replaced by `one-page.pdf` under the same
  name, when it is opened, then the saved direction isn't used (the default applies); given its
  `books\` file with `schemaVersion` 999, when I switch the toggle, then the direction changes for
  this session and the file is unchanged; when `book-state:set-direction` receives a `bookKey`
  not loaded in this session, a direction other than `'ltr'` or `'rtl'`, or a non-string, then it
  rejects, nothing changes, and one log line names the field and reason.

## Data and interfaces
- **`book-state:set-direction(bookKey, direction)`** (main): checks the key belongs to a book
  loaded in this session and `direction` is `'ltr'` or `'rtl'`; `patch({ book, direction })`
  through F-012's per-book queue (a `changed` book first runs F-007 AC-4's steps, as F-012's first
  page save does); returns `{ direction, readOnly }`. F-023's default `patch`: a failed save keeps
  the memory change and gets F-012's `save-failed` toast (once per book per session)
- **`book-state:load`** returns `direction` (`null` when `changed` or never set)
- **Rule** (pure, `lib/direction.ts`): `directionForBook(saved, hint, defaultDirection) → 'ltr' |
  'rtl'` = `saved ?? hint ?? defaultDirection`; F-022's two-argument callers move to it. The open
  flow applies it once the document and the book state have loaded, before the first spread
  (release doc "Opening a book"), on every route including F-026's reopen
- **Toggle** (F-003's component): on a click that changes the direction, sets the direction store
  at once (no visible delay), then calls the preload's `setBookDirection(bookKey, direction)`; a
  rejection leaves the store as it is for this session and logs one line. With no book open the
  toggle stays hidden or disabled as today
- **Preload:** `setBookDirection(bookKey, direction)`
- Nothing else is saved; `defaultDirection` stays F-022's

## UI
(Changed by F-061, 2026-12-25: in the Margin look `Left to right | Right to left` is a group in the rail's View menu; same function and the same saved field.)

- No new controls. The toggle's tooltip becomes "Reading direction (remembered for this book)"
- Follows the `ui-design` skill

## Edge cases
- Toggling several times quickly: each click patches; the per-book queue keeps the last one
- A book whose hint is `/L2R` with a saved `rtl`: right to left
- `defaultDirection` changed later in settings: books with a saved direction keep it; others
  follow the new default on their next open (F-022 AC-3 unchanged)
- The same book by two spellings: one saved direction (F-007's key)
- Toggling while the book is still loading: the toggle acts after the open flow has set the
  direction (it isn't shown before the first spread)
- Single-page mode, zoom, panels: direction behaves as in F-003, F-004 and F-006

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`directionForBook` table: saved, hint, default) + e2e (toggle, file content, reopen by dialog and card, `←` forward, relaunch) | DeepWork.pdf, java precisely.pdf |
| AC-2 | e2e (F-022 AC-4's changed clause; default RTL with saved `ltr`; an untoggled book) | rtl.pdf, DeepWork.pdf |
| AC-3 | unit (IPC check table) + e2e (replaced copy; `schemaVersion` 999 file written before launch, bytes compared; bad calls through the preload) | DeepWork.pdf copy, one-page.pdf |

## Open questions
(none; release doc open question 3 decides that the toggle saves)

## Changed by F-070 (2026-12-26)
The saved `direction` has a second, read-only reader: the Library scan (F-060's `positions`), for the
open book in the Margin Library. Nothing here is written by it.
