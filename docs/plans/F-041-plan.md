# Plan: F-041 Fullscreen reading
2026-12-25

## Spec problems (decided by the product-owner, 2026-12-25: `docs/reviews/po-decisions-v0.10.md`)
The spec is corrected; nothing is open.

1. **`B` / `Alt+Left` / jumps.** AC-3 says the controls stay hidden; the edge case says the row shows
   for 1,500 ms. Built: only the indicator row shows; toolbar and arrows stay hidden.
2. **Focus after closing go-to or a panel.** AC-3 says hidden 1,500 ms after it closes, but closing
   returns focus to a control (indicator, toolbar button), and a keyboard-focused control stays
   visible. Built: the focus rule wins (a focused control is never invisible). "Keyboard focus" means
   `:focus-visible`, so a mouse click does not pin a control. When the last open thing closes while
   reading and focus sits on an overlaid control, focus moves to the page (product-owner, 2026-12-25,
   decision 2b).
3. **The indicator row has no border or background today.** AC-8 asks for "their normal border".
   Built: while reading, the row spans the full width with `--surface` and a top `--border` line.
4. **The page's way to ask for the state after a reload** is not in "Data and interfaces". Built: no new
   preload function; `onFullscreenChanged` sends `window:fullscreen-subscribe` and main answers with
   `window:fullscreen-changed(current)`.
5. **Toast duration** is not given. Built: `info` tone, closes after 10 s (like the Undo toasts).
6. `arrowStart` is the **previous** arrow (left in LTR, right in RTL), `arrowEnd` the next one.
7. No `docs/releases/v0.10.md` exists; `docs/reviews/po-decisions-v0.10.md` stands in. No backlog item
   is tagged `→ F-041`.

## 1. Summary
`F11`, a toolbar button and a last-step `Escape` toggle a window fullscreen owned by main (faked in quiet
test mode). With a book shown, toolbar, indicator row and arrows fade out and return as overlays; the
spread uses the whole window. Nothing about fullscreen is saved.

## 2. Files
| File | Change |
|---|---|
| `src/shared/ipc.ts` | 3 channels, 2 `BookReaderApi` functions |
| `src/shared/e2e.ts` | hook `fullscreen()`, `controls()` |
| `src/preload/index.ts` | `setFullscreen`, `onFullscreenChanged` |
| `src/main/ipc/window-ipc.ts` (new) | handler, subscribe, window events, maximized restore, log |
| `src/main/index.ts` | register it; pass `quiet` and the tracker's `saveNow` |
| `src/main/window-state.ts` | nothing saved while fullscreen; returns `{ saveNow }` |
| `lib/fullscreen.ts` (new) | the zones and "shown while" rules |
| `lib/input-map.ts` | `isFullscreenKey` |
| `stores/fullscreen-store.ts` (new) | the flag; the controls' view state |
| `stores/modal-store.ts` | `isHeldBy(owner)` |
| `features/fullscreen/` (new): `actions.ts`, `fullscreen-button.tsx`, `use-controls.ts` | toggle, leave, toast, button, timers and listeners |
| `app-events.ts`, `main.tsx` | `F11`, `Escape` last step, wiring |
| `app.tsx`, `features/open-book/toolbar.tsx` | button, overlay attributes, layout |
| `features/navigation/navigation.tsx`, `page-indicator.tsx`, `page-arrows.tsx`, `jump-app.ts` | overlays, go-to-open, flash, scrubber hover |
| `features/book-spread/book-view.tsx` | `inset-0` while reading |
| `features/bookmarks/actions.ts` | flash on toggle |
| `features/open-book/test-hook.ts` | the two hooks |
| `styles.css` | overlay rules (no new token) |

(Renderer paths are under `src/renderer/src/`.) `web-guards.ts` is untouched.

