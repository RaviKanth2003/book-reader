---
id: F-037
title: Back after a jump
release: v0.9
status: done (review)
depends_on: [F-004, F-010, F-013, F-014, F-025, F-040]
---

Gate 1: decided by Fable (product-owner agent) in the learner's place on 2026-12-20; the learner
answered the Questions with "accept all" (`docs/reviews/po-decisions-v0.9.md`).

Gate 2: product acceptance **Accept**, product-owner 2026-12-21 (merged as `e177042`;
`docs/reviews/po-decisions-v0.9.md` "F-037 Gate 2"). The spec below reads as built: see
Decisions 12 to 14.

## User story
As a reader who follows a cross-reference, a Contents entry, a search hit or a highlight to another
page, I want one "Back" that returns me to the page I came from, so that a wrong click or a quick
look-up never costs me my place (backlog 2026-11-21; gap report v0.1b finding 4; "Best of the
parked list" #1 in `docs/reviews/feature-ideas-2026-11-29.md`; learner request 2026-12-20: build
v0.9 "Find my way").

## Build order / shared files
- **v0.9 build order, one team, one after the other: F-040 → F-037 → F-038 → F-039.** F-037 is
  second. It adds the one jump history and the one function every jump calls; F-038 and F-039 push
  onto it and never keep a history of their own.
- **After F-040:** the button's page label comes from F-040's `usePageLabels(doc)` (so it follows
  the page offset). F-037 never calls `loadPageLabels` and adds no label loading of its own.
- **The shared function:** `jumpToPage(page: number, source: JumpSource): boolean` in a new
  `src/renderer/src/features/navigation/jump.ts`, over a pure `lib/jump-history.ts` (the stack,
  unit-tested) and a small store. `JumpSource` is defined whole in F-037: `'link' | 'contents' |
  'search' | 'goto' | 'highlight' | 'scrubber' | 'bookmark'` (F-038 passes `'scrubber'`, F-039
  `'bookmark'`; neither edits the type). `source` feeds logs and tests only; no behaviour depends on
  it. The function reads the current page from `openBookStore`, records it as the origin (unless
  the rules in Scope say not to), then calls `setCurrentPage(page)`; it returns `true` when an
  origin was recorded. There is **no `from` argument**: every caller jumps from the page that is
  current at the call (F-038 does not move the page during a drag, so this holds for it too).
- **The jump points that change in F-037** (each today calls `setCurrentPage` directly):
  | Jump | Where today | Source |
  |---|---|---|
  | Internal PDF link (F-025) | `features/links/follow-link.ts` (`followLink`, via `link-layer.tsx`) | `link` |
  | Contents row (F-013) | `features/contents-panel/index.ts` `jumpTo`, which goes through `followLink` | `contents` |
  | Search hit (F-014), Enter, `F3`, row click | `features/search/index.ts` (~line 133) | `search` |
  | Go-to-page (F-004), `Ctrl+G` | `features/navigation/navigation.tsx` `onGo` (~line 115) | `goto` |
  | Highlights panel row (F-010) | `features/highlights-panel/jump-to-highlight.ts` | `highlight` |
- **One call per click:** `followLink` takes the source as a parameter (`'link'` from the link
  layer, `'contents'` from the Contents panel) and is the only one of the two that calls
  `jumpToPage`; `jumpTo` never calls it itself. One Contents click records one entry.
- **Later features, named here so they use this function:** F-038 (a scrubber drag or click that
  ends on another page is one jump, recorded once on release, not per page crossed); F-039 (jumping
  to a bookmark is a jump).
- **Not jumps:** arrow keys, `PageUp`/`PageDown`, `Space`, the wheel, `Home`/`End`, and the library
  open/restore of the saved page.
- Other shared files: `src/renderer/src/stores/open-book-store.ts` (history cleared when the book
  changes), `features/navigation/page-indicator.tsx` (Back button place), `lib/input-map.ts`
  (key), `docs/features/F-004-navigation.md` and `docs/releases/v0.2.md` (Input map).
- F-037 adds **no CSS token** and **no saved file**.

## Scope
In:
- One in-memory jump history per open book, a stack of origin pages (1-based, D16), at most 50
  entries (the oldest drops)
- A "Back" control beside the page indicator, labelled with the page it goes to as the reader sees
  it: `Back to page xii` (the label from F-040's `usePageLabels`, or the number when the book has
  no labels)
- One key: `Alt+Left` (both reading directions)
- Jumps that record: internal links, Contents rows, search hits, go-to-page, highlights-panel rows
- **Recording:** a jump to a page in the shown spread records nothing. An origin that is in the
  same spread as the newest entry is not pushed a second time
