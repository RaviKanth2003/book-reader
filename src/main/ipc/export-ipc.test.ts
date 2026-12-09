import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({
  ipcMain: { handle: vi.fn(), on: vi.fn(), removeHandler: vi.fn(), removeListener: vi.fn() }
}))
vi.mock('electron', () => electron)

import { MAX_MARKDOWN_CHARS, checkExportArgs, registerExportIpc } from './export-ipc'

const CHANNEL = 'highlights:export'
const SHOW_CHANNEL = 'highlights:show-in-folder'
const DOCUMENTS = 'C:\\Users\\reader\\Documents'

type Handler = (event: { sender: unknown }, ...args: unknown[]) => Promise<unknown>

function setup() {
  const warn = vi.fn<(message: string) => void>()
  const info = vi.fn<(message: string) => void>()
  const showSaveDialog = vi.fn<(win: unknown, options: unknown) => Promise<{ canceled: boolean; filePath?: string }>>(() =>
    Promise.resolve({ canceled: true })
  )
  const showItemInFolder = vi.fn<(path: string) => void>()
  const page = { isDestroyed: () => false }
  const win = { webContents: page, on: vi.fn() }
  // Dependencies as the plan names them: { log, showSaveDialog, documentsPath } (documentsPath is a string here).
  registerExportIpc(win as never, {
    log: { info, warn, error: vi.fn() },
    showSaveDialog,
    documentsPath: DOCUMENTS,
    showItemInFolder
  } as never)
  const call = electron.ipcMain.handle.mock.calls.find((c) => c[0] === CHANNEL)
  const handler = call?.[1] as Handler | undefined
  if (handler === undefined) throw new Error('highlights:export is not registered')
  const showCall = electron.ipcMain.handle.mock.calls.find((c) => c[0] === SHOW_CHANNEL)
  const show = showCall?.[1] as Handler | undefined
  return { page, handler, show, warn, info, showSaveDialog, showItemInFolder }
}

const tempDirs: string[] = []

beforeEach(() => {
  for (const fn of Object.values(electron.ipcMain)) fn.mockClear()
})

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) await rm(dir, { recursive: true, force: true })
})

const BAD: Array<[string, unknown, unknown, 'fileName' | 'markdown']> = [
  ['a number as the file name', 42, 'x', 'fileName'],
  ['null as the file name', null, 'x', 'fileName'],
  ['an empty file name', '', 'x', 'fileName'],
  ['a forward slash', 'a/b.md', 'x', 'fileName'],
  ['a backslash', 'a\\b.md', 'x', 'fileName'],
  ['a file name that is not .md', 'a.txt', 'x', 'fileName'],
  ['no extension', 'a', 'x', 'fileName'],
  ['markdown that is not a string', 'a.md', { length: 3 }, 'markdown'],
  ['markdown undefined', 'a.md', undefined, 'markdown'],
  ['markdown over the cap', 'a.md', 'x'.repeat(MAX_MARKDOWN_CHARS + 1), 'markdown']
]

describe('checkExportArgs', () => {
  it('F017_AC4_argumentChecks_validArgumentsPass', () => {
    expect(checkExportArgs('Book - highlights.md', '# Book\n')).toEqual({ ok: true })
    expect(checkExportArgs('a.md', 'x'.repeat(MAX_MARKDOWN_CHARS))).toEqual({ ok: true })
  })

  it.each(BAD)('F017_AC4_argumentChecks_refuses: %s', (_label, fileName, markdown, field) => {
    const result = checkExportArgs(fileName, markdown)
    expect(result).toMatchObject({ ok: false, field })
    expect((result as { reason: string }).reason.length).toBeGreaterThan(0)
  })
})

