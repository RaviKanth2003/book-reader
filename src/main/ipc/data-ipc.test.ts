import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({
  ipcMain: { handle: vi.fn(), on: vi.fn(), removeHandler: vi.fn(), removeListener: vi.fn() }
}))
vi.mock('electron', () => electron)

import { memoryDataFs, type MemoryDataFs } from '../../../test-utils/memory-data-fs'
import { KNOWN_VERSIONS, MAX_BACKUP_BYTES, SET_ASIDE_PATTERN } from '../data/backup-rules'
import { listOriginals } from '../data/backup'
import type { DataFs } from '../data/data-fs'
import { registerDataIpc } from './data-ipc'

const DIR = 'C:\\Users\\reader\\AppData\\Roaming\\BookReader'
const OUT = 'C:\\Out'
const DOWNLOADS = 'C:\\Users\\reader\\Downloads'
const NOW = new Date(2026, 10, 28, 14, 5, 0)
const PENDING = join(DIR, 'restore-pending.json')
const CHANNELS = ['data:backup', 'data:restore-pick', 'data:restore-confirm', 'data:restore-cancel'] as const
const hex = (n: number): string => n.toString(16).padStart(32, '0')

type Handler = (event: { sender: unknown }, ...args: unknown[]) => Promise<unknown>

function goodBackup(): Record<string, unknown> {
  return {
    format: 1,
    createdAt: '2026-11-20T10:00:00.000Z',
    appVersion: '0.4.0',
    files: {
      'settings.json': { schemaVersion: 1, theme: 'sepia' },
      [`books/${hex(1)}.json`]: { schemaVersion: KNOWN_VERSIONS.books, page: 2 },
      [`highlights/${hex(2)}.json`]: { schemaVersion: KNOWN_VERSIONS.highlights, highlights: [{ id: 'a' }, { id: 'b' }] }
    }
  }
}

interface Options {
  fs?: (base: MemoryDataFs) => DataFs
  saveAnswer?: { canceled: boolean; filePath?: string }
  openAnswer?: { canceled: boolean; filePaths: string[] }
}

function setup(options: Options = {}) {
  const m = memoryDataFs({}, [DIR, OUT, DOWNLOADS])
  const lines: string[] = []
  const calls: string[] = []
  const pendingAtRestart: boolean[] = []
  const showSaveDialog = vi.fn(() =>
    Promise.resolve(options.saveAnswer ?? { canceled: true })
  )
  const showOpenDialog = vi.fn(() =>
    Promise.resolve(options.openAnswer ?? { canceled: true, filePaths: [] })
  )
  const flushAll = vi.fn(() => {
    calls.push('flush')
    return Promise.resolve()
  })
  const saves = { frozen: false }
  const freezeSaves = vi.fn(() => {
    calls.push('freeze')
    saves.frozen = true
  })
  const thawSaves = vi.fn(() => {
    calls.push('thaw')
    saves.frozen = false
  })
  const restart = vi.fn(() => {
    calls.push('restart')
    pendingAtRestart.push(m.read(PENDING) !== undefined)
  })
  const firstCall = electron.ipcMain.handle.mock.calls.length
  const page = { isDestroyed: () => false }
  const win = { webContents: page, on: vi.fn() }
  registerDataIpc(win as never, {
    dir: DIR,
    fs: options.fs?.(m) ?? m.fs,
    log: { info: (line: string) => lines.push(line), warn: (line: string) => lines.push(line) },
    now: () => NOW,
    appVersion: '0.4.0',
    documentsPath: 'C:\\Users\\reader\\Documents',
    showSaveDialog,
    showOpenDialog,
    flushAll,
    freezeSaves,
    thawSaves,
    restart
  } as never)
  const handlerOf = (channel: string): Handler => {
    const call = electron.ipcMain.handle.mock.calls.slice(firstCall).find((c) => c[0] === channel)
    const handler = call?.[1] as Handler | undefined
    if (handler === undefined) throw new Error(`${channel} is not registered`)
    return handler
  }
  return { m, lines, calls, pendingAtRestart, page, handlerOf, showSaveDialog, showOpenDialog, flushAll, freezeSaves, thawSaves, saves, restart }
}

