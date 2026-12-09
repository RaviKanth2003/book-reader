# Spec review: F-001 Open a book

## Round 2 — 2026-11-20
Verdict: READY FOR APPROVAL (0 blockers, 3 should, 2 nice)
Decision (2026-11-20, learner): all round 1 and round 2 findings accepted and applied; status set to `ready`.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need from the product spec | pass | "open a PDF ... and get a clear explanation when a file can't be opened": F-001 in §5, criterion 11 |
| Every AC uses Given / When / Then and is observable | pass | AC-1 to AC-7: window title, button text, `showOpenDialog` options, messages from the table, open-book state through a test hook |
| No vague words in ACs | pass | exact messages in the table, exact drop message, exact title format |
| Error, empty and loading states covered where they apply | pass | empty AC-1, errors AC-4 and AC-5, notices AC-7, loading in UI with a test row (see finding 4) |
| Relevant edge cases listed | pass | spaces and punctuation, 61 MB file, `.PDF`, cancel, drop while loading |
| Both reading directions considered | n/a | no layout or navigation; the new book opens on page 1 in the current direction |
| Anything saved goes through F-000 | n/a | "Nothing is saved by this feature" |
| Keys, mouse, wheel checked against the input map | pass | "Input map" section: `Ctrl+O` at any time; the row exists in F-004's table |
| Page numbers stored as PDF page indexes | n/a | stores no position; new book starts at `currentPage: 1` |
| Out of scope is listed | pass | password entry, recent books, reopen on startup |
| Test plan maps every AC to a test type and a fixture | pass | all 7 rows; `not-a-pdf.pdf`, `corrupt.pdf`, `password.pdf`, `owner-password.pdf` are in "Still missing" and count as existing |
| Dependencies are `ready` or `done` | pending | F-000 and F-002 are `draft`; clears when the learner sets them `ready`. Not counted. The build order (F-002 before F-001) now matches `depends_on` |
| Open questions is empty | pass | "(none)" |

### Findings
1. **`Ctrl+O` is built before the code that owns the key map** (should)
   - Where: Input map ("`Ctrl+O` opens the file dialog at any time"); AC-1; F-004 `keyToAction`
   - Problem: F-001 is built before F-004, so `keyToAction` does not exist when AC-1 has to pass. The builder must invent a first key handler, and F-004 later has to replace it without breaking AC-1.
   - Suggested change: Add "F-001 adds a minimal global key listener for `Ctrl+O`; F-004 moves it into `keyToAction` (action `'open'`) and F-001's AC-1 test must still pass."
2. **"The book that is already open" has no comparison rule** (should)
   - Where: AC-6 "Choosing the book that is already open changes nothing"
   - Problem: Windows paths differ by case and by short names (`C:\Books\A.pdf` vs `c:\books\a.pdf`). D4 says identity is a normalized path, but normalization belongs to F-007. A builder compares raw strings or builds a normalizer.
   - Suggested change: "Same book means the same path compared case-insensitively after `path.resolve`; full identity rules come with F-007." Add a case to the AC-6 test.
3. **AC-5 and AC-6 start from "page 40" and a "test hook", neither defined** (should)
   - Where: AC-5 "Given a book is open at page 40"; AC-2 and Test plan "state read through a test hook"
   - Problem: No navigation exists when F-001 is built (F-004 is last), so the tester has no way to put a book on page 40, and the hook that reads the open-book state has no name. Each tester invents one.
   - Suggested change: Add to Data and interfaces: "The open-book state lives in a Zustand store; in test builds it is exposed as `window.__bookReaderTest = { getOpenBook(), setCurrentPage(n) }`" (the name is the planner's choice, but it must be written down once and reused by F-002's harness and F-003). F-004 must then say its `currentPage` is this same field (see the F-004 review).
4. **The 300 ms loading test is not tied to an AC** (nice)
   - Where: Test plan row "UI"
   - Problem: `check-ac` only looks for AC ids in test names, so a test named for "UI" is not counted and could be named anything.
   - Suggested change: Put it under AC-2 ("...and while a read takes longer than 300 ms a loading indicator with the file name is shown") or name the test `F001_AC2_loadingIndicator`.
