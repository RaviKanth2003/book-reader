import { beforeEach, describe, expect, it, vi } from 'vitest'
import { IpcChannel } from '../../shared/ipc'

const electron = vi.hoisted(() => ({
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() }
}))
vi.mock('electron', () => electron)

import { registerLinkIpc } from './link-ipc'

const WIN = { webContents: { isDestroyed: () => false, on: vi.fn(), off: vi.fn(), removeListener: vi.fn() } }
type Handler = (event: { sender: unknown; senderFrame?: unknown }, ...args: unknown[]) => unknown

function fakeQuestion() {
  return {
    ask: vi.fn<(input: unknown) => string>(() => 'shown'),
    get: vi.fn(() => null),
    decide: vi.fn(() => false),
    cancel: vi.fn(),
    isPending: vi.fn(() => false),
    current: vi.fn(() => ({ url: null, view: null }))
  }
}

function handlerFor(channel: string): Handler {
  const call = electron.ipcMain.handle.mock.calls.find((c) => c[0] === channel)
  expect(call, `a handler is registered on ${channel}`).toBeDefined()
  return call?.[1] as Handler
}

beforeEach(() => {
  electron.ipcMain.handle.mockReset()
  electron.ipcMain.removeHandler.mockReset()
})

describe('link ipc', () => {
  it('F028_AC4_otherSenderRejected', async () => {
    const question = fakeQuestion()
    registerLinkIpc(WIN as never, question as never)
    const handler = handlerFor(IpcChannel.linkOpenExternal)

    expect(await handler({ sender: { other: true } }, 'https://example.com/')).toBe('rejected')
    expect(question.ask).not.toHaveBeenCalled()

    // The app's own page is served by the question.
    expect(await handler({ sender: WIN.webContents }, 'https://example.com/')).toBe('shown')
    expect(question.ask).toHaveBeenCalledTimes(1)
    expect(question.ask).toHaveBeenCalledWith('https://example.com/')
  })

  // Catches: a shown theme that main drops, and a junk value from the page that reaches the question.
  it('F043_shownThemeIsPassedOnOnlyWhenValid', async () => {
    const question = fakeQuestion()
    registerLinkIpc(WIN as never, question as never)
    const handler = handlerFor(IpcChannel.linkOpenExternal)
    const page = { sender: WIN.webContents }

    await handler(page, 'https://example.com/', 'sepia')
    expect(question.ask).toHaveBeenLastCalledWith('https://example.com/', 'sepia')
    for (const junk of ['neon', 42, null, { theme: 'dark' }]) {
      expect(await handler(page, 'https://example.com/', junk)).toBe('shown')
      expect(question.ask).toHaveBeenLastCalledWith('https://example.com/')
    }
  })

  it('F028_AC6_cleanupRemovesAllThreeHandlers', () => {
    const question = fakeQuestion()
    const cleanup = registerLinkIpc(WIN as never, question as never)
    for (const channel of [IpcChannel.linkOpenExternal, IpcChannel.linkDialogGet, IpcChannel.linkDialogDecide]) {
      handlerFor(channel)
    }
    expect(electron.ipcMain.removeHandler).not.toHaveBeenCalled()
    cleanup()
    for (const channel of [IpcChannel.linkOpenExternal, IpcChannel.linkDialogGet, IpcChannel.linkDialogDecide]) {
      expect(electron.ipcMain.removeHandler).toHaveBeenCalledWith(channel)
    }
    expect(question.cancel).toHaveBeenCalledWith('window-closed')
  })

  it('F028_keysBlockedOnlyWhileQuestionPending', () => {
    const question = fakeQuestion()
    WIN.webContents.on.mockClear()
    registerLinkIpc(WIN as never, question as never)
    const call = WIN.webContents.on.mock.calls.find((c) => c[0] === 'before-input-event')
    expect(call, 'a before-input-event listener is registered').toBeDefined()
    const listener = call?.[1] as (event: { preventDefault: () => void }) => void

    const idle = { preventDefault: vi.fn() }
    listener(idle)
    expect(idle.preventDefault).not.toHaveBeenCalled()

    question.isPending.mockReturnValue(true)
    const pending = { preventDefault: vi.fn() }
    listener(pending)
    expect(pending.preventDefault).toHaveBeenCalledTimes(1)
  })
})
