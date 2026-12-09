# Plan: F-025 Links in PDFs

Date: 2026-11-21 · Spec: `docs/features/F-025-links.md` (ready) · Release: v0.1b (order 7) · Tier: hard

## Spec problems

None block the work, and none needs a learner decision. Below are the readings the plan takes and
the places where the spec meets built code. The main session can confirm them at the release gate.

1. **`linkBox` needs more than the page size.** PDF link rectangles are in user space. Their origin
   is not always the page's corner (a CropBox can start at `[10, 20]`), and `userUnit` scales them.
   The spec's `linkBox(rect, pageSize, rotation, shown)` gets no view origin and no user unit, and
   no `PdfDocument` method gives the renderer a page's rotation. The plan handles both:
   - `getLinks` returns rects already **relative to the view box's lower-left corner and times
     `userUnit`**. They are still unrotated, as the spec says.
   - `pageSize` is the size as shown, after `/Rotate` (the `getPageSizes()` entry BookView already
     has).
   - A new `PdfDocument.getPageRotation(pageNumber)` gives the rotation.
   The fixtures (view origin 0, user unit 1) behave the same either way.
2. **The URL shown and opened is `new URL(input).href`**, not the raw string. It is the canonical
   form, so the message box shows exactly what will be opened. For example,
   `https://example.com` becomes `https://example.com/`. AC-3's URL is unchanged by this.
3. **One URL rule for main and `pdf/`** (`src/shared/external-url.ts`). An `http(s)` link in a PDF
   that main would refuse (it has a user name or password, or is over 2,048 characters) is
   classified `other`. Clicking it shows AC-5's toast instead of failing silently. Main still
   checks every call on its own (AC-4).
