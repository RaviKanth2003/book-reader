// F-028: the link question's state machine (D15). Main holds the address; the main page can only
// ask, and only the question's own view (a separate, locked-down WebContentsView) can answer.
//
//   page: openExternal(url) ─► ask ─► URL rule ─► pending = { url } ─► view created ─► 'shown'
//                                     (bad: 'rejected', one log line)  (one at a time: 'rejected')
//   view: get()      ─► { url, theme, look }   (only the live view's main frame, at the dialog page)
//   view: decide(c)  ─► 'cancel': always accepted          ─┐
//                       'open': only ≥ 300 ms after ready   ─┼─► pending cleared, 150 ms fade,
//                       (then shell.openExternal(url) once) ─┘   view removed and closed
//   book changed, page reloaded or crashed, window closed ─► cancel: view removed now, nothing opens
//   page loaded but no valid get() within ANSWER_TIMEOUT_MS ─► failed: toast, view removed, nothing opens
//
// Electron is injected (createView, openExternal, timers), so every rule runs in Node unit tests.
import type { WebContents } from 'electron'
import { checkExternalUrl } from '../../shared/external-url'
import type { LinkQuestionData, OpenExternalResult } from '../../shared/ipc'
import { DEFAULT_LOOK, isLook, isTheme, type Look, type Theme } from '../../shared/themes'
import type { Log } from '../log'

/** "Open" is ignored this long after the view's page has loaded: a key held down can't land on it. */
export const OPEN_GUARD_MS = 300
/** The view fades out this long before main removes it. */
export const CLOSE_FADE_MS = 150
/** A view whose page loaded but hasn't asked for its question by then is cancelled (the window would freeze). */
export const ANSWER_TIMEOUT_MS = 3_000
/** The toast when the view crashes, fails to load or never asks for its question. */
export const LINK_QUESTION_FAILED = "Couldn't show the link question. The link was not opened."

/** The parts of an IpcMainInvokeEvent the checks read. */
export interface DialogSenderEvent {
  sender: unknown
  senderFrame: unknown
}

/** The parts of the dialog's WebContentsView the question uses (a fake in unit tests). */
export interface DialogView {
  readonly webContents: Pick<WebContents, 'focus' | 'isDestroyed' | 'executeJavaScript' | 'sendInputEvent'> & {
    readonly mainFrame: unknown
  }
  /** Removes the view from the window, drops its window listeners, closes its webContents. Safe twice. */
  destroy(): void
}

/** What the view reports about its page. */
export interface DialogViewEvents {
  /** The page has loaded (the moment it can be seen): the "Open" guard starts here. */
  ready(): void
  failed(reason: 'crashed' | 'load-failed'): void
}

export interface LinkQuestionDeps {
  createView(events: DialogViewEvents): DialogView
  /** The dialog page's URL as its main frame reports it (file URL, or dev server + '/link-dialog.html'). */
  pageUrl: string
  /** The saved theme, for a request without a shown theme; read then. Throws or invalid → 'light'. */
  theme(): Theme
  /** F-033's look; read once per question. Throws or invalid → 'margin' (F-067). */
  look(): Look
  /** Looked up on `shell` at call time (e2e stub). */
  openExternal(url: string): Promise<void>
  /** Sends link-dialog:state to the main page if alive; on false also focuses the main webContents. */
  setModal(open: boolean): void
  /** A toast in the main page (appNotices). */
  notify(message: string): void
  log: Pick<Log, 'warn'>
  now(): number
  /** Starts a timer; returns the function that cancels it. */
  setTimer(callback: () => void, ms: number): () => void
}

export interface LinkQuestion {
  /**
   * URL rule (checkExternalUrl), one question at a time; 'shown' once the view is created.
   * `shownTheme` is the theme the page shows (F-043's evening rule); without it, the saved theme.
   */
  ask(input: unknown, shownTheme?: Theme): OpenExternalResult
  /** null unless the event is from the live view's main frame at pageUrl and pending exists. */
  get(event: DialogSenderEvent): LinkQuestionData | null
  /** true only for a valid sender with pending and 'cancel', or 'open' at ≥ OPEN_GUARD_MS after ready. */
  decide(event: DialogSenderEvent, choice: unknown): boolean
  /** Book changed, page reloaded/crashed, window closed: clears pending, destroys the view now, opens nothing. */
  cancel(reason: 'book-changed' | 'page-reloaded' | 'window-closed'): void
  /** True from ask until the view is destroyed (pending or fading): main blocks page keys meanwhile. */
  isPending(): boolean
  /** Test hooks only. */
  current(): { url: string | null; view: DialogView | null }
}

const errorName = (error: unknown): string =>
  error instanceof Error && error.name !== '' ? error.name : 'unknown'

/**
 * True when `frameUrl` names the dialog page `pageUrl`. Compared as a path, not as a string:
 * Chromium and Node may spell one file differently (drive-letter case, escapes). Like the request
 * block (request-policy.ts), letter case is ignored for file: URLs (Windows paths). Scheme, host,
 * query and fragment must match exactly.
 */
export function isDialogPageUrl(frameUrl: unknown, pageUrl: string): boolean {
  if (typeof frameUrl !== 'string') return false
  try {
    const frame = new URL(frameUrl)
    const page = new URL(pageUrl)
    if (frame.protocol !== page.protocol || frame.host !== page.host) return false
    if (frame.search !== page.search || frame.hash !== page.hash) return false
    const framePath = decodeURIComponent(frame.pathname)
    const pagePath = decodeURIComponent(page.pathname)
    return frame.protocol === 'file:'
      ? framePath.toLowerCase() === pagePath.toLowerCase()
      : framePath === pagePath
  } catch {
    // Not a URL, or a malformed escape: not the dialog page.
    return false
  }
}

