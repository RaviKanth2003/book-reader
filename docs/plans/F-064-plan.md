# Plan: F-064 Notebook and Settings as screens

2026-12-26. Team B planner. Spec: `docs/features/F-064-notebook-and-settings-screens.md`.
Written against `feature/F-063-panels-on-the-left` (2a8f216); build on a new branch after F-063 is on `main`.

## Spec problems

None blocks the build. For the product-owner at Gate 2; the plan takes the choice shown.

1. **"Margin (preview)" does not fit one line** in a third of 300 px (about 120 px of text, 99 px of
   room). The Look group's labels may wrap to two lines inside the 36 px (13/16 px for that group
   only). Words and equal parts stay.
2. **The Notebook's header buttons** (`Add folder`, `Open a file`, `Back to …`) are in `library-view.tsx`
   today, and the AC and drawing do not name them. They stay, at the right of the 44 px heading line
   (`features/library` is team-c's ground, and removing a button is a behaviour change).
3. **Block name "Search site"** (AC-4) repeats the row's label `Search site`; the drawing says `Look up`.
   ~~The AC wins~~ **Product owner, 2026-12-26: the block is named `Look up`** (AC-4 corrected); the row
   label `Search site` stays (it names the select).
4. **A book without a sensible title:** the Library's cloth comes from the *cleaned* file name, the
   Notebook's title text is the raw file name (F-050). The cloth follows the Library (AC-2); the title
   text is unchanged.

## 1. Summary

In Margin, the Notebook is a white 720 px column with a cloth block before each book, and Settings is a
screen laid over the main area (the book, Library or Notebook stays mounted but invisible behind it).
The dialog and the screen share one set of controls. Classic and Japanese look and behave as before.
No main, preload, IPC or saved-data change.

```
reading-row [data-screen="settings"]
  ├─ panels, main      visibility:hidden (no paint, no focus, no clicks; nothing re-mounts or re-sizes)
  └─ SettingsScreen    absolute, inset 0, scrolls, desk colour      (only Margin && open)
rail (outside the row): Library · Notebook · [Settings]
```

Why a layer and not a swap: "returns to where I was" then costs nothing (page, scroll, tab, panels).

## 2. Files (all under `src/renderer/src/` unless said)

| File | Change |
|---|---|
| `features/settings/settings-controls.tsx` (new) | `RadioGroup`, `TimeField`, option lists and one component per setting, plus `ReadOnlyNote`, moved out of the dialog. Each reads the settings store itself |
| `features/settings/settings-dialog.tsx` | Composes them in today's order; **same DOM as today** (added `data-setting="…"` attributes only) |
| `features/settings/settings-screen.tsx` (new) | The screen: heading, blocks in AC-4's order, focus and `modalOpen` |
| `features/settings/screen.ts` (new) | `settingsScreenShown`, `useSettingsScreen`, `leaveSettingsScreen`, `pressSettings` |
| `features/settings/data-section.tsx`, `windows-section.tsx` | `data-setting="data"` / `"windows"` on the root; no other change |
| `app.tsx` | Margin: `<SettingsScreen/>` in the reading row when shown; `<SettingsDialog/>` not rendered at all (two sets of radios with one `name` would fight) |
| `main.tsx` | `openSettings: pressSettings`; new `settingsScreen` dep for app-events |
| `app-events.ts` | The screen's `Escape` step |
| `features/rail/rail.tsx` | Book tools hidden and only `Settings` framed while the screen shows; `Library`/`Notebook` leave it; `Settings` toggles |
| `features/fullscreen/use-controls.ts` | `isReading()` is false while the screen shows (rail docked, AC-6); subscribe to `settingsPanelStore` |
| `features/notebook/notebook-view.tsx` | Margin drawing and flow windowing; Classic branch unchanged |
| `features/notebook/notebook-rows.ts` | Header item gets `cloth` |
| `lib/panel-window.ts` | Three Margin item kinds and their estimated heights |
| `styles.css` | One block at the end |

Not touched: `features/library/*` (the Notebook's column is styled from `styles.css` with `:has`),
`stores/settings-panel-store.ts` (`open` stays the one truth).

## 3. Interfaces

```ts
// features/settings/screen.ts
export function settingsScreenShown(): boolean       // panel open && settings.look === 'margin'
export function useSettingsScreen(): boolean
export function leaveSettingsScreen(): void          // closePanel(); settingsButtonRef.current?.focus()
export function pressSettings(): void                // shown ? leaveSettingsScreen() : openPanel()

// app-events.ts (AppEventsDeps)
settingsScreen?: { shown(): boolean; questionOpen(): boolean; leave(): void }
// main.tsx: questionOpen = document.querySelector('dialog[open]') !== null || modalStore.isHeldBy('link-question')

// lib/panel-window.ts
export type NotebookItemKind = 'header' | 'row' | 'margin-header' | 'margin-row' | 'margin-note-row'
// estimates: margin-header 53, margin-row 44, margin-note-row 59; 'header' 48 and 'row' 76 unchanged.
// notebookOffsets / notebookHeight / notebookWindow keep their signatures.

// features/notebook/notebook-rows.ts: the header item gains
cloth: Cloth   // spineColour(displayTitle(book.title, book.fileName)), from lib/spine and lib/book-title
```

Test contract: the screen is `<section data-settings-screen aria-labelledby="settings-title">` (a region
named `Settings`, `h1` inside). Groups keep their legends, radios and `#settings-*` ids. The Notebook keeps
every `data-testid` of `e2e/helpers/notebook.ts`; new: `data-notebook-cloth` (+ `data-light`) on the block.

## 4. Steps

1. **Split the controls** (AC-5, AC-7). Move them to `settings-controls.tsx`; the dialog looks and works
   as before. Check: typecheck; `settings`, `evening-theme` specs.
2. **The screen** (AC-3, AC-5). `screen.ts`, `settings-screen.tsx`, `app.tsx`, `main.tsx`.
   - On mount: focus the first Theme radio and `modalStore.setModalOpen(true)`; on unmount set it false.
     This is the dialog's own guard, so page keys, wheel, `Ctrl+F`, `Ctrl+O`, `B`, `Ctrl+L` do nothing.
     Switching the look inside Settings swaps frames: React runs the old frame's cleanup before the new
     one's effect, and `open` stays true.
   - `WindowsSection` and `DataSection` mount with the screen, so each visit reads afresh.
   - `data-screen="settings"` on the reading row; CSS hides the other children with `visibility`
     (do **not** wrap the panels: `styles.css` selects `reading-row > [data-dock]`).
3. **Ways out** (AC-3, AC-6).
   - `app-events.ts`: a **capture** `keydown` listener. `Escape`, not `defaultPrevented`, screen shown,
     no question open: `preventDefault`, `stopImmediatePropagation`, `leave()`. Capture, so that nothing
     hidden under the screen (selection, popup, library, fullscreen) spends the press first. With the
     restore confirm open it does nothing, and the dialog cancels itself.
   - `Ctrl+,` needs no app-events change (`pressSettings`).
   - Rail: `Settings` calls `pressSettings`. While shown: `Library` = close panel, `toggleLibrary()` if the
     Library is not already shown, `setTab('books')`; `Notebook` = close panel, then today's action.
     `aria-pressed` false on both; separator, book tools and `ViewMenu` not rendered.
   - `use-controls.ts` as in section 2.
4. **Settings styles** (AC-4, AC-6), at the end of `styles.css`, Margin only, tokens only.
   - Screen: column 760 px max, centred, padding 20 px 0; `h1` 24/600, line 36; blocks 12 px apart,
     `--surface`, 1 px `--hairline`, 4 px radius, 16 px padding; block name column 116 px (15/600, line 36),
     rows 16 px apart. Version line Mono 13 muted, 17 px left.
   - Row grid `1fr 300px`: label (15/400, line 36) and help (13/18 muted) left, control right. Fieldsets:
     float the `legend` so it can be a grid item. Evening theme: outer box is the grid, the fieldset a
     `subgrid` over rows 1-2, time fields at column 2 row 2, "Pick two different times." at row 3.
   - Choices: one 300 px, 36 px segmented control (outer 1 px `--control-border`, 1 px dividers), equal
     parts, chosen = 2 px `--focus-ring` frame and 600, never filled; keep the F-058 focus ring.
   - `data` and `windows` roots are blocks themselves: their `h3` is the name column (15/600).
   - `@media (max-width: 815px)`: one column per row, control under label and help, max 300 px.
5. **Window heights** (AC-2). `panel-window.ts` and its unit test.
6. **Notebook drawing** (AC-2). In Margin, `notebookItems` map to the `margin-*` kinds and
   `NotebookList` lays items out **in normal flow** between two spacers (`overflow-anchor: none`):
   top = `offsets[start]`, bottom = `height - offsets[end]`. Rows then have their real height (44 px or
   more) without measuring or clipping; the estimates only choose what is mounted, and the error is at most
   the few mounted extras, which the overscan covers. Classic keeps absolute fixed rows.
   Header: 14 px top padding, block 6 x 32 (`--cloth`, Dark `--cloth-dark`, light cloth 1 px
   `--control-border`), `h2` 15/600 `dir="auto"`, spacer, count 13 muted, badge; hairline under.
   Row: 8 px above and below, `min-height` 44, 12 px square (testid `notebook-row-dot`), text 15 px
   (2 lines; 1 with a note, as today), note line 13 muted with the icon, page at the right Mono 13 muted.
7. **Notebook column** (AC-1). CSS only: `div:has(> [data-testid='notebook'])` under Margin becomes 720 px
   max (border-box), `min-height: 100%`, `--surface`, 1 px hairline left and right, padding 16 32 20,
   gap 8; its first child (the header) is static, no margins or padding, `min-height` 44, no background.
   `h1` 24/600. `[data-testid='notebook']` gap 0. Add `[data-testid='notebook']` to F-059's five mark
   colours (Light/Sepia and Dark). Leave the column a plain flex column: F-051 puts its filter box under
   the count line, above the first group (its spec, AC-7), and turns the row into a button (build neither).
   Check: `notebook`, `notebook-many`, new spec.

## 5. Tests

New `e2e/margin-screens.spec.ts`; unit in `lib/panel-window.test.ts`. 8 tests.

| Test | Asserts | Fixture |
|---|---|---|
| `F064_AC1_notebookColumn` | at 1280 x 800: 720 px, centred in main, desk vs white, side hairlines, 32 px padding, `h1` 24/600 in 44 px, count line 13 muted, full height; with many rows (scrollbar) still 720 and centred; no textbox | `highlight-text.pdf`, `outline.pdf`, highlights written before launch |
| `F064_AC2_groupsAndRows` | cloth colour equals `spineColour`, edge only on a light cloth, `h2`, count, `Missing`, hairlines, row height 44+, square colour, 15 px text, `Area highlight`, note line, Mono page; relaunch with 5,000: at most 40 mounted at top, middle and end, last row reachable, no overlap of neighbours | as AC-1; synthetic files |
| `F064_AC2_marginWindowStaysSmall` (unit) | Margin kinds, viewport 800: at most 40 items at any scrollTop, last item included at the end, Classic offsets unchanged | none |
| `F064_AC3_settingsIsAScreen` | button and `Ctrl+,`: no dialog, `h1`, bar hidden, rail names and frame, focus on first radio; `Escape`, `Ctrl+,`, `Settings` each return (same page) with focus on rail `Settings`; from Library and Notebook returns there; `Library`/`Notebook` go there; arrows, PageDown, wheel over the screen, `Ctrl+F` leave the page number alone. **Regression case** (`npm run regression:add`) | `outline.pdf` |
| `F064_AC4_blocks` | column 760, block order and names, 12 px gaps, border/radius/padding, row label left and 300 px control right, 36 px controls, chosen frame 2 px and no ink fill, Mono time fields, no overflow in any choice | none (evening theme on) |
| `F064_AC5_everythingStillWorks` | Dark, Fit width, Right to left, evening time, search site: applied and in `settings.json`; `Back up…` result line; `Restore…` shows the confirm, `Escape` closes **only** the confirm, data files unchanged; then confirm restores (F-031 helpers); choose Classic: dialog, choose Margin: screen; read-only file: note first, file bytes unchanged | `outline.pdf` |
| `F064_AC6_narrowAndFullscreen` | 640 x 480: no sideways scroll on both, control under label and at most 300 px, `Tab` to `Restore…`/`Open with` scrolls it into view; fullscreen: rail visible after the pointer rests in the middle (both screens), `F11` leaves | `outline.pdf` |
| `F064_AC7_classicAndPictures` | Classic: dialog, Notebook tabs; saves `margin-notebook.png`, `margin-settings.png`, `margin-settings-dark.png` | as AC-1 |

Light only, except the Dark picture. Manual (Gate 2): ui-designer compares the pictures with the drawings.

## 6. Dependencies

None.

## 7. Risks

- **Flow windowing** (step 6): a jump while scrolling would mean scroll anchoring is not working on a
  spacer. Check by scrolling the 5,000 case; fallback is fixed heights (44 / 59 px, one text line), which
  changes what a row shows, so report it rather than switch silently.
- **`visibility` under the screen:** a descendant with `visibility: visible` would show through (none in
  the code today).
- **CSS grid on a fieldset** (step 4): check by eye in AC-7's pictures.
- F-065 shares `rail.tsx`, `app-events.ts`, `styles.css`: keep the edits local.
- Gate 2 (PO): F-004 input map and `docs/releases/v0.2.md` get the `Escape` step and `Ctrl+,` toggle.

## 8. Shared surfaces

- **Settings in Margin is no longer a dialog; `Ctrl+,`/`Settings` toggle it; no `Close` button.**
  Helpers: `e2e/helpers/settings.ts` (keep `settingsDialog` dialog-only; add a "dialog or screen" locator
  for groups, radios and the open helpers; a close helper that uses `Close` in Classic and `Escape` in
  Margin). `look.ts` needs no change. Merged tests the tester updates (nothing weakened for Classic):
  - `margin-look.spec.ts`: `F058_AC1_chooseMarginAndRestart`, `F058_AC3_fontsCornersNoShadow`
    (`dialog[open]`), `F058_AC4_chosenIsFramedNotFilled` (segmented control replaces separate boxes),
    `F058_AC5_stitchedFocusRing`, `F058_AC7_nothingMoves`
  - `margin-rail.spec.ts`: `F061_AC2_railButtons`, `F061_AC5_libraryAndNotebook`,
    `F061_AC6_fullscreenRail`, `F061_AC7_classicToolbarBack`
  - `margin-open-book.spec.ts`: `F070_AC5_themeFilterNoNewRender` (`settingsClose`)
  - `margin-panels.spec.ts`: `F063_AC7_classicBackAndPictures`
  - `F058_AC1`, `AC6` and `F061_AC2`, `AC5` are in `e2e/regression.json`: run it.
- **Input map:** `Escape` gains "leaves the Settings screen"; `Ctrl+,` also leaves (Margin only).
- **Rail:** book tools absent while the screen shows. **Fullscreen:** not "reading" then.
- **Notebook:** Margin rows are in flow, not absolute; test ids unchanged (`helpers/notebook.ts` as is,
  its `boxOf`/scroll helpers work in both).
- **Test hook:** none.

Specs to run: `margin-screens`, `margin-look`, `margin-rail`, `margin-open-book`, `margin-panels`,
`settings`, `notebook`, `notebook-many`, `backup-restore`, `evening-theme`, `look`, `open-with`,
`web-search`, `fullscreen`, plus the regression suite.

## 9. Accepted gaps

- A book opened while Settings shows (drop, second launch): it opens behind the screen; `Escape` shows it.
- Fullscreen over a book: after leaving Settings the rail may step back and drop its focus, as after the
  dialog today.
- A toast while Settings shows over a book may sit 64 px up, as if the hidden bar were there.
- Scrolling a very long Notebook: the scrollbar thumb may shift slightly (estimated heights).
- Sepia and Dark on both screens are not tested beyond the Dark picture: a wrong colour is cosmetic.
- Loading, empty, failed and "too many" inside the column: words are F-050's, tested in Classic only.
- A right-to-left title or note: `dir="auto"` as today, not tested.

Left out by the tester (2026-12-26):
- A network-drive book's badge and cloth in the Margin Notebook: the same element as `Missing`; wrong look only.
- Settings opened over a loading book, or over an open side panel: it may show the wrong thing once; `Escape` or reopening puts it right.
- The read-only note's and `Your data` result line's exact drawing on the screen: cosmetic (their words and place are tested).
- Text sizes and colours inside the column in the two other themes, and a wrapped very long book title in a group header: cosmetic.

From the code review (2026-12-26):
- `Ctrl+,` while another dialog is open in Margin: the screen opens behind it and shows once that dialog closes.
- `Ctrl+,` during the restore question is not tested: at worst the question goes away with nothing restored.
- On the screen the restore question's heading takes the block-name style (no space under it): cosmetic.

## Gaps for the QA team

- The Margin states of AC-2 (loading, empty, failed, footer lines) inside the column.
- The link question and a toast over the Settings screen.

From the build (2026-12-26):
- After the window changes width, an unmounted Notebook row's kept height may be old until it is shown again: the scrollbar thumb may shift.
- F-058 AC-1 (Margin drawn within 200 ms of the click) passed 20 of 20 alone, but the margin is thin on a loaded PC (one forced style and layout of the whole page is still inside the click).

Differences from the drawings left for Gate 2: `Search site` is the native select (no divided arrow box); the Look group (not drawn); the Notebook's `Back to`, `Add folder`, `Open a file` (decision 11); `Page 3` where the drawing has `42` (F-040's form).

From the code review (2026-12-26):
- The highlight and bookmark keys (`H`, `1`-`5`, `Delete`, `B`) with a selected highlight behind the Settings screen: they share the page keys' guard, which AC-3 tests; a test of their own would pin it.
- Page keys stay blocked after the look is switched from Classic to Margin with Settings open (AC-5 presses keys only after leaving).

## Backlog

No item is tagged `→ F-064`; `docs/backlog.md` is unchanged.