- **The Back target** is the newest entry that is **not** in the spread now shown. The button names
  it and is shown only when there is one. Back goes to it and removes it and every newer entry;
  going Back is never itself recorded, so repeated Back walks the whole trail. Turning pages never
  changes the history (an entry whose page is on screen is only passed over)

Out:
- Forward (redo) after Back: a new jump after Back simply records again (backlog if wanted)
- Saving the history to disk or across restarts: it is memory only
- A history list or popup
- Mouse side buttons (`XButton1`) and a swipe gesture
- Remembering scroll position or zoom inside a page (the page is restored, not the pan)

## Acceptance criteria
- AC-1 (each source records one jump): Given `outline.pdf` (page labels; spreads [1], [2, 3],
  [4, 5], [6, 7], [8]) with page 2 current, when I click the Contents row "Chapter 2 Orchid"
  (page 6), or search for `Page 6` and accept the hit, or enter `3` in go-to-page (the label of
  page 6) (one case each, from page 2), then [6, 7] is shown, the button `Back to page i` appears
  and `getJumpHistory()` is exactly `[2]` (one click, one entry). Given `links.pdf` (no labels) with
  page 1 current, when I follow page 1's link to page 3, then [2, 3] is shown, the button reads
  `Back to page 1` and the history is `[1]`. Given `highlight-text.pdf` with a highlight on page 3
  (added through the test hook) and page 1 current, when I click its highlights-panel row, then
  the same holds. Given `outline.pdf` with page 2 current, when I enter `ii` in go-to-page (page 3,
  already shown), then no button appears and the history is `[]`.
- AC-2 (Back returns, and walks the trail): Given a button showing `Back to page <x>`, when I click
  it or press `Alt+Left`, then page <x> is current, the button now names the next target or is
  gone if none is left, and the Back itself added no entry. Given three jumps A→B, B→C, C→D (four
  spreads), then three Backs show C, B, A in that order and the button is gone. Given `outline.pdf`
  after the jump 2 → 6 (history `[2]`), when I turn back to [2, 3] with the arrow keys, then the
  button is not shown, `Alt+Left` changes nothing and the history is still `[2]`; when I turn
  forward to [4, 5], then the button reads `Back to page i` again; when I go back to [2, 3] and jump
  to page 8, then the history is still `[2]` (the same origin is not pushed twice). Given the
  history `[2, 6]` with [6, 7] shown, when I press `Alt+Left`, then page 2 is current and the
  history is `[]` (the entry on screen is dropped with the one used).
- AC-3 (what is not a jump): Given arrow keys, `PageDown`, `Space`, the wheel, `Home` and `End`
  moves, then no entry is added and the button does not appear. (Changed by F-045, 2026-12-23: a
  peek is not a jump. Opening or closing F-045's link preview adds no entry; its `Go to page`
  button and a click on the link add one, through `followLink(target, 'link')`.)
- AC-4 (key rules): Given no Back target, then `Alt+Left` changes nothing (and, as today, the plain
  `ArrowLeft` and `Shift`/`Ctrl` arrow rows are unchanged). Given a target, then `Alt+Left`
  works in `ltr` and in `rtl` (`rtl.pdf`; same page result, the key is not mirrored), works with
  focus in the go-to-page input or on a button, and changes nothing while settings is open
  (`modalOpen`) or the link question (F-028) is open. `Alt+Shift+Left`, `Ctrl+Alt+Left` and
  `Alt+Right` change nothing. A `keydown` with `repeat: true` is ignored (one Back per press). In
  every one of these cases, and with no book open, the `Alt+Left` and `Alt+Right` keydown has
  `defaultPrevented === true` and the page URL is the same afterwards (Chromium's own history keys
  never act).
- AC-5 (history belongs to one book): Given a history, when the book is closed or another book is
  opened (also when the first book is opened again after that), then the history is empty and no
  button shows. With no book open (the empty window) there is no button and `Alt+Left` does
  nothing. While the library is shown over the open book there is no button and `Alt+Left` does
  nothing, and the history is **kept**: coming back to the same open book (`Ctrl+L`, "Back to
  <book>", or its own card, which opens nothing: F-001 AC-6) shows the button again (Decision 12,
  Gate 2). Closing the book never leaves a stale entry for the next one.
- AC-6 (cap and bad pages): Given 60 jumps, then 50 entries are kept (the 50 most recent) and 50
  Backs empty the history. Given an origin page that no longer exists (never for an unchanged
  book, but guarded: page above `pageCount`), then Back clamps to the last page and logs
  `[jump] origin clamped`, no crash.
