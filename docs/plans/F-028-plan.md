# Plan: F-028 In-app link question

Date: 2026-11-27 · Spec: `docs/features/F-028-in-app-link-question.md` (ready) · Release: v0.4
(order 4) · Tier: hard · Team C

## Spec problems

None blocks the work or needs a learner decision. These are the readings the plan takes; the
main session can confirm them at Gate 2.

1. **AC-6 vs "Data": a bad choice.** "Data" says `decide`: "anything else cancels; always clears
   `pending`". AC-6 says a choice other than `'open'`/`'cancel'` leaves `pending` alone ("cleared
   only by a valid cancel or a valid open"). The plan follows the AC (it is the test contract):
   a bad choice from the real dialog view is ignored and logged, the dialog stays. Both are safe
   (nothing opens either way).
2. **`decide` returns `boolean`, not `void`.** The page needs to know whether to play the 150 ms
   close fade: an "Open" inside the 300 ms guard is ignored and the dialog must stay. `true` =
   accepted, the view closes 150 ms later (`CLOSE_FADE_MS`); `false` = ignored. The boolean
   carries no URL or token.
3. **A second request while a dialog is open answers `'rejected'`** (the only "not shown" value
   of the new type), with one log line. Also while the previous view is still fading out.
4. **"The book is closed" (AC-5).** The app has no close-book action. The plan reads it as the
   main page reloading or its renderer process ending (`did-start-loading`,
   `render-process-gone` on the main webContents). "Another book opens" = a successful `book:read`
   (every open path ends there: dialog, drop, library, Recent, second launch, test hook).
5. **AC-3 vs AC-5.** Because a successful `book:read` cancels the question, page script that reads
   an allowed book closes the dialog. That is only a cancel (never an open), so it doesn't weaken
   D15. AC-3's test calls `readBook` with a path main refuses, so its "still shows the first
   address" holds.
6. **`--shadow` and a scrim don't exist as tokens.** `tokens.md` has only `--page-shadow`, and
   no dim/scrim colour (the settings dialog's `backdrop:bg-black/40` builds to no CSS, backlog
   line 49). The plan uses `--page-shadow` for the dialog and adds a `--scrim` token per theme
   (styles.css and a row in `tokens.md`, as F-014 added its search tokens): Light `#2B244066`,
   Sepia `#3E2F1C66`, Dark `#00000099`. AC-1 checks it with the other tokens.
7. **"Shown in full with no overflow and no cut" (AC-1) with "scrolling inside its box after 6
   lines" (UI).** Read as: the box's `textContent` is the whole address, nothing overflows
   sideways (`scrollWidth <= clientWidth`), the box scrolls vertically, and the dialog stays
   inside the window.
8. **The 300 ms guard starts when the view's page has loaded** (`did-finish-load`, the moment it
   can be seen), not when the view is created. Before that, "Open" is ignored too.

## 1. Summary

