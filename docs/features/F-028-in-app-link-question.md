---
id: F-028
title: In-app link question
release: v0.4
status: done (gate v0.4 passed 2026-11-28; Fable for the learner)
depends_on: [F-025, F-006, F-022, F-023]
---

## User story
As a reader who clicks a web link in a book, I want the "Open this link in your browser?" question
to look like the rest of the app (its theme, its buttons), so that the app doesn't turn into a
plain Windows box for one question, while a page or a PDF still can't open anything without my
click (advisor ADV-16; D15, principle 4).

## Scope
In:
- Replace F-025's native `dialog.showMessageBox` with a dialog drawn in the app's look, in a
  separate locked-down layer (a second `WebContentsView`) that the main page can't reach
- Keep every F-025 protection, and F-006's "dialog open" rule
- The D15 wording and the CLAUDE.md baseline amendment, written below as text that the main
  session applies when F-028 merges; this spec's round edits neither `ROADMAP.md` nor `CLAUDE.md`
- **Changes** (edited at Gate 2, as F-027 does):
  - F-025 AC-3 and AC-4 and their tests are replaced by F-028 AC-1, AC-2 and AC-4; the
    `dialog.showMessageBox` recorder is removed; the result type in `src/shared/ipc.ts` becomes
    `'shown' | 'rejected'`; the `shell.openExternal` recorder stays. The `link:open-external`
    interface and F-025's UI line "The confirmation is Electron's native message box" change
  - F-006's line "F-025's native message box blocks the window by itself"
  - `CLAUDE.md`'s Electron security baseline line "Every IPC handler accepts only the main
    window's `webContents` as sender" gets the amendment below (the learner approved it)
Out (goes to docs/backlog.md):
- Other questions or messages (they stay toasts or Settings)
- "Copy link", "always open links from this book", an allow-list of sites
- Opening `mailto:` and other schemes (F-025 AC-5 stays)

## Acceptance criteria
- AC-1: Given `links.pdf` page 1 in Light, Sepia and Dark, when I click the link to
  `https://example.com/`, then a dialog in the app's own look appears over the window with the
  title "Open this link in your browser?", the full address in a wrapping box, and the buttons
  "Cancel" and "Open"; its colours come from the theme's tokens (computed styles, read from the
  dialog view, match `tokens.md`); focus is on "Cancel", `Tab` goes Cancel → Open → back to
  Cancel, and the focus ring is visible; a 2,048-character address is shown in full with no
  overflow and no cut.
  (Changed by F-067, 2026-12-26: the question has Margin's colours and shape (F-058 AC-6): 4 px
  corners, an ink edge (white in Dark), a 2 px dashed focus ring.)
- AC-2: Given the dialog open (the test records `document.activeElement` of the page first), when
  I click "Open", then `shell.openExternal` is called exactly once with `https://example.com/`;
  when I click "Cancel", press `Escape` or click outside the dialog, then nothing opens; in all
  cases the dialog closes, focus returns to the same element that had it before the dialog opened,
  and the request log shows no request outside the app's own files (criterion 15). `Enter` on the
  focused "Cancel" cancels; `Enter` never opens unless I have moved focus to "Open"; an "Open"
  click at 100 ms after the dialog shows (fake clock in the unit test) does nothing and the dialog
  stays; `Escape` and "Cancel" work at 0 ms.
- AC-3: Given the dialog closed or open, when page script (the test runs it in the main page)
  calls every function the preload exposes, including `openExternal` with a different URL, then
  `shell.openExternal` is never called and the dialog, if open, still shows the first address.
  F-035's `searchWeb` is in the sweep: with junk arguments, and with valid arguments while the
  dialog is open, it opens nothing. A valid `searchWeb` call with the dialog closed is F-035's own
  path and is outside this AC. (changed by F-035)
- AC-4: Given `link:open-external` (now: ask to open) receives `file:///C:/Windows/win.ini`,
  `javascript:alert(1)`, `mailto:a@b.c`, `https://u:p@example.com/`, a non-string, or a string
  over 2,048 characters, then no dialog is shown, nothing opens, and one log line records the
  scheme and reason, not the URL; a second valid request while a dialog is open is ignored and
  logged, and the first dialog is unchanged.
- AC-5: Given the dialog open, then page keys, the wheel, zoom keys, `Ctrl+O` and `Ctrl+,` do
  nothing in the page behind it, and a key pressed in the same tick the dialog shows does nothing
  in the page; `webContents.sendInputEvent` into the main window while the dialog is open changes
  nothing; when the window is resized, maximized or put in full screen the dialog stays centred;
  when the book is closed or another book opens, the dialog closes without opening anything.
  `D` (F-036's meaning key) does nothing while the dialog is open (changed by F-036).
- AC-6 (unit, fake events): Given `link-dialog:decide` or `link-dialog:get` arrives from the main
  window's webContents, another frame, a stale (removed) view, with no `pending`, or (for
  `decide`) with a choice other than `'open'` or `'cancel'`, then nothing opens, `get` returns
  `null`, and `pending` is cleared only by a valid cancel or a valid open.

