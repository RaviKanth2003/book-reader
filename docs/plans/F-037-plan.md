# Plan: F-037 Back after a jump

Date: 2026-12-21. Spec: `docs/features/F-037-back-after-jump.md` (ready). Release v0.9, second in the
chain F-040 -> F-037 -> F-038 -> F-039. Depends on F-004, F-010, F-013, F-014, F-025, F-040: all done
(F-040 is in `main`: `usePageLabels` exists).

## Spec problems
None that block. Notes for the product-owner, none needing a decision:
1. **Where the key listener lives.** AC-4/AC-5 want `Alt+Left`/`Alt+Right` default-prevented "with no book
   open" too, but `useNavigationInput` (the only window `keydown` listener for navigation) is mounted
   by `Navigation`, which exists only with a book. The plan adds a small always-on listener
   (`startJumpKeys`, called once from `main.tsx`), with the decision in pure `lib/input-map.ts`. The
   spec's "Store: `{ stack }`" is kept; the shown spreads reach the jump function through a module
   variable that `Navigation` sets (the spreads are computed in BookView, not stored).
2. **Library over an open book.** `jump-to-highlight.ts` calls `hideLibrary()`, so a book can stay open
   under the library. AC-5 says the key is inert in the library: the plan makes `Alt+Left` check
   `libraryStore.shown` as well as the book. The button is already hidden (Navigation is hidden then, or
   the builder hides it; check at step 6).
3. **`modalOpen` owners.** Panels (highlights, note editor, meaning popup) also hold `modalOpen`; the plan
   follows the spec literally (nothing while `modalOpen`). The go-to panel must NOT hold it (AC-4: works
   with focus in the go-to input); the builder confirms it does not.
4. **Backlog:** no item is tagged `-> F-037` in `docs/backlog.md` (grepped). Nothing to handle or defer.

## Summary
After F-037 every jump (internal link, Contents row, search hit, go-to-page, highlights-panel row) goes
through one `jumpToPage(page, source)` that records the origin page in a per-book in-memory stack (cap
50). A ghost "Back to page xii" button beside the page indicator, and `Alt+Left`, return to the newest
origin not on screen and drop it and every newer entry. Business rules (push, same spread, back
target, pop, cap, label cut) are pure functions in `lib/jump-history.ts`. No IPC, no saved data, no CSS
token, no `src/main` change.

