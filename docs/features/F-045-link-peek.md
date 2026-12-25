---
id: F-045
title: Link peek
release: v0.10
status: done (review)
depends_on: [F-002, F-005, F-024, F-025, F-028, F-037, F-040]
---

Gate 1: decided by Fable (product-owner agent) in the learner's place on 2026-12-20
(`docs/reviews/po-decisions-v0.10.md`).

Gate 2: product acceptance **Accept**, product-owner 2026-12-23 (merged as `6ec7f56`; same file,
"F-045 Gate 2"). The spec below reads as built: see "Decisions (Gate 2)".

## User story
As a reader of a technical book that says "see Figure 9.5" or carries footnote links, I want to
look at the linked page in a small preview without leaving the page I am reading, so that a quick
check never moves me at all (idea 6 in `docs/reviews/feature-ideas-2026-11-29.md`: "following one
throws me to another page and I lose my place"; learner 2026-12-20: v0.10 "Reading comfort", fifth
in the list).

## Build order / shared files
- **v0.10 build order:** Team B: F-043, then **F-045**. Team A: F-041 → F-042 → F-044. F-045 may
  run on Team B beside F-041 and F-042; it must be **merged before F-044 starts** (F-044 changes
  how `pdf/` draws every page; F-046 proves the peek shows a turned page turned).
- **After v0.9 (F-037 and F-040):** a click that jumps goes through F-037's `followLink(target,
  'link')` → `jumpToPage`, as the link layer does after F-037; the peek itself never calls it. The
  caption's page name comes from F-040's `usePageLabels(doc)`. `features/links/link-layer.tsx` is
  changed by F-037 and F-040 first, so F-045 cannot start before they are merged.
- **Files F-045 changes (checked by grep 2026-12-20):** `src/renderer/src/features/links/link-layer.tsx`
  (pointer and `Alt`+click handling on the link areas; today one `onClick={() =>
  follow(link.target)}` per area and a `title` tooltip), a new `features/link-peek/` (popup, store,
  the one small render), a new pure `lib/link-peek.ts` (when to peek, size, placement; placement
  follows the pattern of F-036's `lib/meaning-placement.ts`), the test hook. It **uses, unchanged:**
  `pdf/pdf-api.ts` `renderPage` and `releasePage`, `features/links/follow-link.ts`,
  `stores/render-window-store.ts` (to know which pages the book view itself holds).
- **Beside F-041 and F-042 (Team A):** the only shared file is the test-hook file, where each
  adds its own reading (planner, 2026-12-20). Renderer only: nothing in `src/main`, no IPC, no
  preload, no saved data.
- No new dependency, no new CSS token (F-033 AC-4 pins the token set).

## Scope
In:
- For a link inside the PDF whose target is another page not on screen: resting the pointer on it
  for 500 ms, or `Alt` + click, shows a small picture of the target page next to the link
- The preview closes when the pointer leaves, on `Escape`, and on anything that changes the view
- A plain click still jumps (unchanged, recorded by F-037); a `Go to page` button in the preview
  does the same
- One preview at a time, drawn small, cancelled and released so it costs no lasting memory
- The preview follows the theme, the page-number offset (F-040) and, after F-044, a turned page

Out (goes to `docs/backlog.md`):
- A preview for web links (D15: the question dialog is the only route), for Contents rows,
  highlights or bookmark rows, search results, or F-038's scrubber (a proposal in the product
  owner's report, not scope)
- Showing only the part of the page the link points at, or zooming inside the preview (Decisions 2)
- Text selection, highlights or working links inside the preview: it is a picture
- Keyboard access to the peek: links are not reachable by `Tab` yet (backlog 2026-11-21); the peek
  comes with that when it is built
- Pinning a preview so it stays open (product spec §6: no split view)
- Touch and pen gestures

## The rules
- **When a link can peek** (`canPeek`): its target is `kind: 'page'`, the page exists, and it is
  **not** one of the pages now shown. Web and `other` links never peek.
- **Opening:** the pointer rests inside one link area for 500 ms without a mouse button down; or
  `Alt` + click on it (opens at once and **does not jump**). While a preview is open, moving to
  another peek-able link switches after 150 ms.
  **As built (Gate 2, Decisions 7 to 9):** the 500 ms start when the pointer **moves** over the
  link, once per visit: a link that comes to lie under a still pointer (after a jump or a page
  turn) opens nothing, and after a preview was closed with the pointer still on its link, the
  pointer must leave the link before it can open again. A mouse button pressed during the 500 ms
  cancels them. `Alt` + click on a link that cannot peek (web, `other`, a page now shown) is a
  plain click, as before F-045: it never shows a preview. `Alt` + click with `Ctrl`, `Shift` or
  `Meta` also held does nothing on any link.
- **Closing:** the pointer is outside both the link area and the preview for 200 ms; `Escape`
  (its place in the order: after "closes go-to-page" and "closes the meaning popup", before every
  later step); a click outside; any page change
  (keys, wheel, jump, Back); a zoom change or scroll of the reading area; a panel, go-to-page,
  the search box, F-036's meaning popup, Settings or the link question opening; the window losing focus; the book
  closing. Closing cancels the drawing if it is still running. **As built (Gate 2):** also a
  window resize, a change of the reading direction, and focus entering a text input (this is
  how `Ctrl+G` and `Ctrl+F` close it). A side panel opening **or closing** closes it. The same
  things cancel a rest that is still pending.
- **Jumping:** a plain click on the link (as today), or the preview's `Go to page <label>` button,
  closes the preview and jumps through `followLink(target, 'link')`: one entry in F-037's history.
  Opening and closing a preview records nothing.
- **Drawing:** one `renderPage` of the target page on the preview's own canvas. Size: the picture
  is at most 360 CSS px wide and 480 CSS px tall, keeping the page's ratio (after `/Rotate`), and
  never wider than 40% of the window. Pixels: device pixel ratio capped at 2, so at most
  720 × 960 px. It never depends on the reading zoom. **As built (Gate 2, Decisions 10 and 11):**
  these limits are the **picture's**; the card around it adds its padding, borders and the
  caption line (18 px wide, 56 px tall; at least 220 px wide). The picture is drawn smaller only
  when no side of the link holds the full card (Data and interfaces, `peekPlacement`).
- **When the drawing fails (as built, Gate 2, Decisions 12):** the card shows
  `This page can't be shown.` with the caption and a working `Go to page` button, when the page
  size cannot be read, the drawing fails, **or something else cancels the drawing while the
  preview is open** (the page was released under it). It never stays on the shimmer. One log
  line: the page number and the error's name only (D10).