beforeEach(() => {
  for (const fn of Object.values(electron.ipcMain)) fn.mockClear()
})

const refusedLine = (channel: string, reason: string): string => `[data] refused: ${channel} (${reason})`

describe('data:* handlers: refusals', () => {
  it('F031_AC6_refusesArgumentsAndUncheckedConfirm', async () => {
    const t = setup()
    for (const channel of CHANNELS) expect(typeof t.handlerOf(channel)).toBe('function')

    // any argument: rejects, one log line, no dialog, nothing written
    for (const channel of CHANNELS) {
      const before = t.lines.length
      await expect(t.handlerOf(channel)({ sender: t.page }, 'C:\\evil.json'), channel).rejects.toThrow()
      expect(t.lines.slice(before), channel).toEqual([refusedLine(channel, 'argument')])
    }
    // another sender: rejects, one log line
    for (const channel of CHANNELS) {
      const before = t.lines.length
      await expect(t.handlerOf(channel)({ sender: { other: true } }), channel).rejects.toThrow()
      expect(t.lines.slice(before), channel).toEqual([refusedLine(channel, 'sender')])
    }
    // a confirm with nothing checked
    const before = t.lines.length
    await expect(t.handlerOf('data:restore-confirm')({ sender: t.page })).rejects.toThrow()
    expect(t.lines.slice(before)).toEqual([refusedLine('data:restore-confirm', 'nothing checked')])

    expect(t.showSaveDialog).not.toHaveBeenCalled()
    expect(t.showOpenDialog).not.toHaveBeenCalled()
    expect(t.flushAll).not.toHaveBeenCalled()
    expect(t.freezeSaves).not.toHaveBeenCalled()
    expect(t.restart).not.toHaveBeenCalled()
    expect(t.m.ops).toEqual([])
    expect(t.m.read(PENDING)).toBeUndefined()
    expect(t.lines.every((l) => !l.includes('evil') && !l.includes('C:\\'))).toBe(true)
  })

  it('F031_AC6_confirmAfterAnInvalidPickIsRefused', async () => {
    const bad = join(DOWNLOADS, 'bad.json')
    const t = setup({ openAnswer: { canceled: false, filePaths: [bad] } })
    t.m.put(bad, 'this is not json')
    const picked = await t.handlerOf('data:restore-pick')({ sender: t.page })
    expect(picked).toEqual({ status: 'invalid', fileName: 'bad.json', reason: 'not-json' })
    await expect(t.handlerOf('data:restore-confirm')({ sender: t.page })).rejects.toThrow()
    expect(t.lines).toContain(refusedLine('data:restore-confirm', 'nothing checked'))
    expect(t.flushAll).not.toHaveBeenCalled()
    expect(t.restart).not.toHaveBeenCalled()
    expect(t.m.read(PENDING)).toBeUndefined()
    expect(t.m.ops).toEqual([])
  })

  it('F031_AC6_cancelForgetsTheCheckedBackup', async () => {
    const good = join(DOWNLOADS, 'good.json')
    const t = setup({ openAnswer: { canceled: false, filePaths: [good] } })
    t.m.put(good, JSON.stringify(goodBackup()))
    const picked = await t.handlerOf('data:restore-pick')({ sender: t.page })
    expect((picked as { status: string }).status).toBe('ok')
    await t.handlerOf('data:restore-cancel')({ sender: t.page })
    await expect(t.handlerOf('data:restore-confirm')({ sender: t.page })).rejects.toThrow()
    expect(t.lines).toContain(refusedLine('data:restore-confirm', 'nothing checked'))
    expect(t.restart).not.toHaveBeenCalled()
    expect(t.m.read(PENDING)).toBeUndefined()
  })

  it('F031_AC6_aCheckedBackupConfirmsOnceInOrder', async () => {
    const good = join(DOWNLOADS, 'good.json')
    const t = setup({ openAnswer: { canceled: false, filePaths: [good] } })
    t.m.put(good, JSON.stringify(goodBackup()))
    t.m.put(join(DIR, 'settings.json'), '{"schemaVersion":1,"theme":"dark"}')
    const picked = await t.handlerOf('data:restore-pick')({ sender: t.page })
    expect(picked).toEqual({
      status: 'ok',
      fileName: 'good.json',
      createdAt: '2026-11-20T10:00:00.000Z',
      bookCount: 1,
      highlightCount: 2
    })
    expect(t.m.read(PENDING)).toBeUndefined() // picking writes nothing

    await t.handlerOf('data:restore-confirm')({ sender: t.page })
    // flush first, then the freeze, and the pending file is on disk when the app restarts
    expect(t.calls).toEqual(['flush', 'freeze', 'restart'])
    expect(t.pendingAtRestart).toEqual([true])
    const pending = JSON.parse(t.m.read(PENDING) ?? 'null') as {
      schemaVersion: number
      fileName: string
      setAside: string
      originals: string[]
      backup: unknown
    }
    expect(pending.schemaVersion).toBe(1)
    expect(pending.fileName).toBe('good.json')
    expect(pending.setAside).toMatch(SET_ASIDE_PATTERN)
    expect(pending.originals).toEqual(await listOriginals(DIR, t.m.fs))
    expect(pending.originals).toEqual(['settings.json'])
    expect(pending.backup).toEqual(goodBackup())
    expect(t.lines.some((l) => /^\[data\] restore: confirmed \(\d+ files\)$/.test(l))).toBe(true)
    expect(t.lines.every((l) => !l.includes('C:\\') && !l.includes('good.json'))).toBe(true)

    // the checked backup was used up: a second confirm is refused
    await expect(t.handlerOf('data:restore-confirm')({ sender: t.page })).rejects.toThrow()
    expect(t.restart).toHaveBeenCalledTimes(1)
  })

  // Catches: freezing before the pending write and never undoing it when the write fails, so every
  // later save is dropped while the page says "Your data is as it was before".
  it('F031_AC6_aFailedPendingWriteThawsSavesAgain', async () => {
    const good = join(DOWNLOADS, 'good.json')
    const t = setup({ openAnswer: { canceled: false, filePaths: [good] } })
    t.m.put(good, JSON.stringify(goodBackup()))
    await t.handlerOf('data:restore-pick')({ sender: t.page })
    t.m.failWhen(() => new Error('disk full'))

    await expect(t.handlerOf('data:restore-confirm')({ sender: t.page })).rejects.toThrow()
    t.m.failWhen(null)

    expect(t.freezeSaves).toHaveBeenCalledTimes(1) // still frozen while the write was tried
    expect(t.saves.frozen).toBe(false) // and saves are written again after the failure
    expect(t.calls).toEqual(['flush', 'freeze', 'thaw'])
    expect(t.restart).not.toHaveBeenCalled()
    expect(t.m.read(PENDING)).toBeUndefined()
  })
})

