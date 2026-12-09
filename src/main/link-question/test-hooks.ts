// F-028: main's test hooks for the link question (test mode only; index.ts adds them to
// `__bookReaderMainTest`). Input reaches the dialog view as real input events (sendInputEvent),
// so tests never call the dialog's IPC channels themselves.
import type { BrowserWindow } from 'electron'
import type { MainTestHook } from '../../shared/e2e'
import type { DialogView, LinkQuestion } from './link-question'

type LinkDialogHooks = Pick<
  MainTestHook,
  'linkDialogState' | 'sendLinkDialogInput' | 'linkDialogRun' | 'linkDialogKeyOnShow'
>

export interface LinkDialogTestHooks {
  hooks: LinkDialogHooks
  /** Called by index.ts in the tick a question shows: sends the key `linkDialogKeyOnShow` set, once. */
  afterShow(): void
}

/** How long `sendLinkDialogInput` waits for the view's page to be drawn and focused. */
const READY_TIMEOUT_MS = 15_000
const READY_POLL_MS = 25
/** The page sets `data-ready` on its dialog once it is drawn and "Cancel" has focus. */
const READY_CHECK = `!!document.querySelector('[data-testid="link-dialog"][data-ready="true"]')`

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** A page-side expression: the centre of the element `selector` (null when it is missing). */
const centreOf = (selector: string): string => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }
})()`

/** A point on the backdrop outside the dialog: the middle of the widest free band beside it. */
const BACKDROP_POINT = `(() => {
  const r = document.querySelector('[data-testid="link-dialog"]').getBoundingClientRect()
  const w = window.innerWidth, h = window.innerHeight
  if (r.top >= 8) return { x: Math.round(w / 2), y: Math.round(r.top / 2) }
  if (h - r.bottom >= 8) return { x: Math.round(w / 2), y: Math.round((r.bottom + h) / 2) }
  return { x: Math.max(1, Math.round(r.left / 2)), y: Math.round(h / 2) }
})()`

export function linkDialogTestHooks(win: BrowserWindow, question: LinkQuestion): LinkDialogTestHooks {
  let keyOnShow: string | null = null

  const liveView = (): DialogView | null => {
    const view = question.current().view
    return view !== null && !view.webContents.isDestroyed() ? view : null
  }

  const run = (expression: string): Promise<unknown> => {
    const view = liveView()
    if (view === null) return Promise.reject(new Error('no link question is shown'))
    return view.webContents.executeJavaScript(expression)
  }

  const readyView = async (): Promise<DialogView> => {
    const deadline = Date.now() + READY_TIMEOUT_MS
    while (Date.now() < deadline) {
      const view = liveView()
      if (view !== null) {
        const ready = await view.webContents.executeJavaScript(READY_CHECK).catch(() => false)
        if (ready === true) return view
      }
      await sleep(READY_POLL_MS)
    }
    throw new Error('the link question was not drawn in time')
  }

  const key = (view: DialogView, keyCode: string): void => {
    view.webContents.sendInputEvent({ type: 'keyDown', keyCode })
    view.webContents.sendInputEvent({ type: 'keyUp', keyCode })
  }

  const click = async (view: DialogView, pointExpression: string): Promise<void> => {
    const point = (await view.webContents.executeJavaScript(pointExpression)) as { x: number; y: number } | null
    if (point === null) throw new Error('nothing to click in the link question')
    const { x, y } = point
    view.webContents.sendInputEvent({ type: 'mouseMove', x, y })
    view.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
    view.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
  }

  return {
    hooks: {
      linkDialogState: async () => {
        const view = liveView()
        let focusedButton: 'cancel' | 'open' | null = null
        if (view !== null) {
          const choice = await view.webContents
            .executeJavaScript(`document.activeElement ? document.activeElement.getAttribute('data-choice') : null`)
            .catch(() => null)
          focusedButton = choice === 'cancel' || choice === 'open' ? choice : null
        }
        return { open: question.isPending(), url: question.current().url, focusedButton }
      },
      sendLinkDialogInput: async (input) => {
        const view = await readyView()
        switch (input) {
          case 'tab':
            return key(view, 'Tab')
          case 'enter':
            return key(view, 'Enter')
          case 'escape':
            return key(view, 'Escape')
          case 'click-open':
            return click(view, centreOf('[data-choice="open"]'))
          case 'click-cancel':
            return click(view, centreOf('[data-choice="cancel"]'))
          case 'click-backdrop':
            return click(view, BACKDROP_POINT)
        }
      },
      linkDialogRun: (expression) => run(expression),
      linkDialogKeyOnShow: (keyCode) => {
        keyOnShow = typeof keyCode === 'string' && keyCode !== '' ? keyCode : null
      }
    },
    afterShow: () => {
      if (keyOnShow === null || win.isDestroyed()) return
      const keyCode = keyOnShow
      keyOnShow = null
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode })
      win.webContents.sendInputEvent({ type: 'keyUp', keyCode })
    }
  }
}
