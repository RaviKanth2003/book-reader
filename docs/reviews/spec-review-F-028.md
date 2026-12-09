# Spec review: F-028 In-app link question

## Round 1 — 2026-11-26
Verdict: NEEDS CHANGES (5 blockers, 5 should, 2 nice)

### Security verdict (the question asked)
The core idea holds: a separate sandboxed webContents that only main can answer keeps the "page can't fake or confirm it" promise, and main keeps the URL, so the renderer never sends an address back. But the spec does not yet keep every protection the native box gave for free:
- The native box was modal to the OS window. A `WebContentsView` is not: keyboard focus and input can still reach the main page, and F-006's `modalOpen` arrives later by an async message (findings 3, 4).
- CLAUDE.md says every IPC handler accepts only the main window's webContents; the spec adds two handlers that accept another sender and checks it only "by id" (finding 2).
- The dialog page is new attack surface (address rendering, CSP, second entry and preload, leaking webContents) and the spec leaves it to the builder (finding 4).
- The "trusted click" guard also blocks Cancel (finding 6).

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | ADV-16; principle 4, D15; theme consistency |
| Every AC Given / When / Then and observable | fail | AC-3 sends channels "from the main page's webContents", which the preload cannot do (finding 5); AC-2 "focus returns to the link" has no focusable link (finding 1) |
| No vague words | pass | "about 6 lines" in UI is the only soft number |
| Error, empty, loading states | pass | UI "States"; Edge cases "crashes or fails to load" |
| Edge cases listed | pass | minimise, crash, quit, double click, long address, RTL |
| Both reading directions (D12) | n/a | no layout or navigation change; the dialog is centred over the window |
| Saved data through F-000 | n/a | "Nothing is saved by this feature" |
| Keys, mouse, wheel against input map | pass | AC-5 lists the keys blocked; Enter, Escape, Tab stay inside the dialog |
| Page numbers (D16) | n/a | no page numbers |
| Out of scope listed | pass | Scope "Out" |
| Test plan maps every AC to type and fixture | pass | links.pdf and two-pages.pdf are in FIXTURES.md; but the hooks cannot drive some ACs (finding 7) |
| Dependencies ready or done | pass | F-025, F-006, F-022, F-023 are all `done` |
| Open questions empty | fail | four open questions (finding 8) |

### Findings
1. **"Focus returns to the link" cannot be done** (blocker)
   - Where: AC-2; UI "focus returns to the link"
   - Problem: F-025's link areas are transparent and mouse-only (keyboard access to links is out of scope there). There is no focused link to return to; the builder would guess.
   - Suggested change: "focus returns to where it was before the dialog opened (`document.activeElement` is the same element as before the click; the test records it first)". Drop the word "link".

2. **Sender check is weaker than the baseline and breaks a CLAUDE.md line** (blocker)
   - Where: Data and interfaces, `link-dialog:decide`, "Every other handler keeps..."
   - Problem: CLAUDE.md baseline: "Every IPC handler accepts only the main window's `webContents` as sender". The spec adds two handlers that accept another sender, is silent about CLAUDE.md, and checks only "the dialog view's webContents (by id)": no frame check, and `get` has no pending check after clearing.
   - Suggested change: (a) add to the "Changes" list: CLAUDE.md's baseline line is amended by the learner at Gate 2 ("except `link-dialog:get` and `link-dialog:decide`, which accept only the dialog view"). (b) Both handlers check `event.sender === dialogView.webContents`, `event.senderFrame === dialogView.webContents.mainFrame`, and that the frame URL is the dialog page's own file. (c) `get` returns `null` when `pending` is empty. (d) Unit rows: the main window's webContents, another frame and a stale view are rejected on both channels.

3. **Not modal: the page can still receive keys; AC-5 depends on an async renderer flag** (blocker)
   - Where: AC-5; "Modal flag"; F-006 line "native message box blocks the window by itself"
   - Problem: the native box took all input from the window. Now focus can stay in (or return to) the main page, and `link-dialog:state` reaches the renderer after the view appears; a key in that gap acts on the page. "Minimised or loses focus ... focus returns to it" is unspecified in main.
   - Suggested change: main enforces it, not the renderer. While `pending` exists, `before-input-event` on the main window's webContents calls `preventDefault()` for every key; the view covers the window for the mouse and wheel. Main calls `dialogView.webContents.focus()` on show and on the window's `focus` and `restore` events. Keep `modalOpen` as a second layer. Add to AC-5: "a key pressed in the same tick the dialog shows does nothing in the page".

4. **The dialog page itself is unspecified where it matters for security and build** (blocker)
   - Where: "Where the dialog lives"; `link-dialog:get() → { url, theme }`; Edge cases "theme is read once"
   - Problem: the builder would invent: (a) where `theme` comes from (the renderer must not send it); (b) how the second HTML page and second preload are built and located (electron-vite entries, a sandboxed preload bundled to one file) and how the page gets the token CSS; (c) the production CSP of the dialog page; (d) that the address is written with `textContent`, never HTML; (e) that removing the view also closes its webContents (`webContents.close()`), or each question leaks a process; (f) the navigation and window-open denial on the view, with a unit row; (g) bounds update on `resize`, `maximize`, `unmaximize` and full screen.
   - Suggested change: one bullet in Data and interfaces for each of (a) to (g). For (a): "main reads the theme from F-023's settings once, at show time; if that fails it uses Light".

