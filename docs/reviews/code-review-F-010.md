# Code review: F-010 Highlights panel

## Round 1 — 2026-11-22
Verdict: APPROVED (0 blocking, 3 non-blocking)

Ordinary tier: no broken-code spot-check. The builder's commits `4500345` and `461d9ad` changed
no test file (only `src/**` non-test files and docs; `461d9ad` only sets the spec's status to
`in-review`). The tester's fix commits `3167757` (the 1280 px check no longer requires the
zoom/theme buttons to be 40 px *high*: they are 40 × 32 there; the 640 px check still requires
32 × 32 for every one of them) and `a44fd78` (the shimmer recorder uses a 4 ms interval and a
MutationObserver instead of `requestAnimationFrame`, which is sparse in the quiet window) match
the real layout and timing; neither weakens an assertion of the spec.

### Checks
| Check | Result |
|---|---|
| build | pass (only the old lucide-react "use client" warnings) |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass: 97 files, 758 tests |
| e2e (highlights-panel, area-highlighter, text-highlighter, navigation, library-open, settings, book-spread, zoom) | pass: 92 of 92 (3.4 min) |
| check-ac F-010 | pass: all 6 ACs have a test |
| check-pins | pass |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `highlight-order.test` (sort by page / shown top / createdAt, rotations, missing geometry, `rowLabel` cases, `panelRowOf`), `input-map.test` (`isPanelKey`), e2e `F010_AC1_*` (button and shortcut, go-to input, rows in order with line clamp, reading area −320 px and refit, "Page 13" in DeepWork and java precisely, 640 × 480 toolbar on one row with 32 px icon buttons and 320 px left of the panel) | Labels use the same rule as F-004's `formatIndicator` (`labels[n-1] ?? n`) |
| AC-2 | yes | `jump-to-highlight.test`, `reveal.test`, e2e `F010_AC2_*` (click in both directions, single-page at 800 px, `Enter`, 200 % scroll into view, two `Escape` presses) | Select comes after `setCurrentPage`, so F-008's page-change deselect doesn't undo it; page sizes are loaded once per document, so the reveal's measurement can't be overtaken by a later relayout |
| AC-3 | yes | `highlight-order.test` (`focusAfterDelete`), e2e `F010_AC3_*` (row, page, saved file, title, toast; focus next / previous / close; Undo puts the row back in order) | The store removes only after main saved it, so a failed delete leaves the row (edge case met) |
| AC-4 | yes | `panel-store.test`, `highlight-messages.test`, e2e `F010_AC4_*` (empty, changed, shimmer only after 300 ms of loading, no book: disabled and shortcut no-op) | |
| AC-5 | yes | e2e `F010_AC5_*` (row appears / disappears live; `→`, wheel, `Ctrl+G` with the panel open) | The panel never touches `modalOpen` |
| AC-6 | yes | `panel-window.test`, e2e `F010_AC6_*` (first row visible within 1 s, "Highlights (5000)", under 100 rows mounted, last row scrolled to and opened; Tab over the first rows; Escape returns focus to the button) | |

Edge cases with tests: read-only (disabled Trash with the tooltip), panel stays open on a new
book, split highlight gives two rows, and the backlog fix for the area tool
(`F010_Backlog_areaPointerDownClearsOtherPagesSelection`). `TextLayer` now uses `usePageKind`
(the second backlog item); the text-highlighter spec still passes.

### Rules and architecture
- No network, IPC, preload or main-process change; nothing new is saved. No logging of
  highlight text (the only log path is `loadPageLabels(doc, warn)`).
- Pure logic in `lib/` with unit tests (`highlight-order`, `panel-window`, `reveal`,
  `isPanelKey`, `panelChangedMessage`); the store in `stores/panel-store.ts`; only `pdf/`
  imports PDF.js (the panel uses the `pdf/` wrapper's `getPageGeometry`).
- UI: tokens only (`bg-surface`, `border-border`, `text-muted`, `bg-accent-soft`, `text-warning`,
  `bg-surface-raised`); `aria-label`s on every icon button; the row list has `role="list"` with
  `aria-setsize`/`aria-posinset` for the windowed rows; `dir="auto"` on snippets; slide only on
  the inner content (the 320 px wrapper snaps, so the spread refits once) and none with reduced
  motion (base-layer rule plus a 0 ms close timer).
- Escape order is right: the panel's React `onKeyDown` runs before F-008's window listener and
  leaves `Escape` alone while a selection or selected highlight exists; when it closes the panel
  it calls `preventDefault`, so app-events doesn't also close the library.

### Findings
1. **A failed highlights load leaves a blank panel** (non-blocking)
   - Where: `src/renderer/src/features/highlights-panel/highlights-panel.tsx:55` and `:119`
   - Problem: when F-007's load fails, the store stays at status `none` with a book open (it
     logs one line, no toast). The panel then shows only the title "Highlights" and an empty
     body: no empty, loading or error state. The spec doesn't define this case, but the
     ui-design "Required states" asks for an error look.
   - Suggested fix: show a short error line (`--danger` icon, "Couldn't read the highlights for
     <file>.") when a book is open and the status is `none` after a load attempt. Backlog.
2. **Input map not updated yet** (non-blocking)
   - Where: `docs/features/F-004-navigation.md` "Input map" (plan step 10)
   - Problem: the plan said to add the `Ctrl+Shift+H` row and the panel's `Escape` step to the
     Input map; the builder didn't. The release doc ("Input map additions") defers this to Gate 2,
     and F-008/F-009's rows aren't there either, so it belongs to the v0.2 release gate.
   - Suggested fix: add all v0.2 rows from `docs/releases/v0.2.md` at the release gate.
3. **Comment separated from its block** (non-blocking)
   - Where: `src/renderer/src/styles.css:147-169`
   - Problem: the panel's keyframes were inserted between the `animate-fade-in` comment and the
     `--animate-fade-in` variable, so that comment now sits above the panel's animation.
   - Suggested fix: move the panel block above the fade-in comment.

### Fixed since the previous round
- (first round)