## 3. Interfaces
```ts
// shared/ipc.ts
windowSetFullscreen: 'window:set-fullscreen'
windowFullscreenChanged: 'window:fullscreen-changed'
windowFullscreenSubscribe: 'window:fullscreen-subscribe'
setFullscreen(flag: boolean): Promise<boolean>                    // rejects on a refusal
onFullscreenChanged(callback: (flag: boolean) => void): () => void

// main/ipc/window-ipc.ts
export interface FullscreenWindow {
  webContents: { isDestroyed(): boolean; send(channel: string, flag: boolean): void }
  isFullScreen(): boolean; setFullScreen(flag: boolean): void
  isMaximized(): boolean; maximize(): void
  on(event: 'enter-full-screen' | 'leave-full-screen', listener: () => void): void
  removeListener(event: 'enter-full-screen' | 'leave-full-screen', listener: () => void): void
}
export function registerWindowIpc(win: FullscreenWindow, deps: {
  quiet: boolean
  beforeEnter(): void            // saves the window state while still normal
  log(message: string): void     // '[window] fullscreen on' / 'off'
}): () => void

// main/window-state.ts: TrackedWindow gains isFullScreen(): boolean
export function trackWindowState(win, save, delayMs?): { saveNow(): void }

// lib/fullscreen.ts
export const HIDE_AFTER_MS = 1500, EDGE_PX = 48, SIDE_PX = 80
export type Control = 'toolbar' | 'indicator' | 'arrowStart' | 'arrowEnd'
export type ControlsShown = Record<Control, boolean>
export interface PointerZones { top: boolean; bottom: boolean; left: boolean; right: boolean }
export function pointerZones(point: { x: number; y: number } | null,
  windowHeight: number, area: { left: number; right: number }): PointerZones
export interface ControlsState {
  reading: boolean; zones: PointerZones; focused: Control | null
  somethingOpen: boolean; direction: 'ltr' | 'rtl'
}
export function controlsShown(state: ControlsState): ControlsShown  // wanted now, before the 1,500 ms wait

// lib/input-map.ts: F11 with no Ctrl/Alt/Shift/Meta
export function isFullscreenKey(e: Pick<NavKey,'key'|'ctrlKey'|'altKey'|'shiftKey'|'metaKey'>): boolean

// stores/fullscreen-store.ts
export const fullscreenStore: StoreApi<{ fullscreen: boolean }>
export const controlsStore: StoreApi<{
  reading: boolean; shown: ControlsShown; goToOpen: boolean; flashSeq: number; bottomZone: boolean
}>
export function flashIndicator(): void

// app-events.ts: AppEventsDeps gains (optional, so existing tests compile)
fullscreen?: { toggle(): void; leave(): void; isOn(): boolean; linkQuestionOpen(): boolean }

// shared/e2e.ts
fullscreen(): boolean
controls(): { toolbar: boolean; indicator: boolean; arrowStart: boolean; arrowEnd: boolean }
```
`controlsShown`: not reading → all true. `toolbar` = zones.top, or focused, or somethingOpen.
`indicator` = zones.bottom, focused or somethingOpen. Arrows = focused, or the zone on their side (LTR:
left → `arrowStart`; RTL: mirrored).

## 4. Steps
1. **Main and IPC** (AC-1, 6, 7). Channels, preload (`setFullscreen` uses the existing `invokeOcr` reply
   unwrap), `window-ipc.ts`, register in `index.ts` with
   `quiet: testMode && isQuietWindowMode(process.env)`.
   - Accept only `win.webContents` as sender and exactly one boolean; refusals are reply values
     (`{ ok: false }`, as `web-search-ipc.ts`), for the subscribe message too (ignored).
   - Quiet: keep a flag, never call `setFullScreen`, send the event on change. Else call it, answer
     `isFullScreen()`, and let the two window events send.
   - On entering, remember `isMaximized()` and call `beforeEnter()`; after leaving (call or event),
     `maximize()` if it was maximized and no longer is.
   - Check: unit tests, typecheck.
2. **Window state** (AC-7). `saveNow` and the debounced save do nothing while `isFullScreen()`,
   `close` included (cancel the timer). The state on disk is the one `beforeEnter` wrote.