A web link click still goes to main over `link:open-external`. Main checks the URL as F-025 does,
stores `pending = { url }`, adds a transparent `WebContentsView` over the main window's content
area, and answers `'shown'`. The view loads its own page (`link-dialog.html`, own sandboxed
preload) that asks main for `{ url, theme }` and draws a themed dialog: "Cancel" (focused) and
"Open". Only that view's main frame can answer. Main opens the browser only on a valid `'open'`,
at least 300 ms after the page loaded. While the question is open, main blocks every key to the
main page (`before-input-event`), the view covers the window for the mouse, and the page sets
F-006's `modalOpen` from `link-dialog:state`. The native message box is gone.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `electron.vite.config.ts` | changed | Renderer: second input `link-dialog.html`. Preload: inputs `index` and `link-dialog`, `build.isolatedEntries: true` (each preload one standalone file for the sandbox) |
| `src/renderer/link-dialog.html` | new | The dialog page; meta CSP = the baseline without `'wasm-unsafe-eval'` |
| `src/renderer/src/link-dialog/main.tsx` | new | Entry: fonts, `styles.css`, the theme, mounts `LinkDialog` |
| `src/renderer/src/link-dialog/link-dialog.tsx` | new | The dialog (title, address box, Cancel/Open with `Button`), its keys and the fade |
| `src/preload/link-dialog.ts` | new | Exposes `window.linkQuestion` (`getLinkQuestion`, `answerLinkQuestion`) only |
| `src/main/link-question/link-question.ts` | new | The state machine: `pending`, sender checks, guard, close fade, cancel. Deps injected (Node-testable) |
| `src/main/link-question/dialog-view.ts` | new | Electron glue: creates, sizes, focuses, guards and destroys the `WebContentsView` |
| `src/main/ipc/link-ipc.ts` | rewritten | Registers `link:open-external`, `link-dialog:get`, `link-dialog:decide`; the main page's `before-input-event`; reload/crash cancel; sends `link-dialog:state`. No `dialog` import |
| `src/main/ipc/book-ipc.ts` | changed | Option `onBookRead?(): void`, called after a successful read |
| `src/main/window.ts` | changed | Export `lockZoom` (reused for the view) |
| `src/main/index.ts` | changed | Wires the above; the theme from `files.settings`; new test hooks |
| `src/shared/ipc.ts` | changed | Channels, `OpenExternalResult`, `LinkChoice`, `LinkQuestionData`, `LinkQuestionApi`, `onLinkQuestion` |
| `src/shared/e2e.ts` | changed | `MainTestHook` additions (section 3) |
| `src/preload/index.ts` | changed | `onLinkQuestion(callback)` |
| `src/renderer/src/env.d.ts` | changed | `Window.linkQuestion?: LinkQuestionApi` |
| `src/renderer/src/features/links/link-question-state.ts` | new | `link-dialog:state` → `modalOpen` owner `'link-question'`, focus return |
| `src/renderer/src/main.tsx` | changed | Starts `startLinkQuestionState` |
| `src/renderer/src/styles.css`, `.claude/skills/ui-design/tokens.md` | changed | `--scrim` token, `--color-scrim` mapping (Spec problems 6); `--animate-fade-out` (150 ms, next to `fade-in`) |
| `docs/backlog.md` | changed | Remove line 94 (ADV-16, now F-028) at merge |

Tests (tester): section 5. `e2e/helpers/links.ts` loses the message-box stub (keeps the
`shell.openExternal` recorder, now `stubOpenExternal(app)`), gains the dialog helpers.

## 3. Interfaces

