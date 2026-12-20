import { beforeEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({
  ipcMain: { handle: vi.fn(), on: vi.fn(), removeHandler: vi.fn(), removeListener: vi.fn() }
}))
vi.mock('electron', () => electron)

import type { BookStates } from '../book-state'
import { registerBookStateIpc } from './book-state-ipc'

const CHANNEL = 'book-state:set-page-offset'
const KEY = 'a'.repeat(32)

type Handler = (event: { sender: unknown }, ...args: unknown[]) => Promise<unknown>

function setup() {
  electron.ipcMain.handle.mockClear()
  electron.ipcMain.removeHandler.mockClear()
  const page = { isDestroyed: () => false }
  const win = { webContents: page, on: vi.fn() }
  const setPageOffset = vi.fn((_key: unknown, offset: unknown) =>
    Promise.resolve({ pageOffset: offset as number, readOnly: false })
  )
  const states = { setPageOffset } as unknown as BookStates
  const unregister = registerBookStateIpc(win as never, states)
  const found = electron.ipcMain.handle.mock.calls.find(([name]) => name === CHANNEL)
  return { page, setPageOffset, unregister, handler: found?.[1] as Handler | undefined }
}

beforeEach(() => {
  electron.ipcMain.handle.mockClear()
})

describe('book-state IPC: set-page-offset (F-040)', () => {
  // Catches: a handler that is not registered, one that skips the sender check, one that
  // forwards a third argument, one that never removes itself with the others.
  it('F040_AC6_handlerRefusesSenderAndExtraArgument', async () => {
    const w = setup()
    expect(w.handler, 'handler registered').toBeDefined()
    const handler = w.handler as Handler

    // the app's own page: the call reaches the module with both arguments, answer passes through
    await expect(handler({ sender: w.page }, KEY, 2)).resolves.toEqual({ pageOffset: 2, readOnly: false })
    expect(w.setPageOffset).toHaveBeenCalledTimes(1)
    expect(w.setPageOffset).toHaveBeenCalledWith(KEY, 2)

    // any other sender
    await expect(handler({ sender: { other: true } }, KEY, 2)).rejects.toBeInstanceOf(Error)
    // a third argument, too few arguments
    await expect(handler({ sender: w.page }, KEY, 2, 'extra')).rejects.toBeInstanceOf(Error)
    await expect(handler({ sender: w.page }, KEY)).rejects.toBeInstanceOf(Error)
    await expect(handler({ sender: w.page })).rejects.toBeInstanceOf(Error)
    expect(w.setPageOffset).toHaveBeenCalledTimes(1)

    // the unregister function removes it with the other handlers
    w.unregister()
    expect(electron.ipcMain.removeHandler).toHaveBeenCalledWith(CHANNEL)
  })
})