5. **AC-3 cannot be run as written and bundles four checks** (blocker)
   - Where: AC-3
   - Problem: the main page has no `ipcRenderer` (the preload exposes named functions only), so "sends `link-dialog:decide` or any other channel from the main page's webContents" is not possible from page script; it is a unit test with a fake event. Synthetic events in the main page never reach another webContents, so that part passes trivially. "The address shown is the one main validated" repeats AC-4's second-request rule.
   - Suggested change: split (the spec stays at 6 ACs):
     - AC-3: Given the dialog closed or open, when page script calls every function the preload exposes (including with a different URL), then `shell.openExternal` is never called, and the dialog, if open, still shows the first address.
     - AC-6 (unit, fake events): Given `decide` or `get` arrives from the main window's webContents, another frame, with no `pending`, or with a choice other than `'open'`/`'cancel'`, then nothing opens and `pending` is cleared only by a valid cancel.
     Keep one e2e step: `webContents.sendInputEvent` into the main window while the dialog is open changes nothing.

6. **The 300 ms rule also blocks Cancel and Escape** (should)
   - Where: Trusted input; unit test "the 300 ms rule"
   - Problem: "Main ignores `decide` within 300 ms" ignores a cancel too, so an immediate `Escape` does nothing visible. Only `'open'` needs the guard.
   - Suggested change: "Main ignores `decide('open')` within 300 ms of the view being shown; `decide('cancel')` is always accepted." Add to AC-2: "an Open click at 100 ms (fake clock) does nothing and the dialog stays".

7. **Test hooks cannot drive Escape, backdrop, Enter or Tab** (should)
   - Where: Test hooks; Test plan AC-1, AC-2
   - Problem: `answerLinkDialog(choice)` clicks buttons only; AC-1 and AC-2 also need Tab order, Enter on each button, Escape and a backdrop click through real input.
   - Suggested change: add `sendLinkDialogInput('tab' | 'enter' | 'escape' | 'click-backdrop' | 'click-open' | 'click-cancel')` using `sendInputEvent` on the dialog view; `linkDialogState()` also returns `focusedButton`; computed styles are read by `executeJavaScript` on the view (main, test mode only).

8. **Open questions are not empty** (blocker, Gate 1)
   - Where: Open questions 1 to 4
   - Problem: Gate 1 needs an empty list; these are real learner decisions.
   - Suggested change: recommended answers: 1 no (Cancel default; Enter activates the focused button only); 2 leave "Copy link" out; 3 separate view; 4 title "Open this link in your browser?" and the D15 text with finding 11's fix. Then move the answers into the spec and delete the section.

9. **Existing F-025 tests and the return type change are not listed** (should)
   - Where: Scope "Changes"; Test plan
   - Problem: F-025's AC-3 and AC-4 tests use a `dialog.showMessageBox` recorder and the result `'opened' | 'cancelled' | 'rejected'`; they stop being valid. CLAUDE.md rule 5 forbids weakening a test, so replacing them must be explicit.
   - Suggested change: add to "Changes": "F-025 AC-3 and AC-4 and their tests are replaced by F-028 AC-1, AC-2 and AC-4; the `dialog.showMessageBox` recorder is removed; the type in `src/shared/ipc.ts` becomes `'shown' | 'rejected'`; the `shell.openExternal` recorder stays".

10. **Not in the v0.4 release doc** (should)
    - Where: `docs/releases/v0.4.md` build-order table and exit criteria
    - Problem: F-028 has no row, tier or order. CLAUDE.md lists F-025 as hard tier; this touches the same security surface.
    - Suggested change: add a row after F-027, tier hard (Opus), depends on F-025, F-022, F-006; run the F-025, F-022 and F-006 e2e specs with it.

11. **D15 proposal says "the main process draws"** (nice)
    - Where: Proposed D15 wording
    - Problem: main hosts the view; the page in the view draws. The consequence column should name the checks that now carry the trust.
    - Suggested change: "...in a dialog shown by the main process in a separate locked-down view the page can't reach..."; consequence: "Trust rests on main holding the address, only the dialog view being able to answer, and tests proving it".

12. **A compromised page can pop the dialog without a click** (nice)
    - Where: Trade-off paragraph
    - Problem: a page can call `openExternal(url)` with no user click and show the dialog for an attacker address at a moment of its choosing. This is true of F-025's box too; the 300 ms rule is the only help against a click that lands on "Open".
    - Suggested change: add one sentence: "this matches F-025; the user still has to click Open".

### Fixed since the previous round
- First review of this spec; nothing to compare.