```ts
// src/shared/ipc.ts
IpcChannel.linkOpenExternal = 'link:open-external'   // main page → main (invoke), (url: unknown) → OpenExternalResult
IpcChannel.linkDialogGet = 'link-dialog:get'           // dialog view → main (invoke), () → LinkQuestionData | null
IpcChannel.linkDialogDecide = 'link-dialog:decide'     // dialog view → main (invoke), (choice: unknown) → boolean
IpcChannel.linkDialogState = 'link-dialog:state'       // main → main page (send), payload: boolean (open)
export type OpenExternalResult = 'shown' | 'rejected'
export type LinkChoice = 'open' | 'cancel'
export interface LinkQuestionData { url: string; theme: Theme }
export interface LinkQuestionApi {                     // window.linkQuestion, dialog view only
  getLinkQuestion(): Promise<LinkQuestionData | null>
  answerLinkQuestion(choice: LinkChoice): Promise<boolean>
}
// BookReaderApi (main page)
openExternal(url: string): Promise<OpenExternalResult>
/** Main's link-dialog:state; plain ipcRenderer.on (no outbox: a dialog only follows a click). */
onLinkQuestion(callback: (open: boolean) => void): () => void

// src/main/link-question/link-question.ts
export const OPEN_GUARD_MS = 300
export const CLOSE_FADE_MS = 150
export const LINK_QUESTION_FAILED = "Couldn't show the link question. The link was not opened."
/** The parts of an IpcMainInvokeEvent the checks read. */
export interface DialogSenderEvent { sender: unknown; senderFrame: unknown }
export interface DialogView {
  readonly webContents: Pick<WebContents, 'focus' | 'isDestroyed' | 'executeJavaScript' | 'sendInputEvent'> & { readonly mainFrame: unknown }
  /** Removes the view from the window, drops its window listeners, closes its webContents. Safe twice. */
  destroy(): void
}
export interface DialogViewEvents { ready(): void; failed(reason: 'crashed' | 'load-failed'): void }
export interface LinkQuestionDeps {
  createView(events: DialogViewEvents): DialogView
  /** The dialog page's URL as its main frame reports it (file URL, or dev server + '/link-dialog.html'). */
  pageUrl: string
  theme(): Theme                       // throws or invalid → 'light'
  openExternal(url: string): Promise<void>   // looked up on `shell` at call time (e2e stub)
  /** Sends link-dialog:state to the main page if alive; on false also focuses the main webContents. */
  setModal(open: boolean): void
  notify(message: string): void        // appNotices.push({ message })
  log: Pick<Log, 'warn'>
  now(): number
  setTimer(callback: () => void, ms: number): () => void
}
export interface LinkQuestion {
  /** URL rule (checkExternalUrl), one question at a time; 'shown' once the view is created. */
  ask(input: unknown): OpenExternalResult
  /** null unless the event is from the live view's main frame at pageUrl and pending exists. */
  get(event: DialogSenderEvent): LinkQuestionData | null
  /** true only for a valid sender with pending and 'cancel', or 'open' at ≥ OPEN_GUARD_MS after ready. */
  decide(event: DialogSenderEvent, choice: unknown): boolean
  /** Book changed, page reloaded/crashed, window closed: clears pending, destroys the view now, opens nothing. */
  cancel(reason: 'book-changed' | 'page-reloaded' | 'window-closed'): void
  /** True from ask until the view is destroyed (pending or fading): main blocks page keys while pending. */
  isPending(): boolean
  /** Test hooks only. */
  current(): { url: string | null; view: DialogView | null }
}
export function createLinkQuestion(deps: LinkQuestionDeps): LinkQuestion
/** sender === view.webContents && senderFrame === view.webContents.mainFrame && senderFrame.url === pageUrl. */
export function isDialogSender(event: DialogSenderEvent, view: DialogView | null, pageUrl: string): boolean

// src/main/link-question/dialog-view.ts
export function createDialogView(win: BrowserWindow, options: {
  preloadPath: string; rendererRoot: string; devServerUrl?: string; events: DialogViewEvents
}): DialogView
// new WebContentsView({ webPreferences: { preload, contextIsolation: true, sandbox: true,
//   nodeIntegration: false, webSecurity: true, spellcheck: false } }) on the default session
//   (so deny-all permissions and the request block apply); setBackgroundColor('#00000000');
//   guardWebContents(view.webContents) (also via web-contents-created); lockZoom; bounds =
//   { x: 0, y: 0, ...win.getContentBounds() size } now and on resize / maximize / unmaximize /
//   enter-full-screen / leave-full-screen; win 'focus' and 'restore' → view.webContents.focus();
//   did-finish-load → focus + events.ready(); did-fail-load / render-process-gone → events.failed.
//   destroy(): win.contentView.removeChildView(view), remove listeners, webContents.close().

// src/main/ipc/link-ipc.ts
export function registerLinkIpc(win: BrowserWindow, question: LinkQuestion): () => void
// link:open-external: fromPage(sender) else 'rejected'; question.ask(input).
// link-dialog:get / decide: question.get(event) / question.decide(event, choice) (they check the sender).
// win.webContents 'before-input-event': if question.isPending() → event.preventDefault().
// win.webContents 'did-start-loading' / 'render-process-gone' → question.cancel('page-reloaded').
// Cleanup removes the three handlers and listeners and calls question.cancel('window-closed').

// src/renderer/src/features/links/link-question-state.ts
export function startLinkQuestionState(deps: {
  onLinkQuestion(callback: (open: boolean) => void): () => void
  setModalOpen(open: boolean, owner: string): void
  activeElement(): { focus(): void; isConnected: boolean } | null
}): () => void
// open: remember activeElement, setModalOpen(true, 'link-question'); closed: setModalOpen(false,
// 'link-question'), refocus the remembered element if still connected.

// src/shared/e2e.ts — MainTestHook additions (test mode only)
linkDialogState(): Promise<{ open: boolean; url: string | null; focusedButton: 'cancel' | 'open' | null }>
/** Waits for the view's page to be ready, then sends real input to the view (sendInputEvent). */
sendLinkDialogInput(input: 'tab' | 'enter' | 'escape' | 'click-backdrop' | 'click-open' | 'click-cancel'): Promise<void>
/** executeJavaScript on the view (computed styles, CSP meta); rejects when no view exists. */
linkDialogRun(expression: string): Promise<unknown>
/** One shot: in the same tick main next shows a question, send keyDown+keyUp `key` into the main window. */
linkDialogKeyOnShow(key: string | null): void
```