- **Release:** on close the canvas is emptied (width and height 0) and removed; the page is given
  back with `releasePage` **unless** the book view's render window holds it (F-024), so the peek
  never frees a page the reader is about to turn to and never keeps one the book view let go.
- **Tooltip:** a link that can peek loses its `title` (the browser tooltip would cover the
  preview); its `aria-label` (`Go to page xii`) stays. Other links keep their tooltip as today.

## Acceptance criteria
- AC-1 (peek on rest and on `Alt` + click): Given `links.pdf` at page 1 (spread [1]), when the
  pointer rests on the link to page 3 for 500 ms, then a preview is shown beside the link with a
  picture of page 3 and the caption `Page 3`, the current page is still 1 and `getJumpHistory()`
  is `[]`. Before 500 ms nothing is shown. When instead I `Alt` + click the link, the preview is
  shown within 100 ms, the page did not change and the history is `[]`. Given the link to
  `https://example.com/` on the same page, resting or `Alt` + click shows no preview; a click
  asks F-028's question as today.
- AC-2 (closing): Given an open preview, then each of these closes it (one case each): the pointer
  moves 200 px away from link and preview for 200 ms; `Escape`; `PageDown`; a wheel turn;
  `Ctrl+=`; `Ctrl+G`; a click on the page outside the preview. Moving the pointer from the link
  onto the preview keeps it open. Given a text selection and an open preview, the first `Escape`
  closes the preview and the selection is still there; the second clears the selection (the
  `Escape` order gains this step, Data and interfaces).
- AC-3 (click still jumps, once): Given `links.pdf` at page 1 with the preview of page 3 open, when
  I click the link, or the preview's `Go to page 3` button, then [2, 3] is shown, the preview is
  gone, `getJumpHistory()` is `[1]` and F-037's button reads `Back to page 1`. Given a plain click
  with no preview open (before 500 ms), then the same, and 500 ms after the click `peek()` reports
  `open: false` and `canvases: 0`.
- AC-4 (only where it helps): `canPeek` is false for a web link, an `other` link, a target above
  the page count, and a target that is one of the shown pages, in spread and in single-page mode
  (unit test with a table). Given `links.pdf` at [2, 3], the link on page 3 to page 1 peeks page 1
  and keeps no `title`; given the web link on page 1, its `title` is the URL as today.
