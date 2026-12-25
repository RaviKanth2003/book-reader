# Plan: F-045 Link peek

2026-12-23, planner (Team B). Spec: `docs/features/F-045-link-peek.md` (`ready`). Release: v0.10
(no file in `docs/releases/`; `ROADMAP.md` and `docs/reviews/po-decisions-v0.10.md` hold it).
Backlog: no line is tagged `→ F-045`.

## Spec problems (for the product-owner; none blocks, the plan takes the stated reading)

1. **"Never covers the link" (AC-6) against "below, else above, else the larger side".** A full
   card (about 540 px tall) often fits neither above nor below in a 900 px window. Plan: below,
   above, then left/right of the link (the reading-end side first), and only if no side holds it,
   the picture is shrunk into the larger of the above/below rooms.
2. **"Box at most 360 × 480"** is read as the picture box; the card adds padding and the caption line.
3. **AC-5 early leave:** `links.pdf` draws much faster than the 200 ms close delay, so "cancelled"
   needs a test delay (`setPeekDelay`) that holds the drawing unfinished. `cancelled` counts closes
   of an unfinished drawing. "No render task is left running" is not in `peek()`: unit test.
4. **`Alt` + click on a link that cannot peek** (web, other, shown page): behaves as a plain click,
   as today. `Alt` with `Ctrl`, `Shift` or `Meta` does nothing on any link (AC-7).
5. **"Pointer rests":** the 500 ms timer is armed by pointer movement over the link, not by a link
   appearing under a still pointer after a jump; after `Escape` the pointer must leave the link
   before it can re-arm.

## 1. Summary

Resting on (or `Alt` + clicking) a link to a page not on screen shows a small picture of that page
beside the link, with `Page <label>` and `Go to page <label>`. A plain click still jumps. One
preview at a time, drawn once, cancelled and released on close. Renderer only; nothing saved.

## 2. Files

All under `src/renderer/src/` unless said.

| File | Change |
|---|---|
| `lib/link-peek.ts` (+ `.test.ts`) | new, pure: `canPeek`, `peekSize`, `peekPlacement`, `peekClick`, `peekFilter`, delays |
| `features/link-peek/peek-controller.ts` (+ `.test.ts`) | new: store, timers, the one render, release, close triggers that are injected. Node-testable |
| `features/link-peek/app-peek.ts` | new: the app instance (real stores, `pdf/`, DOM listeners) |
| `features/link-peek/peek-popup.tsx` (+ `.test.tsx`) | new: `PeekCardView` (pure markup) and `PeekPopup` (portal to `document.body`) |
| `features/link-peek/test-hook.ts`, `index.ts` | new: `peekTestState`, `setPeekDelay`, exports |
| `features/links/link-layer.tsx` | pointer handlers, `Alt` + click, no `title` when peekable, renders `PeekPopup` for its anchor page |
| `features/links/follow-app.ts` | new: today's `follow()` moved out of `link-layer.tsx`, used by both |
| `features/open-book/test-hook.ts`, `main.tsx`, `src/shared/e2e.ts` | `peek()`, `setPeekDelay(ms)` |
| `e2e/link-peek.spec.ts`, `e2e/helpers/link-peek.ts` | new (tester) |
| `e2e/links.spec.ts`, `e2e/page-offset.spec.ts` | tester: title assertions (section 8) |

`book-view.tsx`, `app.tsx`, `navigation.tsx`, `styles.css`, `src/main`, `src/preload`: **not
changed**. Shared with Team A: `test-hook.ts`, `main.tsx`, `src/shared/e2e.ts` (one added line each).

## 3. Interfaces