4. **Cases the spec leaves open, decided here:**
   - `NextPage` on the last page and `PrevPage` on the first page resolve to the same page, so
     nothing changes (the spec's "link to the page already shown" rule). They are not
     "unresolvable".
   - A link annotation with no action at all is left out, with no log line.
   - If `shell.openExternal` fails (no browser), main logs one line (the error name) and answers
     `'rejected'`. There is no toast.
   - Main shows only one message box at a time. A second request while one is open answers
     `'cancelled'` with no box.
   - No renderer code is needed for "the dialog open rule blocks keys". The native box is modal to
     the window, so the window gets no input while the box is open (release doc, "Dialogs and
     panels").
5. **F-004's input map** has no row for a click on a link area. CLAUDE.md asks a feature that uses
   a mouse gesture to update that table. The main session should add the row "Click on a link area:
   follow the link (F-025)" to `docs/features/F-004-navigation.md`. This is a docs-only change.
6. **The backlog item about one `closed` listener** (handled in Step 2) changes how
   `src/main/ipc/saved-ipc-register.test.ts:33-43` closes the window. Today it captures the
   `closed` callback; after Step 2 it calls the cleanup that `registerSavedIpc` returns. The
   **tester** makes this one-line edit, so the builder never changes tests. The assertions stay the
   same.

## 1. Summary

Every webContents gets the navigation and window-open guards through `web-contents-created`, and
every permission request is denied (the backlog hardening goes first). The shown spread's pages
get a transparent layer of link areas, built from the PDF's link annotations. A click on a page
link moves `currentPage`. A web link goes to main over `link:open-external`. Main checks the URL,
asks with a native message box ("Cancel" is the default), and only then calls
`shell.openExternal`. Any other link shows a toast. All main IPC cleanups now run from the one
`closed` listener in `index.ts`.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `src/main/web-guards.ts` | new | `guardWebContents` (moved from `window.ts`), `installWebGuards`, `denyAllPermissions` |
| `src/main/window.ts` | changed | Remove `guardWebContents` and its call; `web-contents-created` covers every webContents |
| `src/main/index.ts` | changed | Calls `installWebGuards(app)` before `whenReady` and `denyAllPermissions(session.defaultSession)` first thing in `whenReady`. Registers link IPC. Collects every IPC cleanup into the one `closed` listener (backlog) |
| `src/main/ipc/book-ipc.ts`, `log-ipc.ts`, `saved-ipc.ts`, `subscriptions.ts`, `test-read-pdf.ts`, `test-allow-open-path.ts` | changed | Return their cleanup `() => void` instead of adding their own `win.on('closed')` (backlog, F-007 pattern) |
| `src/shared/external-url.ts` | new | `checkExternalUrl`: the one URL rule (AC-4), used by main and `pdf/` |
| `src/main/ipc/link-ipc.ts` | new | `link:open-external`: sender check → URL check → message box → `shell.openExternal` |
| `src/shared/ipc.ts` | changed | Channel `linkOpenExternal`, `OpenExternalResult`, `BookReaderApi.openExternal` |
| `src/preload/index.ts` | changed | `openExternal: (url) => ipcRenderer.invoke(IpcChannel.linkOpenExternal, url)` |
| `src/renderer/src/pdf/engine.ts` | changed | `EnginePage.getAnnotations`, `EngineDocument.getDestination` / `getPageIndex` |
| `src/renderer/src/pdf/types.ts` | changed | `PageLink`, `LinkTarget`, `PageRotation`; `PdfDocument.getLinks` / `getPageRotation` |
| `src/renderer/src/pdf/pdf-api.ts` | changed | `getLinks` (parse, resolve, classify, cache per page) and `getPageRotation` |
| `src/renderer/src/lib/render-size.ts` | changed | Export `normalizeRotation` (already there, private) |
| `src/renderer/src/lib/link-geometry.ts` | new | `linkBox` (pure, rotation-aware) |
| `src/renderer/src/features/links/follow-link.ts` | new | `followLink`, `linkTitle`, `OTHER_LINK_MESSAGE` (deps injected, Node-testable) |
| `src/renderer/src/features/links/use-page-links.ts` | new | Hook: `getLinks` + `getPageRotation` for one shown page |
| `src/renderer/src/features/links/link-layer.tsx` | new | The transparent layer of link areas for one page |
| `src/renderer/src/features/links/index.ts` | new | Exports `LinkLayer` |
| `src/renderer/src/features/book-spread/book-view.tsx` | changed | Loads the labels once per document; renders `<LinkLayer>` inside each **shown** page box, after `PageCanvas` |
| `docs/backlog.md` | changed | Remove the two `→ F-025` items once done; add the R5 item `→ F-008` |

Tests (the tester writes them): see section 5. The fake engine (`pdf/test-support/fake-engine.ts`)
gets `annotations`, `destinations` and `pageIndexes` options. `e2e/helpers/links.ts` is new.

## 3. Interfaces

```ts
// src/shared/external-url.ts
export const MAX_EXTERNAL_URL_LENGTH = 2048
export type ExternalUrlRejection = 'not-a-string' | 'too-long' | 'not-a-url' | 'scheme' | 'credentials'
export type ExternalUrlCheck =
  | { ok: true; url: string }                                   // url = new URL(input).href
  | { ok: false; reason: ExternalUrlRejection; scheme: string } // scheme: URL protocol cut to 20 chars, or '-'
/** A string of at most 2,048 characters that new URL() parses, protocol http: or https:, no user name or password. */
export function checkExternalUrl(input: unknown): ExternalUrlCheck

// src/shared/ipc.ts
IpcChannel.linkOpenExternal = 'link:open-external'   // renderer → main (invoke), (url: unknown) → OpenExternalResult
export type OpenExternalResult = 'opened' | 'cancelled' | 'rejected'
// BookReaderApi
openExternal(url: string): Promise<OpenExternalResult>

// src/main/web-guards.ts
export function guardWebContents(contents: WebContents): void   // will-navigate → preventDefault; window open → deny
export function installWebGuards(app: Pick<App, 'on'>): void    // app.on('web-contents-created', (_, c) => guardWebContents(c))
export function denyAllPermissions(session: Pick<Session, 'setPermissionRequestHandler' | 'setPermissionCheckHandler'>): void

// src/main/ipc/link-ipc.ts
export interface LinkIpcDeps {
  log: Pick<Log, 'warn'>
  /** Default: (win, o) => dialog.showMessageBox(win, o), looked up at call time (e2e stubs). */
  showMessageBox?(win: BrowserWindow, options: MessageBoxOptions): Promise<{ response: number }>
  /** Default: (url) => shell.openExternal(url), looked up at call time. */
  openExternal?(url: string): Promise<void>
}
/** Pure core for unit tests: check, ask, open. Logs `[link] refused an external link: <scheme> (<reason>)`, never the URL. */
export function openExternalLink(win: BrowserWindow, input: unknown, deps: Required<LinkIpcDeps>): Promise<OpenExternalResult>
/** Registers the handler for win's page only (other senders → 'rejected'); returns its cleanup. */
export function registerLinkIpc(win: BrowserWindow, deps: LinkIpcDeps): () => void
// message box options, exactly:
// { message: 'Open in your browser?', detail: url, buttons: ['Open', 'Cancel'], defaultId: 1, cancelId: 1 }

// Every register* in src/main/ipc/ now returns () => void (backlog). index.ts:
//   const cleanups: Array<() => void> = []; win.on('closed', () => { mainWindow = null; for (const c of cleanups) c() })

// src/renderer/src/pdf/engine.ts (additions; real PDF.js objects satisfy them)
interface EnginePage { getAnnotations(params?: { intent?: string }): Promise<ReadonlyArray<unknown>> }
interface EngineDocument {
  getDestination(id: string): Promise<ReadonlyArray<unknown> | null>
  getPageIndex(ref: { num: number; gen: number }): Promise<number>   // 0-based
}

// src/renderer/src/pdf/types.ts
export type PageRotation = 0 | 90 | 180 | 270
export type LinkTarget = { kind: 'page'; page: number } | { kind: 'web'; url: string } | { kind: 'other' }
export interface PageLink {
  /** PDF units, unrotated page space, relative to the view box's lower-left corner, times userUnit; x1 < x2, y1 < y2. */
  rect: [x1: number, y1: number, x2: number, y2: number]
  target: LinkTarget
}
interface PdfDocument {
  /** The page's link annotations in PDF order. Cached per page; a failure rejects, is logged and isn't cached. RangeError outside 1…pageCount. */
  getLinks(pageNumber: number): Promise<PageLink[]>
  /** page.rotate normalised to 0/90/180/270. RangeError outside 1…pageCount. */
  getPageRotation(pageNumber: number): Promise<PageRotation>
}

// src/renderer/src/lib/link-geometry.ts
export interface Box { x: number; y: number; width: number; height: number }
/** CSS px relative to the page box's top-left corner. pageSize = size as shown (after /Rotate). */
export function linkBox(rect: PageLink['rect'], pageSize: Size, rotation: PageRotation, shown: Size): Box

// src/renderer/src/features/links/follow-link.ts
export const OTHER_LINK_MESSAGE =
  "This link can't be opened: Book Reader opens only web links (http and https)."
export interface FollowLinkDeps {
  currentPage(): number | null
  setCurrentPage(page: number): void
  openExternal(url: string): Promise<OpenExternalResult>
  toast(message: string): void
  warn(message: string): void
}
export function followLink(target: LinkTarget, deps: FollowLinkDeps): void
/** 'Go to page <label>' (the label, or the number when labels is null), or the URL; '' for other. */
export function linkTitle(target: LinkTarget, labels: readonly string[] | null): string

// features/links
export function usePageLinks(doc: PdfDocument, page: number): { links: PageLink[]; rotation: PageRotation } | null
export function LinkLayer(props: { doc: PdfDocument; page: number; pageSize: Size; shown: Size; labels: readonly string[] | null }): React.JSX.Element | null
```

**`getLinks` resolution rules** (each annotation is `unknown`, narrowed field by field):
- Keep only `subtype === 'Link'` with a `rect` of 4 finite numbers and a non-zero area. Normalise
  the rect (min/max), subtract `view[0]`/`view[1]`, then multiply by `userUnit`.
- `dest` is a string: `getDestination(dest)`; null means unresolvable. An array is used as an
  explicit destination.
- Explicit destination, first element: a `{num, gen}` ref goes to `getPageIndex(ref) + 1`. An
  integer is a 0-based index; it must be in range. Anything else, or a rejection, is unresolvable.
- `action` is `NextPage` / `PrevPage` / `FirstPage` / `LastPage`: the page relative to the link's
  page, clamped to 1…pageCount.
- `url`, else `unsafeUrl`, is a string: `checkExternalUrl` ok gives `web` with `check.url`;
  anything else gives `other`. PDF.js puts `mailto:` in `url`, and Launch/GoToR file names in
  `unsafeUrl`.
- Else, if any of `action` (another name), `actions`, `attachment`, `setOCGState`, `resetForm` or
  `newWindow` is present, the target is `other`. Otherwise the annotation is left out (no log).
- An unresolvable destination is left out, with **one** warn per link:
  `[pdf] page N: a link's destination couldn't be resolved: <errorName | 'not found'>`. The line
  never contains a destination name or URL (D10). Resolved targets are cached per page, so this
  line is written once per page per document.
- If the page wasn't loaded by a render, `cleanup()` runs after reading (as `getPageSizes` does).

**`linkBox` math.** Inputs: unrotated size `W, H`, which is `pageSize` with width and height
swapped for 90/270, and `s = shown.width / pageSize.width`. With `u = x` and `v = H − y` (top-left
origin, unrotated), a point maps as:

| Rotation | shown x | shown y |
|---|---|---|
| 0 | u | v |
| 90 | H − v | u |
| 180 | W − u | H − v |
| 270 | v | W − u |

Map both corners, take the min and the size, then multiply by `s`. Worked example: rect
`[0, 0, 100, 50]` on a 300 × 400 page at 90° (pageSize 400 × 300, shown 400 × 300) gives
`{ x: 0, y: 0, width: 50, height: 100 }`.

**Link layer.** An `absolute inset-0 pointer-events-none` div with `data-testid="link-layer"`.
Each link is a `div` in PDF order (later ones on top) with `data-testid="page-link"`,
`data-target` (`page` / `web` / `other`), `role="link"`, `aria-label` and `title` set to
`linkTitle(...)` (for `other`: "Link that can't be opened"), `pointer-events-auto`,
`cursor-pointer`. It is invisible until hovered: then a 2 px `--accent-soft` outline with
`--radius-sm`, and a `motion-safe:` transition only. `onClick`:
`followLink(target, { currentPage/setCurrentPage from openBookStore, openExternal:
window.bookReader.openExternal, toast: (m) => noticesStore.getState().push('error', m), warn })`.
`followLink` calls `setCurrentPage` only when the target page differs from the current one. On a
`'rejected'` answer or a rejected promise it only warns. The layer is a sibling of the canvas, so
F-005's canvas filter doesn't apply to it (Dark edge case).

## 4. Steps

Each step leaves `typecheck`, `lint` and `test` green.

1. **Hardening (AC-1).** Create `web-guards.ts`. In `index.ts`, call `installWebGuards(app)` inside
   the single-instance `else` before `whenReady`, and `denyAllPermissions(session.defaultSession)`
   first thing in `whenReady`, before the window exists. Delete `guardWebContents` from
   `window.ts`. *Check:* web-guards unit tests; `e2e/links-security.spec.ts` AC-1 tests;
   `e2e/app.spec.ts`. In this step, run the permission e2e once to settle R3.
2. **One `closed` listener (backlog).** Every `register*` in `src/main/ipc/` returns its cleanup.
   `index.ts` keeps a `cleanups` array and runs it from its one `closed` listener. `subscriptions.ts`
   keeps its `did-start-loading` / `render-process-gone` listeners: they sit on `webContents`, not
   the window. *Check:* `grep "on('closed'" src/main` finds only `index.ts`; all unit tests pass
   (after the tester's edit, Spec problems 6); `e2e/window-state.spec.ts` and
   `e2e/open-book.spec.ts` show empty stderr.
3. **URL rule + IPC (AC-3, AC-4).** Add `shared/external-url.ts`, `link-ipc.ts`, the channel and
   types, and the preload function. Register it in `index.ts` and add its cleanup. *Check:*
   external-url and link-ipc unit tests; AC-4 e2e.
4. **`pdf/` links (AC-2, AC-5).** Add the engine members, types, `getLinks` and `getPageRotation`,
   and export `normalizeRotation`. *Check:* pdf-api unit tests (fake engine) and the real-PDF.js
   test on `links.pdf`.
5. **Geometry (AC-2).** Add `lib/link-geometry.ts`. *Check:* link-geometry unit tests.
6. **Link layer (AC-2, AC-3, AC-5, AC-6).** Add `follow-link.ts`, `use-page-links.ts` and
   `link-layer.tsx`. In BookView, load the labels once per document with `loadPageLabels(doc, warn)`
   (a second call next to Navigation's; it is cheap and keeps Navigation untouched). Render
   `<LinkLayer>` only where `p.shown`, with `pageSize = sizes[p.page − 1]` and
   `shown = { width: p.width, height: p.height }`. *Check:* follow-link unit tests;
   `e2e/links.spec.ts`.
7. **Finish.** Update the backlog (remove the two `→ F-025` items; add R5). Run `typecheck`,
   `lint`, `test`, `check-ac -- F-025` and the e2e list in section 5.

## 5. Tests

| Test | File | Type | Fixture | Asserts |
|---|---|---|---|---|
| `F025_AC1_guardsEveryNewWebContents` | `src/main/web-guards.test.ts` | unit | – | After the fake app emits `web-contents-created`, the fake contents has a `will-navigate` listener that calls `preventDefault`, and its window-open handler returns `{ action: 'deny' }` |
| `F025_AC1_permissionsDenied` | same | unit | – | The request handler calls back `false` for `notifications` and `media`; the check handler returns `false` |
| `F025_AC1_windowOpenAndNewWebContentsBlocked` | `e2e/links-security.spec.ts` | e2e | none | `window.open('https://example.com/')` in the page returns null and the window count stays 1. A hidden `BrowserWindow` created via `app.evaluate` has `listenerCount('will-navigate') ≥ 1`. In it, `location.href = 'https://example.com/'` leaves its URL unchanged and `window.open` returns null. The window is destroyed at the end. The request log has no `example.com` entry (allowed or blocked) and 0 blocked |
| `F025_AC1_permissionRequestsDenied` | same | e2e | none | `Notification.requestPermission()` resolves `'denied'`; `getUserMedia({ audio: true })` rejects with `NotAllowedError` (see R3) |
| `F025_AC4_urlRuleTable` | `src/shared/external-url.test.ts` | unit | – | Rejected, with these reasons: `file:///C:/Windows/win.ini` (scheme), `javascript:alert(1)` (scheme), `mailto:a@b.c` (scheme), `https://u:p@example.com/` and `https://u@example.com/` (credentials), `42` / `null` / `{}` (not-a-string), 2,049 chars (too-long), `'not a url'` (not-a-url). Accepted: `https://example.com/`, `http://example.com/a?b#c`, exactly 2,048 chars. `scheme` is at most 20 chars |
| `F025_AC4_rejectedUrlNoDialogOneLogLine` | `src/main/ipc/link-ipc.test.ts` | unit | – | For each bad input: `'rejected'`, `showMessageBox` and `openExternal` not called, exactly one warn containing the scheme and reason and not the input |
| `F025_AC3_opensOnlyOnOpen` | same | unit | – | Message box options exactly as in section 3. Response 1 → `'cancelled'`, `openExternal` not called. Response 0 → `'opened'`, `openExternal` called once with `https://example.com/` |
| `F025_AC4_otherSenderRejected` | same | unit | – | A call from another webContents → `'rejected'`, no box (security branch) |
| `F025_AC4_badUrlsThroughPreload` | `e2e/links-security.spec.ts` | e2e | none | `window.bookReader.openExternal(x)` for the AC-4 inputs (cast) returns `'rejected'`. The message-box and `openExternal` recorders stay empty. The log file has one `[link]` line per input and contains none of `win.ini`, `alert(1)`, `a@b.c`, `u:p@` |
| `F025_AC2_resolvesDestinations` | `src/renderer/src/pdf/pdf-api.test.ts` | unit | fake engine | Explicit ref → `getPageIndex + 1`; integer index → index + 1; named dest via `getDestination`; order kept |
| `F025_AC2_resolvesNamedActions` | same | unit | fake engine | On page 4 of 10: Next → 5, Prev → 3, First → 1, Last → 10. Next on page 10 → 10 |
| `F025_AC2_rectRelativeToViewOrigin` | same | unit | fake engine | View `[10, 20, 310, 420]`, rect `[60, 70, 30, 40]` → `[20, 20, 50, 50]`; with `userUnit: 2` doubled |
| `F025_AC5_unresolvableLeftOutAndLogged` | same | unit | fake engine | Named dest → null, ref whose `getPageIndex` rejects, and out-of-range index are each left out with exactly one warn, which has no destination name |
| `F025_AC5_nonWebTargetsAreOther` | same | unit | fake engine | `url: 'mailto:a@b.c'`, `unsafeUrl: 'file.pdf'`, `url: 'https://u:p@example.com/'`, `attachment`, `action: 'Print'` → `other`; `url: 'https://example.com/'` → `web`; a link with no action is left out |
| `F025_AC2_linksPdfWithRealPdfjs` | `src/renderer/src/pdf/pdf-api.pdfjs.test.ts` | unit | links.pdf | Page 1 gives targets page 3, page 5, web `https://example.com/` (in that order). Page 3 gives page 1 (checks the engine slice against real PDF.js, R1) |
| `F025_AC2_linkBoxAllRotations` | `src/renderer/src/lib/link-geometry.test.ts` | unit | rotated.pdf sizes (300 × 400) | Rect `[0, 0, 100, 50]` at 0/90/180/270 gives the hand-computed boxes (90° = `{0, 0, 50, 100}`; 0° = `{0, 350, 100, 50}`; 180° = `{200, 0, 100, 50}`; 270° = `{350, 200, 50, 100}`, with shown = pageSize) |
| `F025_AC2_linkBoxScalesToShownSize` | same | unit | – | Shown at 2× → every value doubles |
| `F025_AC2_pageTargetSetsCurrentPage` | `src/renderer/src/features/links/follow-link.test.ts` | unit | – | Page target ≠ current → `setCurrentPage(target)`; equal → not called |
| `F025_AC3_webTargetCallsOpenExternal` | same | unit | – | `openExternal` called once with the URL; no toast |
| `F025_AC5_otherTargetShowsToast` | same | unit | – | Toast is exactly `OTHER_LINK_MESSAGE`; no `openExternal`, no page change |
| `F025_AC6_linkTitle` | same | unit | – | `Go to page xii` with labels; `Go to page 3` with null labels; the URL for web |
| `F025_AC2_internalLinksFollowed` | `e2e/links.spec.ts` | e2e | links.pdf | For each of ltr/rtl × fit spread/200%: on page 1, click the **computed** center of the "page 3" link rect (from the PDF rect via `pdfjs-node` × shown scale + page box position, after scrolling it into view). The spread with page 3 shows and the current page is 3. Page 3's back link → 1. The same for page 5. Ends with 0 blocked requests |
| `F025_AC3_webLinkAsksFirst` | same | e2e | links.pdf | Stubs (main): message box answers 1, then 0. After "Cancel": the recorded options match AC-3 and `openExternal` has 0 calls. After "Open": exactly 1 call with `https://example.com/`. Request log: 0 blocked, and every allowed request is to the app's own files |
| `F025_AC6_hoverCursorAndTooltip` | same | e2e | links.pdf | Hovering the page-3 link gives computed `cursor: pointer` and `title` "Go to page 3"; the web link's `title` is `https://example.com/`. A click on the page well away from any link changes no page, records no box and adds no toast |

`e2e/helpers/links.ts` holds `stubMessageBox(app, response)`, `stubOpenExternal(app)`, the
recorded calls, and `linkRects(file, page)` (extend `e2e/helpers/pdfjs-node.d.ts`). Stubs go in
right after launch and before any click, so no browser can ever open (R4).

**e2e specs to run:** `e2e/links.spec.ts`, `e2e/links-security.spec.ts` (owned), plus those that
cover changed code: `e2e/app.spec.ts`, `e2e/render-safety.spec.ts`, `e2e/window-state.spec.ts`,
`e2e/open-book.spec.ts`, `e2e/saved-files.spec.ts`, `e2e/book-spread.spec.ts`,
`e2e/zoom.spec.ts`.

## 6. Dependencies

None.

## 7. Risks and unknowns

- **R1, the PDF.js annotation fields** (`dest`, `url`, `unsafeUrl`, `action`, `rect`) are read as
  `unknown`. `F025_AC2_linksPdfWithRealPdfjs` proves them against pdfjs-dist 6.5.438 in Step 4,
  before any UI exists.
- **R2, rotation direction.** The table in section 3 matches PDF.js's viewport (`/Rotate` turns
  clockwise). If the unit values disagree with what `rotated.pdf` shows, compare with
  `page.getViewport({ scale: 1 }).convertToViewportRectangle(rect)` in the real-PDF.js test.
- **R3, `getUserMedia` without devices.** On a PC with no microphone, Chromium might answer
  `NotFoundError` before asking the permission handler. Check this in Step 1. If it does, report it
  to the main session; don't loosen the assertion on your own. A reasonable fallback is to assert
  that `navigator.permissions.query({ name: 'microphone' })` is `'denied'`.
- **R4, a real browser opening in tests.** `link-ipc` must look up `dialog.showMessageBox` and
  `shell.openExternal` on the module object at call time, as `book-ipc` does, so the
  `app.evaluate` stubs take effect.
- **R5, deny-all permissions vs later features.** `navigator.clipboard.writeText` (likely in F-008
  copy, F-017 export) needs `clipboard-sanitized-write`. That feature must allow exactly that one
  permission. Add to the backlog: `→ F-008 allow only clipboard-sanitized-write in
  denyAllPermissions if copy uses navigator.clipboard (F-025)`.
- **R6, extra windows in e2e.** Many helpers use `BrowserWindow.getAllWindows()[0]`. The AC-1 test
  creates its window in its own spec file and destroys it before any other step.
- **R7, the stderr checks.** Step 2 brings `closed` listeners down to one. Link IPC adds none.
