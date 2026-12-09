# Plan: F-004 Navigation

Date: 2026-11-21 · Spec: `docs/features/F-004-navigation.md` (`ready`) · Branch:
`feature/F-004-navigation`

## Spec problems

None blocking. The plan reads the spec this way. None of these changes an AC:
- **N1 "While a book is loading"** means F-001's `loading` state. That state starts only after
  the 300 ms delay (`LOADING_DELAY_MS`). Before then the open book stays navigable.
- **N2 Modifiers.** Navigation keys act only without Ctrl, Alt or Meta. Shift counts only with
  Space (`Shift+Space` = previous); `Shift+→` or `Shift+PageDown` do nothing. `Ctrl+G` and
  `Ctrl+O` act only with no Shift, Alt or Meta and not on a key repeat (F-001's Ctrl+O rule).
- **N3 Empty go-to input** (after trimming) gives the error message. It never matches an empty
  page label.
- **N4 A focused button keeps `Space` with or without Shift**, and `Enter`. Chromium presses a
  button on `Shift+Space` too, so the global handler must not also act on it.
- **N5 Rate limit.** Only wheel events and repeat key events read and set the 200 ms clock.
  Separate presses and clicks neither check nor reset it. A limited event at the first or last
  spread still uses its slot.

Backlog: no item is aimed at F-004. One note: the backlog's flaky F-001 test
`bookView_refitsOnResize` is in `e2e/open-book.spec.ts`, which F-004 runs. If it flakes, that
isn't an F-004 failure. Its fix is due before the v0.1a release gate (backlog, F-003 polish (1)).

## 1. Summary

After F-004 the reader moves through a book with keys, the wheel and two round arrow buttons, in
either reading direction. Holding a key or spinning the wheel is limited to one spread change per
200 ms. A pill below the spread shows where the reader is, using printed labels when they differ
from the page numbers. Clicking it, or pressing `Ctrl+G`, opens go-to-page, which accepts a label
or a number. The decisions live in pure functions in `lib/`. One React component, `Navigation`,
wires them to the open-book store. F-001's `isOpenShortcut` is replaced by `keyToAction`.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `src/renderer/src/lib/navigation.ts` | new | Pure: `keyToAction`, `isGlobalKey`, `wheelToAction`, `nextPage`, `previousPage`, `firstPage`, `lastPage`, `createRateLimiter` |
| `src/renderer/src/lib/page-labels.ts` | new | Pure: `resolveGoTo`, `formatIndicator` |
| `src/renderer/src/lib/open-shortcut.ts` + `.test.ts` | deleted | Replaced by `keyToAction` (action `'open'`). Its test moves to `navigation.test.ts` with the same name |
| `src/renderer/src/app-events.ts` | changed | Its Ctrl+O listener uses `keyToAction(event, 'ltr') === 'open'` (`'open'` doesn't depend on the direction). Update the comment |
| `src/renderer/src/components/ui/icon-button.tsx` | new | Round icon-only button (ui-design: 40 px, page arrows 56 px), with `aria-label` and a tooltip |
| `src/renderer/src/components/ui/input.tsx` | new | The app's text input (ui-design `Input`) |
| `src/renderer/src/features/navigation/load-page-labels.ts` | new | `loadPageLabels`: labels or `null`, with a warning that has no book text |
| `src/renderer/src/features/navigation/use-navigation-input.ts` | new | Window `keydown` and `wheel` listeners, the focus rules, the rate limiter |
| `src/renderer/src/features/navigation/page-arrows.tsx` | new | "Previous spread" / "Next spread" in the 80 px strips; disabled at the ends; focus hand-over |
| `src/renderer/src/features/navigation/page-indicator.tsx` | new | The pill (a button that opens go-to-page) |
| `src/renderer/src/features/navigation/go-to-page.tsx` | new | Input plus message, Enter/Escape |
| `src/renderer/src/features/navigation/navigation.tsx` | new | `Navigation`: labels, go-to state, input hook, the three parts above |
| `src/renderer/src/features/book-spread/book-view.tsx` | changed | Returns a fragment: the reading-area div (unchanged), then `<Navigation key={view} …/>` once sizes are known |
| `src/renderer/src/stores/open-book-store.ts` | comment only | Comment already says F-004 changes `currentPage` here; no code change |
| Tests (tester): section 5 | new/changed | `lib/navigation.test.ts`, `lib/page-labels.test.ts`, `features/navigation/load-page-labels.test.ts`, `e2e/navigation.spec.ts`, `e2e/helpers/navigation.ts` |

## 3. Interfaces

```ts
// lib/navigation.ts (no DOM)
import type { ReadingDirection, Spread } from './spreads'

export type NavAction = 'next' | 'previous' | 'first' | 'last' | 'goto' | 'open'
export interface NavKey {
  key: string; shiftKey: boolean; ctrlKey: boolean; altKey: boolean; repeat: boolean
  /** Optional: KeyboardEvent has it; any action needs it false (keeps F-001's Ctrl+O rule). */
  metaKey?: boolean
}
/** The Input map. Returns the action whether or not `repeat` is set, except 'goto'/'open'. */
export function keyToAction(e: NavKey, direction: ReadingDirection): NavAction | null

export type FocusKind = 'text' | 'button' | 'other'
/** Whether the global handler may act (spec Input map notes):
 *  'button': false for key ' ' (any Shift) and 'Enter'; true otherwise.
 *  'text':   true only for 'goto' and 'open'.
 *  'other':  true. */
export function isGlobalKey(key: string, action: NavAction, focus: FocusKind): boolean

/** deltaY > 0 → 'next', < 0 → 'previous'; 0, or ctrlKey → null. deltaX is never read. */
export function wheelToAction(e: { deltaY: number; ctrlKey: boolean }): 'next' | 'previous' | null

/** First page (reading order) of the next / previous spread; currentPage unchanged at the
 *  ends or when currentPage is in no spread. */
export function nextPage(spreads: readonly Spread[], currentPage: number): number
export function previousPage(spreads: readonly Spread[], currentPage: number): number
/** spreads[0].pages[0] / spreads.at(-1).pages[0]; currentPage when spreads is empty. */
export function firstPage(spreads: readonly Spread[], currentPage: number): number
export function lastPage(spreads: readonly Spread[], currentPage: number): number

export const NAV_RATE_LIMIT_MS = 200
export interface RateLimiter {
  /** true (and remembers `now`) when no allowed call happened in the last intervalMs; else false. */
  allow(now: number): boolean
}
export function createRateLimiter(intervalMs?: number /* default 200 */): RateLimiter
```

`keyToAction` table. `→` = `ArrowRight`, `←` = `ArrowLeft`, Space = `' '`:

| key | ltr | rtl | modifiers allowed |
|---|---|---|---|
| `ArrowRight` | next | previous | none |
| `ArrowLeft` | previous | next | none |
| `PageDown` / `PageUp` | next / previous | same | none |
| `' '` | next (no Shift), previous (Shift) | same | Shift only |
| `Home` / `End` | first / last | same | none |
| `g` / `G` + Ctrl | goto (not on repeat) | same | Ctrl only |
| `o` / `O` + Ctrl | open (not on repeat) | same | Ctrl only |
| anything else (incl. `ArrowUp`/`ArrowDown`, `Escape`) | null | null | |

```ts
// lib/page-labels.ts (no DOM)
export type GoToResult = { ok: true; page: number } | { ok: false; message: string }
/** Spec "Go-to rule"; N3. Label match: trimmed input and label compared with toLowerCase();
 *  the first page with that label wins. Number: /^[0-9]+$/, then 1…pageCount. Messages:
 *  "Enter a page from 1 to <count>." (labels null) or
 *  "Enter a printed page number or a page from 1 to <count>." (labels not null). */
export function resolveGoTo(input: string, pageCount: number, labels: readonly string[] | null): GoToResult
/** Spec "Indicator format". first = spread.pages[0], last = spread.pages.at(-1). Label form
 *  when labels !== null and some shown page p has labels[p-1] !== String(p). En dash U+2013. */
export function formatIndicator(spread: Spread, pageCount: number, labels: readonly string[] | null): string

// features/navigation/load-page-labels.ts
/** doc.getPageLabels(); null when it resolves null, rejects (warn
 *  `[navigation] page labels unavailable: <error name>`) or has length !== doc.pageCount
 *  (warn `[navigation] page labels unavailable: wrong count`). Never logs a label (D10). */
export function loadPageLabels(doc: PdfDocument, warn: (message: string) => void): Promise<string[] | null>

// features/navigation/navigation.tsx
export function Navigation(props: {
  doc: PdfDocument; spreads: readonly Spread[]; currentPage: number
}): React.JSX.Element | null

// features/navigation/use-navigation-input.ts
export function useNavigationInput(options: {
  enabled: boolean                 // book shown, not loading, current spread known
  spreads: readonly Spread[]
  onGoTo(): void                   // Ctrl+G (only when labels are known)
  go(action: 'next' | 'previous' | 'first' | 'last'): void
}): void

// components/ui/icon-button.tsx (React 19: ref is a normal prop)
export interface IconButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'title'> {
  label: string        // aria-label; tooltip = label + (shortcut ? ` (${shortcut})` : '')
  shortcut?: string
  size?: 'md' | 'lg'   // 40 px | 56 px (size-10 | size-14)
  ref?: React.Ref<HTMLButtonElement>
}
export function IconButton(props: IconButtonProps): React.JSX.Element
// components/ui/input.tsx
export function Input(props: React.InputHTMLAttributes<HTMLInputElement> & { ref?: React.Ref<HTMLInputElement> }): React.JSX.Element
```

**Navigation logic.**
- `loading = useOpenBook(s => s.loading !== null)`. Direction comes from the direction store.
  `index = spreadIndexForPage(spreads, currentPage)`.
- Labels state is `string[] | null | 'pending'`, loaded once per mount. `BookView` keys
  `Navigation` by `view`, so every new document gets fresh labels and a closed go-to.
- `go(action)`: computes the page with `nextPage`/`previousPage`/`firstPage`/`lastPage` from
  `openBookStore.getState().book.currentPage`. When the page differs, it calls `setCurrentPage`.
  Read the store at event time, not a render-time copy.
- When `loading` or `index === -1`: render `null`, set go-to closed, input disabled.
- The arrows render at once. The indicator and `Ctrl+G` wait until the labels aren't `'pending'`,
  so "1" can't go to page 1 before Effective Java's labels arrive.

**Input hook.** It sets up one `keydown` listener and one `wheel` listener on `window`, with
`{ passive: false }` on the wheel listener. Both are added in `useEffect` and removed in its
cleanup. Keep the latest options in a ref. Keep one `RateLimiter` per mount, in a `useRef`, and
use `performance.now()` for time.
```
keydown: action = keyToAction(e, direction)
         null or 'open' → return            (app-events owns Ctrl+O)
         !isGlobalKey(e.key, action, focusKindOf(e.target)) → return
         !enabled → return
         e.preventDefault()
         'goto' → onGoTo(); return
         e.repeat && !limiter.allow(now) → return
         go(action)
wheel:   !enabled → return
         e.ctrlKey → e.preventDefault(); return   (F-006 adds zoom)
         action = wheelToAction(e); null → return
         e.preventDefault(); !limiter.allow(now) → return; go(action)
```
`focusKindOf(target)` returns `'text'` for `input`, `textarea` or contentEditable; `'button'`
for `button`; otherwise `'other'`.

**DOM contract (the e2e tests rely on it).** Every part is `absolute` inside `main`, as a sibling
of `book-view`:
- **Arrow strips:** `top-0 bottom-12 w-20`, one at `left-0` and one at `right-0`, content
  centered. Each holds an `IconButton size="lg"` with `label` "Previous spread" or "Next
  spread".
  - LTR: Previous in the left strip with `ChevronLeft`; Next in the right strip with
    `ChevronRight`.
  - RTL: Next on the left with `ChevronLeft`; Previous on the right with `ChevronRight`.
  - `shortcut` follows the direction: "→" / "←".
  - `disabled` at the ends (`nextPage(...) === currentPage`, and the same for previous).
  - Semi-transparent until hovered or focused.
  - DOM order: Previous first, then Next.
- **Focus hand-over:** a `useLayoutEffect` on the two disabled flags. When an arrow becomes
  disabled while it is `document.activeElement` (or it was the last focused arrow and focus is
  now on `body`), focus the other arrow if that one is enabled.
- **Indicator row:** `bottom-0 left-20 right-20 h-12`, centered. It holds
  `button[data-testid="page-indicator"]`:
  - a pill: `rounded-pill bg-surface-raised tabular-nums`;
  - text exactly `formatIndicator(spreads[index], pageCount, labels)`;
  - `title` "Go to page (Ctrl+G)" and `aria-keyshortcuts="Control+G"`;
  - a click opens go-to-page.
- **Go-to-page:**
  - `form[data-testid="go-to-page"]`, a raised panel (`bg-surface-raised rounded-lg`) centered
    just above the indicator. The indicator stays visible.
  - Inside: `Input aria-label="Go to page"`, focused and its text selected on open.
    `Ctrl+G` while it is open focuses and selects it again.
  - `p[data-testid="go-to-message"][role="alert"]` sits below the input, only after an error.
  - Submit (Enter) runs `resolveGoTo`. On ok: `setCurrentPage(page)`, close, focus the indicator.
    On an error: show the message, stay open, keep the text.
  - `Escape` in the input closes it and focuses the indicator.

## 4. Steps

Each step ends with `npm run typecheck` and `npm run lint` passing.

1. **`lib/navigation.ts`:**
   - Write all of section 3's `navigation.ts`.
   - Delete `lib/open-shortcut.ts` and its test (the tester has moved that test).
   - `app-events.ts` uses `keyToAction`.
   - ACs 1–4, 7; F-001 AC-1. Check: `npm test -- navigation app-events`.
2. **`lib/page-labels.ts`:** `resolveGoTo` and `formatIndicator`. ACs 5, 6. Check:
   `npm test -- page-labels`.
3. **`components/ui/icon-button.tsx`, `input.tsx`.** Use tokens only. The focus ring comes from
   the global `:focus-visible` style. Check: typecheck.
4. **`features/navigation/load-page-labels.ts`.** AC 6. Check: `npm test -- load-page-labels`.
5. **`features/navigation/`:** the input hook, `PageArrows`, `PageIndicator`, `GoToPage` and
   `Navigation`. In `BookView`, render `<Navigation key={current.view} doc spreads currentPage/>`
   after the reading-area div, only when `Array.isArray(current.sizes)`. ACs 1–7.
   - Check: `npm run test:e2e -- e2e/navigation.spec.ts`.
   - Run `F004_AC7_keyboardOnlyAndFocus_bothDirections` first: it proves the focus hand-over
     (R1).
6. **Finish:**
   - `npm run check-ac -- F-004` and `npm run check-ac -- F-001` (the moved test).
   - `typecheck`, `lint`, `test`.
   - `npm run test:e2e -- e2e/navigation.spec.ts e2e/book-spread.spec.ts e2e/open-book.spec.ts
     e2e/open-ui.spec.ts e2e/open-errors.spec.ts e2e/app.spec.ts`.

**e2e specs for the builder and reviewer:**
- F-004 owns `e2e/navigation.spec.ts`.
- It changes code covered by:
  - `book-spread.spec.ts` (`BookView`);
  - `open-book.spec.ts` (Ctrl+O through `keyToAction`; `bookView_*`);
  - `open-ui.spec.ts` (loading states);
  - `open-errors.spec.ts` (an open book stays shown);
  - `app.spec.ts` (no console errors).
- Run those six. The full suite runs at the v0.1a release gate.

## 5. Tests

The tester writes these before the code. Expected values are literals, never computed with code
that copies the function under test. Synthetic spreads come from `computeSpreads` on portrait
600 × 800 size lists (F-003, already tested). F-004 saves nothing and adds no IPC. The only
security-adjacent branches are that a label is never logged (covered by `loadPageLabels`) and
that test-hook use is unchanged.

### Unit (`src/renderer/src/lib/navigation.test.ts`)
| Test | Asserts |
|---|---|
| `F004_AC1_keysLtr` | ltr: `ArrowRight`, `PageDown`, `' '` → next. `ArrowLeft`, `PageUp`, `Shift+' '` → previous. `Home` → first, `End` → last. `ArrowUp`, `ArrowDown`, `Escape`, `a` → null. `Ctrl+ArrowRight`, `Alt+ArrowLeft`, `Shift+ArrowRight`, `Shift+PageDown` → null. A repeat `ArrowRight` → next (the caller limits it). `Ctrl+g` and `Ctrl+G` → goto; `Ctrl+Shift+G`, repeat `Ctrl+G` → null |
| `F004_AC1_nextAndPreviousPage` | 190 portrait pages, spread mode: `nextPage(2)` and `nextPage(3)` → 4; `previousPage(4)` and `previousPage(5)` → 2; `previousPage(2)` → 1; `nextPage(1)` → 2. Single mode: `nextPage(3)` → 4, `previousPage(3)` → 2 |
| `F004_AC2_keysRtl` | rtl: `ArrowLeft` → next, `ArrowRight` → previous; `PageDown`, `' '` → next; `PageUp`, `Shift+' '` → previous; `Home`/`End` → first/last (as in ltr) |
| `F004_AC3_endsUnchanged` | Both directions. `two-pages` (2 pages: [1], [2]): `previousPage(1)` = 1, `nextPage(2)` = 2. One page: both 1. 119 pages: `firstPage` = 1, `lastPage` = 118 ([118, 119]); 190 pages: `lastPage` = 190. Empty spreads: every function returns the current page. A page in no spread (0, 300) is returned unchanged |
| `F004_AC4_rateLimitFakeClock` | A new limiter: `allow(0)` true. Then 9 calls at 15, 30 … 135 and one at 150 are all false, so exactly 1 true among the 10 calls in 0–150. `allow(200)` true, `allow(399)` false, `allow(400)` true. A second new limiter: `allow(5000)` true (no start-up wait) |
| `F004_AC4_wheelToAction` | deltaY 100 → next, −100 → previous, 0 → null, 100 with Ctrl → null |
| `F004_AC7_focusedControlsKeepTheirKeys` | `'button'`: `' '` with next or previous → false; `'Enter'` → false; `ArrowRight`/next, `Home`/first, `g`/goto → true. `'text'`: `ArrowRight`, `' '`, `Home` → false; `g`/goto and `o`/open → true. `'other'`: all true |
| `F001_AC1_openShortcutIsCtrlO` (moved from `open-shortcut.test.ts`, same cases) | `Ctrl+o` and `Ctrl+O` → open. Ctrl+Shift+O, Ctrl+Alt+O, Ctrl+Meta+O, `o` without Ctrl, repeat Ctrl+O and Ctrl+P → not open |

### Unit (`src/renderer/src/lib/page-labels.test.ts`)
Labels are written as literal arrays in the test:
- EJ = `['Cover', 'i' … 'xx', '1' … '392']` (413 entries; build the ranges with a plain roman
  list and a number loop).
- SE17 = a synthetic list shaped like Java SE 17 BOOK's: `['Cover', 'i' … 'xxii']`, then any
  labels without a `'1'` (for example `'1001'` up), 243 entries.
- EQ = `'1' … '119'`.

| Test | Asserts |
|---|---|
| `F004_AC5_goToNumberNoLabels` | 190 pages, labels null. `"120"` → 120. `" 120 "` → 120. `"012"` → 12. `"1"` → 1. `"190"` → 190. `"0"`, `"191"`, `"abc"`, `"12.5"`, `"+12"`, `"1e2"`, `"-3"`, `""`, `"   "` → `{ ok: false, message: "Enter a page from 1 to 190." }` |
| `F004_AC6_goToLabels` | EJ: `"xii"` and `"XII"` → 13; `"1"` → 22; `"cover"` → 1; `"392"` → 413; `"400"` → 400 (no such label, a valid number); `"zzz"`, `"414"`, `""` → `"Enter a printed page number or a page from 1 to 413."`. SE17: `"1"` → 1. A list with a duplicate label goes to the first page that has it |
| `F004_AC6_indicatorForms` | EJ: [12, 13] → `"xi–xii (12–13 of 413)"`; [22, 23] → `"1–2 (22–23 of 413)"`; [1] → `"Cover (1 of 413)"`. No labels: [12, 13] of 190 → `"12–13 of 190"`; [1] → `"1 of 190"`; [168] of 239 → `"168 of 239"`. EQ: [2, 3] of 119 → `"2–3 of 119"`; [1] → `"1 of 119"`. A spread where only one of the two labels differs uses the label form. The separator is `'–'`. The order is the same for an rtl spread (`pages` are in reading order) |

### Unit (`src/renderer/src/features/navigation/load-page-labels.test.ts`)
| Test | Asserts |
|---|---|
| `navigation_pageLabelsOrNull` | A fake doc (`pageCount` 2) with labels `['i', 'ii']` → that array. Labels null → null, with no warning. A rejected call → null and one warning `[navigation] page labels unavailable: <error name>`. 3 labels for 2 pages → null with a warning. No warning contains a label |

### e2e (`e2e/navigation.spec.ts`, new; helpers in `e2e/helpers/navigation.ts`)

Helpers:
- `arrow(window, 'Previous spread' | 'Next spread')`: `getByRole('button', { name, exact: true })`.
- `indicator(window)`: `getByTestId('page-indicator')`.
- `expectIndicator(window, text)`: polls for the exact text.
- `goToInput(window)`: `getByRole('textbox', { name: 'Go to page' })`.
- `goToMessage(window)`: `getByTestId('go-to-message')`.
- `blur(window)`: removes focus.
- `dispatchWheel(window, events: Array<{ deltaY, deltaX?, ctrlKey?, atMs }>)` and
  `dispatchKeys(window, events: Array<{ key, repeat, shiftKey?, atMs }>)` dispatch synthetic,
  bubbling, cancelable events on `book-view` inside the page. Each event fires at its `atMs`
  after the first, timed with `performance.now()` in the page. They return the real offsets.
- `setDirection(window, dir)`: clicks the toolbar button, then `blur`, so `Space`/`Enter` don't
  press that button.

Each test also reuses `openPath`, `setCurrentPage`, `getOpenBook`, `expectShown`, `shownPages`,
`readingArea` and `expectNoPageErrors`. Wait ≥ 250 ms between rate-limited steps. Tests marked
"both directions" run their body once in ltr and once in rtl, in the same launch.

| Test | Fixture | Asserts |
|---|---|---|
| `F004_AC1_keysTurnSpreadsLtr` | DeepWork.pdf | `setCurrentPage(2)`, then blur. For each pair (`ArrowRight`/`ArrowLeft`, `PageDown`/`PageUp`, `Space`/`Shift+Space`): the first key gives [4, 5] (`currentPage` 4); the second gives [2, 3] (`currentPage` 2). "Next spread" lies in the right strip (x ≥ book-view right edge − 1) and "Previous spread" in the left strip (right edge ≤ book-view x + 1). Both are 56 ± 1 px and overlap no page canvas. No page errors |
| `F004_AC2_rtlKeysAndButtons` | rtl.pdf | Choose "Right to left". `setCurrentPage(2)`, blur. `ArrowLeft` → [4, 5]; `ArrowRight` → [2, 3]; `PageDown` → [4, 5]; `Space` → [6, 7]. "Next spread" is in the left strip and "Previous spread" in the right strip. Clicking "Next spread" gives [8, 9] |
| `F004_AC3_endsAndHomeEnd_bothDirections` | two-pages.pdf, java precisely.pdf, one-page.pdf | two-pages, page 1: "Previous spread" is disabled, "Next spread" enabled. The back key (← ltr / → rtl), `PageUp`, `Shift+Space` and a wheel −100 leave page 1. Clicking "Next spread" → page 2. Now "Next spread" is disabled. The forward key, `PageDown`, `Space` and a wheel +100 leave page 2. java precisely: `End` → [118, 119]; `Home` → [1]. one-page: both arrows disabled |
| `F004_AC3_noBookOrLoadingDoesNothing` | none, then two-pages.pdf and DeepWork.pdf | Fresh launch, no book. `ArrowRight`, `PageDown`, `Home`, `End`, `Control+g`, and a wheel on `main` → `getOpenBook()` is null. No arrows, no indicator, no go-to input. The empty state is still visible. No console errors. Then open two-pages. `setReadDelay(app, 2000)`. Start opening DeepWork without awaiting. Once `loading-indicator` is visible: arrows and indicator have count 0, and `ArrowRight` and `Control+g` change nothing (`currentPage` 1, no go-to input) |
| `F004_AC4_wheelAndRepeatRateLimit_bothDirections` | Atomic Habits by James Clear.pdf | Each step starts from `setCurrentPage(2)` + 250 ms. One wheel +100 → [4, 5]. Wheel +100 at 0, 15 … 135 ms (assert the real span < 200) → exactly one change ([4, 5]); one more at ≥ 200 ms after the first → [6, 7]. Repeat forward key (`ArrowRight` ltr / `ArrowLeft` rtl) ×10 within 150 ms → one change; one more at ≥ 200 ms → one more. Two non-repeat forward keydowns 20 ms apart → two changes ([6, 7]). A wheel +100, then a repeat forward key 50 ms later → one change (shared limit). Ctrl+wheel +100 and a wheel with deltaX 100, deltaY 0 → no change, and `visualViewport.scale` stays 1 |
| `F004_AC5_goToPageByNumber_bothDirections` | DeepWork.pdf | Blur, `Control+g`: the go-to input is visible and focused. Type `120`, Enter → [120, 121], `currentPage` 120, go-to closed. Open it again by clicking the indicator. For `0`, `191`, `abc`, `12.5` (fill, Enter): the message is exactly "Enter a page from 1 to 190.", the input is still visible, `currentPage` is still 120. `Escape` → go-to closed, `currentPage` 120 |
| `F004_AC6_goToLabelsAndIndicator_bothDirections` | Effective Java (2017, Addison-Wesley).pdf | The indicator reads "Cover (1 of 413)". Go to `xii` → `currentPage` 13, shown [12, 13], indicator exactly "xi–xii (12–13 of 413)". `Home`, then go to `XII` → the same. Go to `1` → `currentPage` 22, [22, 23], "1–2 (22–23 of 413)". `zzz` → message "Enter a printed page number or a page from 1 to 413.", still open |
| `F004_AC6_labelEdgeCases` | java precisely.pdf, Java SE 17 BOOK.pdf | java precisely: `setCurrentPage(2)` → indicator "2–3 of 119", page 1 → "1 of 119". Then open Java SE 17 BOOK, `setCurrentPage(50)`, go to `1` → `currentPage` 1, indicator "Cover (1 of 243)" |
| `F004_AC7_indicatorFollowsEveryRoute_bothDirections` | buffalo-nationalism-1.pdf | After every route, the indicator equals the plain form built from `shownPages` ("a–b of 239" or "n of 239"). Routes, from [2, 3]: forward key; a real wheel (`mouse.move` to the reading-area center, `mouse.wheel(0, 100)`); a mouse click on "Next spread"; then, with that button focused, the forward key, `Home` and `Control+g` all still work. Go to `168` → "168 of 239". Content 1000 × 800 (single mode) → one page, "n of 239". Content 1400 × 800 → back to a spread (F-003 AC-7's sizes). Then `stubOpenDialog(app, null)`, `Control+g` (input focused), `Control+o` → one dialog call |
| `F004_AC7_keyboardOnlyAndFocus_bothDirections` | buffalo-nationalism-1.pdf | `setCurrentPage(2)`, blur. Press `Tab` up to 15 times, recording the focused element's `aria-label`: both "Previous spread" and "Next spread" are reached, each with a visible focus outline. Focus "Next spread" with Tab: `Enter` → [4, 5] exactly, `Space` → [6, 7] exactly. `setCurrentPage(236)`, focus "Next spread", `Enter` → [238, 239]. "Next spread" is disabled and `document.activeElement` is "Previous spread". `setCurrentPage(2)`, focus "Previous spread", `Enter` → [1], focus is on "Next spread" |
| `F004_ui_navigationInThemes` | DeepWork.pdf | For `light`, `sepia` and `dark` (`data-theme` on `<html>`, `reducedMotion: 'reduce'`): [2, 3] with arrows and indicator, then go-to open with the error message. Screenshots go in `test-results/f004-ui/`. This is a ui-design checklist item, not an AC |

**Count:**
- 11 new unit tests: 7 in `navigation.test.ts`, 3 in `page-labels.test.ts`, 1 in
  `load-page-labels.test.ts`. Plus 1 moved F-001 unit test.
- 11 new e2e tests in `navigation.spec.ts`.
- `app-events.test.ts` (`F001_AC1_ctrlOListenerOpensDialog`) and `open-book.spec.ts`
  (`F001_AC1_buttonsAndCtrlOUsePdfFilter`) are unchanged and must still pass.

## 6. Dependencies

None. The icons `ChevronLeft` and `ChevronRight` come from `lucide-react` 1.70.0, which is
already pinned.

## 7. Risks and unknowns

- **R1 Focus on a button that becomes disabled.** Chromium's focus fixup may move focus to
  `body` with or without a `blur` event, and only at the next frame. A `useLayoutEffect` runs
  before that, so the button is still `activeElement` there. The "last focused arrow" fallback
  covers the other case. `F004_AC7_keyboardOnlyAndFocus_bothDirections` proves it; run it first
  in step 5.
- **R2 Double action on a focused button.** If the global handler also acted on `Space`/`Enter`,
  one press would move two spreads. `isGlobalKey` prevents it, and AC-7's "exactly" checks catch
  it. Don't `preventDefault` `Space`/`Enter` on a button: the native click needs them.
- **R3 Timing in e2e.** The 150 ms / 200 ms checks use events dispatched inside the page, timed
  with `performance.now()`, not Playwright round trips. The helper returns the real offsets, so
  a stalled machine fails with numbers instead of flaking silently. Never widen the limits.
- **R4 Labels arrive late.** Until the labels arrive, the indicator is hidden and `Ctrl+G` does
  nothing. The arrows and keys already work. This prevents a wrong jump ("1" going to page 1 in
  Effective Java).
- **R5 Ctrl+wheel.** Electron reports Ctrl+wheel as `zoom-changed` and doesn't zoom by itself;
  pinch zoom is off by default. The non-passive listener also calls `preventDefault`. AC-4's
  `visualViewport.scale` check confirms it. F-006 takes this row over.
- **R6 Two keydown listeners.** `app-events` (Ctrl+O, no focus filter, so it works inside the
  go-to input) and the navigation hook (everything else) both call `keyToAction`. Neither acts on
  the other's action. A single listener would need spreads outside React, which isn't worth it
  now.
- **R7 Interpretations N1–N5** (top of this plan). If the learner reads any of them differently,
  only `keyToAction`, `isGlobalKey`, `resolveGoTo` and their tables change.