```ts
// lib/link-peek.ts
export const PEEK_REST_MS = 500, PEEK_SWITCH_MS = 150, PEEK_LEAVE_MS = 200, PEEK_SHIMMER_MS = 300
export const PEEK_MAX = { width: 360, height: 480 }
export const PEEK_CARD = { extraWidth: 18, extraHeight: 56, minWidth: 220 } // padding, borders, caption
export function canPeek(target: LinkTarget, shownPages: readonly number[], pageCount: number): boolean
export function peekSize(pageSize: Size, windowWidth: number, devicePixelRatio: number):
  { cssWidth: number; cssHeight: number; maxPixels: number }
// scale = min(min(360, 0.4 * windowWidth) / w, 480 / h); d = min(dpr, 2);
// maxPixels = round(cssWidth * d) * round(cssHeight * d)
export function peekPlacement(linkRect: Rect, picture: Size, windowSize: Size,
  direction: 'ltr' | 'rtl'): { left: number; top: number; picture: Size; side: 'below'|'above'|'left'|'right' }
// Rect, EDGE_PX, GAP_PX: from lib/meaning-placement.ts
export function peekClick(e: { altKey: boolean; ctrlKey: boolean; shiftKey: boolean; metaKey: boolean },
  peekable: boolean): 'follow' | 'peek' | 'nothing'
export function peekFilter(kind: PageKind): 'var(--page-filter)' | 'var(--page-filter-scanned)'

// features/link-peek/peek-controller.ts
export interface PeekRequest { doc: PdfDocument; anchorPage: number; key: string; target: number; linkRect(): Rect }
export interface PeekState {
  target: number | null; state: 'loading' | 'shown' | 'error'   // spec's store
  doc: PdfDocument | null; anchorPage: number | null
  slow: boolean; kind: PageKind | null
  place: ReturnType<typeof peekPlacement> | null; canvas: HTMLCanvasElement | null
}
export interface PeekDeps {
  renderPage: PdfApi['renderPage']; releasePage: PdfApi['releasePage']
  createCanvas(): HTMLCanvasElement
  windowPages(doc: PdfDocument): readonly number[]   // renderWindowStore, [] for another doc
  view(): { width: number; height: number; dpr: number; direction: 'ltr' | 'rtl' }
  blocked(): boolean                                 // modalStore.modalOpen
}
export function createPeekController(deps: PeekDeps): {
  store: StoreApi<PeekState>
  arm(req: PeekRequest): void      // pointer over a peekable link with no button down
  openNow(req: PeekRequest): void  // Alt + click
  leaveLink(): void; enterPreview(): void; leavePreview(): void
  pointerDown(): void              // cancels a pending rest
  close(): void                    // synchronous: cancel, canvas 0 x 0 and removed, release
  setDelay(ms: number): void       // test only
  stats(): { canvases: number; released: number; cancelled: number; running: number }
}
// test hook
peek(): { open: boolean; page: number | null; canvases: number; released: number; cancelled: number }
setPeekDelay(ms: number): void
```

**Rules the controller must keep**
- `close()` is **synchronous** and called from store subscriptions and DOM listeners, never from a
  React effect cleanup: `releasePage` cancels *every* render of that page, so a late release would
  kill the book view's own render after a jump.
- Release on close and on switch: `releasePage(doc, target)` unless `windowPages(doc)` holds it.
- After every `await` (geometry, render, kind, delay) check a request token; a stale request must
  not call `renderPage` or touch the store (otherwise a released page is loaded again).
- Order: `getPageGeometry` (swap width/height for 90/270) → `peekSize` → `peekPlacement` (its
  `picture` is the size drawn) → `renderPage` → `getPageKind` → `shown`. A failure of geometry or
  render → `error`; a failed kind → `'text'`. Log only the page number and error name (D10).
- `GoTo` button and link click: `close()` first, then `follow(target)` (→ `followLink(t, 'link')`).

## 4. Steps

1. **Pure rules** (`lib/link-peek.ts`). AC-4, 5, 6, 7. Check: unit tests.
2. **Controller** with fake timers and fake render/release. AC-1, 2, 5, 6. Check: unit tests.
3. **Card and popup.** `PeekCardView`: `bg-surface-raised`, 1 px `--border`, the meaning popup's
   `rounded-md shadow-page`, `p-2`, `aria-hidden="true"`, no `role="dialog"`; picture box
   (`bg-surface`, border, so the `animate-pulse bg-surface-raised` placeholder is visible) shown
   only when `slow`; canvas hidden until `shown`, then `style.filter = peekFilter(kind)`; error text
   `This page can't be shown.`; caption (`text-sm tabular-nums`) and ghost `Button` with
   `tabIndex={-1}` and `onMouseDown` preventDefault (never takes focus or drops a selection), at the
   reading-end side; `motion-safe:animate-fade-in`; `fixed z-30`. Labels from `usePageLabels(doc)`.
   AC-1, 6, 7. Check: static-markup test.
4. **Link layer.** `peekable = canPeek(target, useStore(renderWindowStore, shown), doc.pageCount)`.
   `onPointerMove` (`buttons === 0`, peekable, once per visit) → `arm`; `onPointerLeave` →
   `leaveLink`; `onPointerDown` → `pointerDown`; `onClick` → `peekClick`. `title` omitted when
   peekable; `aria-label` stays. `follow` moves to `follow-app.ts`. AC-1, 3, 4, 7.
5. **Closers** (`app-peek.ts`; attached while pending or open, detached on close). AC-2, 7:
   - `openBookStore` (page, doc, book gone), `zoomStore` (zoom, effective percent), `panelStore`,
     `searchStore.open`, `meaningStore.open`, `settingsPanelStore`, `modalStore.modalOpen` (covers
     Settings and the link question), reading direction;
   - `window` `blur`, `resize`, `wheel` (any); capture `scroll` from `book-view`; capture
     `focusin` on a text input (covers `Ctrl+G` and `Ctrl+F` without touching `navigation.tsx`);
   - capture `pointerdown` outside the card and outside any `[data-testid="page-link"]`;
   - capture `keydown` `Escape` on `window`: skip if `meaningStore.open` or the target is inside
     `[data-testid="go-to-page"]`; else `preventDefault`, `stopImmediatePropagation`, `close()`.
     So the selection, note editor, search box and panels get the next `Escape`.
   - Before opening (timer or `Alt` + click): not if `blocked()`.
