// F-061 AC-3: the keys inside an open menu and where focus goes when it closes, as tables.
import { describe, expect, it } from 'vitest'
import { menuKeyAction, returnsFocus, type MenuClose } from './menu'

const focus = (index: number) => ({ kind: 'focus', index })

describe('menu', () => {
  // Catches: keys that don't wrap, Shift+Tab going forwards, Tab left to the browser (focus leaves
  // the menu), Enter or Space swallowed so a control can't be pressed, and no focus returned after
  // Escape or focus stolen back after Fullscreen or an outside click on another control.
  it('F061_AC3_menuKeysAndFocusReturn', () => {
    const keys: Array<[string, boolean, number, unknown]> = [
      ['Escape', false, 3, { kind: 'close' }],
      ['Escape', false, -1, { kind: 'close' }],
      ['ArrowDown', false, 0, focus(1)],
      ['ArrowRight', false, 3, focus(4)],
      ['ArrowUp', false, 3, focus(2)],
      ['ArrowLeft', false, 1, focus(0)],
      ['ArrowDown', false, 9, focus(0)],
      ['ArrowUp', false, 0, focus(9)],
      ['Tab', false, 4, focus(5)],
      ['Tab', true, 4, focus(3)],
      ['Tab', false, 9, focus(0)],
      ['Tab', true, 0, focus(9)],
      ['Tab', false, -1, focus(0)],
      ['ArrowDown', false, -1, focus(0)],
      ['Tab', true, -1, focus(9)],
      ['Enter', false, 2, null],
      [' ', false, 2, null],
      ['PageDown', false, 2, null],
      ['a', false, 2, null]
    ]
    for (const [key, shift, index, expected] of keys) {
      expect(menuKeyAction(key, shift, index, 10), `${shift ? 'Shift+' : ''}${key} at ${index}`).toEqual(expected)
    }

    const closes: Array<[MenuClose, boolean, boolean]> = [
      ['escape', true, true],
      ['button', true, true],
      ['outside', true, true],
      ['outside', false, false],
      ['action', true, false],
      ['action', false, false]
    ]
    for (const [reason, free, expected] of closes) {
      expect(returnsFocus(reason, free), `${reason}, focus free: ${free}`).toBe(expected)
    }
  })
})
