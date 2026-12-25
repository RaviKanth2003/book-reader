---
id: F-025
title: Links in PDFs
release: v0.1b
status: done
depends_on: [F-004, F-006, F-023]
---

## User story
As a reader of technical books, I want a click on a cross-reference or a table-of-contents entry
to take me to that page, and a click on a web link to ask before opening it in my normal browser,
so that I can follow references without typing page numbers and without the app ever going online
by itself (D15, principle 4, criterion 15).

## Scope
In:
- **First, the security hardening from the backlog** (code-review-C-001-scaffold.md finding 6): an
  `app.on('web-contents-created')` guard that applies the navigation and window-open blocking to
  every webContents, and deny-all permission handlers
- Clickable link areas over the shown pages, from the PDF's link annotations
- Internal links (destinations and the named actions next, previous, first and last page)
- External `http:` and `https:` links through a confirmation in the main process, then
  `shell.openExternal`
- Other link types (`mailto:`, `file:`, launch actions, …): a message, nothing opened
Out (goes to docs/backlog.md):
- Reaching links with the keyboard (`Tab`) inside pages
- A "back" command after following a link (backlog: "Back to page xii")
- Link previews on hover; form fields and other annotation types (never: editing is out of scope)

## Acceptance criteria
- AC-1: Given the app is running, when the page calls `window.open('https://example.com/')`, a
  new webContents is created by any means, or the page requests a permission
  (`Notification.requestPermission()`, `navigator.mediaDevices.getUserMedia`), then no window
  opens, the permission result is `denied`, every new webContents has the will-navigate and
  window-open guards, and the request log shows no request to `example.com`.
