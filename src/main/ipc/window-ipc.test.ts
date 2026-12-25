// F-041: main's fullscreen channels and window events, with a fake window (the real Windows call
// can't be tried quietly, C-005).
import { beforeEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({
  ipcMain: { handle: vi.fn(), on: vi.fn(), removeHandler: vi.fn(), removeListener: vi.fn() }
}))
vi.mock('electron', () => electron)

import { registerWindowIpc } from './window-ipc'

const SET = 'window:set-fullscreen'
const CHANGED = 'window:fullscreen-changed'
const SUBSCRIBE = 'window:fullscreen-subscribe'

type WindowEvent = 'enter-full-screen' | 'leave-full-screen'
type Handler = (event: { sender: unknown }, ...args: unknown[]) => unknown

/** A fake window: `setFullScreen` changes the state and fires Electron's event, as Windows would. */
function fakeWindow() {
  const listeners = new Map<WindowEvent, Array<() => void>>()
  const state = { full: false, maximized: false, refuses: false }
  const win = {
    webContents: { isDestroyed: () => false, send: vi.fn<(channel: string, flag: boolean) => void>() },
    isFullScreen: () => state.full,
    setFullScreen: vi.fn<(flag: boolean) => void>((flag) => {
      if (state.refuses || state.full === flag) return
      state.full = flag
      // Entering takes the maximized state away; the app has to give it back.
      if (flag) state.maximized = false
      win.emit(flag ? 'enter-full-screen' : 'leave-full-screen')
    }),
    isMaximized: () => state.maximized,
    maximize: vi.fn(() => {
      state.maximized = true
    }),
    on: (event: WindowEvent, listener: () => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), listener])
    },
    removeListener: (event: WindowEvent, listener: () => void) => {
      listeners.set(event, (listeners.get(event) ?? []).filter((l) => l !== listener))
    },
    emit: (event: WindowEvent) => {
      for (const listener of listeners.get(event) ?? []) listener()
    }
  }
  return { win, state }
}

function setup(quiet: boolean) {
  const { win, state } = fakeWindow()
  const fullAtBeforeEnter: boolean[] = []
  const beforeEnter = vi.fn(() => {
    fullAtBeforeEnter.push(state.full)
  })
  const log = vi.fn<(message: string) => void>()
  registerWindowIpc(win, { quiet, beforeEnter, log })
  const channel = (name: string): Handler => {
    const call = [...electron.ipcMain.handle.mock.calls, ...electron.ipcMain.on.mock.calls].find(
      (c) => c[0] === name
    )
    expect(call, `something listens on ${name}`).toBeDefined()
    return call?.[1] as Handler
  }
  const page = { sender: win.webContents }
  const set = async (...args: unknown[]) => await channel(SET)(page, ...args)
  return { win, state, beforeEnter, fullAtBeforeEnter, log, channel, page, set }
}

beforeEach(() => {
  for (const fn of Object.values(electron.ipcMain)) fn.mockReset()
})

describe('window ipc (F-041)', () => {
  // Catches: a handler that answers with the flag it was given, calls the window in quiet test
  // mode, or leaves a maximized window un-maximized.
  it('F041_AC1_handlerCallsWindowOnlyOutsideQuiet', async () => {
    const real = setup(false)
    expect(await real.set(true)).toEqual({ ok: true, value: true })
    expect(real.win.setFullScreen).toHaveBeenLastCalledWith(true)
    expect(real.win.webContents.send.mock.calls).toEqual([[CHANGED, true]])
    expect(real.fullAtBeforeEnter, 'the window state is saved while still normal').toEqual([false])
    expect(await real.set(false)).toEqual({ ok: true, value: false })
    expect(real.win.setFullScreen).toHaveBeenLastCalledWith(false)
    expect(real.win.webContents.send.mock.calls).toEqual([
      [CHANGED, true],
      [CHANGED, false]
    ])
    expect(real.win.maximize, 'a window that was not maximized is not maximized').not.toHaveBeenCalled()

    // Maximized before, maximized after.
    real.state.maximized = true
    await real.set(true)
    await real.set(false)
    expect(real.state.maximized).toBe(true)

    // The answer is what the window really is, not what was asked.
    real.state.refuses = true
    expect(await real.set(true)).toEqual({ ok: true, value: false })

    electron.ipcMain.handle.mockReset()
    electron.ipcMain.on.mockReset()
    const quiet = setup(true)
    expect(await quiet.set(true)).toEqual({ ok: true, value: true })
    expect(quiet.win.webContents.send.mock.calls).toEqual([[CHANGED, true]])
    expect(await quiet.set(false)).toEqual({ ok: true, value: false })
    expect(quiet.win.webContents.send.mock.calls).toEqual([
      [CHANGED, true],
      [CHANGED, false]
    ])
    expect(quiet.win.setFullScreen, 'never in quiet test mode').not.toHaveBeenCalled()
  })

  // Catches: a truthy non-boolean accepted, the sender not checked (also on subscribe), no log line.
  it('F041_AC6_refusesBadFlagAndSender', async () => {
    const t = setup(false)
    for (const args of [['yes'], [1], [null], [undefined], [{}], [], [true, 'extra']]) {
      expect(await t.set(...args), JSON.stringify(args)).toMatchObject({ ok: false })
    }
    const stranger = { sender: { other: true } }
    expect(await t.channel(SET)(stranger, true)).toMatchObject({ ok: false })
    await t.channel(SUBSCRIBE)(stranger)
    await t.channel(SUBSCRIBE)(t.page, 'extra')
    expect(t.win.setFullScreen).not.toHaveBeenCalled()
    expect(t.win.webContents.send).not.toHaveBeenCalled()
    expect(t.log).not.toHaveBeenCalled()

    // The app's own page is served: the state on subscribe, one log line per change.
    await t.channel(SUBSCRIBE)(t.page)
    expect(t.win.webContents.send.mock.calls).toEqual([[CHANGED, false]])
    await t.set(true)
    await t.channel(SUBSCRIBE)(t.page)
    expect(t.win.webContents.send).toHaveBeenLastCalledWith(CHANGED, true)
    await t.set(false)
    expect(t.log.mock.calls).toEqual([['[window] fullscreen on'], ['[window] fullscreen off']])
  })

  // Catches: main only telling the page about changes it asked for itself.
  it('F041_AC7_leaveEventReachesPage', async () => {
    const t = setup(false)
    t.state.maximized = true
    await t.set(true)
    t.win.webContents.send.mockClear()
    // Windows leaves fullscreen by itself.
    t.state.full = false
    t.win.emit('leave-full-screen')
    expect(t.win.webContents.send.mock.calls).toEqual([[CHANGED, false]])
    expect(t.state.maximized, 'maximized again').toBe(true)
  })
})