**Logging (D10):** `[link] refused an external link: <scheme> (<reason>)` (unchanged),
`[link] ignored a link request: a question is already open`, `[link] ignored an answer:
<wrong-sender | no-question | bad-choice | too-early>`, `[link] the link question failed:
<crashed | load-failed>`, `[link] couldn't open an external link: <errorName>`. Never the URL.

**Dialog page.** `<html data-theme>` from `get`; body and html transparent; a full-size
`--scrim` backdrop (`data-testid="link-backdrop"`) with the dialog centred
(`data-testid="link-dialog"`, `role="dialog"`, `aria-labelledby`), `w-[min(32rem,calc(100vw-2rem))]`,
`rounded-lg bg-surface-raised border-border`, `box-shadow: var(--page-shadow)`. Title `h2`
"Open this link in your browser?" (`text-lg`, extrabold); the plain-words line in `text-sm
text-muted`; address box (`data-testid="link-address"`, `dir="ltr"`, `text-sm bg-surface border
border-border rounded-sm`, `overflow-wrap: anywhere`, `max-height` 6 lines, `overflow-y: auto`)
written with `textContent`. Buttons `Button` secondary "Cancel" (`data-choice="cancel"`) and
primary "Open" (`data-choice="open"`). On load: Cancel focused. Keys in the page: `Tab`/`Shift+Tab`
cycle Cancel ↔ Open (preventDefault); `Escape` → cancel; `Enter` → the native click of the
focused button. A `mousedown` on the backdrop outside the dialog → cancel. Every answer sets an
`answering` flag (no double send); if `answerLinkQuestion` resolves `true` the page fades out
(150 ms `animate-fade-out`, none with reduced motion), else clears the flag. `dragover`/`drop`
are prevented; `Ctrl` + wheel is prevented. If `get` returns null the page calls
`answerLinkQuestion('cancel')`.

## 4. Steps