3. **Pure logic and stores** (AC-2, 4). `lib/fullscreen.ts`, `isFullscreenKey`, stores, `isHeldBy`.
4. **Toggle, keys, button** (AC-1, 4, 5, 6).
   - `actions.ts`: `toggle`/`leave` call `setFullscreen`; the store changes only from main's answer or
     event. It sets `data-fullscreen` on `<html>`. Toast on the first false → true of a session
     (`sessionStorage` flag, so a reload does not repeat it). Subscribe once in `main.tsx`.
   - `F11`: its own **capture-phase** `keydown` listener (panels and the note editor stop
     propagation). `preventDefault`; ignore `repeat`; nothing if `isHeldBy('link-question')`.
   - `Escape`: its own bubble listener. Read `isModalOpenExcept('library')` **synchronously** (the
     native dialog closes afterwards); then `setTimeout(0)` and leave only if it was not modal and
     `!event.defaultPrevented`. It must wait because later `window` listeners (selection clear,
     meaning) run after this one. Also skip if the fullscreen flag is off.
   - Button before Settings in `app.tsx`, on every screen: 32 px, `Maximize`/`Minimize`, label and
     tooltip from the spec, `aria-pressed`.
5. **Overlays and layout** (AC-2, 3, 5, 8). `use-controls.ts`, called from `App`:
   - `reading` = fullscreen, book and document present, `loading === null`, library not shown.
   - Inputs: `pointermove` (side zones from `<main>`'s rect; `pointerleave` clears), `focusin`/`focusout`
     (`:focus-visible` inside `[data-overlay]`), and `somethingOpen` = `goToOpen`, search open,
     `sidePanel !== 'none'`, meaning open, `editingNoteId !== null`, `modalOpen` excluding the library.
   - `somethingOpen` true → false while `reading`, with focus inside `[data-overlay]`: focus moves to the
     page, so the controls hide 1,500 ms later. Never in a normal window or on the Library.
   - Show at once; hide a control 1,500 ms after it stops being wanted. Entering reading starts all
     shown, then the wait runs. A `flashSeq` change shows the indicator and restarts its wait
     (`flashIndicator` in `jumpToPage`, `goBack`, bookmark toggle).
   - Markup: `data-reading` on the app root; `data-overlay="toolbar|indicator|arrowStart|arrowEnd"` and
     `data-shown` on the same components (no copies). `data-testid="reading-row"` on the main-and-panels row.
   - Layout while reading: header `absolute inset-x-0 top-0 z-30`; `book-view` `inset-0`; indicator row
     `inset-x-0` with `px-20`, surface and top border; arrow strips `pointer-events: none`, buttons `auto`.
     Side panels and the search box get 48 px top offset so the toolbar does not cover them.
   - CSS: hidden = `opacity: 0; pointer-events: none` on the element **and all descendants** (the pill
     and scrubber set `pointer-events-auto`). 150 ms opacity transition only under
     `prefers-reduced-motion: no-preference`.
   - Scrubber: `rowHovered || (reading && bottomZone)`.
6. **Test hook** (all e2e): `fullscreen()` = store flag, `controls()` = `controlsStore.shown`.
7. **Finish:** typecheck, lint, unit tests, the specs below, the regression suite
   (the tester adds F-041's regression cases after the review). Add the spec's click-through line to `docs/click-through.md`.
   The Gate 2 doc updates listed in the spec are not the builder's job.

## 5. Tests
e2e file (owned): `e2e/fullscreen.spec.ts`. Move the pointer to the middle before timing a hide; blur only where the
test itself put focus on a control (`Tab`), never after a close;
a hidden control is checked by computed `opacity` and `pointer-events`, not Playwright "visible".

| Test | Type, fixture | Asserts |
|---|---|---|
| `F041_AC1_handlerCallsWindowOnlyOutsideQuiet` | unit `src/main/ipc/window-ipc.test.ts`, fake window | not quiet: `setFullScreen(true/false)`, answer = `isFullScreen()`, maximized restored; quiet: never called, flag and event change |
| `F041_AC1_keyButtonEscapeToggle` | e2e, `outline.pdf` 1280×800 | hook, `data-fullscreen`, label, bounds equal; `repeat` ignored; toast once per session |
| `F041_AC2_controlsShownTable` | unit `src/renderer/src/lib/fullscreen.test.ts` | table over zones, focus, open, reading, both directions |
| `F041_AC2_controlsStepBackPagesStay` | e2e, `outline.pdf` | hidden after 1,500 ms, still in DOM; `book-view` = inner size; three zones show within 200 ms; page boxes unchanged; a link or point under a hidden control is not intercepted |
| `F041_AC3_keyboardAndOpenThings_bothDirections` | e2e, `outline.pdf`, `rtl.pdf` | Tab shows the focused control; five open keys keep toolbar and row; page, wheel, zoom keys act with controls hidden; `B`/`Alt+Left` flash the row only; after each of the five closes no `[data-overlay]` control contains `document.activeElement`, and toolbar and row are hidden 1,500 ms later without a blur |
| `F041_AC4_escapeOrder` | e2e, `highlight-text.pdf`, `links.pdf` | go-to, selection, then leave; Settings: `F11` toggles, `Escape` closes Settings first; link question: `F11` nothing |
| `F041_AC5_otherScreensKeepToolbar` | e2e, `two-pages.pdf` | empty window toggles; Library and empty window keep the toolbar after 2 s; book shown again hides |
| `F041_AC6_refusesBadFlagAndSender` | unit `window-ipc.test.ts` | non-boolean, extra argument, other sender: refused, window untouched; one log line per change |
| `F041_AC6_windowStaysTheAppsOwn` | e2e, `two-pages.pdf` | menu `null`, `fullscreenElement` null, `requestFullscreen()` rejects, no non-app request |
| `F041_AC7_nothingSavedWhileFullscreen` | unit `src/main/window-state.test.ts` | fullscreen: move, resize, maximize, close save nothing; normal again saves |
| `F041_AC7_leaveEventReachesPage` | unit `window-ipc.test.ts` | emitted `leave-full-screen` sends `false`; maximize restored |
| `F041_AC7_quitInFullscreenKeepsNormalBounds` | e2e, `two-pages.pdf` | `session.json` window 1000×700 at (100,80), not maximized; next start not fullscreen |
| `F041_AC8_fitAndLook` | e2e, `outline.pdf` | spread fits the window, one side within 2 px of the fit size; set zoom kept; 3 themes × 2 looks: surface, border, 4.5:1; reduced motion: transition 0 s |

Run: `fullscreen`, `window-state`, `navigation`, `scrubber`, `bookmarks`, `contents-panel`,
`highlights-panel`, `library-open`, `settings` specs plus the regression suite.

## 6. Dependencies
None.

## 7. Risks
- **Toolbar width at 640×480** (spike): one more 32 px button plus a 6 px gap below 800 px. The existing
  one-row tests (F010, F011, F013, F039) must hold.
- **Real Windows fullscreen** cannot be tried quietly: event timing and maximize restore are covered by
  the unit fake and the learner's click-through line.
- **A missed `preventDefault` on `Escape`** would leave fullscreen too early. Handlers checked: go-to,
  search box, note editor, panels, selection clear, meaning, link preview, library.
- **The focus move after a close** must not run in a normal window or on the Library: the focus-return
  tests of F-010, F-011, F-013 and F-039 must hold.
- Hidden overlays keep focusability on purpose (AC-3); never use `display` or `visibility` for them.

## 8. Shared surfaces
- **Test hook:** two new functions only.
- **`TrackedWindow` / `trackWindowState`:** the fake window in `src/main/window-state.test.ts` needs
  `isFullScreen()` (tester adds it).
- **`app-events.ts`:** two new listeners, one capture. `app-events.test.ts`'s fake target runs every
  `keydown` listener; the new dependency is optional.
- **`ModalState`:** new `isHeldBy`; `modal-store.test.ts` unaffected.
- **Toolbar** gains a button: `F010_AC1_toolbarOneRowAt640x480WithPanel`,
  `F011_AC3_toolbarOneRowAt640x480`, `F013_AC1_toolbarOneRowAt640x480WithPanel`,
  `F039_AC2_oneRowAt640x480`.
- **Indicator row, arrows, `book-view` insets:** unchanged outside fullscreen.
- **Teams:** touches `toolbar.tsx`, `ipc.ts`, the preload and `test-hook.ts`; not beside F-042/F-044.

## 9. Accepted gaps (proposed; rule in `docs/accepted-gaps.md`)
- A control that fades in up to about 0.4 s late instead of 0.2 s isn't noticed by every test: the controls feel a little slow.