## Data and interfaces
- **Where the dialog lives (design):** a small second view (`WebContentsView`) added over the
  main window by main, loading its own page from the app's files, with its own minimal preload.
  It is a separate webContents, so page script in the main window can't touch its DOM, click it
  or type into it. It follows the Electron security baseline (sandbox, context isolation, no
  node, deny navigation and new windows, permissions denied, the `web-contents-created` guard)
- **Dialog page build:** a second electron-vite renderer entry (its own HTML and TypeScript file)
  and a second preload, bundled to one file so the sandbox can load it; both are located through
  the same app-files path helper as the main window's. The page gets the token CSS by importing
  the same stylesheet as the main app. Its production CSP is the baseline CSP, with no
  `wasm-unsafe-eval` (the page runs no PDF.js)
- **Theme (changed by backlog batch-19, 2026-12-25):** the question takes the theme the page
  shows. The renderer sends the shown theme with the request (both callers: a page link and a
  Contents entry); main accepts it only when it is a valid theme name (`isTheme`), and otherwise
  reads the theme from F-023's settings, once, at show time; if that fails it uses Light. Why: in
  the evening the shown theme can be F-043's evening theme or a toolbar pick, and a pick lives only
  in the page's memory, so main can't work it out alone. The value only chooses the colours; it is
  never part of the decision to open
- **Address text:** the page writes the address with `textContent`, never as HTML
- **Lifetime:** removing the view also closes its webContents (`webContents.close()`), so a
  question never leaks a process. Unit row: after cancel, the view is removed and closed
- **Navigation:** the view denies navigation and new windows; a unit row covers both handlers
- **Bounds:** main sets the view to the window's content area on show and again on `resize`,
  `maximize`, `unmaximize`, `enter-full-screen` and `leave-full-screen`; it is removed on close
- **Main enforces the modal state, not the renderer:** while `pending` exists, `before-input-event`
  on the main window's webContents calls `preventDefault()` for every key; the view covers the
  window for the mouse and wheel. Main calls `dialogView.webContents.focus()` on show and on the
  window's `focus` and `restore` events. `link-dialog:state` (main → renderer) still sets F-006's
  `modalOpen` as a second layer
- **IPC (renamed in the plan if needed):**
  - `link:open-external(url: unknown, shownTheme: unknown) → 'shown' | 'rejected'` (main window
    only): the same URL checks as F-025 (string, at most 2,048 characters, `new URL()`, `http:` or
    `https:`, no user name or password); on success main stores `pending = { url, theme, look }`
    (changed by F-058, 2026-12-25: `look` may be `'margin'`, checked by the same `isLook`; the
    question is then drawn in Margin: 440 px, a 1 px ink edge, no shadow, `Cancel` outlined and
    focused first, one filled ink button. Its behaviour and checks are unchanged)
    (`theme`: `shownTheme` when it is a valid theme name, else the saved theme; see Theme above),
    creates the view, and resolves `'shown'`. A missing or invalid `shownTheme` never rejects the
    request. The renderer never learns more and never sends an "open" message
  - `link-dialog:get() → { url, theme } | null` (dialog view only): main answers from `pending`;
    `null` when `pending` is empty
  - `link-dialog:decide(choice: 'open' | 'cancel') → boolean` (dialog view only; true when the
    answer was taken): `'open'` → `shell.openExternal(pending.url)` once; any other value is
    ignored (AC-6; aligned at merge 2026-11-27); a taken answer clears `pending` and
    removes and closes the view. The message carries no URL and no token
  - **Sender check on both dialog channels:** `event.sender === dialogView.webContents`,
    `event.senderFrame === dialogView.webContents.mainFrame`, and the frame's URL is the dialog
    page's own file. These two are the only handlers that accept the dialog view, and nothing
    else does; every other handler keeps "main window's webContents only"
- **Trusted input:** the decision comes only from a click or key on the dialog view's own
  buttons (`before-input-event` and button handlers live in that view). Main ignores
  `decide('open')` within 300 ms of the view being shown, so a key held down from the page can't
  land on "Open"; `decide('cancel')` is always accepted
- **Preload (main window):** `openExternal(url)` keeps its name; its result is `'shown' |
  'rejected'`. **Preload (dialog view):** `getLinkQuestion()`, `answerLinkQuestion(choice)`
