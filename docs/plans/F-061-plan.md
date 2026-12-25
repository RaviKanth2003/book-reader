# Plan: F-061 Rail and View menu

2026-12-25, Team B planner. Spec: `docs/features/F-061-rail-and-view-menu.md` (`ready`).

## Spec problems (none blocks the build; for the product-owner at Gate 2)
The builder follows the spec in each case.
1. `DetailReading` draws the bar's title in ink 600; AC-4 says muted. **Muted.**
2. `DetailView` draws a small label over each group (`Zoom`, `Fit`, `Theme`, `Reading direction`) and a
   hairline only above the last block; the spec says groups are divided by hairlines. **Labels and hairlines.**
3. The rail drawings use a 4 px gap; the spec says 8. **8.**
4. The spec asks for a unit test of the menu component, but Vitest runs in `node` with no DOM. **Its keys
   and focus rule are pure functions in `lib/menu.ts`, unit-tested; the drawing part is proven by e2e.** No new package.
5. The first screen (empty shelf) would have no `h1` without the toolbar. **A screen-reader-only `h1` `Library`.**

The View menu is not split off: it fits one run.

## 1. Summary
In Margin the toolbar goes. A 56 px rail holds every tool, `View` opens a 280 px menu (zoom, fit, theme,
direction, fullscreen), the book title moves to the bottom bar, and the Library header gets `Back to <title>`
and an `h1`. Classic and Japanese keep the toolbar. No saved data, IPC, key or `src/main` change.

## 2. Files (all under `src/renderer/src/`)
| File | Change |
|---|---|
| `lib/fullscreen.ts` | `railZone`, optional `ControlsState.railZone`. `pointerZones` stays (its tests compare the whole object) |
| `lib/menu.ts` (new) | menu keys, focus return |
| `lib/rail.ts` (new) | what a click on `Library` does |
| `stores/library-store.ts` | `tab`, `setTab`, `showNotebook`; `show` / `hide` reset `tab` (nothing else of F-062) |
| `components/ui/menu.tsx` (new) | the one menu component (F-055 reuses it) |
| `features/rail/rail.tsx`, `rail-button.tsx`, `view-menu.tsx` (new) | the rail and the View menu |
| `app.tsx` | Margin: `<Rail />` in place of `<Toolbar />`, root `flex-row`, `reading-row` gets `min-w-0` |
| `features/zoom/zoom-control.tsx` | export a `useZoomState()` hook used by it and the menu |
| `features/themes/theme-control.tsx` | export `OPTIONS` and a `useThemeChoice()` hook (theme, `until` or null) |
| `features/book-spread/direction-toggle.tsx` | export `setBookDirection` |
| `features/fullscreen/use-controls.ts` | pass `railZone` when the look is Margin |
| `features/navigation/margin-bar.tsx`, `navigation.tsx` | title `h1`; bar `invisible` while the Library is shown |
| `features/library/library-view.tsx` | `tab` / `setTab` from the store; Margin header |
| `features/library/library-screen.tsx` | empty shelf only on the books tab; hidden `h1` |
| `styles.css` | one F-061 block at the end |

`toolbar.tsx`, the `*-button.tsx` files and `notebook-tabs.tsx` stay as they are: Margin just does not draw
them (`back-to-book-button.tsx` is reused as it is).