5. **AC-6 bundles four behaviors and "destroyed" is an internal** (nice)
   - Where: AC-6
   - Problem: routes, same-book, race and destroy in one sentence; "previous document is destroyed" needs a spy. Acceptable as one table-driven test, as the spec is at 7 ACs.
   - Suggested change: Say "(`destroy` called once on the previous document, observed with a spy)".

### Fixed since the previous round
- 1 (circular dependency): fixed (`depends_on: [F-000, F-002]`; v0.1a build order F-002 before F-001)
- 2 (OpenResult, preload API, drops): fixed (`readBook`, `getDroppedFilePath`, `onOpenPath`; main reads only `.pdf` paths from known sources)
- 3 (`Ctrl+O` in the input map): fixed (Input map section; row in F-004). See finding 1 for the build-order wrinkle
- 4 (no Open control with a book open; "menu"): fixed (toolbar per D18; "menu" removed from the story)
- 5 (AC-1 bundled, dialog filter): fixed (AC-1 asserts the `showOpenDialog` filter)
- 6 (messages, `corrupt.pdf` reliability): fixed (message table with detector per row; `corrupt.pdf` definition in FIXTURES.md)
- 7 (AC-2 and AC-7 internals, races): fixed (title, page count and page 1; latest open wins; same book is a no-op). Test hook still undefined, see finding 3
- 8 (drop edge cases): fixed (case-insensitive extension, `.lnk`, folder, several files in AC-4)
- 9 (notices have no AC): fixed (AC-7)
- 10 (title polish): fixed

