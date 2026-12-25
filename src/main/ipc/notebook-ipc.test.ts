import { beforeEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({
  ipcMain: { handle: vi.fn(), on: vi.fn(), removeHandler: vi.fn(), removeListener: vi.fn() }
}))
vi.mock('electron', () => electron)

import { nbBook, nbResult } from '../../../test-utils/notebook'
import { registerNotebookIpc } from './notebook-ipc'

type Handler = (event: { sender: unknown }, ...args: unknown[]) => Promise<unknown>

function setup(destroyed = false) {
  const page = { isDestroyed: () => destroyed }
  const win = { webContents: page, on: vi.fn() }
  const answer = nbResult([nbBook(1)])
  const load = vi.fn(() => Promise.resolve(answer))
  const first = electron.ipcMain.handle.mock.calls.length
  const dispose = registerNotebookIpc(win as never, { load } as never)
  const call = electron.ipcMain.handle.mock.calls.slice(first).find(([channel]) => channel === 'notebook:load')
  return { page, load, answer, dispose, handler: call?.[1] as Handler | undefined }
}

beforeEach(() => {
  electron.ipcMain.handle.mockClear()
  electron.ipcMain.removeHandler.mockClear()
})

describe('notebook:load handler', () => {
  it('F050_AC4_answersTheMainWindowsPageWithNoArgument', async () => {
    const s = setup()
    // catches: a handler that was never registered under this channel name
    expect(s.handler).toBeTypeOf('function')
    await expect((s.handler as Handler)({ sender: s.page })).resolves.toEqual(s.answer)
    expect(s.load).toHaveBeenCalledTimes(1)
  })

  it('F050_AC4_anyArgumentIsRefusedAndReadsNoFile', async () => {
    const s = setup()
    for (const args of [['D:\\x'], [{}], [null], [undefined], [1, 2], [['a']]]) {
      // catches: a handler that ignores its arguments (the call is closed: no path, no option comes in)
      await expect((s.handler as Handler)({ sender: s.page }, ...args)).rejects.toThrow()
    }
    expect(s.load).not.toHaveBeenCalled()
  })

  it('F050_AC4_aSenderThatIsNotTheMainWindowsPageIsRefusedAndReadsNoFile', async () => {
    const s = setup()
    // catches: a missing fromPage check (any frame or window could read every highlight)
    await expect((s.handler as Handler)({ sender: { other: true } })).rejects.toThrow()
    await expect((s.handler as Handler)({ sender: undefined })).rejects.toThrow()
    expect(s.load).not.toHaveBeenCalled()
  })

  it('F050_AC4_aDestroyedPageIsRefused', async () => {
    const s = setup(true)
    await expect((s.handler as Handler)({ sender: s.page })).rejects.toThrow()
    expect(s.load).not.toHaveBeenCalled()
  })

  it('F050_AC4_disposeRemovesTheHandler', () => {
    const s = setup()
    s.dispose()
    // catches: a handler left registered after the window closed
    expect(electron.ipcMain.removeHandler).toHaveBeenCalledWith('notebook:load')
  })
})

describe('notebook:book handler (F-062)', () => {
  function bookSetup() {
    const page = { isDestroyed: () => false }
    const load = vi.fn()
    const bookNotes = vi.fn(() => Promise.resolve({ status: 'unavailable' }))
    const first = electron.ipcMain.handle.mock.calls.length
    const dispose = registerNotebookIpc({ webContents: page } as never, { load, bookNotes } as never)
    const call = electron.ipcMain.handle.mock.calls.slice(first).find(([channel]) => channel === 'notebook:book')
    return { page, bookNotes, dispose, handler: call?.[1] as Handler | undefined }
  }

  // Catches: no fromPage or argument-count check (any frame could read a book's highlights), a
  // handler never registered, or left registered after the window closed.
  it('F062_AC5_otherSenderRefused', async () => {
    const s = bookSetup()
    expect(s.handler).toBeTypeOf('function')
    const handler = s.handler as Handler
    await expect(handler({ sender: { other: true } }, 'D:\\Books\\a.pdf')).rejects.toThrow()
    await expect(handler({ sender: undefined }, 'D:\\Books\\a.pdf')).rejects.toThrow()
    await expect(handler({ sender: s.page }, 'D:\\Books\\a.pdf', 'more')).rejects.toThrow()
    expect(s.bookNotes).not.toHaveBeenCalled()
    await expect(handler({ sender: s.page }, 'D:\\Books\\a.pdf')).resolves.toEqual({ status: 'unavailable' })
    expect(s.bookNotes).toHaveBeenCalledWith('D:\\Books\\a.pdf')
    s.dispose()
    expect(electron.ipcMain.removeHandler).toHaveBeenCalledWith('notebook:book')
  })
})