- AC-5 (small and gone afterwards): Given `links.pdf` at Fit spread and at 200% zoom, then the
  preview's canvas is at most 720 × 960 px and its picture box at most 360 × 480 CSS px in both
  cases (the card is larger by its padding and caption line; Gate 2).
  Given `links.pdf` at page 1 at Fit spread (F-024's render window holds [1] and [2, 3]; page 5 is
  outside it), when I open and close the preview of page 5 ten times and the preview of page 3 ten
  times, then `window.__bookReaderTest.peek()` reports `open: false`, `canvases: 0`,
  `released: 10` (page 5 each time; page 3 never, because the book view holds it) and no render
  task is left running.
  Given the pointer leaves 50 ms after a preview opened, then its render task is cancelled (the
  hook's `cancelled` count rises by one). The test holds the drawing back with the hook's
  `setPeekDelay(ms)`: `links.pdf` draws faster than the 200 ms leave delay (Gate 2). `cancelled`
  counts closes of a drawing that had not finished.
- AC-6 (states and look): Given a target page that takes longer than 300 ms to draw (test delay),
  then the preview shows the shimmer used for loading pages; given a target that fails to draw
  (unit test with the fake engine), then it shows `This page can't be shown.` and the `Go to page`
  button still works. In Light, Sepia and Dark the preview's canvas carries the page filter of the
  target page's kind (`--page-filter`, or `--page-filter-scanned` for a scanned page:
  `mixed-scanned.pdf` has no links, so this is a unit test of the class choice plus a Dark e2e on
  `links.pdf`). The preview stays at least 8 px inside every window edge and never covers the link
  it belongs to (unit test of the placement: link near each edge and corner, both reading
  directions). With reduced motion it appears without a fade.
- AC-7 (labels and keys): Given `links.pdf` with `pageOffset: 2` written before launch (F-040:
  labels `i`, `ii`, `1`, `2`, `3`), then the preview of PDF page 3 has the caption `Page 1` and the
  button `Go to page 1`. Given `Alt` held with no click, nothing happens; `Alt+Left` (F-037) works
  as specified while a preview is open (it closes the preview and goes Back when there is a
  target). `Alt` + click with `Ctrl` or `Shift` also held does nothing. While Settings
  (`modalOpen`) or the link question is open, no preview opens. No log line holds a URL, a label
  or book text (D10).

## Data and interfaces
- **No IPC, no preload, no saved data, nothing in `src/main`.**
- `lib/link-peek.ts` (pure): `canPeek(target, shownPages, pageCount)`, `peekSize(pageSize,
  windowWidth)` (the CSS size caps above), `peekPixels(picture, devicePixelRatio)` (the pixel cap;
  split from `peekSize` in backlog batch-19), `peekPlacement(linkRect, size, windowSize, direction)`
  (as built, Gate 2: below the link when the full card fits, else above, else beside it at the
  reading-end side, else at the other side; only when no side holds the card is the picture
  shrunk into the larger of the rooms above and below; kept 8 px inside the window and never
  over the link; the pattern of `lib/meaning-placement.ts`), `peekClick(event, peekable)`
  (`follow`, `peek` or `nothing`), `peekFilter(kind)`.
- Store `{ target: number | null, state: 'loading' | 'shown' | 'error' }`; one at a time.
- **Test hook (test mode only):** `peek()` returns `{ open, page, canvases, released, cancelled }`;
  `setPeekDelay(ms)` holds every drawing back (as built: AC-5's early leave and AC-6's shimmer).
- **Input map rows (added at Gate 2 to F-004's table and `docs/releases/v0.2.md`):**
  "Pointer rests 500 ms on a link to another page → shows a preview of that page"; "`Alt` + click
  on such a link → shows the preview without jumping (no `Ctrl`, `Shift` or `Meta`)"; `Escape` →
  one more step, placed after "closes go-to-page" and "closes the meaning popup": "closes the link
  preview". **Clash check (grep 2026-12-20):** `Alt` has one row, F-037's `Alt+Left` (a key, not a
  click); F-009's `Alt` + drag is an unbuilt backlog idea; no handler in `src/renderer/src` reads
  `altKey` on a click today. F-008's text selection starts on the text layer, under the link
  areas, as today.

## UI
- **Preview card:** `--surface-raised`, 1 px `--border`, the popup shadow and radius F-036's
  meaning popup uses; 8 px padding. Inside: the page picture (its own border, `--border`), under it
  one line: the caption `Page xii` (`--text-sm`, tabular numbers) and a ghost Button
  `Go to page xii` at the reading-end side. `role="dialog"` is not used: it is a tooltip-like
  region with `aria-hidden="true"` (the link's `aria-label` already names the target; nothing in it
  takes keyboard focus, see Out).
- Appears with a 150 ms fade (`--duration-fast`); none with reduced motion.
- Three themes, both looks (Classic, Japanese) with existing tokens; follows the `ui-design`
  skill.