describe('highlights:export handler', () => {
  it.each(BAD)('F017_AC4_argumentChecks_noDialogOneLogLine: %s', async (_label, fileName, markdown, field) => {
    const { page, handler, warn, showSaveDialog } = setup()
    const reply = await handler({ sender: page }, fileName, markdown)
    expect(reply).toMatchObject({ ok: false })
    expect(showSaveDialog).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledTimes(1)
    const line = String(warn.mock.calls[0]?.[0])
    expect(line).toContain(field)
    expect(line.length).toBeLessThan(300)
  })

  it('F017_AC4_argumentChecks_validCallReachesTheDialogAndCancelWritesNothing', async () => {
    const { page, handler, warn, showSaveDialog } = setup()
    const reply = await handler({ sender: page }, 'Book - highlights.md', '# Book\n')
    expect(reply).toEqual({ ok: true, value: { saved: false } })
    expect(showSaveDialog).toHaveBeenCalledTimes(1)
    expect(warn).not.toHaveBeenCalled()
    const options = (showSaveDialog.mock.calls[0] as unknown[]).find(
      (arg) => typeof arg === 'object' && arg !== null && 'defaultPath' in arg
    ) as { defaultPath: string; filters: Array<{ name: string; extensions: string[] }> }
    expect(options.defaultPath).toBe(`${DOCUMENTS}\\Book - highlights.md`)
    expect(options.filters).toEqual([{ name: 'Markdown', extensions: ['md'] }])
  })

  it('F017_review_failureReplyNamesTheFileTheReaderChose', async () => {
    const { page, handler, showSaveDialog } = setup()
    showSaveDialog.mockResolvedValueOnce({
      canceled: false,
      filePath: 'C:\\no-such-folder-for-export-test\\Chosen name.md'
    })
    const reply = await handler({ sender: page }, 'Book - highlights.md', '# Book\n')
    expect(reply).toMatchObject({ ok: false, fileName: 'Chosen name.md' })
  })

  it('F017_AC4_argumentChecks_aForeignSenderIsRefusedWithoutADialog', async () => {
    const { handler, showSaveDialog } = setup()
    const reply = await handler({ sender: { other: true } }, 'Book - highlights.md', '# Book\n')
    expect(reply).toMatchObject({ ok: false })
    expect(showSaveDialog).not.toHaveBeenCalled()
  })
})

describe('highlights:show-in-folder handler (ADV-13)', () => {
  /** Exports once into a fresh temp folder; returns the saved path and main's reply. */
  async function exportOnce(ctx: ReturnType<typeof setup>): Promise<{ path: string; reply: unknown }> {
    const dir = await mkdtemp(join(tmpdir(), 'book-reader-adv13-'))
    tempDirs.push(dir)
    const path = join(dir, 'Book - highlights.md')
    ctx.showSaveDialog.mockResolvedValueOnce({ canceled: false, filePath: path })
    const reply = await ctx.handler({ sender: ctx.page }, 'Book - highlights.md', '# Book\n')
    return { path, reply }
  }

  it('ADV13_showInFolder_showsTheFileMainJustWrote', async () => {
    const ctx = setup()
    expect(ctx.show, 'highlights:show-in-folder is registered').toBeTypeOf('function')
    const { path, reply } = await exportOnce(ctx)
    expect(reply).toMatchObject({ ok: true, value: { saved: true, fileName: 'Book - highlights.md' } })
    const fileId = (reply as { value: { fileId: unknown } }).value.fileId
    expect(typeof fileId).toBe('number')
    expect(await ctx.show!({ sender: ctx.page }, fileId)).toBe(true)
    expect(ctx.showItemInFolder).toHaveBeenCalledTimes(1)
    expect(ctx.showItemInFolder).toHaveBeenCalledWith(path)
  })

  it('ADV13_showInFolder_refusesAMadeUpPathAnUnknownIdAndAForeignSender', async () => {
    const ctx = setup()
    expect(ctx.show, 'highlights:show-in-folder is registered').toBeTypeOf('function')
    // before any export: nothing to show
    expect(await ctx.show!({ sender: ctx.page }, 1)).toBe(false)
    const { path, reply } = await exportOnce(ctx)
    const fileId = (reply as { value: { fileId: number } }).value.fileId
    for (const madeUp of ['C:\\Windows\\System32\\cmd.exe', path, fileId + 1, -1, 1.5, null, undefined, { fileId }]) {
      expect(await ctx.show!({ sender: ctx.page }, madeUp), String(madeUp)).toBe(false)
    }
    expect(await ctx.show!({ sender: { other: true } }, fileId)).toBe(false)
    expect(ctx.showItemInFolder).not.toHaveBeenCalled()
  })
})