- AC-7 (label and look): Given a book without page labels, the button reads `Back to page 7`; with
  labels (`outline.pdf`, target page 2), `Back to page i`; given `highlight-text.pdf` with
  `pageOffset: 2` (F-040) written before launch and the target page 3, `Back to page 1`. Its
  accessible name is the same text and it is reachable with `Tab` with the focus ring
  (`--focus-ring`). It sits at the reading-start side of the indicator pill: left of it in `ltr`,
  right of it in `rtl`. Given a page label of 30 characters, then the label part is cut to 11
  characters ending in `…` (the button text is at most 24 characters) and the `title` holds the
  whole text followed by ` (Alt+Left)` (unit test of the text function; no fixture has such a
  label). In a 640 × 480 window, in Light, Sepia and Dark, the button and the indicator are on one
  line inside the indicator row between the two arrow strips and their boxes do not overlap. No
  log line holds a book's text, title or page label (D10).

## Data and interfaces
- **No IPC, no preload, no saved data.** Everything is in the renderer; no `schemaVersion` change.
- `lib/jump-history.ts` (pure): `push(history, origin, cap, spreads)` (drops the oldest above the
  cap; skips an origin in the same spread as the newest entry), `backTarget(history, shownPages)`
  (the index of the newest entry not on screen, or none), `popTo(history, index)`,
  `isSamePlace(spreads, a, b)` (same spread counts as the same place), `backLabel(label)` (AC-7's
  cut). Unit tests with a table (cap, empty, same spread, entries on screen).
- Store: `{ stack: number[] }`; `resetJumps()` runs whenever the open document changes
  (`startJump` subscribes to `openBookStore`), like F-013 and F-014 reset their state.
- **As built (Decisions 13 and 14):** `createJump` in `features/navigation/jump.ts` returns
  `jumpToPage`, `goBack`, `setShownSpreads`, `resetJumps`, `startJump`, `startJumpKeys`. The key
  decision is the pure `decideBackKey` in `lib/input-map.ts` (`keyToAction` is unchanged: it still
  returns no action for `Alt+ArrowLeft`). `startJumpKeys` is one always-on window `keydown`
  listener started from `main.tsx`, because the navigation listener exists only with a book and
  AC-4 needs the keys prevented with no book too. `Navigation` hands the shown spreads to the jump
  function with `setShownSpreads`; before that (book still loading) nothing is recorded.
- **Test hook (test mode only):** `window.__bookReaderTest.getJumpHistory()` returns the stack of
  page numbers.
