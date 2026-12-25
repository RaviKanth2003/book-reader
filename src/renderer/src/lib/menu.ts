// F-061: the keys inside an open menu and where focus goes when it closes. Pure: no DOM.

export type MenuKeyAction = { kind: 'close' } | { kind: 'focus'; index: number }

/** `index` -1: focus is on the menu's button or the page. Arrows and Tab move and wrap. */
export function menuKeyAction(key: string, shift: boolean, index: number, count: number): MenuKeyAction | null {
  if (key === 'Escape') return { kind: 'close' }
  let step: 1 | -1
  if (key === 'ArrowDown' || key === 'ArrowRight') step = 1
  else if (key === 'ArrowUp' || key === 'ArrowLeft') step = -1
  else if (key === 'Tab') step = shift ? -1 : 1
  else return null
  if (index === -1) return { kind: 'focus', index: step === 1 ? 0 : count - 1 }
  return { kind: 'focus', index: (index + step + count) % count }
}

export type MenuClose = 'escape' | 'button' | 'outside' | 'action'

/** Whether the menu's button takes the focus back. 'outside': only if nothing else took it. */
export function returnsFocus(reason: MenuClose, focusIsFree: boolean): boolean {
  if (reason === 'action') return false
  return reason !== 'outside' || focusIsFree
}