## Edge cases
- Books without link annotations (most scans; `java precisely.pdf` page 31): nothing changes
- A link whose target is in the shown spread: no peek; the click does nothing new (F-025: a link
  to the page already shown changes nothing)
- Two links overlapping: the one listed last wins, as for clicks (F-025)
- Very large books and far targets (`javabook.pdf`): one page is loaded and drawn small; it is
  released on close; a memory check at 200% zoom is part of AC-5 (the preview's size does not grow
  with the zoom)
- Target page is wide (landscape): 360 px wide, height by ratio
- RTL: placement and the button's side mirror; nothing else
- F-041 fullscreen: the preview works; it does not bring the hidden toolbar back
- F-038: the scrubber's hover label stays a text label (its spec's Out names this feature as the
  place for page previews; a scrubber preview is a proposal, not in this spec)
- F-044 and F-046 (built after): the target is drawn through `pdf/`, so a turned page is shown
  turned; no preview opens while the pointer is on F-046's `Turn page` button, also when a link
  lies under it
- A drag that starts on a link area (text selection, F-009 area): no peek while a button is down
- The window loses focus while the 500 ms run: no preview opens

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (rest 500 ms, before 500 ms, `Alt` + click, web link) | `links.pdf` |
| AC-2 | e2e (seven ways to close; pointer onto the preview; `Escape` order with a selection) | `links.pdf` (the selection is made in page 1's own text) |
| AC-3 | e2e (link click and button jump once; quick click) | `links.pdf` |
| AC-4 | unit (`canPeek` table) + e2e (link back to page 1; titles) | `links.pdf` |
| AC-5 | unit (`peekSize` caps) + e2e (Fit spread and 200%; ten peeks each of pages 5 and 3 with exact release counts; early leave cancels) | `links.pdf` |
| AC-6 | unit (placement table, filter class, error state with the fake engine) + e2e (shimmer with a delay, Dark) | `links.pdf` |
| AC-7 | e2e (offset labels, `Alt` alone, `Alt+Left`, modifiers, Settings and link question open) | `links.pdf` |

**Tier guess:** ordinary; renderer only (no `src/main`), so the review may run on Sonnet. The
memory part of AC-5 is the risk the idea list named.

## Specs and files updated at Gate 2
- `docs/features/F-004-navigation.md` "Input map" and `docs/releases/v0.2.md`: the two pointer
  rows and the new `Escape` step (done at Gate 2, 2026-12-23).
- `docs/features/F-025-links.md`: a link that can peek has no `title`; `Alt` + click (done at
  Gate 2, 2026-12-23).
- `docs/features/F-037-back-after-jump.md`: "a peek is not a jump" (done at Gate 2, 2026-12-23).
- `docs/features/F-040-page-number-offset.md` AC-4: the link to PDF page 3 can peek, so its label is
  read from the link's name, not its tooltip (done at Gate 2, 2026-12-23).
- Still to come, at F-046's Gate 2: "no preview while the pointer is on the `Turn page` button".

## Decisions (Gate 1, 2026-12-20)
Decided by the product-owner agent (`docs/reviews/po-decisions-v0.10.md`).
1. Link peek stays in v0.10: the learner ordered it on 2026-12-20. It is built last on its team,
   after F-037's Back has shipped; whether it earned its place is judged at Gate 2 and in use.
2. The whole target page, small; the area the link points at is a backlog line.
3. Rest time 500 ms.
4. `Alt` + click opens the preview without jumping.
5. A `Go to page` button inside the preview.
6. No setting to turn the peek off (backlog).

## Decisions (Gate 2, 2026-12-23, product-owner; `po-decisions-v0.10.md` "F-045 Gate 2")
The plan's five readings and the builder's one deviation, all kept and written in above.
7. The rest time starts on pointer movement over the link, once per visit: nothing pops up
   under a pointer that is not being used (calm).
8. After a close with the pointer still on the link, the pointer must leave before it re-arms:
   `Escape` means "away", so it must not come back by itself.
9. `Alt` + click on a link that cannot peek is a plain click. It shows no preview, so the rule
   "web and `other` links never peek" and AC-1 hold; a dead click would look broken.
10. The 360 × 480 limit is the picture's; the card adds padding and the caption line.
11. Placement: below, above, then beside the link; the picture shrinks only when no side holds
    the card. A full-size picture beside the link is easier to read than a small one under it.
12. A drawing cancelled by something else shows the error text and keeps `Go to page`: the
    honest state; an endless shimmer would be worse. It needs no retry: the next rest draws again.
13. The early-leave test uses a test delay (`setPeekDelay`); "no render task is left running" is
    proven by a unit test of the controller.