- AC-2: Given `links.pdf` showing page 1, when I click its link to page 3, then the spread
  containing page 3 is shown and the current page is 3; when I click page 3's link back, then
  page 1 is shown; the link to page 5 works the same; in both reading directions, at fit spread
  and at 200% zoom (after scrolling the link into view, the click lands on the center of the
  link's rectangle as drawn).
- AC-3 (changed by F-028, 2026-11-27; replaced by F-028 AC-1 and AC-2): Given `links.pdf` page 1,
  when I click the link to `https://example.com/`, then the app's own in-app dialog (a separate
  view, not Electron's message box) asks "Open in your browser?" with the URL shown and the buttons
  "Open" and "Cancel"; on "Cancel" nothing opens; on "Open", `shell.openExternal` is called exactly
  once with `https://example.com/`; in both cases the request log shows 0 blocked requests and no allowed
  request outside the app's own files (criterion 15).
- AC-4: Given `link:open-external` receives `file:///C:/Windows/win.ini`, `javascript:alert(1)`,
  `mailto:a@b.c`, a URL with a user name or password (`https://u:p@example.com/`), a non-string,
  or a string longer than 2,048 characters, then no dialog is shown (changed by F-028, 2026-11-27;
  replaced by F-028 AC-4), `shell.openExternal`
  isn't called, and one log line records the rejection (scheme and reason, not the URL).
- AC-5: Given a link whose target is a `mailto:` or other non-web URL, or a launch action, when I
  click it, then nothing opens and the toast says "This link can't be opened: Book Reader opens
  only web links (http and https)."; a link whose destination can't be resolved does nothing
  and logs one line.
- AC-6: Given a shown page with links, when the pointer is over a link area, then the cursor is a
  pointer and the tooltip is "Go to page <label>" (the page's label, or its number when the book
  has no labels; (changed by F-040, 2026-12-20: F-040's offset label when the book has a saved page
  offset, e.g. "Go to page 1" for PDF page 3 with offset 2) or the web address; clicking a part of the page outside every link area does
  nothing. (Changed by F-045, 2026-12-23: a link to a page that is not on screen has **no tooltip**
  (no `title`): the browser tooltip would cover F-045's preview, which names the page in its
  caption. Its accessible name (`aria-label`) is still "Go to page <label>". Web links, `other`
  links and links to a page now shown keep their tooltip. Resting on such a link for 500 ms, or
  `Alt` + click, shows F-045's preview without jumping; a plain click jumps as before; `Alt` +
  click on a link that cannot preview is a plain click.)

## Data and interfaces
- **Hardening (main):** `app.on('web-contents-created', (_, contents) => guardWebContents(contents))`
  (the existing guard in `window.ts`, moved so every webContents gets it);
  `session.defaultSession.setPermissionRequestHandler((…, callback) => callback(false))` and
  `setPermissionCheckHandler(() => false)`
- **Following a page link (changed by F-037, 2026-12-21):** `followLink(target, source)` in
  `features/links/follow-link.ts` takes the source (`'link'` from the link layer, `'contents'`
  from F-013) and is the one caller of F-037's `jumpToPage` for both; a link to another spread
  leaves one Back entry. A web link or a link with no page target is not a jump and leaves none.
- **`pdf/` additions:** `PdfDocument.getLinks(pageNumber): Promise<PageLink[]>` with
  `PageLink = { rect: [x1, y1, x2, y2] /* PDF units, unrotated page space */, target:
  { kind: 'page', page: number } | { kind: 'web', url: string } | { kind: 'other' } }`.
  Destinations (named or explicit) resolve to a 1-based page through PDF.js `getDestination` and
  `getPageIndex`; the named actions `NextPage`, `PrevPage`, `FirstPage` and `LastPage` resolve
  against the page the link is on; an unresolvable target is left out (and logged). URLs keep
  only `http:`/`https:` as `web`; everything else is `other`
- **Geometry** (pure, `lib/link-geometry.ts`, unit-tested): `linkBox(rect, pageSize, rotation,
  shown: { width, height }) → { x, y, width, height }` in CSS px relative to the page box,
  rotation-aware (`rotated.pdf` pages)
- **Link layer:** `PageCanvas`'s page box gets a transparent layer of link areas for the shown
  spread only (F-024's hidden neighbours have none); a page link sets `currentPage` like go-to
  (F-003's current-page rule); a web link calls the preload's `openExternal(url)`
- **IPC (changed by F-028, 2026-11-27):** `link:open-external` (renderer → main, invoke)
  `(url: unknown) → 'shown' | 'rejected'` (was `'opened' | 'cancelled' | 'rejected'`: the page
  learns only that the question was shown, never the answer). Main checks: a string of at most 2,048 characters; `new URL()`
  parses it; protocol `http:` or `https:`; no user name or password. Then main shows
  the in-app link question (a second, locked-down `WebContentsView`; F-028, replacing
  `dialog.showMessageBox`) with the address and the buttons "Open" and "Cancel", and calls
  `shell.openExternal(url)` only when that view answers "Open" (`link-dialog:decide`, accepted only
  from the view). The confirmation lives in main so a compromised page can't skip it (`CLAUDE.md` security
  baseline: `shell.openExternal` only from the D15 flow)
- While the question is open (changed by F-028, 2026-11-27), main blocks page keys, the wheel and
  zoom keys (F-028 AC-5; F-006's "dialog open" rule)
- Nothing is saved by this feature

## UI
- Link areas are invisible until hovered: then a soft `--accent-soft` outline (2 px,
  `--radius-sm`), cursor `pointer`, and the tooltip (AC-6); with reduced motion, no fade
- The confirmation is the in-app link question (changed by F-028, 2026-11-27; it replaced
  Electron's native message box and follows the app's theme). "Cancel" is the default button, so `Enter` or `Escape` never opens a link by
  accident
- AC-5's message is a toast in F-001's stack
- Follows the `ui-design` skill

## Edge cases
- Links on a rotated page (`/Rotate`): boxes follow the rotation
- A link to a page in the same spread: the spread stays; the current page becomes the target
- A link to the page already shown: nothing changes
- A link to a wide page or in single-page mode: F-003's rules decide what is shown
- Overlapping link areas: the one listed last in the PDF wins (drawn on top)
- Dark theme: the page canvas is filtered; the link layer isn't, so the outline stays visible
- A very long URL (up to 2,048 characters): shown in full in the in-app question (changed by F-028, 2026-11-27)

## Test plan
`shell.openExternal` and `dialog.showMessageBox` are replaced in main through `app.evaluate` with
recorders that return the chosen button, so no browser ever opens in tests.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (guard attached on `web-contents-created`; handlers deny) + e2e (`window.open`, permission requests, request log) | none |
| AC-2 | unit (destination and named-action resolution with the fake engine; `linkBox` incl. rotation) + e2e, both directions, fit spread and 200% | links.pdf, rotated.pdf (unit sizes only) |
| AC-3 | e2e (both buttons; recorder calls; request log) | links.pdf |
| AC-4 | unit (main's URL check table) + e2e (calls through the preload with bad inputs; no dialog recorded) | none |
| AC-5 | unit (`other` target → toast text; unresolvable destination left out) | none (fake engine) |
| AC-6 | e2e (hover cursor and tooltip; click outside link areas) | links.pdf |

## Open questions
(none)