## 3. Interfaces
```ts
// stores/library-store.ts (names fixed by the spec; the same lines as F-062)
tab: 'books' | 'notebook'
setTab(tab: 'books' | 'notebook'): void
showNotebook(): void            // { shown: true, tab: 'notebook' }
// show(): { shown: true, tab: 'books' }   hide(): { shown: false, tab: 'books' }

// lib/fullscreen.ts
export function railZone(point: { x: number; y: number } | null): boolean   // x < EDGE_PX
ControlsState.railZone?: boolean   // undefined: Classic/Japanese, the top zone rules
// toolbar: !reading || (state.railZone ?? zones.top) || focused === 'toolbar' || somethingOpen

// lib/menu.ts
export type MenuKeyAction = { kind: 'close' } | { kind: 'focus'; index: number }
/** index -1: focus is on the button or the page. Escape closes; arrows and Tab / Shift+Tab move and wrap. */
export function menuKeyAction(key: string, shift: boolean, index: number, count: number): MenuKeyAction | null
export type MenuClose = 'escape' | 'button' | 'outside' | 'action'
/** 'action' (Fullscreen): never. 'outside': only if nothing else took the focus. */
export function returnsFocus(reason: MenuClose, focusIsFree: boolean): boolean

// lib/rail.ts
export function libraryRailAction(shown: boolean, tab: 'books' | 'notebook', hasBook: boolean):
  'show' | 'books' | 'back' | 'none'   // !shown→show; notebook→books; books+book→back; else none

// components/ui/menu.tsx
export function Menu(props: {
  label: string
  open: boolean
  onOpenChange(open: boolean, reason?: MenuClose): void
  button(p: { ref: React.Ref<HTMLButtonElement>; 'aria-expanded': boolean;
              onClick(e: React.MouseEvent): void }): React.ReactNode
  panelClassName?: string
  children: React.ReactNode
}): React.JSX.Element

// MarginBar gets: title: string (displayTitle(metaTitle, fileName)), hidden: boolean
```

## 4. Steps
1. **Pure parts** (AC-3, 5, 6): `lib/menu.ts`, `lib/rail.ts`, `railZone`, the store members, and
   `library-view.tsx` reading `tab` / `setTab` from the store. Check: unit tests, typecheck.
2. **Rail** (AC-1, 2, 7). `<nav aria-label="Tools" data-overlay="toolbar" data-shown={shown.toolbar}>`, so
   F-041, `controls().toolbar` and the CSS work unchanged. It is the first child of the root (Tab order).
   Keep `reading-row` at the same place in the tree, so a look change does not remount the book.
   - Order: Library, Notebook, hairline 32 x 1, Search, Contents, Highlights, Bookmarks, View, spacer, Settings.
     Reader buttons only when `book !== null && document !== null && !libraryShown`.
   - `RailButton`: 44 x 44, 24 px icon, `aria-label` = plain name, `aria-keyshortcuts`, `aria-pressed`; a
     sibling `span[data-rail-label]` (`aria-hidden`, e.g. `Search (Ctrl+F)`) shown right of it on hover and
     `:focus-visible`, hidden while `View` is expanded. No `title`.
   - Icons (lucide, matching the drawings): `Library`, `Notebook`, `Search`, `List`, `Highlighter`,
     `Bookmark`, `SlidersHorizontal`, `Settings`.
   - Actions and refs as the toolbar's: `toggleSearch`, `toggleContents`, `toggleHighlights`,
     `panelStore.toggle('bookmarks')`, `openPanel()`; attach `searchButtonRef`, `contentsButtonRef`,
     `highlightsButtonRef`, `bookmarksButtonRef`, `settingsButtonRef`, `libraryButtonRef` (focus returns).
     Settings is pressed while its dialog is open. Library is pressed when `shown && tab === 'books'`,
     Notebook when `shown && tab === 'notebook'` (`showNotebook()`; nothing if already there).
   - CSS: 56 px, `position: relative; z-index: 30`, `--surface`, 1 px hairline right, gap 8, icons
     `--text-muted`, `--text` on hover, focus and pressed; pressed = 2 px inset ink frame.
3. **View menu** (AC-3).
   - `Menu`: while open, one capture `keydown` listener on `window` (a mouse click while reading blurs the
     button, so focus may be on the page) using `menuKeyAction`, with `preventDefault` +
     `stopPropagation`; capture `pointerdown` outside panel and button closes, then returns focus in a
     `setTimeout` if `activeElement` is body. Opened by keyboard (`click.detail === 0`): focus the first
     enabled control.
   - `ViewMenu` holds `modalStore.setModalOpen(true, 'menu')` in an effect **with a cleanup**, so an unmount
     (a dropped file, the Library) never leaves page keys dead. This blocks page keys and keeps the rail in
     fullscreen. Close it (no focus return) when the settings dialog opens.
   - Content: `Zoom − 100% +`; groups `Fit`, `Theme` (`until HH:MM` beside the label when overridden),
     `Reading direction`, each a `role="group"` with those names and the toolbar's button names, one 36 px
     segmented box with the chosen part framed (`aria-pressed`); `Fullscreen` / `Leave fullscreen` with
     `F11`. Fullscreen closes with reason `action`, then toggles.
   - CSS: `position: fixed; left: 64px; bottom: 56px; width: 280px`, `--surface`, 1 px ink edge, 4 px
     corners, no shadow, numbers Mono.
