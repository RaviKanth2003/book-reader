import { describe, expect, it, vi } from 'vitest'
import type { Look } from '../../shared/themes'

vi.mock('electron', () => ({ WebContentsView: class {}, app: {}, shell: {} }))
vi.mock('../window', () => ({ lockZoom: vi.fn() }))

import {
  CLOSE_FADE_MS,
  LINK_QUESTION_FAILED,
  OPEN_GUARD_MS,
  createLinkQuestion,
  type DialogViewEvents
} from './link-question'

const PAGE_URL = 'file:///app/out/renderer/link-dialog.html'
const URL_EXAMPLE = 'https://example.com/'

function fakeView(frameUrl = PAGE_URL) {
  const webContents = {
    focus: vi.fn(),
    isDestroyed: () => false,
    executeJavaScript: vi.fn(),
    sendInputEvent: vi.fn(),
    mainFrame: { url: frameUrl }
  }
  return { webContents, destroy: vi.fn() }
}
type FakeView = ReturnType<typeof fakeView>
const eventOf = (view: FakeView) => ({ sender: view.webContents, senderFrame: view.webContents.mainFrame })

function setup(options: { theme?: () => 'light' | 'sepia' | 'dark'; look?: () => Look } = {}) {
  let now = 10_000
  const timers: Array<{ at: number; callback: () => void; cancelled: boolean }> = []
  const views: FakeView[] = []
  const viewEvents: DialogViewEvents[] = []
  const deps = {
    createView: vi.fn((events: DialogViewEvents) => {
      const view = fakeView()
      views.push(view)
      viewEvents.push(events)
      return view
    }),
    pageUrl: PAGE_URL,
    theme: options.theme ?? (() => 'dark' as const),
    look: options.look ?? (() => 'margin' as const),
    openExternal: vi.fn<(url: string) => Promise<void>>(() => Promise.resolve()),
    setModal: vi.fn(),
    notify: vi.fn(),
    log: { warn: vi.fn() },
    now: () => now,
    setTimer: vi.fn((callback: () => void, ms: number) => {
      const entry = { at: now + ms, callback, cancelled: false }
      timers.push(entry)
      return () => {
        entry.cancelled = true
      }
    })
  }
  const question = createLinkQuestion(deps as never)
  const advance = (ms: number) => {
    now += ms
    for (const timer of timers.filter((t) => !t.cancelled && t.at <= now).sort((a, b) => a.at - b.at)) {
      timer.cancelled = true
      timer.callback()
    }
  }
  /** Asks and has the view's page report it is ready, at the current fake time. */
  const askAndReady = (url: unknown = URL_EXAMPLE) => {
    const result = question.ask(url)
    viewEvents[viewEvents.length - 1]?.ready()
    return result
  }
  return { question, deps, views, viewEvents, advance, askAndReady }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('link question', () => {
  it('F028_AC2_earlyOpenIgnoredCancelAlwaysAccepted', async () => {
    const t = setup()
    expect(t.askAndReady()).toBe('shown')
    const view = t.views[0]

    // "Open" 100 ms after the page showed: ignored, the question stays.
    t.advance(100)
    expect(t.question.decide(eventOf(view), 'open')).toBe(false)
    expect(t.deps.openExternal).not.toHaveBeenCalled()
    expect(t.question.isPending()).toBe(true)
    expect(t.question.current().url).toBe(URL_EXAMPLE)
    expect(view.destroy).not.toHaveBeenCalled()
    expect(t.deps.log.warn.mock.calls.map((c) => String(c[0])).join('\n')).toContain('too-early')

    // At 300 ms it opens, once, with the stored address; the view closes after the fade.
    t.advance(OPEN_GUARD_MS - 100)
    expect(t.question.decide(eventOf(view), 'open')).toBe(true)
    expect(t.deps.openExternal).toHaveBeenCalledTimes(1)
    expect(t.deps.openExternal).toHaveBeenCalledWith(URL_EXAMPLE)
    expect(view.destroy).not.toHaveBeenCalled()
    // Still fading: a new question is refused.
    expect(t.question.ask('https://example.org/')).toBe('rejected')
    expect(t.deps.createView).toHaveBeenCalledTimes(1)
    t.advance(CLOSE_FADE_MS)
    expect(t.deps.setModal).toHaveBeenLastCalledWith(false)
    expect(view.destroy).toHaveBeenCalled()
    expect(t.question.isPending()).toBe(false)
    expect(t.deps.openExternal).toHaveBeenCalledTimes(1)

    // "Cancel" at 0 ms is always accepted and opens nothing.
    const c = setup()
    c.askAndReady()
    expect(c.question.decide(eventOf(c.views[0]), 'cancel')).toBe(true)
    c.advance(CLOSE_FADE_MS)
    expect(c.deps.openExternal).not.toHaveBeenCalled()
    expect(c.views[0].destroy).toHaveBeenCalled()
  })

  it('F028_AC2_openExternalFailureLogsOnlyTheErrorName', async () => {
    const t = setup()
    t.deps.openExternal.mockRejectedValueOnce(
      Object.assign(new Error('no browser for https://example.com/'), { name: 'LaunchError' })
    )
    t.askAndReady()
    t.advance(OPEN_GUARD_MS)
    t.question.decide(eventOf(t.views[0]), 'open')
    await flush()
    const lines = t.deps.log.warn.mock.calls.map((c) => String(c[0]))
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('LaunchError')
    expect(lines[0]).not.toContain('example.com')
  })

  it('F028_AC1_themeFallsBackToLightWhenSettingsFail', () => {
    const throwing = setup({
      theme: () => {
        throw new Error('settings unreadable')
      }
    })
    throwing.askAndReady()
    expect(throwing.question.get(eventOf(throwing.views[0]))).toEqual({ url: URL_EXAMPLE, theme: 'light', look: 'margin' })
    const invalid = setup({ theme: () => 'neon' as never })
    invalid.askAndReady()
    expect(invalid.question.get(eventOf(invalid.views[0]))).toEqual({ url: URL_EXAMPLE, theme: 'light', look: 'margin' })
    const dark = setup()
    dark.askAndReady()
    expect(dark.question.get(eventOf(dark.views[0]))).toEqual({ url: URL_EXAMPLE, theme: 'dark', look: 'margin' })
  })

  // Catches: a question that always takes the saved (daytime) theme, so in the evening it differs
  // from the page (F-043), and a missing shown theme that doesn't fall back to the saved one.
  it('F043_linkQuestionUsesTheThemeThePageShows', () => {
    for (const shown of ['light', 'sepia', 'dark'] as const) {
      const saved = shown === 'light' ? 'dark' : 'light'
      const t = setup({ theme: () => saved })
      t.question.ask(URL_EXAMPLE, shown)
      expect(t.question.get(eventOf(t.views[0])), shown).toEqual({ url: URL_EXAMPLE, theme: shown, look: 'margin' })
    }
    const without = setup({ theme: () => 'sepia' })
    without.question.ask(URL_EXAMPLE)
    expect(without.question.get(eventOf(without.views[0]))?.theme).toBe('sepia')
  })

  // Catches: a question that never carries the look, one that reads the look only once at start-up,
  // and a throwing or invalid settings read that isn't Margin (F-067: the only look).
  it('F033_AC3_linkQuestionCarriesSavedLook', () => {
    const margin = setup({ look: () => 'margin' })
    margin.askAndReady()
    expect(margin.question.get(eventOf(margin.views[0]))).toEqual({
      url: URL_EXAMPLE,
      theme: 'dark',
      look: 'margin'
    })
    // The look is read when the question opens, not once at creation.
    const read = vi.fn(() => 'margin' as const)
    const live = setup({ look: read })
    expect(read).not.toHaveBeenCalled()
    live.askAndReady()
    expect(live.question.get(eventOf(live.views[0]))?.look).toBe('margin')
    expect(read).toHaveBeenCalled()

    const throwing = setup({
      look: () => {
        throw new Error('settings unreadable')
      }
    })
    throwing.askAndReady()
    expect(throwing.question.get(eventOf(throwing.views[0]))).toEqual({ url: URL_EXAMPLE, theme: 'dark', look: 'margin' })
    const invalid = setup({ look: () => 'zen' as never })
    invalid.askAndReady()
    expect(invalid.question.get(eventOf(invalid.views[0]))).toEqual({ url: URL_EXAMPLE, theme: 'dark', look: 'margin' })
  })

  // Catches: a fallback left at an old look, so the question shows without Margin's colours when the
  // settings can't be read or still name an old look.
  it('F067_AC1_linkQuestionFallsBackToMargin', () => {
    const readers: Array<() => Look> = [
      () => {
        throw new Error('settings unreadable')
      },
      () => 'classic' as never,
      () => 'japanese' as never,
      () => undefined as never
    ]
    for (const look of readers) {
      const t = setup({ look })
      t.askAndReady()
      expect(t.question.get(eventOf(t.views[0]))).toEqual({ url: URL_EXAMPLE, theme: 'dark', look: 'margin' })
    }
  })

  it('F028_AC4_refusedUrlsAndSecondRequest', () => {
    const cases: Array<[unknown, string, string]> = [
      ['file:///C:/Windows/win.ini', 'file', 'scheme'],
      ['javascript:alert(1)', 'javascript', 'scheme'],
      ['mailto:a@b.c', 'mailto', 'scheme'],
      ['https://u:p@example.com/', 'https', 'credentials'],
      [42, '-', 'not-a-string'],
      [`https://example.com/${'a'.repeat(2029)}`, 'https', 'too-long']
    ]
    for (const [input, scheme, reason] of cases) {
      const t = setup()
      const label = String(input).slice(0, 30)
      expect(t.question.ask(input), label).toBe('rejected')
      expect(t.deps.createView, label).not.toHaveBeenCalled()
      expect(t.deps.openExternal, label).not.toHaveBeenCalled()
      expect(t.deps.log.warn, label).toHaveBeenCalledTimes(1)
      const line = String(t.deps.log.warn.mock.calls[0][0])
      expect(line).toMatch(/^\[link\]/)
      expect(line).toContain(scheme)
      expect(line).toContain(reason)
      if (typeof input === 'string') {
        expect(line).not.toContain(input.slice(0, 40))
        expect(line).not.toContain('win.ini')
        expect(line).not.toContain('alert(1)')
        expect(line).not.toContain('a@b.c')
        expect(line).not.toContain('u:p@')
      }
    }

    const t = setup()
    expect(t.question.ask(URL_EXAMPLE)).toBe('shown')
    expect(t.deps.createView).toHaveBeenCalledTimes(1)
    expect(t.question.ask('https://other.example/')).toBe('rejected')
    expect(t.deps.log.warn).toHaveBeenCalledTimes(1)
    expect(String(t.deps.log.warn.mock.calls[0][0])).toMatch(/^\[link\]/)
    expect(t.deps.createView).toHaveBeenCalledTimes(1)
    expect(t.question.current().url).toBe(URL_EXAMPLE)
  })

  it('F028_AC6_dialogChannelsAcceptOnlyTheLiveView', () => {
    const t = setup()
    t.askAndReady()
    const view = t.views[0]
    t.advance(OPEN_GUARD_MS + 50)
    const mainWindow = { isMainWindow: true }
    const wrong: Array<[string, { sender: unknown; senderFrame: unknown }]> = [
      ['the main window', { sender: mainWindow, senderFrame: { url: PAGE_URL } }],
      ['another frame of the view', { sender: view.webContents, senderFrame: { url: PAGE_URL } }],
      ['no frame', { sender: view.webContents, senderFrame: null }]
    ]
    for (const [label, event] of wrong) {
      expect(t.question.get(event), label).toBeNull()
      expect(t.question.decide(event, 'open'), label).toBe(false)
      expect(t.question.decide(event, 'cancel'), label).toBe(false)
    }
    // The right frame object, but the page is not the dialog page.
    view.webContents.mainFrame.url = 'file:///app/out/renderer/index.html'
    expect(t.question.get(eventOf(view))).toBeNull()
    expect(t.question.decide(eventOf(view), 'open')).toBe(false)
    view.webContents.mainFrame.url = PAGE_URL

    // A bad choice from the live view is ignored.
    for (const choice of ['maybe', 1, null, undefined, {}]) {
      expect(t.question.decide(eventOf(view), choice), String(choice)).toBe(false)
    }
    expect(t.deps.openExternal).not.toHaveBeenCalled()
    expect(t.question.current().url).toBe(URL_EXAMPLE)
    expect(view.destroy).not.toHaveBeenCalled()
    expect(t.question.get(eventOf(view))).toEqual({ url: URL_EXAMPLE, theme: 'dark', look: 'margin' })

    // A stale view (removed, then a new question) can't answer for the new one.
    t.question.cancel('book-changed')
    expect(view.destroy).toHaveBeenCalled()
    expect(t.askAndReady('https://other.example/')).toBe('shown')
    t.advance(OPEN_GUARD_MS + 50)
    expect(t.question.get(eventOf(view))).toBeNull()
    expect(t.question.decide(eventOf(view), 'open')).toBe(false)
    expect(t.question.decide(eventOf(view), 'cancel')).toBe(false)
    expect(t.question.current().url).toBe('https://other.example/')
    expect(t.deps.openExternal).not.toHaveBeenCalled()

    // A valid cancel clears pending and removes the view.
    const live = t.views[1]
    expect(t.question.get(eventOf(live))).toEqual({ url: 'https://other.example/', theme: 'dark', look: 'margin' })
    expect(t.question.decide(eventOf(live), 'cancel')).toBe(true)
    expect(t.question.get(eventOf(live))).toBeNull()
    t.advance(CLOSE_FADE_MS)
    expect(live.destroy).toHaveBeenCalled()
    expect(t.question.current().url).toBeNull()
    expect(t.deps.openExternal).not.toHaveBeenCalled()

    // No pending: nothing answers.
    expect(t.question.get(eventOf(live))).toBeNull()
    expect(t.question.decide(eventOf(live), 'open')).toBe(false)
    expect(t.deps.openExternal).not.toHaveBeenCalled()
  })

  it('F028_watchdogCancelsAViewThatNeverAsks', () => {
    // The view's page loads but never asks for its question (no preload, a broken page):
    // ~3 s after it loaded, the question is cancelled with the failure toast. Nothing opens.
    const t = setup()
    expect(t.askAndReady()).toBe('shown')
    const view = t.views[0]
    // A request from another sender doesn't count as the view asking.
    expect(t.question.get({ sender: { isMainWindow: true }, senderFrame: { url: PAGE_URL } })).toBeNull()
    t.advance(2_900)
    expect(t.question.isPending()).toBe(true)
    expect(view.destroy).not.toHaveBeenCalled()
    t.advance(200)
    expect(t.question.isPending()).toBe(false)
    expect(t.question.current().url).toBeNull()
    expect(view.destroy).toHaveBeenCalled()
    expect(t.deps.setModal).toHaveBeenLastCalledWith(false)
    expect(t.deps.notify).toHaveBeenCalledTimes(1)
    expect(t.deps.notify).toHaveBeenCalledWith(LINK_QUESTION_FAILED)
    const lines = t.deps.log.warn.mock.calls.map((c) => String(c[0]))
    expect(lines.join(' | ')).toContain('no-answer')
    expect(lines.join(' | ')).not.toContain('example.com')
    expect(t.deps.openExternal).not.toHaveBeenCalled()
    // The next link asks again normally.
    expect(t.askAndReady('https://other.example/')).toBe('shown')

    // A view that asked (before or after its page reported ready) is never cancelled by the watchdog.
    const before = setup()
    before.question.ask(URL_EXAMPLE)
    expect(before.question.get(eventOf(before.views[0]))).toEqual({ url: URL_EXAMPLE, theme: 'dark', look: 'margin' })
    before.viewEvents[0].ready()
    before.advance(10_000)
    expect(before.question.isPending()).toBe(true)
    expect(before.deps.notify).not.toHaveBeenCalled()

    const after = setup()
    after.askAndReady()
    after.advance(1_000)
    expect(after.question.get(eventOf(after.views[0]))).toEqual({ url: URL_EXAMPLE, theme: 'dark', look: 'margin' })
    after.advance(10_000)
    expect(after.question.isPending()).toBe(true)
    expect(after.views[0].destroy).not.toHaveBeenCalled()
    expect(after.deps.notify).not.toHaveBeenCalled()

    // An answered question isn't touched by a watchdog that was still running.
    const answered = setup()
    answered.askAndReady()
    expect(answered.question.decide(eventOf(answered.views[0]), 'cancel')).toBe(true)
    answered.advance(10_000)
    expect(answered.deps.notify).not.toHaveBeenCalled()
  })

  it('F028_AC6_senderCheckComparesThePagePathIgnoringCase', () => {
    const t = setup()
    t.askAndReady()
    const view = t.views[0]
    // The same file as Chromium may report it: other letter case, other escapes.
    for (const url of [
      'file:///APP/Out/Renderer/LINK-DIALOG.html',
      'file:///app/out/renderer/link%2Ddialog.html',
      'file:///app/out/renderer/./link-dialog.html'
    ]) {
      view.webContents.mainFrame.url = url
      expect(t.question.get(eventOf(view)), url).toEqual({ url: URL_EXAMPLE, theme: 'dark', look: 'margin' })
    }
    // Another page, a query, another host or scheme, or no URL is still refused.
    for (const url of [
      'file:///app/out/renderer/index.html',
      'file:///app/out/renderer/link-dialog.html?x=1',
      'file://server/app/out/renderer/link-dialog.html',
      'http://localhost/app/out/renderer/link-dialog.html',
      'not a url',
      undefined
    ]) {
      view.webContents.mainFrame.url = url as never
      expect(t.question.get(eventOf(view)), String(url)).toBeNull()
      expect(t.question.decide(eventOf(view), 'cancel'), String(url)).toBe(false)
    }
  })

  it('F028_AC6_viewFailureCancelsAndShowsToast', () => {
    for (const reason of ['crashed', 'load-failed'] as const) {
      const t = setup()
      t.question.ask(URL_EXAMPLE)
      t.viewEvents[0].failed(reason)
      expect(t.question.isPending(), reason).toBe(false)
      expect(t.question.current().url, reason).toBeNull()
      expect(t.views[0].destroy, reason).toHaveBeenCalled()
      expect(t.deps.setModal, reason).toHaveBeenLastCalledWith(false)
      expect(t.deps.notify, reason).toHaveBeenCalledTimes(1)
      expect(t.deps.notify).toHaveBeenCalledWith(LINK_QUESTION_FAILED)
      expect(t.deps.log.warn, reason).toHaveBeenCalledTimes(1)
      const line = String(t.deps.log.warn.mock.calls[0][0])
      expect(line).toContain(reason)
      expect(line).not.toContain('example.com')
      expect(t.deps.openExternal, reason).not.toHaveBeenCalled()
    }
  })
})

describe('dialog view', () => {
  type Listener = (...args: unknown[]) => void

  /** A stand-in that records listeners and answers any other call with a mock. */
  function recorder<T extends object>(base: T) {
    const listeners = new Map<string, Listener[]>()
    const add = (event: string, listener: Listener) => {
      listeners.set(event, [...(listeners.get(event) ?? []), listener])
      return proxy
    }
    const target: Record<string | symbol, unknown> = {
      ...base,
      on: vi.fn(add),
      once: vi.fn(add),
      addListener: vi.fn(add)
    }
    const proxy: Record<string | symbol, unknown> = new Proxy(target, {
      get(obj, key) {
        if (!(key in obj)) obj[key] = vi.fn(() => undefined)
        return obj[key]
      }
    })
    return { proxy, listeners, fire: (event: string, ...args: unknown[]) => (listeners.get(event) ?? []).forEach((l) => l(...args)) }
  }

  it('F028_AC6_viewDeniesNavigationAndWindowsAndCleansUp', async () => {
    const created: Array<{ options: { webPreferences: Record<string, unknown> }; view: Record<string, unknown> }> = []
    const contents = recorder({ isDestroyed: () => false, close: vi.fn(), session: {} })
    let openHandler: ((details: { url: string }) => { action: string }) | null = null
    contents.proxy.setWindowOpenHandler = vi.fn((handler: typeof openHandler) => {
      openHandler = handler
    })
    vi.resetModules()
    vi.doMock('electron', () => ({
      WebContentsView: class {
        webContents = contents.proxy
        constructor(options: { webPreferences: Record<string, unknown> }) {
          const self = new Proxy(this as unknown as Record<string, unknown>, {
            get(obj, key) {
              if (!(key in obj)) obj[key as string] = vi.fn()
              return obj[key as string]
            }
          })
          created.push({ options, view: self })
          return self as never
        }
      },
      app: {},
      shell: {}
    }))
    vi.doMock('../window', () => ({ lockZoom: vi.fn() }))
    const { createDialogView } = await import('./dialog-view')

    let bounds = { x: 5, y: 7, width: 800, height: 600 }
    const win = recorder({ isDestroyed: () => false, isFocusable: () => true, getContentBounds: () => bounds })
    const children = { addChildView: vi.fn(), removeChildView: vi.fn() }
    win.proxy.contentView = children
    const events = { ready: vi.fn(), failed: vi.fn() }
    const view = createDialogView(win.proxy as never, {
      preloadPath: 'C:/app/out/preload/link-dialog.js',
      rendererRoot: 'C:/app/out/renderer',
      events
    })

    // Locked down.
    const prefs = created[0].options.webPreferences
    expect(prefs.sandbox).toBe(true)
    expect(prefs.contextIsolation).toBe(true)
    expect(prefs.nodeIntegration).toBe(false)
    expect(prefs.preload).toBe('C:/app/out/preload/link-dialog.js')
    expect(children.addChildView).toHaveBeenCalledTimes(1)

    // Navigation and new windows are denied.
    const navigate = contents.listeners.get('will-navigate') ?? []
    expect(navigate.length).toBeGreaterThanOrEqual(1)
    const event = { preventDefault: vi.fn() }
    for (const listener of navigate) listener(event, 'https://example.com/')
    expect(event.preventDefault).toHaveBeenCalled()
    expect(openHandler).toBeTypeOf('function')
    expect((openHandler as unknown as (d: { url: string }) => { action: string })({ url: 'https://example.com/' })).toEqual({
      action: 'deny'
    })

    // Bounds follow the content area on resize; focus follows the window's focus.
    const setBounds = created[0].view.setBounds as ReturnType<typeof vi.fn>
    expect(setBounds).toHaveBeenLastCalledWith({ x: 0, y: 0, width: 800, height: 600 })
    bounds = { x: 0, y: 0, width: 900, height: 640 }
    win.fire('resize')
    expect(setBounds).toHaveBeenLastCalledWith({ x: 0, y: 0, width: 900, height: 640 })
    win.fire('focus')
    expect(contents.proxy.focus).toHaveBeenCalled()

    // Page events reach main.
    contents.fire('did-finish-load')
    expect(events.ready).toHaveBeenCalledTimes(1)
    contents.fire('render-process-gone', {}, { reason: 'crashed' })
    expect(events.failed).toHaveBeenCalledWith('crashed')

    // Destroying removes the view and closes its webContents; a second call is harmless.
    view.destroy()
    expect(children.removeChildView).toHaveBeenCalledTimes(1)
    expect(contents.proxy.close).toHaveBeenCalled()
    expect(() => view.destroy()).not.toThrow()
    vi.doUnmock('electron')
  })

  it('F028_quietWindowViewNeverTakesFocus', async () => {
    // C-005: in a quiet test window (never focusable) the view doesn't take the keyboard focus,
    // not on load and not when the window is focused or restored.
    const contents = recorder({ isDestroyed: () => false, close: vi.fn(), session: {} })
    contents.proxy.setWindowOpenHandler = vi.fn()
    vi.resetModules()
    vi.doMock('electron', () => ({
      WebContentsView: class {
        webContents = contents.proxy
        constructor() {
          return new Proxy(this as unknown as Record<string, unknown>, {
            get(obj, key) {
              if (!(key in obj)) obj[key as string] = vi.fn()
              return obj[key as string]
            }
          }) as never
        }
      },
      app: {},
      shell: {}
    }))
    vi.doMock('../window', () => ({ lockZoom: vi.fn() }))
    const { createDialogView } = await import('./dialog-view')

    let focusable = false
    const win = recorder({
      isDestroyed: () => false,
      isFocusable: () => focusable,
      getContentBounds: () => ({ x: 0, y: 0, width: 800, height: 600 })
    })
    win.proxy.contentView = { addChildView: vi.fn(), removeChildView: vi.fn() }
    const events = { ready: vi.fn(), failed: vi.fn() }
    const view = createDialogView(win.proxy as never, {
      preloadPath: 'C:/app/out/preload/link-dialog.js',
      rendererRoot: 'C:/app/out/renderer',
      events
    })
    contents.fire('did-finish-load')
    win.fire('focus')
    win.fire('restore')
    expect(events.ready).toHaveBeenCalledTimes(1)
    expect(contents.proxy.focus).not.toHaveBeenCalled()

    // A normal (focusable) window: the view takes the focus as before.
    focusable = true
    win.fire('focus')
    expect(contents.proxy.focus).toHaveBeenCalledTimes(1)
    view.destroy()
    vi.doUnmock('electron')
  })
})