6. **Test hook** (`peek`, `setPeekDelay`, `main.tsx`, `e2e.ts`). Then run the e2e specs.

## 5. Tests

E2e specs: **`e2e/link-peek.spec.ts`** (owned), plus `links`, `links-security`, `link-dialog`,
`back-after-jump`, `page-offset`. Fixture `links.pdf` unless said.

| Test | Type / file | Asserts |
|---|---|---|
| `F045_AC1_restAndAltClickShowPreview` | e2e | nothing before 500 ms (page clock); then picture of page 3 beside the link, caption `Page 3`, page 1, history `[]`; `Alt` + click shows within 100 ms; web link: no preview, click asks the question |
| `F045_AC1_restSwitchAndBlur` | unit, controller | 500 ms rest; `pointerDown` and blur-close cancel a pending rest; switch after 150 ms releases the old page |
| `F045_AC2_everythingCloses` | e2e | the seven closers, one each; pointer onto the card keeps it; selection: first `Escape` closes, second clears |
| `F045_AC3_clickAndButtonJumpOnce` | e2e | link click and button: [2, 3], no preview, history `[1]`, `Back to page 1`; quick click: 500 ms later `open:false`, `canvases:0` |
| `F045_AC4_canPeekTable` | unit, lib | web, other, above page count, shown page in spread and single; a good target |
| `F045_AC4_linkBackPeeksAndTitles` | e2e | at [2, 3] page 3's link peeks page 1, no `title`; web link's `title` is the URL |
| `F045_AC5_sizeCaps` | unit, lib | 360 × 480, 40% of width, ratio (also landscape), dpr 3 capped to 2 (`renderPixelSize` ≤ 720 × 960) |
| `F045_AC5_smallAndReleased` | e2e | caps at Fit spread and 200%; ten peeks each of 5 and 3: `released:10`, `canvases:0`; delayed peek left after 50 ms: `cancelled` +1 |
| `F045_AC5_staleAndHeldPages` | unit, controller | close before geometry resolves → `renderPage` never called; held page not released; pending handle cancelled, `running:0`, canvas 0 × 0; release happens inside `close()` |
| `F045_AC6_placementTable` | unit, lib | each edge and corner, ltr and rtl, a 640 × 480 window: ≥ 8 px inside, never over the link |
| `F045_AC6_errorAndFilter` | unit, controller + card | failing render → `error`, message and button present; `peekFilter` text/scanned |
| `F045_AC6_shimmerAndThemes` | e2e | delay > 300 ms shows the shimmer; canvas filter in Light, Sepia, Dark; reduced motion: no animation |
| `F045_AC7_labelsAndKeys` | e2e | `pageOffset: 2`: `Page 1` / `Go to page 1`; `Alt` alone nothing; `Alt+Left` closes and goes Back; `Ctrl`/`Shift` + `Alt` + click nothing; none with Settings or link question open; no label or URL in the log |

## 6. Dependencies

None.

## 7. Risks

- **Release racing the book view** (section 3 rules): the unit test plus `F045_AC5` cover it.
- **Events through the portal** bubble to the link layer in React's tree: no ancestor handles them
  today; the card does not rely on it.
- **Quiet test window:** `blur` is dispatched by the test; delays are measured with the page clock.
- **F-041 (Team A)** also adds an `Escape` step: the peek's capture listener already runs first, as
  the spec's order asks. Whoever merges second re-runs `F045_AC2`.
- Gate 2 doc updates (input map, F-025, F-037) are listed in the spec; not the builder's work.

## 8. Shared surfaces

- **Link areas' `title`** (gone when peekable): `e2e/links.spec.ts` `F025_AC6_hoverCursorAndTooltip`
  (page 3 link: `title` becomes null, assert the `aria-label`); `e2e/page-offset.spec.ts`
  `F040_AC4_everythingFollowsAndClears` (line 257, same). `linkAt` in `e2e/helpers/links.ts` may
  gain `label`. Web `title` unchanged.
- **Link click** goes through `follow-app.ts`: covered by `links`, `links-security`,
  `link-dialog`, `back-after-jump`.
- **Hovering a link in an existing test** for 500 ms now opens a preview; clicks still jump.
- **Test hook:** two members added, none changed.
- **Escape / input map:** one capture step, only while a preview is open.