4. **Title on the bar** (AC-4). `<h1 data-testid="bar-title" title={title}>` after `back`, before the
   chapter, outside the `pages === null` branch: muted, 15 px, `truncate`, `min-width: 2rem`,
   `flex-shrink: 9999` (so it gives up width before the chapter line). The bar is `invisible` while the
   Library is shown.
5. **Library and Notebook** (AC-5). Margin header: `BackToBookButton` (when a book is open; truncates),
   then `<h1 id={LIBRARY_HEADING_ID} ref={headingRef} tabIndex={-1}>` `Library` or `Notebook` (24/600),
   no `NotebookTabs`; the other buttons as today. Classic keeps its hidden `h2` and tabs. In
   `LibraryScreen`: `ShelfEmpty` only when not (Margin and `tab === 'notebook'`), with the hidden `h1`;
   otherwise `LibraryView`. Body focus stays F-062's.
6. **Fullscreen** (AC-6). `use-controls.ts` passes `railZone` in Margin. CSS: with `[data-reading]` the rail
   is `position: absolute; left: 0; top: 0; bottom: 48px`; in Margin, undo F-041's top room
   (`aside { padding-top: 0 }`, search box `top: 8px`).
7. **Drawings.** Compare the built app at 1280 x 800 and 640 x 480 with `DetailReading`, `DetailView`,
   `DetailTools`, `DetailNarrow` (and `DetailLibrary` for the header): rail order and spacing, separator,
   menu place and segments, bar order. Report every difference left (F-065, F-042 and F-063 items excepted).

## 5. Tests
e2e in the new `e2e/margin-rail.spec.ts`, Light, `outline.pdf`.

| Test | Type | Asserts |
|---|---|---|
| `F061_AC1_rail` | e2e, 1280 x 800 and 640 x 480 | no `header`; rail 56 px at x 0; order and names; 44 px buttons; Settings at the foot; label on hover and on keyboard focus; bar and reading view start at x 56; pages at fit size for that area; all buttons visible at 640 x 480 |
| `F061_AC2_railButtons` (regression case) | e2e | each of the five: click opens, `aria-pressed`, 2 px frame, second click closes (not Settings); each shortcut sets the same state; Tab from the page goes down the rail |
| `F061_AC3_viewMenu` | e2e, also 640 x 480 | width, place, order, inside the window; one action per group, frame follows, menu stays; page key does nothing while open and turns after closing; keyboard open focuses first control, arrows move; Escape, outside click, `View` close with focus on `View`; Fullscreen closes it; `until 07:00` only after an evening override (`helpers/evening.ts`) |
| `F061_AC3_menuKeysAndFocusReturn` | unit, `lib/menu.test.ts` | the two functions as tables |
| `F061_AC4_titleOnBar` | e2e, long-named copy of the fixture (check it has no Info title), 900 wide | one `h1` on the bar before the chapter line, muted; title ellipsized while the chapter line is whole; full title on hover |
| `F061_AC5_libraryAndNotebook` | e2e, two launches | AC-5's walk with a book (framed button, hidden bar, `h1`, no tabs, Back / Escape / Ctrl+L, second clicks); no book, empty Library: three buttons, Notebook shows, Library returns to the shelf |
| `F061_AC5_tabResetsOnShowAndHide` | unit, `stores/library-store.test.ts` | `showNotebook`, `setTab`, `show` / `hide` reset |
| `F061_AC6_leftZoneInMargin` | unit, `lib/fullscreen.test.ts` | `railZone` at 47 / 48 / null; `controlsShown` with `railZone` true, false (top zone ignored) and undefined |
| `F061_AC6_fullscreenRail` | e2e | hidden after 1,500 ms; left zone within 200 ms; Tab; menu and a panel hold it; ends 48 px above the bottom; page boxes unchanged; click on the bar's left arrow turns; stays on the Library |
| `F061_AC7_classicToolbarBack` | e2e | Margin then Classic: toolbar controls there, no rail |

