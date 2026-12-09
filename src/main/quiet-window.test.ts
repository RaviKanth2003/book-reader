import { describe, expect, it } from 'vitest'
import { isQuietWindowMode, makeWindowQuiet, type QuietableWindow } from './quiet-window'

function stubWindow(state: { minimized: boolean; visible: boolean }): QuietableWindow & { calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    isMinimized: () => state.minimized,
    isVisible: () => state.visible,
    show: () => calls.push('show'),
    showInactive: () => calls.push('showInactive'),
    focus: () => calls.push('focus'),
    restore: () => calls.push('restore'),
    setOpacity: (opacity) => calls.push(`opacity ${opacity}`),
    setSkipTaskbar: (skip) => calls.push(`skipTaskbar ${String(skip)}`),
    setIgnoreMouseEvents: (ignore) => calls.push(`ignoreMouse ${String(ignore)}`),
    setFocusable: (focusable) => calls.push(`focusable ${String(focusable)}`)
  }
}

describe('isQuietWindowMode', () => {
  it('C005_quietOnlyInTestModeWithoutShow', () => {
    expect(isQuietWindowMode({ BOOK_READER_E2E: '1' })).toBe(true)
    expect(isQuietWindowMode({ BOOK_READER_E2E: '1', BOOK_READER_E2E_SHOW: '1' })).toBe(false)
    expect(isQuietWindowMode({ BOOK_READER_E2E: '1', BOOK_READER_E2E_SHOW: '0' })).toBe(true)
    expect(isQuietWindowMode({})).toBe(false)
    expect(isQuietWindowMode({ BOOK_READER_E2E_SHOW: '1' })).toBe(false)
  })
})

describe('makeWindowQuiet', () => {
  it('C005_unseenClickThroughNotFocusable', () => {
    const win = stubWindow({ minimized: false, visible: false })
    makeWindowQuiet(win)
    expect(win.calls).toEqual(['opacity 0', 'skipTaskbar true', 'ignoreMouse true', 'focusable false'])
  })

  it('C005_showFocusRestoreNeverActivate', () => {
    const state = { minimized: false, visible: false }
    const win = stubWindow(state)
    makeWindowQuiet(win)
    win.calls.length = 0

    win.show()
    expect(win.calls).toEqual(['showInactive'])

    state.visible = true
    win.calls.length = 0
    win.focus()
    expect(win.calls).toEqual([])

    state.visible = false
    win.focus()
    expect(win.calls).toEqual(['showInactive'])

    state.minimized = true
    win.calls.length = 0
    win.restore()
    expect(win.calls).toEqual(['showInactive'])

    // Not minimized: the real restore (un-maximize), as before.
    state.minimized = false
    win.calls.length = 0
    win.restore()
    expect(win.calls).toEqual(['restore'])
  })
})
