/**
 * The real file-system port, with `node:fs/promises` replaced by a recording fake:
 * proves the flush (fsync) calls that a real disk would need and the tests can't otherwise see.
 */
import { constants } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ log: [] as string[], syncFails: false }))

vi.mock('node:fs/promises', () => {
  const record = (line: string): void => {
    state.log.push(line)
  }
  return {
    open: async (path: string, flags: string) => {
      record(`open ${path} ${flags}`)
      return {
        writeFile: async () => record(`write ${path}`),
        write: async () => record(`write ${path}`),
        readFile: async () => 'content',
        sync: async () => {
          record(`sync ${path}`)
          if (state.syncFails) throw new Error('sync failed')
        },
        datasync: async () => {
          record(`sync ${path}`)
          if (state.syncFails) throw new Error('sync failed')
        },
        close: async () => record(`close ${path}`)
      }
    },
    copyFile: async (from: string, to: string, mode?: number) =>
      record(`copyFile ${from} ${to} ${mode ?? 0}`),
    readFile: async () => 'content',
    rename: async () => undefined,
    unlink: async (path: string) => record(`unlink ${path}`),
    stat: async () => ({}),
    mkdir: async () => undefined
  }
})

const { nodeStorageFs } = await import('./storage-fs')

beforeEach(() => {
  state.log = []
  state.syncFails = false
})

const indexOfLine = (prefix: string): number => state.log.findIndex((l) => l.startsWith(prefix))
const lastIndexOfLine = (prefix: string): number =>
  state.log.map((l) => l.startsWith(prefix)).lastIndexOf(true)

describe('AC-1 the temporary file is fsynced (finding 2)', () => {
  it('F000_AC1_writeFileDurableSyncsAfterWriteAndBeforeClose', async () => {
    await nodeStorageFs.writeFileDurable('C:\\d\\settings.json.tmp', '{}')
    const written = lastIndexOfLine('write ')
    const synced = indexOfLine('sync ')
    const closed = indexOfLine('close ')
    expect(written).toBeGreaterThanOrEqual(0)
    expect(synced).toBeGreaterThan(written)
    expect(closed).toBeGreaterThan(synced)
  })

  it('F000_AC1_writeFileDurableClosesAndRejectsWhenSyncFails', async () => {
    state.syncFails = true
    await expect(nodeStorageFs.writeFileDurable('C:\\d\\a.json.tmp', '{}')).rejects.toThrow(
      'sync failed'
    )
    expect(indexOfLine('close ')).toBeGreaterThan(indexOfLine('sync '))
  })
})

describe('AC-4 the migration backup is exclusive and flushed (finding 4)', () => {
  const from = 'C:\\d\\settings.json'
  const to = 'C:\\d\\settings.v1.bak.json'

  it('F000_AC4_copyFileRefusesToReplaceAnExistingFile', async () => {
    await nodeStorageFs.copyFile(from, to)
    const copy = state.log.find((l) => l.startsWith('copyFile '))
    const exclusiveOpen = state.log.some((l) => /^open .* (wx|ax)\+?$/.test(l))
    if (copy !== undefined) {
      const mode = Number(copy.split(' ').pop())
      expect(mode & constants.COPYFILE_EXCL).toBe(constants.COPYFILE_EXCL)
    } else {
      expect(exclusiveOpen).toBe(true)
    }
  })

  it('F000_AC4_copyFileFlushesTheBackupBeforeResolving', async () => {
    await nodeStorageFs.copyFile(from, to)
    const created = Math.max(lastIndexOfLine('copyFile '), lastIndexOfLine('write '))
    const synced = state.log.indexOf(`sync ${to}`)
    expect(created).toBeGreaterThanOrEqual(0)
    expect(synced).toBeGreaterThan(created)
    expect(state.log.indexOf(`close ${to}`)).toBeGreaterThan(synced)
  })

  it('F000_AC4_copyFileRejectsWhenTheFlushFails', async () => {
    state.syncFails = true
    await expect(nodeStorageFs.copyFile(from, to)).rejects.toThrow('sync failed')
  })

  // F-023 backlog (F-000 test gap): a copy that couldn't be flushed must not stay behind looking
  // like a valid backup.
  it('F000_AC4_copyFileDeletesTheBackupWhenTheFlushFails', async () => {
    state.syncFails = true
    await expect(nodeStorageFs.copyFile(from, to)).rejects.toThrow('sync failed')
    const synced = state.log.indexOf(`sync ${to}`)
    expect(synced).toBeGreaterThanOrEqual(0)
    expect(state.log.indexOf(`unlink ${to}`)).toBeGreaterThan(synced)
  })

  it('F000_AC4_copyFileKeepsTheBackupWhenTheFlushWorks', async () => {
    await nodeStorageFs.copyFile(from, to)
    expect(state.log.some((l) => l.startsWith('unlink '))).toBe(false)
  })
})