- **Input map row (added at Gate 2 to `docs/releases/v0.2.md` and F-004's table):**
  `Alt+Left` → "Back to the page you came from (nothing without a Back target; both reading
  directions; works in a text input; nothing while `modalOpen` or the link question is open;
  not with `Shift`, `Ctrl` or `Meta`; a repeat does nothing; the browser default is always
  prevented, also for `Alt+Right`)". **Clash check:** F-004 plan N2 and
  `F004_AC1_keysLtr` say `Alt+ArrowLeft` returns null (no navigation action), so the key is free;
  its AC wording ("modifiers do nothing") needs the exception at Gate 2. `Backspace` is F-008's
  highlight delete, `Alt` has no other row in F-004, F-006, F-008, F-010, F-013, F-014, F-022,
  F-035 or F-036 (only F-009's backlog idea of `Alt` + drag, unbuilt). Checked by grep 2026-12-20.

## UI
- A small ghost Button with a lucide `Undo2` icon and the text `Back to page xii`, in the
  indicator row at the reading-start side of the page indicator pill (left in `ltr`, right in
  `rtl`); title `Back to page xii (Alt+Left)`; not rendered when there is no Back target.
  (Changed by F-059, 2026-12-25: in the Margin look it sits on the bottom bar at the reading-start
  end, after the page arrow, 36 px high; same words, key and rule.)
  F-038's scrubber leaves room for it (F-038 AC-2) and F-039's ribbon button takes the other side
  of the pill.
- A page labelled "Cover" gives `Back to page Cover`: the label is shown as the indicator shows it.
- No toast, no animation (reduced motion: nothing to disable). Three themes, keyboard first
  (`ui-design` skill).

## Edge cases
- Book closed or library shown: no button, key inert (AC-5)
- Library shown over the open book, then back to the same book: the history is kept (AC-5)
- History across books: cleared on every change of book (AC-5)
- RTL: the key and the page results are the same; only the button's side mirrors (AC-7)
- Book still loading (no document in `openBookStore`): `jumpToPage` does nothing and records nothing
- Single-page mode vs spreads (F-003): the origin is a page number, the display picks the spread;
  Back to page 5 may show spread 4-5, as every go-to does
- A web link or a link with no page target (F-025/F-028): not a jump, no entry
- F-045's link preview (changed by F-045, 2026-12-23): looking is not a jump, no entry; `Alt+Left`
  with a preview open closes it and goes Back when there is a target
- Search: the hit moves the page when it is on another page; stepping through many hits with
  `F3` records one entry per change of spread, so Back goes to the previous hit's page. Accepted
  (Decisions 2)
- A jump that fails to render (broken page): the entry stays; Back still works
- Fast double press of `Alt+Left`: two Backs if two entries exist

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (history push / same spread) + e2e (one case per source, exactly one entry each) | `outline.pdf`, `links.pdf`, `highlight-text.pdf` |
| AC-2 | unit (`backTarget`, `popTo`, no double push) + e2e (click, key, A→B→C→D, origin on screen) | `outline.pdf` |
| AC-3 | e2e (arrows, wheel, Home/End leave the hook's stack empty) | `outline.pdf` |
| AC-4 | unit (`lib/input-map` modifiers, repeat) + e2e (both directions, go-to focus, settings open, link question open, `defaultPrevented` and unchanged URL) | `outline.pdf`, `rtl.pdf`, `links.pdf` |
| AC-5 | e2e (close, open another, reopen same, library) | `two-pages.pdf`, `outline.pdf` |
| AC-6 | unit (cap 50, clamp) | none |
| AC-7 | unit (`backLabel` with a 30-character label) + e2e (label without labels, with labels, with an F-040 offset; Tab focus; side in both directions; 640 × 480 box check in three themes) | `outline.pdf`, `DeepWork.pdf`, `highlight-text.pdf`, `rtl.pdf` |

**Tier guess:** ordinary; renderer only (no `src/main`), so the review may run on Sonnet.

## Specs and files updated at Gate 2
- `docs/features/F-004-navigation.md` "Input map" and `docs/releases/v0.2.md`: the `Alt+Left` row
  (done at Gate 2, 2026-12-21).
- F-004 needed no AC change: `keyToAction` still returns no action for `Alt+ArrowLeft`
  (`F004_AC1_keysLtr` is untouched); Back is decided by the separate `decideBackKey` (Decision 14).
- The jump lines of F-010, F-013, F-014 and F-025 and F-001's test hook list name `jumpToPage`
  (done at Gate 2, 2026-12-21).
- A later feature (v0.10 fullscreen and others) must not take `Alt+Left` or `Alt+Right`.

## Decisions (Gate 1, 2026-12-20)
The learner answered the six Questions with "accept all"; the review findings were decided by the
product-owner agent (`docs/reviews/po-decisions-v0.9.md`).
1. `Home` and `End` are not jumps.
2. A run of search steps is not collapsed: one entry per change of spread (judge it in use).
3. No Forward (`Alt+Right`) after Back.
4. No mouse side button.
5. The cap is 50 entries.
6. The history is memory only; it does not survive a close or a restart.
7. The Back target is the newest origin not on screen; an equal origin is not pushed twice.
8. `jumpToPage(page, source): boolean`, no `from` argument; the whole source union is defined here.
9. `followLink` takes the source; one click records one entry.
10. `Alt+Left` and `Alt+Right` are always default-prevented.
11. Build order: second in v0.9, after F-040.

## Decisions (Gate 2, 2026-12-21, product-owner; `po-decisions-v0.9.md` "F-037 Gate 2")
12. Going to the library and coming back to the **same open book** keeps the history (AC-5
    reworded). The Gate 1 wording "open the same book again → empty" could not happen: choosing the
    open book opens nothing (F-001 AC-6), so the book never changed. Keeping Back there serves the
    user story ("never costs me my place"). Closing the book or opening another one still clears it.
13. One always-on key listener for `Alt+Left` / `Alt+Right` (plan Spec problem 1), inert while the
    library is shown (plan Spec problem 2). "Nothing while `modalOpen`" is followed literally: the
    highlights panel's note editor and the meaning popup also hold it; the go-to panel does not.
14. `keyToAction` is not changed; `decideBackKey` is a separate pure function. F-004's ACs and
    tests stay as they were.

## Open questions
None.

## Changed by F-051 (2026-12-26)
Opening a book from the Library is still not a jump. A book opened from a Notebook row (Margin) is an open followed by one `'highlight'` jump from the book's saved page, so `Back to page <saved>` shows when the highlight is on another spread; with the highlight on the saved page's own spread there is no entry. For a row of the book that is already open, the origin is the page shown.