## Files
Create:
- `src/renderer/src/lib/jump-history.ts` + `jump-history.test.ts`: the pure stack rules.
- `src/renderer/src/features/navigation/jump.ts` + `jump.test.ts`: `JumpSource`, the store, `jumpToPage`,
  `goBack`, `resetJumps`, `setShownSpreads`, `startJump`, `startJumpKeys`. Dependencies injected through
  `createJump(deps)`; the app instance is exported (like the other features' singletons).
- `src/renderer/src/features/navigation/back-button.tsx`: the ghost Button (Undo2 icon).
- `e2e/back-after-jump.spec.ts`: this feature's e2e spec.

Change:
- `src/renderer/src/lib/input-map.ts` (+ `input-map.test.ts`): `decideBackKey`.
- `src/renderer/src/features/links/follow-link.ts` (+ `follow-link.test.ts`): source parameter; dep
  `jumpToPage` replaces dep `setCurrentPage`.
- `src/renderer/src/features/links/link-layer.tsx`: passes `'link'` and the real jump.
- `src/renderer/src/features/contents-panel/index.ts`: `jumpTo` passes `'contents'` to `followLink`.
- `src/renderer/src/features/search/index.ts` (~line 133): `jumpToPage(match.page, 'search')`.
- `src/renderer/src/features/navigation/navigation.tsx`: go-to `onGo` uses `jumpToPage(page, 'goto')`;
  publishes `spreads` to the jump module; renders the Back button; `labels` for the button text.
- `src/renderer/src/features/navigation/page-indicator.tsx`: row holds the optional Back button on the
  reading-start side.
- `src/renderer/src/features/highlights-panel/jump-to-highlight.ts` (+ `.test.ts`): dep `jump(page)`
  replaces the direct `setCurrentPage`.
- `src/renderer/src/main.tsx`: calls `startJump()`, `startJumpKeys()`; passes `jumpHistory` to the hook.
- `src/renderer/src/features/open-book/test-hook.ts`, `src/shared/e2e.ts`, `src/renderer/src/env.d.ts`
  (if the hook type is declared there): `getJumpHistory()`.
- Docs at Gate 2 (not now): F-004 Input map, `docs/releases/v0.2.md`, F-004's "modifiers do nothing" wording.

Files shared with F-038/F-039 (same team, built after): `navigation.tsx`, `page-indicator.tsx`,
`input-map.ts`, `jump.ts`. Other teams: `input-map.ts` also changes in F-041/F-051 (later, per ROADMAP).

## Interfaces
```ts
// lib/jump-history.ts (pure; 1-based pages; spreads from lib/spreads)
export const JUMP_CAP = 50
export function isSamePlace(spreads: readonly Spread[], a: number, b: number): boolean
export function push(history: readonly number[], origin: number, cap: number, spreads: readonly Spread[]): number[]
//  skips an origin in the same spread as the newest entry (returns a copy); drops the oldest above cap
export function backTarget(history: readonly number[], shownPages: readonly number[]): number | null
//  index of the newest entry not in shownPages, or null
export function popTo(history: readonly number[], index: number): number[]   // history.slice(0, index)
export function backLabel(label: string): string
//  label.length > 11 ? label.slice(0, 10) + '…' : label  (button text = `Back to page ${backLabel(l)}`, <= 24 chars)

// lib/input-map.ts
export interface BackKeyContext { enabled: boolean /* book open, not loading, library not shown */; modalOpen: boolean; hasTarget: boolean }
export function decideBackKey(e: NavKey, ctx: BackKeyContext): { kind: 'back' } | { kind: 'none'; prevent: true } | null
//  null = not our key (no Alt, or not ArrowLeft/ArrowRight). Any Alt+ArrowLeft/ArrowRight is prevented.
//  { kind: 'back' } only for Alt+ArrowLeft with no Shift/Ctrl/Meta, not repeat, enabled, !modalOpen, hasTarget.

// features/navigation/jump.ts
export type JumpSource = 'link' | 'contents' | 'search' | 'goto' | 'highlight' | 'scrubber' | 'bookmark'
export function jumpToPage(page: number, source: JumpSource): boolean
//  no book/loading -> false, nothing changes. Page in the shown spread -> setCurrentPage(page), false.
//  Else push(origin = currentPage), setCurrentPage(page), true. `source` only goes to the log/tests.
export function goBack(): boolean            // Alt+Left and the button; never records
export function useBackTarget(): number | null   // for Navigation (selector over stack + shown pages)
export function setShownSpreads(spreads: readonly Spread[]): void
export function resetJumps(): void           // also called when the document changes
export function startJump(): void            // subscribes openBookStore: document change -> resetJumps
export function startJumpKeys(): void        // window keydown: decideBackKey (reads book, library, modal, stack)
export function createJump(deps: { books: OpenBookStore; modal: ModalStore; library: LibraryStore; warn(m: string): void }): ...
// Store: { stack: number[] }. goBack clamps a target above pageCount to the last page and
// warns '[jump] origin clamped' (no page, title or label in the line, D10).

// features/links/follow-link.ts
export interface FollowLinkDeps { currentPage(): number | null; jumpToPage(page: number, source: JumpSource): boolean; openExternal; toast; warn }
export function followLink(target: LinkTarget, source: 'link' | 'contents', deps: FollowLinkDeps): void

// test hook (test mode only): window.__bookReaderTest.getJumpHistory(): number[]
```
Back button text: `Back to page ${backLabel(label)}`, label = `labels?.[target - 1] ?? String(target)` (labels
from F-040's `usePageLabels`, already in `Navigation` as `shownLabels`); `title` = `Back to page ${label} (Alt+Left)`;
`aria-label` = the visible text (without the cut? the spec says "the same text": use the visible text);
`aria-keyshortcuts="Alt+ArrowLeft"`. Hidden while labels are `'pending'`.

## Steps
1. **Pure rules.** `lib/jump-history.ts` + table tests. Serves AC-1, 2, 6, 7. Check: `npm test`.
2. **Key decision.** `decideBackKey` in `lib/input-map.ts` + table test. Serves AC-4. Check: `npm test`.
3. **Jump module.** `jump.ts` (`createJump`, singleton, `jumpToPage`, `goBack`, reset, `startJump`,
   `startJumpKeys`, hook `getJumpHistory`); wire `main.tsx` and the test hook; unit test with fake stores
   (no book, same spread, clamp, reset). Serves AC-1, 5, 6. Check: `npm test`, `typecheck`.
4. **Route the five jump points.** `follow-link.ts` (+ its test), `link-layer.tsx`, `contents-panel/index.ts`,
   `search/index.ts`, `navigation.tsx` `onGo`, `jump-to-highlight.ts` (+ its test). Each calls
   `jumpToPage` once; Contents goes through `followLink` only. Serves AC-1, AC-3 (nothing else calls it).
   Check: `npm test`; run `links`, `contents-panel`, `highlights-panel`, `search` e2e specs.
5. **Publish spreads.** `Navigation` calls `setShownSpreads(spreads)` (layout effect) so `jumpToPage`,
   `goBack` and `useBackTarget` know the shown spread. Check: unit + typecheck.
6. **Back button.** `back-button.tsx`, `page-indicator.tsx` (reading-start side: left in `ltr`, right in
   `rtl`; `flex-row-reverse` for `rtl`), `navigation.tsx` renders it with the label/target. Ghost Button,
   `Undo2`, `--focus-ring`, no new token. Serves AC-7. Check: look at it in 640 x 480 in three themes
   (e2e box test), `lint`.
7. **e2e.** `e2e/back-after-jump.spec.ts` per the Tests table. Serves all ACs.
8. **Finish.** `typecheck`, `lint`, `test`, `check-ac -- F-037`, the e2e specs below.

## Tests
Lean: one test per AC (all cases inside it), plus the error branch for a bad page (AC-6).
| Name | File | Type | Fixture | Asserts |
|---|---|---|---|---|
| `F037_AC1_pushRecordsOriginOnce` | `lib/jump-history.test.ts` | unit | none | push appends; same spread as newest skipped; copy not mutation |
| `F037_AC1_eachSourceRecordsOneJump` | `e2e/back-after-jump.spec.ts` | e2e | `outline.pdf`, `links.pdf`, `highlight-text.pdf` | Contents row, search `Page 6`, go-to `3` from page 2: [6, 7] shown, button `Back to page i`, history `[2]`; `links.pdf` link 1 -> 3: `Back to page 1`, `[1]`; highlights row: same; go-to `ii` (page 3 shown): no button, `[]` |
| `F037_AC2_backTargetAndPopTo` | `lib/jump-history.test.ts` | unit | none | newest entry not on screen; entry on screen passed over; `[2, 6]` with [6, 7] shown -> target index 0, popTo -> `[]`; empty history |
| `F037_AC2_backReturnsAndWalksTrail` | e2e | e2e | `outline.pdf` | click and `Alt+Left`; A->B->C->D then three Backs C, B, A, button gone; turning pages leaves history `[2]`, button hides on [2, 3] and returns on [4, 5]; jump to 8 from [2, 3] still `[2]` |
| `F037_AC3_notJumps` | e2e | e2e | `outline.pdf` | arrows, `PageDown`, `Space`, wheel, `Home`, `End`: history `[]`, no button |
| `F037_AC4_backKeyDecision` | `lib/input-map.test.ts` | unit | none | no target, `modalOpen`, `Shift`/`Ctrl`/`Meta`, repeat, no book: not `back`; `Alt+Left`/`Alt+Right` always `prevent`; plain `ArrowLeft` unchanged (null) |
| `F037_AC4_backKeyRules` | e2e | e2e | `outline.pdf`, `rtl.pdf`, `links.pdf` | `ltr` and `rtl` same result; works with focus in go-to input and on a button; nothing with settings open and with the link question open; `Alt+Shift+Left`, `Ctrl+Alt+Left`, `Alt+Right`, repeat: no change; `defaultPrevented` true and URL unchanged, also with no book |
| `F037_AC5_historyBelongsToOneBook` | e2e | e2e | `two-pages.pdf`, `outline.pdf` | close, open another, reopen same: `[]`, no button; library/no book: no button, `Alt+Left` inert |
| `F037_AC6_capKeepsFiftyAndClampsBadPage` | `features/navigation/jump.test.ts` | unit | none | 60 jumps -> 50 newest, 50 Backs empty it; origin above `pageCount` -> last page, `[jump] origin clamped`, no crash |
| `F037_AC7_backLabelCut` | `lib/jump-history.test.ts` | unit | none | 30-char label -> 10 chars + `…`; short label unchanged; text <= 24 |
| `F037_AC7_labelAndLook` | e2e | e2e | `outline.pdf`, `DeepWork.pdf`, `highlight-text.pdf`, `rtl.pdf` | `Back to page 7` without labels, `i` with labels, `1` with `pageOffset: 2`; accessible name = text; `Tab` focus ring; side by direction; 640 x 480 in Light, Sepia, Dark: one line, boxes do not overlap; logs hold no label/title (D10) |

The unit file for `follow-link` and `jump-to-highlight` change (fakes) but gain no new test names.
E2E spec files this feature owns: `e2e/back-after-jump.spec.ts`. Specs covering changed code (run these
too): `navigation`, `links`, `contents-panel`, `highlights-panel`, `search`, `page-offset`, `zoom-input`.

## Dependencies
None (lucide `Undo2` is in the installed icon package; the builder checks the name exists).

## Risks and unknowns
- **Pill centering.** A button beside the pill in a flex row shifts the pill. Acceptable; AC-7 only needs
  one line and no overlap inside the 480 px between the arrow strips (24-char button about 190 px plus
  pill). Check at step 6 at 640 x 480; if it does not fit, tighten the gap/padding, not the text rule.
- **Same-spread test needs spreads.** Single-page mode and RTL change spreads; `Navigation` publishes
  them, so `jumpToPage` before `Navigation` mounts (book loading) records nothing, as the spec's
  "still loading" edge case says.
- **Search stepping.** One entry per change of spread is accepted by the spec (Decision 2).
- **Key order.** The link question drops keys in a capture listener (F-028); a dropped key is already
  default-prevented, so AC-4 holds there. Settings and panels hold `modalOpen`.
- **`modalOpen` and go-to.** See Spec problem 3.

## Shared surfaces
- **Test hook** `window.__bookReaderTest`: adds `getJumpHistory()` (additive). Tests that assert the
  hook's shape: `e2e/open-book.spec.ts` (builder: Grep `__bookReaderTest` keys; none assert an exact key list
  that I found, confirm).
- **`followLink` signature** (source parameter, dep `jumpToPage`): `follow-link.test.ts` (all its cases,
  fakes updated); callers `link-layer.tsx`, `contents-panel/index.ts`; e2e `links.spec.ts`,
  `contents-panel.spec.ts`.
- **`createHighlightJumper` deps** (`jump` replaces direct `setCurrentPage`): `jump-to-highlight.test.ts`,
  `e2e/highlights-panel.spec.ts`.
- **Search jump** (`search/index.ts`): `e2e/search.spec.ts` (page moves, one entry per change of spread).
- **Go-to** (`navigation.tsx onGo`): `e2e/navigation.spec.ts`, `e2e/page-offset.spec.ts` (go-to with offset).
- **Input map / `input-map.ts`:** new `decideBackKey` only; `keyToAction` unchanged, so
  `F004_AC1_keysLtr` ("`Alt+ArrowLeft` returns null") still passes; Gate 2 rewords the F-004 AC text.
- **`PageIndicator` / indicator row:** gains the Back button; tests that read `page-indicator`:
  `e2e/helpers/navigation.ts` users (`navigation.spec.ts`, `book-spread.spec.ts`, `direction-per-book.spec.ts`).
- **Start-up / session:** none (history is memory only; no `session.json` change).
