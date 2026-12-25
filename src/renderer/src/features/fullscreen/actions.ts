// F-041: asking main to enter or leave fullscreen. The store (and <html data-fullscreen>) changes
// only from main's answer or event, so the page never guesses.
import { warn } from '../../app-log'
import { fullscreenStore } from '../../stores/fullscreen-store'
import { noticesStore } from '../../stores/notices-store'
import { LINK_QUESTION_OWNER } from '../links/link-question-state'
import { modalStore } from '../zoom'

export const FIRST_ENTRY_TOAST = 'Press Esc or F11 to leave fullscreen'
const TOAST_MS = 10_000
/** sessionStorage: once per app session, a reloaded page included. */
const TOAST_SHOWN_KEY = 'fullscreenToastShown'

function apply(fullscreen: boolean): void {
  if (fullscreenStore.getState().fullscreen === fullscreen) return
  document.documentElement.toggleAttribute('data-fullscreen', fullscreen)
  fullscreenStore.setState({ fullscreen })
  if (fullscreen && sessionStorage.getItem(TOAST_SHOWN_KEY) === null) {
    sessionStorage.setItem(TOAST_SHOWN_KEY, '1')
    noticesStore.getState().push('info', FIRST_ENTRY_TOAST, { timeoutMs: TOAST_MS })
  }
}

function set(flag: boolean): void {
  window.bookReader.setFullscreen(flag).then(apply, () => warn('[window] the fullscreen request failed'))
}

export const fullscreenActions = {
  toggle: (): void => set(!fullscreenStore.getState().fullscreen),
  leave: (): void => set(false),
  isOn: (): boolean => fullscreenStore.getState().fullscreen,
  linkQuestionOpen: (): boolean => modalStore.getState().isHeldBy(LINK_QUESTION_OWNER)
}

/** Called once at start: main answers with the current state, then with every change. */
export function startFullscreen(): void {
  window.bookReader.onFullscreenChanged(apply)
}