Each step leaves `typecheck`, `lint` and `test` green (the tester's failing tests excepted).

1. **Build entries (all ACs).** Add `link-dialog.html` (CSP without `wasm-unsafe-eval`), a stub
   `link-dialog/main.tsx`, `src/preload/link-dialog.ts`, and the vite config (renderer second
   input; preload two inputs with `isolatedEntries: true`). *Check:* `npm run build` writes
   `out/renderer/link-dialog.html` and `out/preload/{index,link-dialog}.js`; each preload file is
   standalone (its only `require` is `"electron"`); `e2e/app.spec.ts` and
   `e2e/render-safety.spec.ts` pass (the main preload is unchanged in behaviour).
2. **Shared types and tokens (AC-1).** Channels and types in `ipc.ts`; `e2e.ts` hook types;
   `env.d.ts`; `--scrim` in the three themes, `--color-scrim` in `@theme inline`, a row in
   `tokens.md`. *Check:* typecheck.
3. **The state machine (AC-2, AC-4, AC-6).** `link-question.ts` with `isDialogSender`. *Check:*
   the four unit tests in `link-question.test.ts`.
4. **Main wiring (AC-2..AC-6).** `dialog-view.ts`; rewrite `link-ipc.ts`; `book-ipc` `onBookRead`
   → `cancel('book-changed')`; in `index.ts` create the question with
   `theme: () => files.settings.get().data.theme`, `pageUrl` from the same root/dev URL the view
   loads, `notify: (m) => appNotices.push({ message: m })`, real timers; push the cleanup; add the
   test hooks (the `linkDialogKeyOnShow` key is sent right after `pending` is set, before
   `ask` returns). Export `lockZoom`. *Check:* unit tests; `grep -r showMessageBox src/main/ipc`
   finds nothing.
5. **Dialog page and preload (AC-1, AC-2).** `link-dialog.tsx`, `main.tsx`, the preload's two
   functions. *Check:* `e2e/link-dialog.spec.ts` AC-1 and AC-2.
6. **Main page state (AC-2, AC-5).** `onLinkQuestion` in the preload,
   `link-question-state.ts`, started in `main.tsx` with `modalStore`. *Check:* AC-5 e2e; the
   settings, zoom and zoom-input specs.
7. **Finish.** Remove backlog line 94. Run `typecheck`, `lint`, `test`, `check-ac -- F-028`,
   `check-ac -- F-025`, the e2e list below, and AC-5 with `--repeat-each=3` (timing-sensitive).
   Don't touch `ROADMAP.md`, `CLAUDE.md` or the F-025/F-006 specs: the main session applies the
   D15 wording, the baseline amendment and the "Changes" at merge.

## 5. Tests

| Test | File | Type | Fixture | Asserts |
|---|---|---|---|---|
| `F028_AC1_themedDialogFocusOrderAndLongAddress` | `e2e/link-dialog.spec.ts` | e2e | links.pdf | For Light, Sepia, Dark (`chooseTheme`, then wait until `settings.json` has it): click the web link; `linkDialogState()` = open, `https://example.com/`. Via `linkDialogRun`: title text, address text, button names "Cancel" / "Open"; computed colours equal the theme's `tokens.md` values (dialog bg `--surface-raised`, border `--border`, title `--text`, address bg `--surface`, Open bg `--accent` / text `--accent-contrast`, Cancel bg `--surface`, backdrop `--scrim`), radius 20 px. `focusedButton` = cancel; `tab` → open, `tab` → cancel; after each Tab the focused button's computed outline is 2 px solid `--focus-ring`. Cancel. Then a 2,048-character URL via page-script `openExternal`: address `textContent` equals it, `scrollWidth <= clientWidth`, the dialog's rect is inside the viewport. Cancel. 0 blocked requests |
| `F028_AC2_eachAnswerClosesAndOnlyOpenOpens` | same | e2e | links.pdf | `stubOpenExternal`. Six rounds, each records `document.activeElement` (a marker attribute) when the dialog is open and checks it is focused again after close, and that the dialog closed: (1) link click, wait 400 ms, `click-open` → recorder `[url]`; (2) Settings button focused, page-script open, `click-cancel` at once; (3) `escape` at once; (4) `click-backdrop`; (5) wait 400 ms, `enter` (Cancel focused); (6) wait 400 ms, `tab`, `enter` → recorder gains exactly one more `url`. Rounds 2–5 add no call. Request log: 0 blocked, no `http(s):` allowed |
| `F028_AC2_earlyOpenIgnoredCancelAlwaysAccepted` | `src/main/link-question/link-question.test.ts` | unit | – | Fake clock and view. Ready at t; `decide('open')` at t+100 → `false`, no open, still pending, view not destroyed; at t+300 → `true`, `openExternal` once with the URL, `setModal(false)` after `CLOSE_FADE_MS`, view destroyed. New question: `decide('cancel')` at t+0 → `true`, nothing opens. A rejecting `openExternal` logs only the error name |
| `F028_AC3_pageScriptCannotAnswerOrChangeTheQuestion` | `e2e/link-dialog-security.spec.ts` | e2e | links.pdf | Main dialogs stubbed (open, save, folder: cancelled). Dialog open with `https://example.com/`: page script calls every `window.bookReader` function with junk or a refused path (`readBook` with a path main refuses), `openExternal('https://other.example/')`, and checks `window.linkQuestion` is undefined. After 500 ms: recorder empty, `linkDialogState().url` still `https://example.com/`, the view's address text unchanged. Cancel; then page-script `openExternal('https://other.example/')` with the dialog closed shows it, nothing opens for 500 ms. Also: the view's `getLastWebPreferences()` has sandbox, contextIsolation, no nodeIntegration; its CSP meta has no `wasm-unsafe-eval` |
| `F028_AC4_refusedUrlsAndSecondRequest` | `link-question.test.ts` | unit | – | Each of `file:///C:/Windows/win.ini`, `javascript:alert(1)`, `mailto:a@b.c`, `https://u:p@example.com/`, `42`, a 2,049-character URL: `'rejected'`, `createView` not called, exactly one warn with scheme and reason and no part of the URL. A valid ask → `'shown'`; a second valid ask → `'rejected'`, one warn, `createView` once, `current().url` still the first |
| `F028_AC4_badUrlsThroughPreloadShowNoDialog` | `e2e/link-dialog-security.spec.ts` | e2e | none | The same inputs through `window.bookReader.openExternal` → `'rejected'`; `linkDialogState().open` false; recorder empty; one `[link]` log line each, none containing `win.ini`, `alert(1)`, `a@b.c`, `u:p@`. Then a dialog open plus a second valid call → `'rejected'`, first URL kept |
| `F028_AC5_pageInputBlockedDialogCentredClosesOnBookChange` | `e2e/link-dialog.spec.ts` | e2e | links.pdf, two-pages.pdf | Dialog open on page 1: `ArrowRight`, `PageDown`, wheel, `Control+=`, `Control+O`, `Control+,` (Playwright on the main page) and `sendInputEvent` `Right` into the main window change neither page nor zoom, open no open-dialog (stub records 0) and no settings. `linkDialogKeyOnShow('Right')` then a click: page stays 1. After `setContentSize(900, 640)`, `maximize()`, `setFullScreen(true)` and back: view bounds = content size at (0, 0), dialog centre within 1 px of the view's centre. Opening `two-pages.pdf` (test hook) closes the dialog; a reload closes it; recorder empty throughout |
| `F028_AC6_dialogChannelsAcceptOnlyTheLiveView` | `link-question.test.ts` | unit | – | `get`/`decide` from: the main window's webContents, another frame of the view, a frame with another URL, a stale (destroyed) view after a new ask, no pending, and (decide) `'maybe'`, `1`, `null` → `get` null, `decide` false, nothing opens, pending unchanged. Valid cancel → pending cleared, view destroyed (`webContents.close`). `createDialogView` on fakes: its `will-navigate` handler calls `preventDefault`, its window-open handler returns `{ action: 'deny' }` |
| `F028_AC6_viewFailureCancelsAndShowsToast` | same | unit | – | `failed('crashed')` and `failed('load-failed')`: pending cleared (so page keys are no longer blocked), view destroyed, `setModal(false)`, `notify(LINK_QUESTION_FAILED)`, one warn, nothing opens |

**Existing tests the tester changes** (spec "Changes"; the proof stays, only the dialog kind
changes): in `src/main/ipc/link-ipc.test.ts`, the message-box tests
(`F025_AC4_rejectedUrlNoDialogOneLogLine`, `F025_AC3_opensOnlyOnOpen`,
`F025_AC3_theCanonicalUrlIsShownAndOpened`, `F025_AC3_openExternalFailureIsRejectedAndLoggedWithoutTheUrl`,
`F025_AC4_otherSenderRejected`, `F025_AC4_oneMessageBoxAtATime`,
`F025_AC4_cleanupRemovesTheHandler`) are replaced by the F-028 units above plus a sender/cleanup
check in a reduced `link-ipc.test.ts`: other sender → `'rejected'`, cleanup removes all three
handlers. `e2e/links.spec.ts` `F025_AC3_webLinkAsksFirst` and `e2e/links-security.spec.ts`
`F025_AC4_badUrlsThroughPreload` are removed (replaced by F-028 AC-1/2/4). Kept unchanged:
`F025_AC4_urlRuleTable` and `F025_AC4_schemeIsShortAndNeverTheWholeUrl` (the shared URL rule)
and the renderer `follow-link` F025_AC3 tests, so `check-ac -- F-025` still passes.
`linkBoxes(app)` → `linkDialogState(app)` in `F025_AC2_internalLinksFollowed`,
`F025_AC6_hoverCursorAndTooltip` (no dialog open) and in `e2e/contents-panel.spec.ts`
`F013_AC4_brokenEntryDisabledAndWebEntryAsksFirst` (the web entry opens the dialog with
`https://example.com/`, then `click-cancel`, nothing opens) and
`F013_AC4_mainLogHasNoOutlineTitles`.

**e2e specs:** owned: `e2e/link-dialog.spec.ts`, `e2e/link-dialog-security.spec.ts`. Covering
changed code: `e2e/links.spec.ts`, `e2e/links-security.spec.ts`, `e2e/contents-panel.spec.ts`,
`e2e/settings.spec.ts`, `e2e/zoom.spec.ts`, `e2e/zoom-input.spec.ts`, `e2e/app.spec.ts`,
`e2e/render-safety.spec.ts`, `e2e/open-book.spec.ts`, `e2e/window-state.spec.ts`. The packaged
smoke test (`e2e/packaged.spec.ts`) runs at the release gate: it proves the second preload and
page load from the asar.

## 6. Dependencies

None. `WebContentsView` is in Electron 45.4.1; `isolatedEntries` is in electron-vite 6.0.0.

## 7. Risks and unknowns

- **R1, input and focus in a quiet test window (spike S1).** Electron documents that
  `sendInputEvent` keys need a focused window, and Chromium draws `:focus-visible` only in a
  focused page; C-005's window is never focused. Playwright's own focus emulation covers the
  main page, not necessarily the view. Fallback inside the test hooks (no decision):
  `view.webContents.debugger` with `Input.dispatchKeyEvent`/`dispatchMouseEvent` and
  `Emulation.setFocusEmulationEnabled`, test mode only.
- **R2, a transparent view on Windows (spike S2).** Needs `setBackgroundColor('#00000000')` and a
  transparent page body. If the view stays opaque, the book disappears behind the dialog.
- **R3, time to show (spike S3).** Each question starts a renderer process.
- **R4, a real browser in tests.** `openExternal` is looked up on `shell` at call time (as
  F-025), and every F-028 e2e test stubs it right after launch.
- **R5, extra pages for Playwright.** The view is a CDP page target: while a dialog is open
  `app.windows()` has 2 entries. `open-drop.spec.ts` checks 1 with no dialog open; helpers use
  `firstWindow()`. Tests close every dialog before ending.
- **R6, full screen in a quiet window** may activate it. If AC-5's `setFullScreen` takes focus
  from the learner's window, report it; don't drop the check.
- **R7, `book:read` cancel scope.** A successful read only; refused reads don't cancel
  (Spec problems 5).
- **Backlog.** No item is tagged `→ F-028`. Line 94 (ADV-16) is this feature: removed in step 7.
  Line 49 (shared settings `<dialog>` shell, `backdrop:bg-black/40`) stays unassigned: the link
  dialog is its own page, so the shell isn't shared yet; the new `--scrim` token gives that later
  fix a colour.