/**
 * The answer comes from the live view's own page: its webContents, its main frame (not a child
 * frame), and that frame showing the dialog page (not another URL).
 */
export function isDialogSender(event: DialogSenderEvent, view: DialogView | null, pageUrl: string): boolean {
  if (view === null || view.webContents.isDestroyed()) return false
  if (event.sender !== view.webContents) return false
  const frame = event.senderFrame
  if (frame === null || typeof frame !== 'object' || frame !== view.webContents.mainFrame) return false
  return isDialogPageUrl((frame as { url?: unknown }).url, pageUrl)
}

export function createLinkQuestion(deps: LinkQuestionDeps): LinkQuestion {
  /** The question being asked; null once answered or cancelled (the view may still be fading). */
  let pending: LinkQuestionData | null = null
  /** The view on screen, from ask until it is removed. */
  let view: DialogView | null = null
  /** When the view's page loaded; null before that ("Open" is ignored). */
  let readyAt: number | null = null
  let stopFade: (() => void) | null = null
  /** True once the live view has asked for its question (a valid get). */
  let asked = false
  /** The watchdog started when the page loaded; stopped once the view asks or goes. */
  let stopWatchdog: (() => void) | null = null

  const endWatchdog = (): void => {
    stopWatchdog?.()
    stopWatchdog = null
  }

  const readTheme = (): Theme => {
    try {
      const theme = deps.theme()
      return isTheme(theme) ? theme : 'light'
    } catch {
      return 'light'
    }
  }

  const readLook = (): Look => {
    try {
      const look = deps.look()
      return isLook(look) ? look : DEFAULT_LOOK
    } catch {
      return DEFAULT_LOOK
    }
  }

  /** Removes the view at once (a fade still running is dropped) and frees the page. */
  const removeView = (): void => {
    endWatchdog()
    stopFade?.()
    stopFade = null
    const current = view
    if (current === null) return
    view = null
    readyAt = null
    current.destroy()
    deps.setModal(false)
  }

  /** An accepted answer: the question is over; the view fades, then goes. */
  const closeAfterFade = (): void => {
    pending = null
    endWatchdog()
    stopFade?.()
    stopFade = deps.setTimer(() => {
      stopFade = null
      removeView()
    }, CLOSE_FADE_MS)
  }

  const ignore = (why: 'wrong-sender' | 'no-question' | 'bad-choice' | 'too-early'): false => {
    deps.log.warn(`[link] ignored an answer: ${why}`)
    return false
  }

  return {
    ask(input, shownTheme) {
      const check = checkExternalUrl(input)
      if (!check.ok) {
        deps.log.warn(`[link] refused an external link: ${check.scheme} (${check.reason})`)
        return 'rejected'
      }
      if (view !== null || pending !== null) {
        deps.log.warn('[link] ignored a link request: a question is already open')
        return 'rejected'
      }
      pending = { url: check.url, theme: shownTheme ?? readTheme(), look: readLook() }
      readyAt = null
      asked = false
      // The events of a view that was removed (or replaced) never touch a newer question.
      let created: DialogView | null = null
      const isLive = (): boolean => created !== null && view === created
      const fail = (reason: 'crashed' | 'load-failed' | 'no-answer'): void => {
        if (!isLive()) return
        deps.log.warn(`[link] the link question failed: ${reason}`)
        pending = null
        removeView()
        deps.notify(LINK_QUESTION_FAILED)
      }
      const events: DialogViewEvents = {
        ready: () => {
          if (!isLive() || readyAt !== null) return
          readyAt = deps.now()
          // A page that loaded but never asks (no preload, a broken page) would leave the window
          // covered and its keys dropped: cancel it with the failure toast.
          if (!asked && pending !== null) {
            endWatchdog()
            stopWatchdog = deps.setTimer(() => {
              stopWatchdog = null
              if (!asked && pending !== null) fail('no-answer')
            }, ANSWER_TIMEOUT_MS)
          }
        },
        failed: fail
      }
      deps.setModal(true)
      try {
        created = deps.createView(events)
      } catch (error) {
        deps.log.warn(`[link] the link question failed: load-failed (${errorName(error)})`)
        pending = null
        deps.setModal(false)
        deps.notify(LINK_QUESTION_FAILED)
        return 'rejected'
      }
      view = created
      return 'shown'
    },

    get(event) {
      if (pending === null || !isDialogSender(event, view, deps.pageUrl)) return null
      asked = true
      endWatchdog()
      return { url: pending.url, theme: pending.theme, look: pending.look }
    },

    decide(event, choice) {
      if (!isDialogSender(event, view, deps.pageUrl)) return ignore('wrong-sender')
      if (pending === null) return ignore('no-question')
      if (choice !== 'open' && choice !== 'cancel') return ignore('bad-choice')
      if (choice === 'cancel') {
        closeAfterFade()
        return true
      }
      if (readyAt === null || deps.now() - readyAt < OPEN_GUARD_MS) return ignore('too-early')
      const url = pending.url
      closeAfterFade()
      // Only here does a link reach the system browser (D15). Its failure logs the error's name only.
      let opening: Promise<void>
      try {
        opening = deps.openExternal(url)
      } catch (error) {
        opening = Promise.reject(error)
      }
      opening.catch((error: unknown) => {
        deps.log.warn(`[link] couldn't open an external link: ${errorName(error)}`)
      })
      return true
    },

    cancel() {
      pending = null
      removeView()
    },

    isPending: () => view !== null || pending !== null,

    current: () => ({ url: pending?.url ?? null, view })
  }
}
