---
id: F-041
title: Fullscreen reading
release: v0.10
status: done (review)
depends_on: [F-003, F-004, F-006, F-023, F-028, F-037, F-038, F-039]
---

Gate 1: decided by Fable (product-owner agent) in the learner's place on 2026-12-20
(`docs/reviews/po-decisions-v0.10.md`). The plan's spec problems were decided on 2026-12-25
(same file, "F-041 plan: spec problems"; Decisions 7 to 13 below).
Gate 2: product acceptance **Accept**, product-owner agent, 2026-12-25 (same file, "F-041 Gate 2").
The merge is the main session's, once this feature's app specs and the regression suite pass on the
merged branch. No full e2e condition: since 2026-12-25 the learner says when the full suite runs;
this feature's tests are in the suites (`e2e/fullscreen.spec.ts` and its regression cases). The real
Windows fullscreen is the learner's one visible check (`docs/click-through.md`), not a condition.

## User story
As a reader in a long session, I want the book to fill the whole screen and the controls to step
back until I reach for them, so that nothing but the pages is in front of me (product spec,
Principle 2 "Reading comes first. The interface steps back while I read; controls appear when
needed"; backlog 2026-11-20 "Fullscreen / distraction-free reading mode, with controls that hide
while reading"; learner 2026-12-20: v0.10 "Reading comfort", first in the list).

## Build order / shared files
- **v0.10 build order:** Team A, after v0.9 is merged: **F-041 → F-042 → F-044**. Team B: F-043,
  then F-045. F-041 is first on Team A.
- **After v0.9 (all four):** F-041 hides and shows rows that v0.9 fills. It changes
  `features/navigation/navigation.tsx` (the indicator row, which then holds F-037's Back button,
  F-038's scrubber and F-039's ribbon), `features/open-book/toolbar.tsx` (which then holds F-039's
  Bookmarks button) and `lib/input-map.ts`. It cannot run beside any v0.9 feature.
- **Files F-041 changes (checked by grep 2026-12-20):** `src/main/window.ts` and `src/main/index.ts`
  (the window call), `src/main/window-state.ts` (`trackWindowState`: nothing is saved while
  fullscreen), a new `src/main/ipc/window-ipc.ts`, `src/shared/ipc.ts`, `src/preload/index.ts`,
  `src/renderer/src/app-events.ts` (key, `Escape` order), `src/renderer/src/lib/input-map.ts`,
  `src/renderer/src/app.tsx` (layout), `features/open-book/toolbar.tsx`,
  `features/navigation/navigation.tsx` and `page-arrows.tsx`, a new small store
  `stores/fullscreen-store.ts`, `styles.css` (no new token).
- **Not touched:** `src/main/web-guards.ts`. The page's own Fullscreen API stays denied with every
  other permission (`web-guards.test.ts` lists `fullscreen`); fullscreen is done by main on the
  window, never by `requestFullscreen()`.
- **Before F-042, F-044 (Team A)** share `toolbar.tsx`, `ipc.ts` and the preload: one after the
  other. **Beside F-043 and F-045 (Team B):** no shared file expected (planner to confirm).
- No new dependency, no saved data, no new CSS token (F-033 AC-4 pins the token set).

## Scope
In:
- One mode, "fullscreen": the window covers the whole screen (no title bar, no taskbar) **and**
  the app's own controls step back while a book is shown
- Enter and leave: `F11` (toggle), a toolbar button, and `Escape` as its last step (leaves only)
- While fullscreen with a book shown: the toolbar, the indicator row (page indicator, Back button,
  ribbon, scrubber) and the page arrows are hidden and laid **over** the pages when they return, so
  the spread never changes size while I read. They return when the pointer reaches the top edge
  (toolbar), the bottom edge (indicator row) or a side strip (that arrow), when one of them has
  keyboard focus, and while a panel, popup or dialog is open
- The spread is fitted to the whole screen (F-006's fit modes, unchanged rules)
- Leaving restores the window exactly as it was (size, position, maximized)

Out (goes to `docs/backlog.md`):
- Starting the app in fullscreen, or remembering fullscreen across restarts (Decisions 2)
- Hiding the mouse pointer after a pause (Decisions 3)
- A separate "hide controls" mode in a normal window (one mode only)
- Fullscreen for the Library, the empty window or Settings with their controls hidden: there the
  window is fullscreen but every control stays visible (they are the screen)
- A clock, battery or progress line while fullscreen; a second display choice
- The page's own Fullscreen API, a kiosk mode, "always on top"

## The rules
- **State lives in main.** The page asks (`window:set-fullscreen`), main calls
  `win.setFullScreen(flag)` and answers with what the window really is; main also sends
  `window:fullscreen-changed` whenever the window enters or leaves fullscreen for any reason, so the
  page never guesses. The page's store holds only that answer.
- **"Reading" = fullscreen and a book is shown** (not loading, Library not shown). Only then are
  controls hidden.
- **A hidden control is shown** while any of these holds: the pointer is within 48 px of the top
  edge (toolbar) or within 48 px of the bottom edge (indicator row; this is also F-038's hover area,
  so the scrubber shows with it); the pointer is in an 80 px side strip (that strip's arrow);
  keyboard focus is inside the control; go-to-page, the search box, the Contents, Highlights or
  Bookmarks panel, the meaning popup, a note editor or Settings is open (toolbar and indicator row
  both shown). It hides 1,500 ms after the last of these ends (the same wait as F-038's bar), with
  a 150 ms fade; no fade with reduced motion.
- **"Keyboard focus" is focus the reader can see** (`:focus-visible`: reached with `Tab` or another
  key). A control clicked with the mouse is not held by its focus; the pointer zone already shows
  it. A control with keyboard focus is never invisible.
- **Closing gives focus back to the page.** In a normal window, closing go-to-page, the search box,
  a panel or Settings returns focus to the control that opened it. While "reading" that control
  would then stay over the page for good, so there focus goes to the page instead (no toolbar,
  indicator-row or arrow control holds it), and the controls hide 1,500 ms after the close. `Tab`
  reaches the controls again. Outside "reading" the focus return is unchanged.
- **A jump shows the indicator row for 1,500 ms.** After `B` (F-039), `Alt+Left` or the Back button
  (F-037), or a jump to another place in the book (go-to-page, a Contents, Highlights or Bookmarks
  row, a search hit, a link, the scrubber), the indicator row alone is shown for 1,500 ms so the
  new page number, the ribbon or the Back button is seen. The toolbar and the arrows stay hidden.
  Turning a page (keys, wheel, arrows) and zooming show nothing.
- **The edge zones take no clicks.** The top and bottom 48 px and the 80 px side strips only fade
  the controls in. Pointer events stay with what is under the pointer (the page, its links, a
  page's own buttons) except on a control that is visible; a hidden control has
  `pointer-events: none`. So a link or a page button near an edge still gets its click.
- **Keys keep working while controls are hidden**: page keys, the wheel, zoom, `Ctrl+G`, `Ctrl+F`,
  `Alt+Left` (F-037), `B` (F-039), the highlight keys. A key that opens something (go-to, search, a
  panel) shows the toolbar and the indicator row, as the "shown" rule says.
- **Layout:** in "reading" the reading area is the whole window; toolbar and indicator row are
  overlays on `--surface`. The toolbar keeps the bottom `--border` line it has today. The indicator
  row has no background and no border in a normal window (it sits on the page background); while
  "reading" it spans the full width on `--surface` with a top `--border` line, so its text is
  readable over a page. Outside "reading" both look as today. The side panels (F-010, F-013, F-039)
  dock as today and narrow the reading area while open, as today.

## Acceptance criteria
- AC-1 (enter and leave): Given `outline.pdf` open in a 1280 × 800 window, when I press `F11` or
  click the toolbar button `Fullscreen (F11)`, then `window.__bookReaderTest.fullscreen()` is
  `true`, `<html>` has `data-fullscreen` and the button reads `Leave fullscreen (F11)`. When I
  press `F11` again, click the button, or press `Escape` with nothing else for `Escape` to do, then
  the hook is `false`, the attribute is gone and the window's bounds equal the bounds before
  entering. One press is one toggle: a `keydown` with `repeat: true` is ignored. The first entry
  in an app session shows the toast `Press Esc or F11 to leave fullscreen`; a second entry in the
  same session shows none. **The OS part is proven by a unit test** of main's handler with a fake
  window: outside quiet test mode `setFullScreen(true)` / `setFullScreen(false)` is called and the
  answer is the window's `isFullScreen()`; a window that was maximized before is maximized after;
  in quiet test mode (C-005) `setFullScreen` is never called and only the flag and the event
  change (Decisions 1).
  (Changed by F-067, 2026-12-26: the fullscreen button is in the View menu (F-061 AC-3), which
  needs an open book. It reads `Fullscreen` with `F11` beside it, and `Leave fullscreen` while in
  fullscreen; it has no tooltip, pressed state or icon. `F11` and `Escape` are unchanged.)
- AC-2 (controls step back, pages don't move): Given `outline.pdf` in fullscreen with the pointer
  in the middle of the reading area and focus on the page, then after 1,500 ms the toolbar, the
  indicator row and both arrows are not visible (`opacity: 0`, `pointer-events: none`, not removed
  from the page), and the reading area's box equals the window's inner size. When the pointer moves
  to `y = 10` the toolbar is visible within 200 ms; to 10 px above the bottom edge, the indicator
  row (with F-037's Back button when there is a target, F-039's ribbon and F-038's bar); into the
  left 80 px strip, the left arrow. In all three cases the shown pages' boxes are the same before
  and after (no relayout). 1,500 ms after the pointer returns to the middle they are hidden again.
  (Changed by F-067, 2026-12-26: the zone that brings the controls back is the left edge (the
  rail, 56 px, F-061 AC-6) and the bar's zone at the foot (F-059 AC-6); there are no side strips.)
- AC-3 (keyboard and open things): Given fullscreen with controls hidden, when I press `Tab`, then
  the control that receives focus is visible with its focus ring and stays visible while focus is
  inside it. When I press `Ctrl+G`, `Ctrl+F`, `Ctrl+Shift+C`, `Ctrl+Shift+H` or `Ctrl+Shift+B`,
  then the thing opens as in a normal window and the toolbar and indicator row stay visible while
  it is open. When it closes (by its key or `Escape`), then no toolbar, indicator-row or arrow
  control holds focus and, with the pointer in the middle, both are hidden 1,500 ms later. With
  the controls hidden, `ArrowRight`, `PageDown`, the wheel and `Ctrl+=` act as in a normal window
  and every control stays hidden; `B` and `Alt+Left` act as in a normal window and show the
  indicator row alone (ribbon, Back button) for 1,500 ms, the toolbar and arrows staying hidden.
  Both reading directions (`rtl.pdf`): the same, with the arrows mirrored as today.
- AC-4 (`Escape` order): Given fullscreen with go-to-page open and a text selection, then the first
  `Escape` closes go-to-page, the second clears the selection, and only the third leaves fullscreen
  (the order in `docs/releases/v0.2.md` "Input map additions" and, for "closes the library",
  the `Escape` branch of `src/renderer/src/app-events.ts`; "leaves fullscreen" is the new last
  step, after both). "Closes go-to-page" is F-004's rule as it stands: the press closes it when
  focus is inside go-to-page (its input or one of its buttons). With focus on the page, `Escape`
  does not close go-to-page, in fullscreen as in a normal window: it runs its other steps and
  then leaves fullscreen, and go-to-page stays open in the normal window (product-owner,
  2026-12-25, during the build). Given a normal window,
  `Escape` is unchanged. Given Settings open (`modalOpen`), `F11` still toggles the window but
  `Escape` closes Settings first. Given the link question (F-028) open, `F11` does nothing.
  (Changed by F-067, 2026-12-26: Settings is a screen (F-064): while it shows in fullscreen the
  rail and the bar stay, as on the Library in AC-5; `Escape` leaves Settings first and fullscreen
  stays.)
- AC-5 (other screens): Given fullscreen, when I open the Library (`Ctrl+L`), return to the empty
  window, or a book is loading, then the toolbar is visible and stays visible (D20's own hiding of
  reading controls is unchanged); when the book is shown again the reading rules apply again. Given
  no book open, `F11` and the button still toggle fullscreen.
  (Changed by F-067, 2026-12-26: the other screens keep the rail. With no book open there is no
  View menu, so fullscreen is left and entered with `F11`.)
- AC-6 (the window stays the app's own, D18 and the security baseline): Given fullscreen, then
  `Menu.getApplicationMenu()` is `null`, no menu bar is shown, `document.fullscreenElement` is
  `null`, and a `document.documentElement.requestFullscreen()` call from the page is still refused.
  `window:set-fullscreen` rejects a non-boolean argument and any sender but the main window's page
  (unit test, same pattern as the other handlers), and logs one line with no book text or title
  (D10). No network request is made (the request log is empty of non-app URLs).
- AC-7 (nothing about fullscreen is saved): Given a 1000 × 700 window at (100, 80), when I enter
  fullscreen, wait 1 s and quit, then `session.json` `window` still holds 1000 × 700 at (100, 80)
  with `maximized: false`, and the next start is not fullscreen. Given the window leaves fullscreen
  by itself (main is told by Electron's `leave-full-screen`, simulated in the unit test), then the
  page's state follows within one event and the controls are back.
- AC-8 (fit and look): Given `outline.pdf` at "Fit spread" in fullscreen, then the shown spread is
  no larger than the window and at least one of its sides is within 2 px of the F-006 fit size
  computed for the whole window; a zoom set before entering is kept. In Light, Sepia and Dark and
  in both looks, the overlaid toolbar and indicator row use `--surface`, the toolbar with its
  bottom `--border` line and the indicator row with a top `--border` line across the full width,
  and text on them keeps the contrast the `ui-design` skill asks (4.5:1). With reduced motion the
  controls appear and disappear without a fade.
  (Changed by F-067, 2026-12-26: one look, three themes. The rail's right line takes the place of
  the toolbar's bottom line; the bar always has a surface.)

## Data and interfaces
- **IPC (main validates, sender = the main window's page only):**
  `window:set-fullscreen(flag: boolean): Promise<boolean>` (the window's state after the call);
  event `window:fullscreen-changed(flag: boolean)` from Electron's `enter-full-screen` and
  `leave-full-screen`. Preload: `setFullscreen(flag)`, `onFullscreenChanged(callback)`.
  **State on start and after a reload:** `onFullscreenChanged` also sends
  `window:fullscreen-subscribe` (no argument, same sender rule, anything else ignored), and main
  answers with `window:fullscreen-changed(current)`. No further preload function.
- **No saved data.** `trackWindowState` saves nothing while `isFullScreen()` is true and saves the
  normal bounds it had before; `WindowState` keeps its five keys (no `schemaVersion` change).
- Store `fullscreen-store`: `{ fullscreen: boolean }`; pure `lib/fullscreen.ts`:
  `controlsShown(state)` (the "shown while" rule as a function of pointer zone, focus and open
  things; unit-tested as a table).
- **Test hook (test mode only):** `fullscreen()` returns the store's flag; `controls()` returns
  `{ toolbar, indicator, arrowStart, arrowEnd }` booleans. `arrowStart` is the previous-page
  arrow (left in a left-to-right book, right in a right-to-left one), `arrowEnd` the next-page one.
- **Quiet test windows (C-005; Decisions 1):** in quiet test mode main keeps the same handler,
  events and flag but never calls `setFullScreen` and changes no bounds, so the window stays
  unseen, click-through, never focused and its size stays what the test set. Everything the page
  does is tested this way. The real call is proven by the unit test in AC-1 and by one line in the
  learner's visible click-through (Test plan).
- **Input map rows (added at Gate 2 to F-004's table and `docs/releases/v0.2.md`):**
  `F11` → "Enters or leaves fullscreen (any focus, also in a text input; with or without a book;
  not with `Ctrl`, `Alt`, `Shift` or `Meta`; a repeat does nothing; nothing while the link question
  is open)". `Escape` → one more last step: "leaves fullscreen". **Clash check (grep 2026-12-20):**
  no `F11` in `src/` or `e2e/`; `F3` is F-014's only function key; Chromium's own `F11` has no
  accelerator because there is no native menu (D18), and the page prevents the default anyway.

## UI
(Changed by F-061, 2026-12-25: in the Margin look the rail is the `toolbar` control: it steps back while reading and returns when the pointer is within 48 px of the **left** edge (`x < 48`), on `Tab` onto a rail button, and while the View menu, a panel, the search box or Settings is open. It ends above the bar, so the bar's left arrow stays clickable. `Fullscreen` / `Leave fullscreen` is the last item of the View menu; without a book it is `F11` only. Classic and Japanese keep the top zone and the toolbar button.)

- **Toolbar button:** a 32 px IconButton at the right end of the toolbar, before Settings: lucide
  `Maximize` with `aria-label` and tooltip `Fullscreen (F11)`; in fullscreen lucide `Minimize` with
  `Leave fullscreen (F11)`; `aria-pressed`. Shown on every screen (it is not a reading control, so
  D20's Library rule doesn't hide it).
- **First time in a session:** a toast on entering, `Press Esc or F11 to leave fullscreen`, in the
  normal toast place, `info` tone, once per app session; none after that. It closes by itself
  after 10 s (as the Undo toasts do) or when dismissed.
- **Overlays:** the toolbar slides in from the top and the indicator row from the bottom as fades
  (150 ms, `--duration-fast`); none with reduced motion. They are the same components, not copies.
- Three themes, both looks, keyboard first, visible focus ring; follows the `ui-design` skill.

## Edge cases
- Single-page mode (F-003, reading area under 900 px): a fullscreen window is wider on any normal
  screen, so a book read as single pages in a narrow window shows spreads in fullscreen and returns
  to single pages on leaving; the current page is kept (D16)
- A side panel open narrows the reading area as today; under 900 px the spread becomes single pages
  as today
- F-038's scrubber: its own show/hide rule is unchanged; in fullscreen the row it lives in follows
  this spec's rule, and both use the bottom 48 px and 1,500 ms, so they appear and leave together
- F-037's Back button and F-039's ribbon are part of the indicator row and hide with it; their keys
  (`Alt+Left`, `B`) work while hidden. `B` gives no visible feedback while the row is hidden: the
  row (and only the row) is shown for 1,500 ms after `B`, `Alt+Left` or a jump so the change is
  seen (the rules, "A jump shows the indicator row")
- F-028's link question and F-036's meaning popup open as today; the question's view covers the
  fullscreen window as it covers a normal one
- A second launch with a PDF (D11) opens the book in the fullscreen window; it stays fullscreen
- Windows itself leaves fullscreen (display change, `Win` key combinations): AC-7's event path
- Renderer crash and reload (F-023): the reloaded page asks main for the state on start, so the
  button and the hidden controls match the window
- Scanned pages, very large books, RTL: nothing special

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (handler with a fake window: `setFullScreen` called outside quiet mode and never in it, state answered, maximized restored) + e2e (key, button, `Escape`, hook and attribute, toast once per session) | `outline.pdf` |
| AC-2 | unit (`controlsShown` table) + e2e (hidden after 1,500 ms, three pointer zones, page boxes unchanged) | `outline.pdf` |
| AC-3 | e2e (Tab focus, five open-something keys, focus and hiding after a close, page keys with controls hidden, `B` and `Alt+Left` show the row alone, both directions) | `outline.pdf`, `rtl.pdf` |
| AC-4 | e2e (`Escape` order with go-to and a selection; Settings; link question) | `highlight-text.pdf`, `links.pdf` |
| AC-5 | e2e (Library, empty window, no book) | `two-pages.pdf` |
| AC-6 | unit (IPC validation and sender) + e2e (no menu, `requestFullscreen` refused, request log) | `two-pages.pdf` |
| AC-7 | unit (`trackWindowState` saves nothing while fullscreen; `leave-full-screen` event) + e2e (quit in fullscreen, `session.json`, next start) | `two-pages.pdf` |
| AC-8 | e2e (fit size against the window; three themes, both looks; reduced motion) | `outline.pdf` |

Click-through line for `docs/click-through.md` (visible, the learner's own check): "F11 on the real
desktop: the taskbar and title bar are gone, no menu bar appears, F11 brings them back."

**Tier guess:** ordinary; touches `src/main` and IPC, so the code review runs on the full tier.

## Specs and files updated at Gate 2 (done 2026-12-25)
Each carries a "changed by F-041, 2026-12-25" note.
- `docs/features/F-004-navigation.md` "Input map" and `docs/releases/v0.2.md`: the `F11` row and
  the new last `Escape` step.
- `docs/features/F-023-window-state-logging.md`: "nothing is saved while fullscreen".
- `docs/features/F-038-page-scrubber.md` UI: "in fullscreen the row follows F-041".
- Also brought up to date: F-003 (the reading area is the whole window while reading in
  fullscreen), F-004 (the arrows and the indicator row lie over the pages there), F-022 (the
  Fullscreen button sits before Settings) and the focus-return lines of F-010, F-013 and F-022
  (while reading in fullscreen the focus goes to the page, Decision 9).
- `docs/product-spec.md` §6, last line ("Bookmarks, fullscreen mode and other unscheduled ideas"):
  both are scheduled now. The wording is the learner's file and is changed only on their word
  (asked in `docs/reviews/po-decisions-v0.10.md`); F-041 does not depend on it.

## Decisions (Gate 1, 2026-12-20)
Decided by the product-owner agent (`docs/reviews/po-decisions-v0.10.md`); planner advice taken for 1.
1. Quiet test mode never asks Windows for a real fullscreen window; the real call is unit-tested
   and checked once by the learner's visible click-through.
2. Fullscreen is not remembered across restarts.
3. The mouse pointer is not hidden (backlog).
4. Controls hide only in fullscreen, never in a normal window.
5. A toast on the first entry of a session.
6. Eight ACs are accepted (as for F-040): each is one area a failing test can name.

## Decisions on the plan's spec problems (2026-12-25)
Decided by the product-owner agent (`docs/reviews/po-decisions-v0.10.md`, "F-041 plan: spec problems").
7. After `B`, `Alt+Left` or a jump the indicator row alone shows for 1,500 ms; page turns and zoom
   show nothing (AC-3 and the edge case now say the same).
8. A control with keyboard focus (`:focus-visible`) is never invisible; a mouse click does not hold it.
9. While reading, closing go-to, search, a panel or Settings gives focus to the page, not to the
   control that opened it, so the controls can leave.
10. The indicator row gets `--surface` and a top `--border` line only while reading; the toolbar
    keeps today's bottom border.
11. The page learns the state on start through `window:fullscreen-subscribe`.
12. The first-entry toast: `info`, 10 s.
13. `arrowStart` is the previous-page arrow, `arrowEnd` the next-page one.

## Changed by F-059 (2026-12-25)
In the Margin look the bottom bar is the `indicator` control: the page arrows are part of it and
have no control of their own, so the side strips show nothing there. The bar steps back after
1,500 ms and returns at the bottom 48 px, on `Tab` (also onto an arrow), after a jump and while
something is open. `controlsShown` is unchanged; Classic and Japanese are as written here.

## Decisions (Gate 2, 2026-12-25)
Decided by the product-owner agent (`docs/reviews/po-decisions-v0.10.md`, "F-041 Gate 2").
14. While reading, a mouse click on an overlaid control gives the focus to the page (the click that
    starts reading too), so the next key never holds that control over the page; a click made by a
    key and a text box keep their focus (code review round 1, finding 1; this is Decision 8 as
    built).
15. Two cases stay without a test (`docs/accepted-gaps.md`): a control that appears later than
    200 ms, and the bottom edge zone showing F-038's bar by itself. "`Escape` closes an open
    go-to-page from any focus" is a backlog line (needs a decision), not part of this feature.

## Changed by F-064 (2026-12-26)
The Margin Settings screen is not "reading": while it shows in fullscreen the rail stays visible, as on the Library and the Notebook, and `F11` works. `Escape` leaves the Settings screen before it leaves fullscreen.
