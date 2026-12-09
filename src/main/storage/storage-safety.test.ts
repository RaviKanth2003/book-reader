/**
 * F-000 polish round: tests for code-review round 1 findings 1-7, 10 and 12 and for the spec
 * rules added at Gate 2 (the `unreadable` notice, durable and never-overwritten backups,
 * undeliverable notices, device names). Same setup as storage.test.ts.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  deferred,
  FIXED_NOW,
  fsError,
  makeFs,
  makeHarness,
  makeTempFolder,
  type Harness,
  type TempFolder
} from '../../../test-utils/storage-harness'
import {
  InvalidStorageNameError,
  StorageReadOnlyError,
  StorageSaveError
} from './errors'
import type { Migrations } from './migrate'
import { createStorage } from './storage'
import { nodeStorageFs } from './storage-fs'

interface Settings {
  a: number
  b?: number
}
const defaults: Settings = { a: 0 }
const opts = (currentVersion = 1, migrations: Migrations = {}) => ({
  defaults,
  currentVersion,
  migrations
})

let tmp: TempFolder
let dir: string
let h: Harness
const file = (name: string): string => join(dir, name)
const read = (name: string): Promise<string> => readFile(file(name), 'utf8')
const put = (name: string, text: string): Promise<void> => writeFile(file(name), text, 'utf8')
const listing = async (): Promise<string[]> => (await readdir(dir)).sort()
const baseName = (path: string): string => path.split(/[\\/]/).pop() ?? ''

/** A little real time, so un-awaited work would get its chance to run. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 15))

beforeEach(async () => {
  tmp = await makeTempFolder()
  dir = tmp.dir
  h = makeHarness(dir)
})
afterEach(async () => {
  vi.restoreAllMocks()
  await tmp.cleanup()
})

const saveFailedNotice = {
  kind: 'save-failed',
  file: 'settings.json',
  message: "Couldn't save settings.json. Your last change may be lost."
}
const unreadableNotice = {
  kind: 'unreadable',
  file: 'settings.json',
  message: "Couldn't read settings.json. It was left unchanged; changes to it won't be saved."
}
const migrationFailedNotice = {
  kind: 'migration-failed',
  file: 'settings.json',
  message:
    "Couldn't update settings.json to the new format. It was left unchanged; changes to it won't be saved."
}

const v1 = '{"schemaVersion":1,"a":1}'
const addB: Migrations = { 1: (d) => ({ ...d, b: 2 }) }

describe('AC-1 the temporary file is flushed before the rename (finding 2)', () => {
  it('F000_AC1_tmpWrittenAndFlushedBeforeRename', async () => {
    const log: string[] = []
    const fs = makeFs({
      writeFileDurable: async (path, text) => {
        log.push(`write-start ${baseName(path)}`)
        await settle() // a slow disk: a rename that doesn't wait would run now
        await nodeStorageFs.writeFileDurable(path, text)
        log.push('write-done')
      },
      rename: (from, to) => {
        log.push(`rename ${baseName(from)} -> ${baseName(to)}`)
        return nodeStorageFs.rename(from, to)
      }
    })
    const storage = h.create({ fs })
    await storage.load<Settings>('settings', opts())
    await storage.save('settings', { a: 1 })
    expect(log).toEqual([
      'write-start settings.json.tmp',
      'write-done',
      'rename settings.json.tmp -> settings.json'
    ])
  })
})

describe('AC-2 each wait happens before its retry (finding 1)', () => {
  const fullSequence = [
    'rename',
    'sleep 50',
    'rename',
    'sleep 100',
    'rename',
    'sleep 200',
    'rename',
    'sleep 400',
    'rename',
    'sleep 800',
    'rename'
  ]

  it('F000_AC2_waitHappensBeforeEachRetry', async () => {
    const log: string[] = []
    let attempts = 0
    const fs = makeFs({
      rename: (from, to) => {
        attempts += 1
        log.push('rename')
        return attempts <= 5 ? Promise.reject(fsError('EPERM')) : nodeStorageFs.rename(from, to)
      }
    })
    const storage = h.create({
      fs,
      sleep: (ms) => {
        log.push(`sleep ${ms}`)
        return Promise.resolve()
      }
    })
    await storage.load<Settings>('settings', opts())
    await storage.save('settings', { a: 7 })
    expect(log).toEqual(fullSequence)
  })

  it('F000_AC2_noWaitAfterLastFailedAttempt', async () => {
    const log: string[] = []
    const fs = makeFs({
      rename: () => {
        log.push('rename')
        return Promise.reject(fsError('EBUSY'))
      }
    })
    const storage = h.create({
      fs,
      sleep: (ms) => {
        log.push(`sleep ${ms}`)
        return Promise.resolve()
      }
    })
    await storage.load<Settings>('settings', opts())
    await expect(storage.save('settings', { a: 7 })).rejects.toBeInstanceOf(StorageSaveError)
    expect(log).toEqual(fullSequence)
  })

  it('F000_AC2_retryWaitsUntilTheSleepFinishes', async () => {
    let renames = 0
    const gates: ReturnType<typeof deferred>[] = []
    const fs = makeFs({
      rename: (from, to) => {
        renames += 1
        return renames <= 5 ? Promise.reject(fsError('EPERM')) : nodeStorageFs.rename(from, to)
      }
    })
    const storage = h.create({
      fs,
      sleep: () => {
        const gate = deferred()
        gates.push(gate)
        return gate.promise
      }
    })
    await storage.load<Settings>('settings', opts())
    const saving = storage.save('settings', { a: 7 })
    for (let i = 1; i <= 5; i += 1) {
      await vi.waitFor(() => expect(gates).toHaveLength(i))
      await settle()
      expect(renames).toBe(i) // no retry while the wait is still open
      gates[i - 1]?.resolve()
    }
    await saving
    expect(renames).toBe(6)
  })

  it('F000_AC2_defaultSleepWaitsTheListedMilliseconds', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    try {
      let attempts = 0
      const fs = makeFs({
        mkdir: () => Promise.resolve(),
        writeFileDurable: () => Promise.resolve(),
        unlink: () => Promise.resolve(),
        rename: () => {
          attempts += 1
          return attempts <= 2 ? Promise.reject(fsError('EBUSY')) : Promise.resolve()
        }
      })
      const storage = createStorage({ dir, fs, now: () => FIXED_NOW })
      await storage.load<Settings>('settings', opts())
      const saving = storage.save('settings', { a: 1 })
      await vi.advanceTimersByTimeAsync(0)
      expect(attempts).toBe(1)
      await vi.advanceTimersByTimeAsync(49)
      expect(attempts).toBe(1)
      await vi.advanceTimersByTimeAsync(1)
      expect(attempts).toBe(2)
      await vi.advanceTimersByTimeAsync(99)
      expect(attempts).toBe(2)
      await vi.advanceTimersByTimeAsync(1)
      expect(attempts).toBe(3)
      await saving
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('AC-3 safe read-only branches send the unreadable notice (finding 3)', () => {
  const damagedBytes = '{broken'

  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  async function expectUnreadableAndSafe(
    storage: ReturnType<Harness['create']>,
    bytes: string
  ): Promise<void> {
    const result = await storage.load<Settings>('settings', opts())
    expect(result).toEqual({ data: { a: 0 }, readOnly: true })
    expect(h.notices).toEqual([unreadableNotice])
    expect(await read('settings.json')).toBe(bytes)
    expect(await listing()).toEqual(['settings.json'])
    await expect(storage.save('settings', { a: 9 })).rejects.toBeInstanceOf(StorageReadOnlyError)
    expect(await read('settings.json')).toBe(bytes)
    expect(await listing()).toEqual(['settings.json'])
    expect(h.notices).toEqual([unreadableNotice])
  }

  it.each(['EACCES', 'EBUSY', 'EPERM', 'EIO'])(
    'F000_AC3_existingFileThatCannotBeReadIsLeftUnchanged %s',
    async (code) => {
      const bytes = '{"schemaVersion":1,"a":4}'
      await put('settings.json', bytes)
      const fs = makeFs({
        readFile: (path) =>
          path.endsWith('settings.json')
            ? Promise.reject(fsError(code))
            : nodeStorageFs.readFile(path)
      })
      await expectUnreadableAndSafe(h.create({ fs }), bytes)
    }
  )

  it('F000_AC3_fileThatIsAFolderIsLeftUnchanged', async () => {
    await mkdir(file('settings.json'))
    const result = await h.create().load<Settings>('settings', opts())
    expect(result).toEqual({ data: { a: 0 }, readOnly: true })
    expect(h.notices).toEqual([unreadableNotice])
    expect(await listing()).toEqual(['settings.json'])
  })

  it('F000_AC3_damagedFileThatCannotBeRenamedIsLeftUnchanged', async () => {
    await put('settings.json', damagedBytes)
    const attempts = { n: 0 }
    const fs = makeFs({
      rename: () => {
        attempts.n += 1
        return Promise.reject(fsError('EPERM'))
      }
    })
    await expectUnreadableAndSafe(h.create({ fs }), damagedBytes)
    expect(attempts.n).toBe(6) // AC-2's retries ran first
    expect(h.sleeps).toEqual([50, 100, 200, 400, 800])
  })

  it('F000_AC3_damagedFileRenameFailsWithOtherErrorIsLeftUnchanged', async () => {
    await put('settings.json', damagedBytes)
    const fs = makeFs({ rename: () => Promise.reject(fsError('EACCES')) })
    await expectUnreadableAndSafe(h.create({ fs }), damagedBytes)
  })

  it('F000_AC3_damagedFileWhenNameSearchFailsIsLeftUnchanged', async () => {
    await put('settings.json', damagedBytes)
    const fs = makeFs({
      exists: (path) =>
        path.includes('.corrupt-') ? Promise.reject(fsError('EACCES')) : nodeStorageFs.exists(path)
    })
    await expectUnreadableAndSafe(h.create({ fs }), damagedBytes)
  })
})

describe('AC-4 failed backups keep the file safe (finding 3)', () => {
  async function expectMigrationRefused(storage: ReturnType<Harness['create']>): Promise<void> {
    const result = await storage.load<Settings>('settings', opts(2, addB))
    expect(result).toEqual({ data: { a: 0 }, readOnly: true })
    expect(h.notices).toEqual([migrationFailedNotice])
    expect(await read('settings.json')).toBe(v1)
    expect(await listing()).toEqual(['settings.json'])
    await expect(storage.save('settings', { a: 9 })).rejects.toBeInstanceOf(StorageReadOnlyError)
    expect(await read('settings.json')).toBe(v1)
  }

  it('F000_AC4_backupCopyFailsFileUnchangedReadOnly', async () => {
    await put('settings.json', v1)
    const fs = makeFs({ copyFile: () => Promise.reject(fsError('ENOSPC')) })
    await expectMigrationRefused(h.create({ fs }))
  })

  it('F000_AC4_backupNameSearchFailsFileUnchangedReadOnly', async () => {
    await put('settings.json', v1)
    const fs = makeFs({
      exists: (path) =>
        path.includes('.bak') ? Promise.reject(fsError('EACCES')) : nodeStorageFs.exists(path)
    })
    await expectMigrationRefused(h.create({ fs }))
  })

  it('F000_AC4_migratedDataReturnedWhenWriteFails', async () => {
    await put('settings.json', v1)
    let failing = true
    const fs = makeFs({
      rename: (from, to) =>
        failing ? Promise.reject(fsError('EPERM')) : nodeStorageFs.rename(from, to)
    })
    const storage = h.create({ fs })
    const result = await storage.load<Settings>('settings', opts(2, addB))
    expect(result).toEqual({ data: { a: 1, b: 2 }, readOnly: false })
    expect(h.notices).toEqual([saveFailedNotice])
    expect(await read('settings.json')).toBe(v1)
    expect(await listing()).toEqual(['settings.json', 'settings.v1.bak.json'])

    failing = false // the next save tries again
    await storage.save('settings', { a: 5, b: 6 })
    expect(JSON.parse(await read('settings.json'))).toEqual({ schemaVersion: 2, a: 5, b: 6 })
  })
})

describe('AC-4 backups are durable and never overwritten (finding 4)', () => {
  it('F000_AC4_existingBackupNeverOverwritten', async () => {
    await put('settings.json', v1)
    await put('settings.v1.bak.json', 'older backup')
    // The existence check says "free" once (a race): the copy itself must still refuse.
    let lied = false
    const fs = makeFs({
      exists: (path) => {
        if (!lied && path.endsWith('settings.v1.bak.json')) {
          lied = true
          return Promise.resolve(false)
        }
        return nodeStorageFs.exists(path)
      }
    })
    await h.create({ fs }).load<Settings>('settings', opts(2, addB))
    expect(lied).toBe(true)
    expect(await read('settings.v1.bak.json')).toBe('older backup')
  })

  it('F000_AC4_backupFinishedBeforeMigratedFileReplacesOriginal', async () => {
    await put('settings.json', v1)
    const log: string[] = []
    const fs = makeFs({
      copyFile: async (from, to) => {
        log.push('backup-start')
        await settle()
        await nodeStorageFs.copyFile(from, to)
        log.push('backup-done')
      },
      writeFileDurable: (path, text) => {
        log.push('migrated-write')
        return nodeStorageFs.writeFileDurable(path, text)
      },
      rename: (from, to) => {
        log.push('migrated-rename')
        return nodeStorageFs.rename(from, to)
      }
    })
    await h.create({ fs }).load<Settings>('settings', opts(2, addB))
    expect(log).toEqual(['backup-start', 'backup-done', 'migrated-write', 'migrated-rename'])
  })
})

describe('AC-4 repeated failing migrations keep one backup per old version (finding 6)', () => {
  it('F000_AC4_failingMigrationKeepsOneBackup', async () => {
    await put('settings.json', v1)
    for (let launch = 0; launch < 4; launch += 1) {
      const result = await makeHarness(dir)
        .create()
        .load<Settings>('settings', opts(2, {})) // step 1 is missing: always fails
      expect(result.readOnly).toBe(true)
    }
    expect(await listing()).toEqual(['settings.json', 'settings.v1.bak.json'])
    expect(await read('settings.json')).toBe(v1)
    expect(await read('settings.v1.bak.json')).toBe(v1)
  })

  it('F000_AC4_throwingMigrationKeepsOneBackup', async () => {
    await put('settings.json', v1)
    const boom: Migrations = {
      1: () => {
        throw new Error('boom')
      }
    }
    for (let launch = 0; launch < 3; launch += 1) {
      await makeHarness(dir).create().load<Settings>('settings', opts(2, boom))
    }
    expect(await listing()).toEqual(['settings.json', 'settings.v1.bak.json'])
  })

  it('F000_AC4_failingMigratedWriteKeepsOneBackup', async () => {
    await put('settings.json', v1)
    const fs = makeFs({ rename: () => Promise.reject(fsError('EPERM')) })
    for (let launch = 0; launch < 3; launch += 1) {
      const result = await makeHarness(dir).create({ fs }).load<Settings>('settings', opts(2, addB))
      expect(result).toEqual({ data: { a: 1, b: 2 }, readOnly: false })
    }
    expect(await listing()).toEqual(['settings.json', 'settings.v1.bak.json'])
    expect(await read('settings.json')).toBe(v1)
  })

  it('F000_AC4_differentContentStillGetsItsOwnBackup', async () => {
    await put('settings.json', v1)
    await put('settings.v1.bak.json', '{"schemaVersion":1,"a":0}') // a different old file
    await h.create().load<Settings>('settings', opts(2, addB))
    expect(await read('settings.v1.bak.json')).toBe('{"schemaVersion":1,"a":0}')
    expect(await read('settings.v1.bak-2.json')).toBe(v1)
  })
})

describe('AC-3 one timestamp for all candidate names (finding 7)', () => {
  it('F000_AC3_corruptNameUsesOneTimestamp', async () => {
    await put('settings.json', '{broken')
    await put('settings.corrupt-20261120-143005.json', 'first')
    await put('settings.corrupt-20261120-143005-2.json', 'second')
    let calls = 0
    // Each call to the clock is one second later than the one before.
    const now = (): Date => new Date(2026, 10, 20, 14, 30, 5 + calls++)
    await h.create({ now }).load<Settings>('settings', opts())
    expect(await read('settings.corrupt-20261120-143005-3.json')).toBe('{broken')
    expect(h.notices[0]?.message).toBe(
      "Couldn't read settings.json. It was kept as settings.corrupt-20261120-143005-3.json and defaults are used."
    )
    expect(await listing()).toEqual([
      'settings.corrupt-20261120-143005-2.json',
      'settings.corrupt-20261120-143005-3.json',
      'settings.corrupt-20261120-143005.json'
    ])
  })
})

describe('A notice that cannot be delivered never changes what load returns (finding 5)', () => {
  const failingNotify = (): void => {
    throw new Error('send failed')
  }

  it('F000_AC3_failedRecoveredNoticeStillRecoversTheFile', async () => {
    await put('settings.json', '{broken')
    const storage = h.create({ notify: failingNotify })
    const result = await storage.load<Settings>('settings', opts())
    expect(result).toEqual({ data: { a: 0 }, readOnly: false })
    expect(await read('settings.corrupt-20261120-143005.json')).toBe('{broken')
    await storage.save('settings', { a: 3 }) // the state was recorded: saving works
    expect(JSON.parse(await read('settings.json'))).toEqual({ schemaVersion: 1, a: 3 })
    expect(await read('settings.corrupt-20261120-143005.json')).toBe('{broken')
  })

  it('F000_AC3_failedUnreadableNoticeStillReadOnly', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await put('settings.json', '{broken')
    const fs = makeFs({ rename: () => Promise.reject(fsError('EPERM')) })
    const storage = h.create({ fs, notify: failingNotify })
    const result = await storage.load<Settings>('settings', opts())
    expect(result).toEqual({ data: { a: 0 }, readOnly: true })
    await expect(storage.save('settings', { a: 9 })).rejects.toBeInstanceOf(StorageReadOnlyError)
    expect(await read('settings.json')).toBe('{broken')
  })

  it('F000_AC5_failedReadOnlyNoticeStillReadOnly', async () => {
    const newer = '{"schemaVersion":999,"a":1}'
    await put('settings.json', newer)
    const storage = h.create({ notify: failingNotify })
    const result = await storage.load<Settings>('settings', opts())
    expect(result).toEqual({ data: { a: 1 }, readOnly: true })
    await expect(storage.save('settings', { a: 2 })).rejects.toBeInstanceOf(StorageReadOnlyError)
    expect(await read('settings.json')).toBe(newer)
  })

  it('F000_AC4_failedMigrationFailedNoticeStillReadOnlyDefaults', async () => {
    await put('settings.json', v1)
    const storage = h.create({ notify: failingNotify })
    const result = await storage.load<Settings>('settings', opts(2, {}))
    expect(result).toEqual({ data: { a: 0 }, readOnly: true })
    await expect(storage.save('settings', { a: 2 })).rejects.toBeInstanceOf(StorageReadOnlyError)
    expect(await read('settings.json')).toBe(v1)
  })

  it('F000_AC4_failedSaveFailedNoticeStillReturnsMigratedData', async () => {
    await put('settings.json', v1)
    const fs = makeFs({ rename: () => Promise.reject(fsError('EPERM')) })
    const result = await h.create({ fs, notify: failingNotify }).load<Settings>('settings', opts(2, addB))
    expect(result).toEqual({ data: { a: 1, b: 2 }, readOnly: false })
  })

  it('F000_AC2_failedSaveFailedNoticeStillRejectsWithSaveError', async () => {
    const seed = h.create()
    await seed.load<Settings>('settings', opts())
    await seed.save('settings', { a: 1 })
    const original = await read('settings.json')
    const fs = makeFs({ rename: () => Promise.reject(fsError('EPERM')) })
    const storage = h.create({ fs, notify: failingNotify })
    await storage.load<Settings>('settings', opts())
    await expect(storage.save('settings', { a: 2 })).rejects.toBeInstanceOf(StorageSaveError)
    expect(await read('settings.json')).toBe(original)
    expect(existsSync(file('settings.json.tmp'))).toBe(false)
  })
})

describe('AC-2 save copies the data when called (finding 10)', () => {
  interface Nested {
    a: number
    nested: { list: number[] }
  }
  const nestedOpts = {
    defaults: { a: 0, nested: { list: [] } } as Nested,
    currentVersion: 1,
    migrations: {}
  }

  it('F000_AC2_changeAfterCallingSaveDoesNotReachTheWrite', async () => {
    const storage = h.create()
    await storage.load<Nested>('settings', nestedOpts)
    const data: Nested = { a: 1, nested: { list: [1] } }
    const saving = storage.save('settings', data)
    data.a = 99
    data.nested.list.push(2)
    await saving
    expect(JSON.parse(await read('settings.json'))).toEqual({
      schemaVersion: 1,
      a: 1,
      nested: { list: [1] }
    })
  })

  it('F000_AC2_changeWhileSaveWaitsInQueueDoesNotReachTheWrite', async () => {
    const firstRename = deferred()
    const firstRenameReached = deferred()
    let renames = 0
    const fs = makeFs({
      rename: async (from, to) => {
        renames += 1
        if (renames === 1) {
          firstRenameReached.resolve()
          await firstRename.promise
        }
        return nodeStorageFs.rename(from, to)
      }
    })
    const storage = h.create({ fs })
    await storage.load<Nested>('settings', nestedOpts)
    const first = storage.save('settings', { a: 1, nested: { list: [] } })
    const data: Nested = { a: 2, nested: { list: [2] } }
    const second = storage.save('settings', data)
    await firstRenameReached.promise
    data.a = 99 // the second save is still queued
    data.nested.list.push(3)
    firstRename.resolve()
    await Promise.all([first, second])
    expect(JSON.parse(await read('settings.json'))).toEqual({
      schemaVersion: 1,
      a: 2,
      nested: { list: [2] }
    })
  })
})

describe('Windows device names are rejected as names (finding 12)', () => {
  const devices = [
    'con',
    'prn',
    'aux',
    'nul',
    ...Array.from({ length: 9 }, (_, i) => `com${i + 1}`),
    ...Array.from({ length: 9 }, (_, i) => `lpt${i + 1}`)
  ]

  it.each(devices)('F000_AC3_deviceNameRejected %s', async (name) => {
    const storage = h.create()
    await expect(storage.load<Settings>(name, opts())).rejects.toBeInstanceOf(
      InvalidStorageNameError
    )
    await expect(storage.save(name, { a: 1 })).rejects.toBeInstanceOf(InvalidStorageNameError)
    expect(await listing()).toEqual([])
  })

  it.each(['console', 'com10', 'com0', 'lpt0', 'aux-1', 'nulls', 'con-x'])(
    'F000_AC3_nameThatOnlyLooksLikeADeviceIsAccepted %s',
    async (name) => {
      const storage = h.create()
      await storage.load<Settings>(name, opts())
      await storage.save(name, { a: 1 })
      expect(JSON.parse(await read(`${name}.json`))).toEqual({ schemaVersion: 1, a: 1 })
    }
  )
})

// F-023 backlog: the F-000 test gaps.
describe('save refuses data that cannot be copied (F-000 gap)', () => {
  it('F000_AC2_saveRejectsUncloneableDataWithDataCloneError', async () => {
    const storage = h.create()
    await storage.load<Settings>('settings', opts())
    const error = await storage.save('settings', { f: () => 0 }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).name).toBe('DataCloneError')
    expect(await listing()).toEqual([])
    // A later valid save still works: the bad call left nothing queued.
    await storage.save('settings', { a: 3 })
    expect(JSON.parse(await read('settings.json'))).toEqual({ schemaVersion: 1, a: 3 })
  })
})

describe('the backup copy meets an existing file (F-000 gap)', () => {
  it('F000_AC4_backupEexistMovesToNextName', async () => {
    const v1 = '{"schemaVersion":1,"a":1}'
    await put('settings.json', v1)
    const attempts: string[] = []
    const fs = makeFs({
      // The existence check says "free" every time, but the first copy loses a race (EEXIST).
      exists: () => Promise.resolve(false),
      copyFile: (from, to) => {
        attempts.push(baseName(to))
        if (attempts.length === 1) return Promise.reject(fsError('EEXIST'))
        return nodeStorageFs.copyFile(from, to)
      }
    })
    const migrations: Migrations = { 1: (d) => ({ ...d, b: 2 }) }
    const result = await h.create({ fs }).load<Settings>('settings', opts(2, migrations))

    expect(attempts).toEqual(['settings.v1.bak.json', 'settings.v1.bak-2.json'])
    expect(await read('settings.v1.bak-2.json')).toBe(v1)
    expect(existsSync(file('settings.v1.bak.json'))).toBe(false)
    // The migration went on.
    expect(result).toEqual({ data: { a: 1, b: 2 }, readOnly: false })
    expect(JSON.parse(await read('settings.json'))).toEqual({ schemaVersion: 2, a: 1, b: 2 })
    expect(h.notices).toEqual([])
  })
})