- **Test hooks (main, test mode only):** the `shell.openExternal` recorder from F-025;
  `linkDialogState() → { open, url, focusedButton }`;
  `sendLinkDialogInput('tab' | 'enter' | 'escape' | 'click-backdrop' | 'click-open' |
  'click-cancel')` using `sendInputEvent` on the dialog view (so tests don't call the IPC channel
  directly, except AC-6's unit cases); computed styles are read by `executeJavaScript` on the
  view
- Nothing is saved by this feature

### D15 wording (approved by the learner 2026-11-26; the main session applies it to `ROADMAP.md` at merge)
> **D15 | External links in PDFs | Ask "Open this link in your browser?" in a dialog shown by the
> main process in a separate locked-down view the page can't reach; on "Open" the link opens in
> the system's default browser, from main only. The app never loads it itself | Trust rests on
> main holding the address, only the dialog view being able to answer, and tests proving it**

### CLAUDE.md baseline amendment (approved by the learner 2026-11-26; applied at merge)
In "Electron security baseline", the line "Every IPC handler accepts only the main window's
`webContents` as sender (check `fromPage`)" gains: "or the link-question layer, for its two
answers" (`link-dialog:get` and `link-dialog:decide`, which accept only the dialog view's
webContents, frame and page URL).

Trade-off: a native box can't be styled or scripted by anything in the app, so it is the safest
form by construction. The in-app form gives up that guarantee for a themed look and stays safe only
while main keeps the address, only the dialog view can answer, and tests keep proving it (AC-3,
AC-6). A compromised page can still ask for the dialog without a click, and so can it with
F-025's box: this matches F-025; the user still has to click Open.

## UI
- Follows the `ui-design` skill: the Settings dialog's style (F-022): native-looking `<dialog>`
  look with `--radius-lg` on `--surface-raised`, `--shadow` as in tokens, a dimmed backdrop; title
  in `--text-lg`, address in `--text-sm` on `--surface` with `--border`, wrapping with
  `overflow-wrap: anywhere`, scrolling inside its box after 6 lines
- Buttons: "Cancel" (secondary, focused first) and "Open" (the one primary violet button); no
  "Copy link"; `Tab` order Cancel → Open; `Escape` and a click on the backdrop cancel; focus
  returns to where it was before the dialog
- States: no loading (the address is ready when the view shows); error: none (a rejected request
  shows no dialog); opens and closes with a 150 ms fade, none with reduced motion
- Plain words: "This opens in your normal browser. Book Reader itself stays offline."

## Edge cases
- The window is minimised or loses focus while the dialog is open: it stays; main refocuses the
  view on `focus` and `restore`
- The user changes theme (`Ctrl+,` is blocked by AC-5, so only at start): the theme is taken once,
  when the question is asked
- The dialog view crashes or fails to load: main clears `pending`, removes and closes the view,
  logs one line, nothing opens, and the app shows a toast "Couldn't show the link question. The
  link was not opened."
- A very long address with no break points (2,048 `a` characters): wraps by character
- Right-to-left address text: `dir="ltr"` on the address box (a URL is left-to-right)
- A quit while the dialog is open: closes with the window, nothing opens
- Two clicks in quick succession: the second is ignored (AC-4)

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (dialog view's computed styles in three themes; focus order; 2,048-character address) | links.pdf |
| AC-2 | e2e (Open, Cancel, Escape, backdrop, Enter on each focus via `sendLinkDialogInput`; recorder calls; request log; same element refocused) + unit (Open at 100 ms ignored, cancel at 0 ms accepted, fake clock) | links.pdf |
| AC-3 | e2e (page script calls every preload function, with a different URL; recorder stays 0; first address still shown) | links.pdf |
| AC-4 | unit (URL check table, one pending at a time) + e2e (calls through the preload with bad inputs; no dialog) | none |
| AC-5 | e2e (page keys, wheel, zoom, `Ctrl+O` blocked; key in the same tick; `sendInputEvent` into the main window; resize and maximize; book change closes it) | links.pdf, two-pages.pdf |
| AC-6 | unit (both channels: main window's webContents, another frame, a stale view, no `pending`, bad choice; view closed after cancel; navigation and window-open denied) | none |

## Learner decisions (2026-11-26, after spec review)
Approved: the separate locked-down layer; Enter never opens (Cancel focused, opening needs a click
or Tab to Open); no "Copy link"; title "Open this link in your browser?"; the D15 change and the
CLAUDE.md baseline amendment ("or the link-question layer, for its two answers"), both applied by
the main session when F-028 merges. The spec review's findings are applied (round 1).
