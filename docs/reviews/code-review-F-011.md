# Code review: F-011 Library

## Round 1 — 2026-11-21
Verdict: APPROVED (0 blocking, 2 non-blocking)

Ordinary tier: no broken-code spot-check. Builder commit `9d23350` changed no test file (only
`src/**` non-test files); tester commits `14ba1ef`, `df87afd`, `a0b39fe` only touched tests and
e2e helpers. `df87afd` makes `waitForAllCovers` stricter (an empty list no longer counts);
`a0b39fe` drops that wait from the UI test, whose last step shows only an empty folder (with
the stricter helper that wait could never pass). Neither weakens an assertion.

### Checks
| Check | Result |
|---|---|
| build | pass (only the old lucide-react "use client" warnings) |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass: 86 files, 702 tests |
| e2e (library, library-covers, library-open, library-security, open-ui, open-book, reopen, settings, saved-files, navigation, zoom-input) | pass: 73 of 73 (4.0 min). The `@slow` memory test (AC-2 part 2) runs at the release gate |
| check-ac F-011 | pass: all 5 ACs have a test |
| check-pins | pass |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `library-folders.test`, `library-scan.test` (case, subfolders, sort, depth, hidden), `library.test` (add twice, 20 limit), e2e `F011_AC1_*` (empty state, sorted cards, `settings.json`, restart) | |
| AC-2 | yes | `covers.test` (stamp, tmp then rename, old stamps deleted), `cover-queue.test` (one at a time, cancel), `pdf-api.test` (fit, canvas freed, doc destroyed, loaded count), e2e `F011_AC2_*` (shimmer then covers, `maxLoadedAtOnce` 1, no reads on second show and after restart, replaced file) | Memory part `@slow`, release gate |
| AC-3 | yes | `app-events.test`, `modal-store.test`, `library-store.test`, `library-keys.test`, e2e `F011_AC3_*` (click and Enter, Ctrl+L / Escape / button in both directions, keys and wheel blocked, pages not redrawn, card over a book, 640 × 480 toolbar) | `Ctrl+F` / `Ctrl+Shift+C` can only be checked as "nothing opens" until F-013/F-014 (plan problem 6) |
| AC-4 | yes | `library-scan.test` (nested, unreachable), `library.test` (remove patches only the list), e2e `F011_AC4_*` (Rescan, remove folder with byte-identical tree, missing folder message, nested folders) | |
| AC-5 | yes | `library.test` (every channel × unlisted / `..` / junction-style / non-string, 128 MiB with injected stat, WebP magic and size, log lines without paths), `allow-list.test`, `library-folders.test` (not page-writable), e2e `F011_AC5_*` (error covers and F-001 messages, bad bridge calls with settings and covers unchanged, a real junction, `main.log` with no folder or book path) | |

### Security and limits (what the brief asked to check)
- `libraryFolders` is main-only: in `fields` but not in `rendererFields` in both variants of
  `src/main/saved/app-files.ts`. Only `library:add-folder` (main's dialog, or the test-mode stub)
  and `library:remove-folder` write it. Folder add and remove run one after another
  (`inFolderQueue`).
- Every handler in `src/main/ipc/library-ipc.ts` checks `event.sender === win.webContents`;
  every path argument goes through `listedPath` (string, then an exact match against the latest
  scan's set plus `extraPaths`) before any disk access. Refusals log
  `[library] <channel> refused: <reason>` with no path. Only the newest scan replaces the
  allow-list (sequence number).
- The scan `lstat`s every entry and skips links and junctions, so a file behind a junction is
  never in the allow-list (e2e uses a real junction).
- `library:read` refuses a file over 128 MiB before reading (`stat`), and `readBook` checks
  `maxBytes` again after reading (a file that grew). The rejection becomes the `unreadable`
  cover.
- `library:save-cover`: `isWebp` checks for a `Uint8Array` of 12 bytes to 512 KB with `RIFF`/`WEBP`.
  Main builds the name from the book key and its own `stat`; the page never sends a name.
- `library:remove-folder`: must be a string equal by `folderKey` to a listed entry, else refused
  `unknown-folder`. It touches no file.
- Memory: covers are made one at a time (each new queue waits for the cancelled one to settle),
  on a detached canvas capped at 320 × 480 device pixels and zeroed in `finally`, with
  `doc.destroy()` always run. Cover images decode only for cards in or next to the view, and
  their `blob:` URLs are revoked. The queue is dropped on hide and on a new scan.
- Modal owners: `setModalOpen(open)` without an owner is still the `'dialog'` owner, so F-022's
  dialog and F-006's test hook behave as before. The input map still reads the `modalOpen`
  boolean. `Ctrl+O` and `Ctrl+L` ignore only the library's own flag. Escape over the library
  does nothing while Settings is open, and does nothing when go-to-page already handled the press
  (`defaultPrevented`).
- Shared files are kept small for Team A: `toolbar.tsx` gets an `afterOpen` slot and tighter
  gaps below 800 px; `app.tsx` gets about 10 lines (`LibraryButton`, plus `LibraryOver` wrapping
  `BookView`); `app-events.ts` gets two key blocks and a changed Ctrl+O check.

### Findings
1. **Covers made for cards that left the view stay in memory until the next scan** (non-blocking)
   - Where: `src/renderer/src/features/library/index.ts:46-59, 77-80`;
     `library-card.tsx:65-87`
   - Problem: a card that is near the view adds its book to the queue. If the reader scrolls on,
     the queue still makes that cover, and its WebP bytes stay in `madeCoversStore` until the
     card comes back near the view or a new scan arrives. Scrolling quickly through a very large
     library can therefore make many covers that are off screen and keep them all in the
     renderer (up to 512 KB each, usually much less). The covers are already saved in `covers\`.
     No harm at normal library sizes; it matters only against F-024's 1 GB limit with thousands
     of books.
   - Suggested fix: drop a queued path when its card leaves the near zone, and/or keep made bytes
     only for cards that are near (the card can read the saved file through `libraryGetCover`
     later).
2. **A cached cover that can't be decoded shimmers forever** (non-blocking)
   - Where: `src/renderer/src/features/library/library-card.tsx:120-126`
   - Problem: the `<img>` has `onLoad` but no `onError`. If a cover file in `covers\` exists but
     doesn't decode, the card stays `loading` for the whole session and the cover is never made
     again. Unlikely, because writes are atomic and the bytes are checked as WebP.
   - Suggested fix: on `onError`, drop the image and add the book to the queue again (or give it
     the `unreadable` cover).

### Fixed since the previous round
- First round.