describe('data:restore-pick: the size cap', () => {
  const CAP = 25 * 1024 * 1024
  const PICK = join(DOWNLOADS, 'big.json')

  it('F031_AC3_fileOverTheCapIsRefusedUnread', async () => {
    expect(MAX_BACKUP_BYTES).toBe(CAP)
    const reads: string[] = []
    const withSize = (size: number) => (m: MemoryDataFs): DataFs => ({
      ...m.fs,
      size: (path) => (path === PICK ? Promise.resolve(size) : m.fs.size(path)),
      readFile: (path) => {
        reads.push(path)
        return m.fs.readFile(path)
      }
    })

    // one byte over: refused from the size, the file is never read, nothing is kept
    const over = setup({ openAnswer: { canceled: false, filePaths: [PICK] }, fs: withSize(CAP + 1) })
    over.m.put(PICK, JSON.stringify(goodBackup()))
    expect(await over.handlerOf('data:restore-pick')({ sender: over.page })).toEqual({
      status: 'invalid',
      fileName: 'big.json',
      reason: 'too-big'
    })
    expect(reads.filter((p) => p === PICK)).toEqual([])
    await expect(over.handlerOf('data:restore-confirm')({ sender: over.page })).rejects.toThrow()
    expect(over.restart).not.toHaveBeenCalled()

    // exactly at the cap: the file is read
    reads.length = 0
    const at = setup({ openAnswer: { canceled: false, filePaths: [PICK] }, fs: withSize(CAP) })
    at.m.put(PICK, JSON.stringify(goodBackup()))
    expect(await at.handlerOf('data:restore-pick')({ sender: at.page })).toMatchObject({ status: 'ok', fileName: 'big.json' })
    expect(reads.filter((p) => p === PICK)).toEqual([PICK])
  })
})