**Test contract** (tester): the View menu's panel is `[data-testid="view-menu"]`; its zoom and segment
buttons are named exactly `Zoom out`, `Zoom in`, `Fit spread`, `Fit width`, `Light`, `Sepia`, `Dark`,
`Left to right`, `Right to left` (DOM order), then `Fullscreen` / `Leave fullscreen` (may include `F11`);
each rail button's label is a `[data-rail-label]` inside the button's parent; `menuKeyAction` from index -1
goes to 0 forwards and to the last backwards.

10 tests. **Tester also rewrites, for Margin only** (weakening nothing for Classic or Japanese, naming each):
`F058_AC5_stitchedFocusRing` (Tab reaches the rail, not a `header` button), `F058_AC7_nothingMoves`
(`e2e/margin-look.spec.ts`; no Margin `header`), `F059_AC7_messagesAboveAndNarrow` (title shortens first),
any tab or heading step in `e2e/margin-library.spec.ts`.

**e2e specs to run:** `margin-rail`, `margin-look`, `margin-bar`, `margin-library`, `fullscreen`, `notebook`,
`library`, `library-open`, `zoom`, `themes`, `evening-theme`, `direction-per-book`; then the regression suite.

## 6. Dependencies
None.

## 7. Risks
- A `menu` modal flag left set would block page keys: the effect cleanup (step 3); AC-3 turns a page after closing.
- A helper clicking a toolbar name (`Contents (Ctrl+Shift+C)`, `Settings (Ctrl+,)`) finds nothing in
  Margin, where rail names are plain: see Shared surfaces.
- F-062 merges second-hand into `library-store.ts`, `library-view.tsx` and `styles.css`: keep its version of
  the store members; the CSS blocks stand side by side.
- No spike needed.

## 8. Shared surfaces
| Surface | Change | Existing tests that assert it |
|---|---|---|
| App layout in Margin (no `header`) | rail, `h1` on the bar | `margin-look.spec.ts` `F058_AC5_stitchedFocusRing`, `F058_AC7_nothingMoves`; `margin-bar.spec.ts` `F059_AC7_messagesAboveAndNarrow` |
| `e2e/helpers/contents-panel.ts` (`openContents`), `settings.ts`, `library.ts` | tester makes a helper work with the rail's names when a Margin test needs it | Margin callers: `margin-look.spec.ts`, `margin-bar.spec.ts` `F059_AC4_goToAndBack` |
| `controls().toolbar` | the rail in Margin | `margin-bar.spec.ts` `F059_AC6_fullscreenBarStepsBack`; `fullscreen.spec.ts` (Classic, unchanged) |
| `library-store` `tab` | new members | `library-store.test.ts`, `notebook.spec.ts` (Classic tabs, unchanged) |
| `modalStore` | new owner `menu` | `modal-store.test.ts` (unaffected) |
| Input map, session, saved files | None | |

Backlog: no item is tagged `→ F-061`. The two `→ QA team` notes about the Margin toolbar width and the
Margin Library tabs no longer apply once this merges.

## 9. Accepted gaps (Gaps for the QA team)
- Fullscreen on the Library or with no book has only `F11` (no `View`): the reader must know the key.
- Other app shortcuts (`Ctrl+F`, `Ctrl+L`, zoom keys) do nothing while the View menu is open: close it and press again.
- Pointer between 48 and 56 px on a shown fullscreen rail: it hides after 1.5 s; moving left brings it back.
- A drag that starts on the page while the menu is open may only close the menu: drag again.
- A look change while the menu or a panel is open, or while on the Notebook: at worst a control looks unset until reopened.
- Sepia and Dark rail and menu are not tested: a colour could be off.
- Right-to-left rail position is not tested: the rail has no direction rule.
- A file dropped while the menu is open: at worst the menu stays open over the new book.
- Fullscreen with no book (not the Library over a book) is not tested for the rail staying: same "not reading" rule as the Library.
- The search box holding the fullscreen rail is not tested (a panel and Settings are): the rail could hide while searching; move left.
- Under 900 px a panel over the page not covering the rail is not tested: close the panel with its own button.
- At 640 px wide the chapter line on the bar is clipped (no ellipsis on its "ends here" part) after the title has shrunk: widen the window.
- (code review) A password-protected file dropped while the View menu is open: arrows, Tab and Escape go to the menu until you click in the password box (the click closes the menu).