## Round 1 — 2026-11-20
Verdict: NEEDS CHANGES (4 blockers, 5 should, 1 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need from the product spec | pass | "open a PDF ... and get a clear explanation when a file can't be opened" matches F-001 in §5 and success criterion 11. The words "by menu" have no matching menu, see finding 4 |
| Every AC uses Given / When / Then and is observable | fail | AC-2 "the page count (65) is known to the viewer" is internal; AC-7 "the first book is closed" is internal (finding 7) |
| No vague words in ACs | fail | AC-5 "says it is damaged or not a PDF" gives no wording (finding 6) |
| Error, empty and loading states covered where they apply | pass with gaps | Empty: AC-1. Errors: AC-4, AC-5, AC-6. Loading: UI "longer than 300 ms" has no AC. Storage notices are in Scope but no AC shows them (finding 9) |
| Relevant edge cases listed | pass | spaces and punctuation, large file, deleted or locked file, folder drop, cancel. Missing cases are in findings 7 and 8 |
| Both reading directions considered | n/a | no layout or navigation; the new book opens in the current global direction (F-003) |
| Anything saved goes through F-000 | n/a | "Nothing is saved by this feature" |
| Keys, mouse, wheel checked against the input map | fail | `Ctrl+O` is used in Scope and AC-1 but is not in F-004's input map and the spec does not mention the map (finding 3) |
| Page numbers stored as PDF page indexes | n/a | stores no position; the new book should start on page 1 (finding 7) |
| Out of scope is listed | pass | password entry, recent books and library, reopening on startup |
| Test plan maps every AC to a test type and a fixture | pass | all 7 mapped; `corrupt.pdf`, `not-a-pdf.pdf`, `password.pdf`, `owner-password.pdf` are listed under "Still missing" and count as existing. See finding 6 for a fixture risk |
| Dependencies are `ready` or `done` | pending | F-000 is `draft`; clears when the learner sets F-000 to `ready`. Not a defect in this spec, not counted. See also finding 1 |
| Open questions is empty | pass | "(none)" |

### Findings
1. **Circular dependency: error detection needs F-002, which depends on F-001** (blocker)
   - Where: `depends_on: [F-000]`; Data and interfaces ("Loading the bytes into PDF.js happens in the renderer (F-002's pipeline); the open flow reports `pageCount` once PDF.js has parsed the document"); AC-2, AC-5, AC-6
   - Problem: `pageCount`, the `damaged` result and the `password` result can only come from PDF.js (`loadDocument` in F-002), but F-002 declares `depends_on: [F-001]` and the build order is F-001 then F-002. So F-001 cannot be built or tested as written; the tester would need `loadDocument` before it exists.
   - Suggested change: Move the PDF.js parse step into F-001's scope as a minimal `pdf/loadDocument(bytes)` wrapper (the same function F-002 specifies, with the safe options), and say F-002 extends it with rendering; or reverse the order so F-001 depends on F-002. Pick one and make `depends_on` and the release build order (`docs/releases/v0.1a.md`) agree. The learner decides which.

2. **OpenResult and the preload API don't match who does what** (blocker)
   - Where: Data and interfaces: "`OpenResult = { ok: true, path, fileName, bytes } | { ok: false, path, reason: 'not-pdf' | 'damaged' | 'password' | 'unreadable' }`" and "Main process reads the file and returns its bytes"
   - Problem: The main process only reads bytes, so it can only know `not-pdf` (by checking the `%PDF-` header) and `unreadable`. `damaged` and `password` are found in the renderer after PDF.js parses. The spec returns all four from one main-process result, so the builder must invent where the split is. Also missing:
     - A way to open a path that comes from a drop or from `onOpenPath`. The preload list has only `openBookDialog`, `onOpenPath`, `onStorageNotice`, nothing like `openPath(path)`.
     - How the renderer learns a dropped file's path. Under `sandbox: true` the path comes from `webUtils.getPathForFile(file)` in the preload; that function isn't listed.
   - Suggested change: Split in two. Main: `openBookDialog()` and `readBook(path) → { ok: true, path, fileName, bytes } | { ok: false, path, fileName, reason: 'not-pdf' | 'unreadable' }`. Renderer: `pdf/loadDocument` throws `damaged` or `password`, and the open flow turns both into the same message shape. Add `getDroppedFilePath(file) → string` to the preload API. State that main only reads a path that the dialog returned or the preload reported from a drop or second launch, and only if it ends in `.pdf` (case-insensitive), so a compromised renderer can't read arbitrary files.

3. **`Ctrl+O` is not in the shared input map** (blocker)
   - Where: Scope "Open with a button, `Ctrl+O`"; AC-1; `CLAUDE.md` "A feature that uses a key ... must check that table and update it in its spec"
   - Problem: F-004 owns the input map and doesn't list `Ctrl+O`; F-001 doesn't say it checked the map. Gate 1 requires the check. Not saying what `Ctrl+O` does while a book is open (AC-5 to AC-7 assume it works then) also leaves a gap.
   - Suggested change: Add a short "Input map" section to F-001 saying `Ctrl+O` opens the dialog at any time, also with a book open, and add the row `Ctrl+O | Open a book | Open a book` to F-004's table (F-004 needs the same change, see its review).

4. **No way to open a book while one is open, and "menu" is never defined** (blocker)
   - Where: User story "by menu, shortcut or drag-and-drop"; Scope "Open with a button"; UI (describes only the empty state); AC-5, AC-6, AC-7 ("Given a book is open, when I try to open ...")
   - Problem: The only button described is in the empty state, which disappears once a book is open. AC-5 to AC-7 start with a book open, so the builder must invent where the Open control lives then. "Menu" is in the user story and F-003 also says "the app's menu", but no spec says what the Electron application menu contains (default Electron menus also expose reload and DevTools, which a production app shouldn't).
   - Suggested change: Add to UI: "While a book is open, a small Open button sits in the top bar" (or say the control is a File > Open menu item, whichever the learner prefers), and state that the app menu is defined here: `File > Open...` (`Ctrl+O`), `File > Exit`, and a `View` item for reading direction (F-003); no reload or DevTools entries in production. Remove "menu" from the story if you don't want it.

5. **AC-1 bundles three behaviors and the dialog filter can't be seen by a test** (should)
   - Where: AC-1 "shows an empty state with an 'Open a book' button and the hint ..., and `Ctrl+O` opens the same file dialog as the button. The dialog shows PDF files only."
   - Problem: Empty state, shortcut and filter in one sentence. Playwright can't see a native dialog, and the test plan stubs it (AC-2), so "shows PDF files only" is not checkable as written.
   - Suggested change: "Given no book is open, when the app starts, then the window shows an 'Open a book' button and the text 'or drop a PDF here'; when I click the button or press `Ctrl+O`, then `showOpenDialog` is called with the filter `{ name: 'PDF', extensions: ['pdf'] }` and no other filter." Test: e2e for the text and the call, with the dialog stubbed to record its options. (Splitting AC-1 would give 8 ACs; keep it as one.)

6. **AC-4, AC-5 and AC-6 messages are not specified, and `corrupt.pdf` may not fail** (should)
   - Where: AC-4 (exact text given, good), AC-5 "says it is damaged or not a PDF", AC-6 "says password-protected PDFs aren't supported yet"; Edge cases `unreadable`; Test plan AC-5
   - Problem: AC-5 doesn't say which message goes with which file, so a test can't assert the wording; the `unreadable` message has no wording at all. Also, FIXTURES.md describes `corrupt.pdf` as "a truncated copy of a real PDF", and PDF.js often rebuilds a truncated file and opens it with fewer pages, so the file might not produce `damaged`. AC-4 also doesn't say how "isn't a PDF" is decided for a dropped file (extension, header, or both).
   - Suggested change: Give exact texts, for example `"<name>" isn't a PDF file.`, `"<name>" is damaged and can't be opened.`, `"<name>" is password-protected. Password-protected PDFs aren't supported yet.`, `"<name>" couldn't be read: <reason>.` Rewrite AC-5 as two tests: "when I try to open `not-a-pdf.pdf`, then the message is `"not-a-pdf.pdf" isn't a PDF file.`" and the same for `corrupt.pdf` with the damaged text. State the rule: a file is "not a PDF" if its first bytes aren't `%PDF-`; a drop of a non-`.pdf` extension is rejected by AC-4. Ask the fixture generator to make `corrupt.pdf` fail reliably in PDF.js (for example keep the header, cut the file in the middle of an object and damage the trailer) and note that in FIXTURES.md.

7. **AC-2 and AC-7 describe internals; new-book start and races are missing** (should)
   - Where: AC-2 "the page count (65) is known to the viewer"; AC-7 "the first book is closed and the new one opens in the same window"; Edge cases
   - Problem: A person or Playwright can't see "known to the viewer" or "closed". It is also unspecified which page a new book starts on (D16, page 1) and what happens if a second open arrives while the first is still loading, or the same book that is already open is chosen again. AC-7's test plan covers one route (two books), not all three routes in the AC.
   - Suggested change: AC-2: "...then the window title is '...' and the open-book state reports 65 pages and current page 1 (read through a test hook on the store)". AC-7: "...then the window title shows the new book's name, the previous book is no longer shown, and the new book is on page 1." Test plan: one e2e case per route (dialog, drop, second launch). Edge cases: opening while another open is loading -> the latest request wins and the earlier one is cancelled; opening the book that is already open -> reloads it from page 1 (or does nothing; pick one).

8. **Dropping files: smaller undefined cases** (should)
   - Where: AC-3, AC-4, Edge cases
   - Problem: A `.PDF` (upper case) name, a shortcut `.lnk` to a PDF, a drop while a dialog or a loading indicator is open, and a drop on the empty state versus on an open book are not covered. Dropping a folder is "treated as not a PDF", but it is still the AC-4 message "Drop one PDF file to open it." and that isn't said.
   - Suggested change: Edge cases: "extension check is case-insensitive; a `.lnk` is not a PDF; a folder gives the AC-4 message; a drop during loading is ignored". Add the folder case to the AC-4 test row.

9. **Storage notices have no AC and no test** (should)
   - Where: Scope "Showing storage notices from F-000"; UI "Errors and storage notices: non-blocking messages that stay until dismissed or replaced"; Test plan
   - Problem: F-000 delegates showing notices to this feature (F-000 Data and interfaces), but nothing here tests that a notice appears, can be dismissed, or that a new one replaces the old. A recovered corrupt `settings.json` (success criterion 14) depends on it.
   - Suggested change: Merge AC-5 and AC-6 into one AC ("when I try to open `corrupt.pdf`, `not-a-pdf.pdf` or `password.pdf`, then a message names the file and gives the reason from the table below, and the open book stays at the same page") and use the freed slot: "AC-7: Given the main process sends a `storage:notice` of kind `recovered`, when the window is open, then a message with that text is shown and stays until I dismiss it." Renumber the rest.

10. **Small polish** (nice)
    - Where: UI; AC-2
    - Problem: The window title with no book open isn't given; the title drops the `.pdf` extension ("Dr_Walpola_Rahula_What_the_Buddha_Taught — Book Reader") without saying so as a rule.
    - Suggested change: "With no book open the title is 'Book Reader'. The title is the file name without `.pdf`." The 300 ms loading indicator in UI can be tested with a large file stubbed to read slowly; mention it in the test plan or mark it manual.

### Fixed since the previous round
- First round; nothing to compare.
