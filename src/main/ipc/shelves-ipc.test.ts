// F-057: the five shelves channels answer the main window's page only.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({
  ipcMain: { handle: vi.fn(), on: vi.fn(), removeHandler: vi.fn(), removeListener: vi.fn() }
}))
vi.mock('electron', () => electron)

import { registerShelvesIpc } from './shelves-ipc'

type Handler = (event: { sender: unknown }, ...args: unknown[]) => Promise<unknown>

beforeEach(() => {
  electron.ipcMain.handle.mockClear()
  electron.ipcMain.removeHandler.mockClear()
})

describe('shelves channels', () => {
  // Catches: no sender check, a missing or misnamed channel, arguments dropped or reordered, a
  // handler left registered after the window closed.
  it('F057_AC9_onlyOurPageAndFiveChannels', async () => {
    const page = { isDestroyed: () => false }
    const answer = { ok: true }
    const method = () => vi.fn<(...args: unknown[]) => Promise<unknown>>(() => Promise.resolve(answer))
    const shelves = { create: method(), rename: method(), remove: method(), restore: method(), setBook: method() }
    const dispose = registerShelvesIpc({ webContents: page, on: vi.fn() } as never, shelves as never)

    const rows: Array<[string, ReturnType<typeof method>, unknown[]]> = [
      ['shelves:create', shelves.create, ['Java', 'D:\\Books\\a.pdf']],
      ['shelves:rename', shelves.rename, ['id', 'Java']],
      ['shelves:delete', shelves.remove, ['id']],
      ['shelves:restore', shelves.restore, ['id']],
      ['shelves:set-book', shelves.setBook, ['D:\\Books\\a.pdf', { on: 'id' }]]
    ]
    const handlers = new Map(electron.ipcMain.handle.mock.calls.map(([name, fn]) => [name as string, fn as Handler]))
    expect([...handlers.keys()].sort()).toEqual(rows.map(([channel]) => channel).sort())

    for (const [channel, called, args] of rows) {
      const handler = handlers.get(channel) as Handler
      await expect((async () => handler({ sender: { other: true } }, ...args))(), channel).rejects.toThrow()
      await expect((async () => handler({ sender: undefined }, ...args))(), channel).rejects.toThrow()
      expect(called, channel).not.toHaveBeenCalled()
      await expect(handler({ sender: page }, ...args), channel).resolves.toEqual(answer)
      expect(called.mock.calls[0]?.slice(0, args.length), channel).toEqual(args)
    }

    dispose()
    expect(electron.ipcMain.removeHandler.mock.calls.map(([name]) => name).sort()).toEqual(
      rows.map(([channel]) => channel).sort()
    )
  })
})
