import { beforeEach, describe, expect, it, vi } from 'vitest'
import { IpcChannel } from '../../shared/ipc'

const electron = vi.hoisted(() => ({
  ipcMain: {
    handle: vi.fn(),
    on: vi.fn(),
    removeHandler: vi.fn(),
    removeListener: vi.fn()
  }
}))
vi.mock('electron', () => electron)

import { createAppSavedFiles } from '../saved/app-files'
import { registerSavedIpc } from './saved-ipc'

const LAST_BOOK = { path: 'C:\\Books\\a.pdf', page: 3, pageCount: 10, fingerprint: 'fp', fileSize: 9 }

async function setup() {
  const save = vi.fn(() => Promise.resolve())
  const storage = {
    load: vi.fn(() => Promise.resolve({ data: {}, readOnly: false })),
    save
  }
  const warn = vi.fn()
  const files = createAppSavedFiles({
    storage: storage as never,
    log: { info: vi.fn(), warn, error: vi.fn() },
    testMode: true
  })
  await Promise.all([files.settings.load(), files.session.load()])
  const page = { isDestroyed: () => false }
  const win = { webContents: page, on: vi.fn() } // the old code still registers its own closed listener
  // F-025 (backlog): the one closed listener lives in index.ts; register* returns its cleanup.
  const cleanup = registerSavedIpc(win as never, { files, log: { warn } }) as unknown as () => void
  const call = electron.ipcMain.on.mock.calls.find((c) => c[0] === IpcChannel.savedPatchSync)
  const listener = call?.[1] as ((event: { sender: unknown; returnValue?: unknown }, ...a: unknown[]) => void) | undefined
  return { page, listener, close: () => cleanup(), save, warn }
}

beforeEach(() => {
  for (const fn of Object.values(electron.ipcMain)) fn.mockClear()
})

describe('saved:patch-sync registration', () => {
  it('F026_savedPatchSync_registeredForThePageOnlyAndAlwaysAnswers', async () => {
    const w = await setup()
    expect(w.listener).toBeTypeOf('function')
    const listener = w.listener as NonNullable<typeof w.listener>

    const fromPage: { sender: unknown; returnValue?: unknown } = { sender: w.page }
    listener(fromPage, 'session', { lastBook: LAST_BOOK })
    expect(fromPage.returnValue).toEqual({ ok: true })

    // A refused change is answered too (the page is blocked until returnValue is set).
    const refused: { sender: unknown; returnValue?: unknown } = { sender: w.page }
    listener(refused, 'session', { lastBook: { ...LAST_BOOK, page: 0 } })
    expect(refused.returnValue).toMatchObject({ ok: false })

    // Another sender gets { ok: false } and changes nothing.
    await new Promise((resolve) => setTimeout(resolve, 0))
    const savesBefore = w.save.mock.calls.length
    const stranger: { sender: unknown; returnValue?: unknown } = { sender: { other: true } }
    listener(stranger, 'session', { lastBook: { ...LAST_BOOK, page: 5 } })
    expect(stranger.returnValue).toMatchObject({ ok: false })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(w.save.mock.calls.length).toBe(savesBefore)

    // A destroyed page is not "the page" either.
    const gone = await setup()
    const goneListener = gone.listener as NonNullable<typeof gone.listener>
    const destroyedEvent: { sender: unknown; returnValue?: unknown } = { sender: gone.page }
    ;(gone.page as { isDestroyed: () => boolean }).isDestroyed = () => true
    goneListener(destroyedEvent, 'session', { lastBook: LAST_BOOK })
    expect(destroyedEvent.returnValue).toMatchObject({ ok: false })
  })

  it('F026_savedPatchSync_listenerRemovedWhenWindowCloses', async () => {
    const w = await setup()
    expect(electron.ipcMain.removeListener).not.toHaveBeenCalled()

    w.close()

    expect(electron.ipcMain.removeListener).toHaveBeenCalledWith(IpcChannel.savedPatchSync, w.listener)
    expect(electron.ipcMain.removeHandler).toHaveBeenCalledWith(IpcChannel.savedGet)
    expect(electron.ipcMain.removeHandler).toHaveBeenCalledWith(IpcChannel.savedPatch)
  })
})