describe('data:backup: data over the limits', () => {
  const TARGET = join(OUT, 'x.json')
  const saveTo = { canceled: false, filePath: TARGET }

  function seed(t: ReturnType<typeof setup>, count: number): void {
    for (let i = 0; i < count; i += 1) {
      t.m.put(
        join(DIR, 'highlights', `${hex(i)}.json`),
        JSON.stringify({ schemaVersion: KNOWN_VERSIONS.highlights, highlights: [] })
      )
    }
  }

  function expectNothingWritten(t: ReturnType<typeof setup>): void {
    expect(t.m.list(OUT)).toEqual([])
    expect(t.m.ops.filter((op) => op.path.startsWith(OUT) || (op.to ?? '').startsWith(OUT))).toEqual([])
    const tooBig = t.lines.filter((l) => l.includes('too big'))
    expect(tooBig).toHaveLength(1)
    expect(tooBig[0]).toMatch(/^\[data\] backup: too big \(\d+ files\)$/)
    expect(t.lines.every((l) => !l.includes('C:\\') && !l.includes('x.json'))).toBe(true)
  }

  it('F031_AC5_tooBigDataWritesNoBackup', async () => {
    // 2,001 files
    const many = setup({ saveAnswer: saveTo })
    seed(many, 2001)
    const reply = await many.handlerOf('data:backup')({ sender: many.page })
    expect(reply).toEqual({ ok: true, value: { status: 'too-big' } })
    expectNothingWritten(many)
    expect(many.lines).toContain('[data] backup: too big (2001 files)')

    // one file whose note makes the backup text over 25 MB
    const heavy = setup({ saveAnswer: saveTo })
    heavy.m.put(
      join(DIR, 'highlights', `${hex(1)}.json`),
      JSON.stringify({
        schemaVersion: KNOWN_VERSIONS.highlights,
        highlights: [{ id: 'a', note: 'x'.repeat(26 * 1024 * 1024) }]
      })
    )
    expect(await heavy.handlerOf('data:backup')({ sender: heavy.page })).toEqual({
      ok: true,
      value: { status: 'too-big' }
    })
    expectNothingWritten(heavy)

    // 2,000 files are still a backup, and it is the same code path that writes it
    const limit = setup({ saveAnswer: saveTo })
    seed(limit, 2000)
    expect(await limit.handlerOf('data:backup')({ sender: limit.page })).toMatchObject({
      ok: true,
      value: { status: 'saved', fileName: 'x.json', bookCount: 0, highlightCount: 0, damaged: 0, newer: 0 }
    })
    expect(limit.m.list(OUT)).toEqual(['x.json'])
    const written = JSON.parse(limit.m.read(TARGET) ?? 'null') as { format: number; files: Record<string, unknown> }
    expect(written.format).toBe(1)
    expect(Object.keys(written.files)).toHaveLength(2000)
    expect(limit.lines.some((l) => l.includes('too big'))).toBe(false)
  })
})
