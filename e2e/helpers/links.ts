import { expect, type ElectronApplication, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { expectInnerSize, setContentSize, shownPages, waitRendered } from './book-spread'
import { generated } from './fixtures'
import type { LaunchedApp } from './launch'
import { openPath } from './open-book'
import { nextFrames } from './zoom'

// e2e code has no DOM types: page-side code is a string, or reads through globalThis.

/**
 * Replaces `shell.openExternal` in main, so no browser ever opens; the recorder keeps every URL it
 * was given (`openedUrls`). Calling it again clears the recorder. F-028: there is no message box
 * to stub any more, the question is a view of the app (see `linkDialogState`).
 * F-035: `{ reject: true }` makes every call record its URL and then reject (a browser that can't
 * be opened); `setOpenExternalReject` flips that later without clearing the recorder.
 */
export async function stubOpenExternal(
  app: ElectronApplication,
  options: { reject?: boolean } = {}
): Promise<void> {
  await app.evaluate(({ shell }, reject) => {
    const state = globalThis as unknown as { __linkOpened?: string[]; __linkReject?: boolean }
    state.__linkOpened = []
    state.__linkReject = reject
    const openExternal = (url: string) => {
      state.__linkOpened?.push(String(url))
      return state.__linkReject === true ? Promise.reject(new Error('no browser (test)')) : Promise.resolve()
    }
    ;(shell as unknown as { openExternal: unknown }).openExternal = openExternal
  }, options.reject === true)
}

/** F-035: makes the stubbed `shell.openExternal` reject (or resolve again) from now on. */
export async function setOpenExternalReject(app: ElectronApplication, reject: boolean): Promise<void> {
  await app.evaluate((_electron, value) => {
    ;(globalThis as unknown as { __linkReject?: boolean }).__linkReject = value
  }, reject)
}

type HookHost = { __bookReaderMainTest?: Record<string, unknown> }

/** Calls a function of main's test hook; first checks it exists (a feature assertion, not a TypeError). */
async function mainHook<T>(app: ElectronApplication, name: string, ...args: unknown[]): Promise<T> {
  const exists = await app.evaluate(
    (_electron, hookName) =>
      typeof (globalThis as unknown as HookHost).__bookReaderMainTest?.[hookName] === 'function',
    name
  )
  expect(exists, `main's test hook has ${name}() (F-028)`).toBe(true)
  return app.evaluate(
    async (_electron, call) => {
      const hook = (globalThis as unknown as HookHost).__bookReaderMainTest as Record<
        string,
        (...a: unknown[]) => unknown
      >
      return (await hook[call.name](...call.args)) as unknown
    },
    { name, args }
  ) as Promise<T>
}

export type LinkDialogInput =
  | 'tab'
  | 'enter'
  | 'escape'
  | 'click-backdrop'
  | 'click-open'
  | 'click-cancel'

export interface LinkDialogState {
  open: boolean
  url: string | null
  focusedButton: 'cancel' | 'open' | null
}

/** Main's `linkDialogState()`: whether the link question is open, its address, the focused button. */
export function linkDialogState(app: ElectronApplication): Promise<LinkDialogState> {
  return mainHook<LinkDialogState>(app, 'linkDialogState')
}

/** Main's `sendLinkDialogInput(input)`: real input into the dialog view. */
export async function sendLinkDialogInput(app: ElectronApplication, input: LinkDialogInput): Promise<void> {
  await mainHook<void>(app, 'sendLinkDialogInput', input)
}

/** Main's `linkDialogRun(expression)`: runs a page-side expression in the dialog view. */
export function linkDialogRun<T = unknown>(app: ElectronApplication, expression: string): Promise<T> {
  return mainHook<T>(app, 'linkDialogRun', expression)
}

/** Main's `linkDialogKeyOnShow(key)`: a key sent into the main window in the tick the next question shows. */
export async function linkDialogKeyOnShow(app: ElectronApplication, key: string | null): Promise<void> {
  await mainHook<void>(app, 'linkDialogKeyOnShow', key)
}

/** Waits until the question is open (with `url`, when given). */
export async function expectDialogOpen(app: ElectronApplication, url?: string): Promise<void> {
  await expect
    .poll(async () => (await linkDialogState(app)).open, { timeout: 15_000, message: 'the link question opens' })
    .toBe(true)
  if (url !== undefined) expect((await linkDialogState(app)).url).toBe(url)
}

/** Waits until no question is open. */
export async function expectDialogClosed(app: ElectronApplication): Promise<void> {
  await expect
    .poll(async () => (await linkDialogState(app)).open, { timeout: 15_000, message: 'the link question closes' })
    .toBe(false)
}

/** Waits until the view's page has drawn its dialog (title, address and both buttons exist). */
export async function expectDialogDrawn(app: ElectronApplication): Promise<void> {
  await expect
    .poll(
      async () => {
        try {
          return await linkDialogRun<boolean>(
            app,
            `!!(document.querySelector('[data-testid="link-dialog"] h2') && document.querySelector('[data-testid="link-address"]') && document.querySelector('[data-choice="cancel"]') && document.querySelector('[data-choice="open"]'))`
          )
        } catch {
          return false
        }
      },
      { timeout: 15_000, message: 'the dialog page is drawn' }
    )
    .toBe(true)
}

export interface DialogSnapshot {
  theme: string | null
  title: string | null
  address: string | null
  buttons: string[]
  focused: string | null
  dialog: { bg: string; border: string; radius: string; left: number; top: number; width: number; height: number } | null
  backdropBg: string | null
  titleColor: string | null
  addressBox: { bg: string; scrollWidth: number; clientWidth: number } | null
  cancel: { bg: string; outlineWidth: string; outlineStyle: string; outlineColor: string } | null
  open: { bg: string; color: string; outlineWidth: string; outlineStyle: string; outlineColor: string } | null
  viewport: { width: number; height: number }
  csp: string | null
}

/** Everything AC-1 reads from the dialog view in one call (computed styles, texts, boxes). */
export function dialogSnapshot(app: ElectronApplication): Promise<DialogSnapshot> {
  return linkDialogRun<DialogSnapshot>(
    app,
    `(() => {
      const q = (s) => document.querySelector(s)
      const cs = (el) => getComputedStyle(el)
      const dialog = q('[data-testid="link-dialog"]')
      const backdrop = q('[data-testid="link-backdrop"]')
      const address = q('[data-testid="link-address"]')
      const title = dialog && dialog.querySelector('h2')
      const cancel = q('[data-choice="cancel"]')
      const open = q('[data-choice="open"]')
      const csp = q('meta[http-equiv="Content-Security-Policy"]')
      const rect = dialog ? dialog.getBoundingClientRect() : null
      const outline = (el) => ({ outlineWidth: cs(el).outlineWidth, outlineStyle: cs(el).outlineStyle, outlineColor: cs(el).outlineColor })
      return {
        theme: document.documentElement.getAttribute('data-theme'),
        title: title ? title.textContent : null,
        address: address ? address.textContent : null,
        buttons: dialog ? Array.from(dialog.querySelectorAll('button')).map((b) => (b.textContent || '').trim()) : [],
        focused: document.activeElement ? document.activeElement.getAttribute('data-choice') : null,
        dialog: dialog ? { bg: cs(dialog).backgroundColor, border: cs(dialog).borderTopColor, radius: cs(dialog).borderTopLeftRadius, left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null,
        backdropBg: backdrop ? cs(backdrop).backgroundColor : null,
        titleColor: title ? cs(title).color : null,
        addressBox: address ? { bg: cs(address).backgroundColor, scrollWidth: address.scrollWidth, clientWidth: address.clientWidth } : null,
        cancel: cancel ? { bg: cs(cancel).backgroundColor, ...outline(cancel) } : null,
        open: open ? { bg: cs(open).backgroundColor, color: cs(open).color, ...outline(open) } : null,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        csp: csp ? csp.getAttribute('content') : null
      }
    })()`
  )
}

/** Sets a marker attribute on the page's `document.activeElement` (the body when nothing has focus); returns its tag. */
export function markFocusedElement(window: Page): Promise<string> {
  return window.evaluate(`(() => {
    document.querySelectorAll('[data-test-focus-marker]').forEach((el) => el.removeAttribute('data-test-focus-marker'))
    const el = document.activeElement || document.body
    el.setAttribute('data-test-focus-marker', '1')
    return el.tagName
  })()`) as Promise<string>
}

/** Whether the element marked by `markFocusedElement` is the page's focused element again. */
export function markedElementFocused(window: Page): Promise<boolean> {
  return window.evaluate(`(() => {
    const el = document.querySelector('[data-test-focus-marker]')
    return !!el && el === document.activeElement
  })()`) as Promise<boolean>
}

/** Calls `window.bookReader.openExternal(url)` from page script (as a compromised page would). */
export function pageOpenExternal(window: Page, url: unknown): Promise<unknown> {
  return window.evaluate(
    (input) =>
      (
        globalThis as unknown as { bookReader: { openExternal(url: unknown): Promise<unknown> } }
      ).bookReader.openExternal(input),
    url
  )
}

/** The URL of every `shell.openExternal` call since the last stub call. */
export function openedUrls(app: ElectronApplication): Promise<string[]> {
  return app.evaluate(
    () => ((globalThis as unknown as { __linkOpened?: string[] }).__linkOpened ?? []) as string[]
  )
}

export interface PdfLinkRect {
  /** The annotation's rect in PDF units (origin at the page's lower-left corner). */
  rect: [number, number, number, number]
  /** The web address, or null for an internal link. */
  url: string | null
}

/** The link annotations of a page, in PDF order, read with PDF.js in Node. */
export async function linkRects(
  file: string,
  pageNumber: number
): Promise<{ view: number[]; links: PdfLinkRect[] }> {
  const { openPdf } = await import('../../scripts/lib/pdfjs-node.mjs')
  const pdf = await openPdf(await readFile(file))
  try {
    const page = await pdf.getPage(pageNumber)
    const annotations = await page.getAnnotations()
    const links = annotations
      .filter((a) => a.subtype === 'Link' && Array.isArray(a.rect))
      .map((a) => ({
        rect: a.rect as [number, number, number, number],
        url: typeof a.url === 'string' ? a.url : null
      }))
    return { view: page.view, links }
  } finally {
    await pdf.cleanup?.()
  }
}

/** The centre of a link's rectangle in window coordinates, from the shown page's box (rotation 0). */
export async function linkCenter(
  window: Page,
  pageNumber: number,
  view: number[],
  rect: [number, number, number, number]
): Promise<{ x: number; y: number }> {
  const box = (await window.evaluate(`(() => {
    const el = document.querySelector('[data-testid="spread-page"][data-page="${pageNumber}"]')
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, width: r.width, height: r.height }
  })()`)) as { x: number; y: number; width: number; height: number } | null
  if (!box) throw new Error(`page ${pageNumber} is not shown`)
  const pageWidth = view[2] - view[0]
  const pageHeight = view[3] - view[1]
  const scale = box.width / pageWidth
  const cx = (rect[0] + rect[2]) / 2 - view[0]
  const cy = (rect[1] + rect[3]) / 2 - view[1]
  return { x: box.x + cx * scale, y: box.y + (pageHeight - cy) * scale }
}

/**
 * Scrolls the reading area until the point is inside it (with a margin), then returns the point
 * again in window coordinates. The caller recomputes nothing: the scroll is applied first.
 */
export async function scrollPointIntoView(
  window: Page,
  pageNumber: number,
  view: number[],
  rect: [number, number, number, number]
): Promise<{ x: number; y: number }> {
  for (let i = 0; i < 6; i++) {
    const point = await linkCenter(window, pageNumber, view, rect)
    const delta = (await window.evaluate(`(() => {
      const v = document.querySelector('[data-testid="book-view"]')
      const r = v.getBoundingClientRect()
      const x = ${point.x}, y = ${point.y}
      const m = 40
      let dx = 0, dy = 0
      if (x < r.left + m) dx = x - (r.left + m)
      else if (x > r.right - m) dx = x - (r.right - m)
      if (y < r.top + m) dy = y - (r.top + m)
      else if (y > r.bottom - m) dy = y - (r.bottom - m)
      if (dx || dy) v.scrollBy(dx, dy)
      return { dx, dy }
    })()`)) as { dx: number; dy: number }
    await nextFrames(window)
    if (delta.dx === 0 && delta.dy === 0) return point
  }
  return linkCenter(window, pageNumber, view, rect)
}

/** What is under a window point: the link area's attributes, or null when it isn't one. */
export function linkAt(
  window: Page,
  point: { x: number; y: number }
): Promise<{ target: string | null; title: string | null; label: string | null; cursor: string } | null> {
  return window.evaluate(`(() => {
    const el = document.elementFromPoint(${point.x}, ${point.y})
    const link = el && el.closest('[data-testid="page-link"]')
    if (!link) return null
    return {
      target: link.getAttribute('data-target'),
      title: link.getAttribute('title'),
      label: link.getAttribute('aria-label'),
      cursor: getComputedStyle(link).cursor
    }
  })()`) as Promise<{ target: string | null; title: string | null; label: string | null; cursor: string } | null>
}

/** Waits until the open book's current page is `page`. */
export async function expectCurrentPage(window: Page, page: number): Promise<void> {
  await expect
    .poll(
      () =>
        window.evaluate(
          () =>
            (
              globalThis as unknown as {
                __bookReaderTest: { getOpenBook(): { currentPage: number } | null }
              }
            ).__bookReaderTest.getOpenBook()?.currentPage ?? null
        ),
      { timeout: 15_000 }
    )
    .toBe(page)
}

export const LINKS_PDF = 'links.pdf'

/**
 * Sizes the window to 1600 x 900, opens links.pdf and waits until its first spread is drawn
 * (every page element mounted and rendered), so a link can be clicked.
 */
export async function openLinksBook(launched: LaunchedApp): Promise<void> {
  await setContentSize(launched.app, 1600, 900)
  await expectInnerSize(launched.window, 1600, 900)
  expect(await openPath(launched.window, generated(LINKS_PDF))).toBe('opened')
  await launched.window.waitForFunction(
    () => {
      const doc = (
        globalThis as unknown as {
          document: {
            querySelectorAll(q: string): ArrayLike<{ getAttribute(n: string): string | null }>
          }
        }
      ).document
      const canvases = Array.from(
        doc.querySelectorAll('[data-testid="spread-page"] [data-testid="page-canvas"]')
      )
      return canvases.length > 0 && canvases.every((c) => c.getAttribute('data-state') === 'rendered')
    },
    undefined,
    { timeout: 60_000 }
  )
  await waitRendered(launched.window, (await shownPages(launched.window)).length)
}

/** Clicks the centre of the `index`-th link annotation of `page`, once its area exists there. */
export async function clickLink(
  launched: LaunchedApp,
  page: number,
  index: number,
  expectTarget = 'page'
): Promise<void> {
  const { window } = launched
  await expect
    .poll(async () => (await shownPages(window)).some((p) => p.page === page), { timeout: 15_000 })
    .toBe(true)
  const { view, links } = await linkRects(generated(LINKS_PDF), page)
  const rect = links[index].rect
  const point = await scrollPointIntoView(window, page, view, rect)
  // The centre of the rectangle as drawn is on the link area (it takes a moment to appear).
  await expect
    .poll(async () => (await linkAt(window, await linkCenter(window, page, view, rect)))?.target, {
      timeout: 15_000
    })
    .toBe(expectTarget)
  const again = await linkCenter(window, page, view, rect)
  expect(Math.abs(again.x - point.x) + Math.abs(again.y - point.y)).toBeLessThan(2)
  await window.mouse.click(again.x, again.y)
}

/** Clicks links.pdf page 1's web link (`https://example.com/`). */
export const clickWebLink = (launched: LaunchedApp): Promise<void> => clickLink(launched, 1, 2, 'web')
