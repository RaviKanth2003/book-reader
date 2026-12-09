// F-028: the main page's side of the link question. Main tells the page when the question opens
// and closes (link-dialog:state). While it is open the page:
// - holds F-006's `modalOpen` (owner 'link-question'), so the wheel, zoom and page keys do nothing;
// - drops every key before any of the page's own handlers sees it (a capture listener on the
//   window), so even keys that work "in any state", like Ctrl+, for Settings, do nothing. Main
//   blocks real key input itself (before-input-event); this is the second layer, for keys that
//   reach the page another way (DevTools protocol input).
// When it closes, focus goes back to the element that had it before.
import type { ModalState } from '../../stores/modal-store'

export const LINK_QUESTION_OWNER = 'link-question'

type KeyTarget = {
  addEventListener(type: 'keydown' | 'keyup' | 'keypress', listener: (event: KeyboardEvent) => void, capture: boolean): void
  removeEventListener(type: 'keydown' | 'keyup' | 'keypress', listener: (event: KeyboardEvent) => void, capture: boolean): void
}

export interface LinkQuestionStateDeps {
  onLinkQuestion(callback: (open: boolean) => void): () => void
  setModalOpen: ModalState['setModalOpen']
  activeElement(): { focus(): void; isConnected: boolean } | null
  /** The page's window: its key events are dropped while the question is open. */
  keys: KeyTarget
}

const KEY_EVENTS = ['keydown', 'keyup', 'keypress'] as const

const dropKey = (event: KeyboardEvent): void => {
  event.preventDefault()
  event.stopImmediatePropagation()
}

/** Starts following main's link-dialog:state; returns the function that stops it. */
export function startLinkQuestionState(deps: LinkQuestionStateDeps): () => void {
  let before: { focus(): void; isConnected: boolean } | null = null
  let open = false
  const close = (): void => {
    for (const type of KEY_EVENTS) deps.keys.removeEventListener(type, dropKey, true)
    deps.setModalOpen(false, LINK_QUESTION_OWNER)
  }
  const stop = deps.onLinkQuestion((nowOpen) => {
    if (nowOpen === open) return
    open = nowOpen
    if (nowOpen) {
      before = deps.activeElement()
      for (const type of KEY_EVENTS) deps.keys.addEventListener(type, dropKey, true)
      deps.setModalOpen(true, LINK_QUESTION_OWNER)
      return
    }
    close()
    const element = before
    before = null
    if (element?.isConnected === true) element.focus()
  })
  return () => {
    stop()
    if (open) close()
    open = false
  }
}
