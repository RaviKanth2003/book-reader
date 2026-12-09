import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  deferred,
  fsError,
  makeFs,
  makeHarness,
  makeTempFolder,
  type Harness,
  type TempFolder
} from '../../../test-utils/storage-harness'
import {
  InvalidStorageNameError,
  StorageNotLoadedError,
  StorageReadOnlyError,
  StorageSaveError
} from './errors'
import type { Migrations } from './migrate'
import { nodeStorageFs, type StorageFs } from './storage-fs'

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

beforeEach(async () => {
  tmp = await makeTempFolder()
  dir = tmp.dir
  h = makeHarness(dir)
})
afterEach(async () => {
  await tmp.cleanup()
})

/** Saves {a:1} once so settings.json exists; returns the exact bytes. */
async function seedSaved(): Promise<string> {
  const storage = h.create()
  await storage.load<Settings>('settings', opts())
  await storage.save('settings', { a: 1 })
  return read('settings.json')
}

const saveFailedNotice = {
  kind: 'save-failed',
  file: 'settings.json',
  message: "Couldn't save settings.json. Your last change may be lost."
}

describe('AC-1 interrupted saves', () => {
  it('F000_AC1_interruptedSaveKeepsOriginal', async () => {
    const original = await seedSaved()
    await put('settings.json.tmp', '{"schemaVersion":1,"a":2}')
    const h2 = makeHarness(dir)
    const result = await h2.create().load<Settings>('settings', opts())
    expect(result).toEqual({ data: { a: 1 }, readOnly: false })
    expect(existsSync(file('settings.json.tmp'))).toBe(false)
    expect(await read('settings.json')).toBe(original)
    expect(h2.notices).toEqual([])
  })

  it('F000_AC1_crashBeforeRenameLeavesOriginal', async () => {
    const original = await seedSaved()
    const renameReached = deferred()
    const fs = makeFs({
      rename: () => {
        renameReached.resolve()
        return new Promise<void>(() => {}) // never settles: the process "dies" here
      }
    })
    const storage = h.create({ fs })
    await storage.load<Settings>('settings', opts())
    void storage.save('settings', { a: 2 })
    await renameReached.promise
    expect(await read('settings.json')).toBe(original)
    expect(existsSync(file('settings.json.tmp'))).toBe(true)

    const result = await makeHarness(dir).create().load<Settings>('settings', opts())
    expect(result).toEqual({ data: { a: 1 }, readOnly: false })
    expect(existsSync(file('settings.json.tmp'))).toBe(false)
  })

  it('F000_AC1_tmpNeverReadAsData', async () => {
    await put('settings.json.tmp', '{"schemaVersion":1,"a":5}')
    const result = await h.create().load<Settings>('settings', opts())
    expect(result).toEqual({ data: { a: 0 }, readOnly: false })
    expect(h.notices).toEqual([])
    expect(await listing()).toEqual([])
  })
})

describe('AC-2 atomic save with retry', () => {
  function renameFailing(code: string, times: number, calls: { n: number }): Partial<StorageFs> {
    return {
      rename: (from, to) => {
        calls.n += 1
        if (calls.n <= times) return Promise.reject(fsError(code))
        return nodeStorageFs.rename(from, to)
      }
    }
  }

  it('F000_AC2_renameFailsFiveTimesThenSucceeds', async () => {
    const calls = { n: 0 }
    const storage = h.create({ fs: makeFs(renameFailing('EPERM', 5, calls)) })
    await storage.load<Settings>('settings', opts())
    await storage.save('settings', { a: 7 })
    expect(JSON.parse(await read('settings.json'))).toEqual({ schemaVersion: 1, a: 7 })
    expect(calls.n).toBe(6)
    expect(h.sleeps).toEqual([50, 100, 200, 400, 800])
    expect(h.notices).toEqual([])
  })

  it('F000_AC2_ebusyIsRetried', async () => {
    const calls = { n: 0 }
    const storage = h.create({ fs: makeFs(renameFailing('EBUSY', 2, calls)) })
    await storage.load<Settings>('settings', opts())
    await storage.save('settings', { a: 7 })
    expect(calls.n).toBe(3)
    expect(h.sleeps).toEqual([50, 100])
    expect(JSON.parse(await read('settings.json'))).toEqual({ schemaVersion: 1, a: 7 })
  })

  it('F000_AC2_renameFailsSixTimesRejects', async () => {
    const original = await seedSaved()
    const calls = { n: 0 }
    const storage = h.create({ fs: makeFs(renameFailing('EPERM', 99, calls)) })
    await storage.load<Settings>('settings', opts())
    await expect(storage.save('settings', { a: 2 })).rejects.toBeInstanceOf(StorageSaveError)
    expect(calls.n).toBe(6)
    expect(h.sleeps).toEqual([50, 100, 200, 400, 800])
    expect(await read('settings.json')).toBe(original)
    expect(existsSync(file('settings.json.tmp'))).toBe(false)
    expect(h.notices).toEqual([saveFailedNotice])
  })

  it('F000_AC2_diskFullFailsWithoutRetry', async () => {
    const original = await seedSaved()
    const rename = vi.fn(nodeStorageFs.rename)
    const fs = makeFs({
      writeFileDurable: () => Promise.reject(fsError('ENOSPC')),
      rename
    })
    const storage = h.create({ fs })
    await storage.load<Settings>('settings', opts())
    await expect(storage.save('settings', { a: 2 })).rejects.toBeInstanceOf(StorageSaveError)
    expect(rename).not.toHaveBeenCalled()
    expect(h.sleeps).toEqual([])
    expect(existsSync(file('settings.json.tmp'))).toBe(false)
    expect(await read('settings.json')).toBe(original)
    expect(h.notices).toEqual([saveFailedNotice])
  })

  it('F000_AC2_savesOfSameFileRunInOrder', async () => {
    const log: string[] = []
    let lastWritten = ''
    const firstRename = deferred()
    const firstRenameReached = deferred()
    let renames = 0
    const fs = makeFs({
      writeFileDurable: (path, text) => {
        lastWritten = String((JSON.parse(text) as { v: unknown }).v)
        log.push(`write ${lastWritten}`)
        return nodeStorageFs.writeFileDurable(path, text)
      },
      rename: async (from, to) => {
        renames += 1
        log.push(`rename ${lastWritten}`)
        if (renames === 1) {
          firstRenameReached.resolve()
          await firstRename.promise
        }
        return nodeStorageFs.rename(from, to)
      }
    })
    const storage = h.create({ fs })
    await storage.load<{ v: string }>('settings', {
      defaults: { v: '' },
      currentVersion: 1,
      migrations: {}
    })
    const saveA = storage.save('settings', { v: 'A' })
    const saveB = storage.save('settings', { v: 'B' })
    await firstRenameReached.promise
    expect(log).toEqual(['write A', 'rename A'])
    firstRename.resolve()
    await Promise.all([saveA, saveB])
    expect(log).toEqual(['write A', 'rename A', 'write B', 'rename B'])
    expect(JSON.parse(await read('settings.json'))).toEqual({ schemaVersion: 1, v: 'B' })
  })

  it('F000_AC2_failedSaveDoesNotBlockNextSave', async () => {
    const calls = { n: 0 }
    const storage = h.create({ fs: makeFs(renameFailing('EPERM', 6, calls)) })
    await storage.load<Settings>('settings', opts())
    await expect(storage.save('settings', { a: 1 })).rejects.toBeInstanceOf(StorageSaveError)
    await storage.save('settings', { a: 2 })
    expect(JSON.parse(await read('settings.json'))).toEqual({ schemaVersion: 1, a: 2 })
  })

  it('F000_AC2_missingFolderCreatedOnFirstSave', async () => {
    const base = join(dir, 'a', 'BookReader')
    const storage = h.create({ dir: base })
    await storage.load<Settings>('settings', opts())
    expect(existsSync(base)).toBe(false)
    await storage.save('settings', { a: 1 })
    expect(JSON.parse(await readFile(join(base, 'settings.json'), 'utf8'))).toEqual({
      schemaVersion: 1,
      a: 1
    })
  })

  it('F000_AC2_savedFileHasSchemaVersion', async () => {
    const writeFileDurable = vi.fn(nodeStorageFs.writeFileDurable)
    const storage = h.create({ fs: makeFs({ writeFileDurable }) })
    await storage.load<Settings>('settings', opts(3))
    await storage.save('settings', { a: 1, schemaVersion: 99 })
    expect(JSON.parse(await read('settings.json'))).toEqual({ schemaVersion: 3, a: 1 })
    expect(writeFileDurable).toHaveBeenCalled()
  })
})

describe('AC-3 damaged files', () => {
  const damaged = [
    '',
    '   ',
    '{broken',
    '[]',
    'null',
    '42',
    '"1.5"',
    '{}',
    '{"schemaVersion":0}',
    '{"schemaVersion":-1}',
    '{"schemaVersion":1.5}',
    '{"schemaVersion":"1"}'
  ]
  it.each(damaged)('F000_AC3_damagedFileKeptAside %j', async (content) => {
    await put('settings.json', content)
    const result = await h.create().load<Settings>('settings', opts())
    expect(result).toEqual({ data: { a: 0 }, readOnly: false })
    expect(existsSync(file('settings.json'))).toBe(false)
    expect(await read('settings.corrupt-20261120-143005.json')).toBe(content)
    expect(h.notices).toHaveLength(1)
    expect(h.notices[0]?.kind).toBe('recovered')
  })

  it('F000_AC3_corruptNameTakenGetsSuffix', async () => {
    await put('settings.json', '{broken')
    await put('settings.corrupt-20261120-143005.json', 'first')
    await put('settings.corrupt-20261120-143005-2.json', 'second')
    await h.create().load<Settings>('settings', opts())
    expect(await read('settings.corrupt-20261120-143005-3.json')).toBe('{broken')
    expect(await read('settings.corrupt-20261120-143005.json')).toBe('first')
    expect(await read('settings.corrupt-20261120-143005-2.json')).toBe('second')
  })

  it('F000_AC3_recoveredMessageText', async () => {
    await put('settings.json', '{broken')
    await h.create().load<Settings>('settings', opts())
    expect(h.notices).toEqual([
      {
        kind: 'recovered',
        file: 'settings.json',
        message:
          "Couldn't read settings.json. It was kept as settings.corrupt-20261120-143005.json and defaults are used."
      }
    ])
  })

  it('F000_AC3_saveAfterRecoveryKeepsCorruptCopy', async () => {
    await put('settings.json', '{broken')
    const storage = h.create()
    await storage.load<Settings>('settings', opts())
    await storage.save('settings', { a: 5 })
    expect(JSON.parse(await read('settings.json'))).toEqual({ schemaVersion: 1, a: 5 })
    expect(await read('settings.corrupt-20261120-143005.json')).toBe('{broken')
  })

  it.each(['..\\x', '../x', 'Settings', 'a.json', '', 'a b'])(
    'F000_AC3_invalidNameRejected %j',
    async (name) => {
      const root = join(dir, 'root')
      const inner = join(root, 'storage')
      await mkdir(inner, { recursive: true })
      const storage = h.create({ dir: inner })
      await expect(storage.load<Settings>(name, opts())).rejects.toBeInstanceOf(
        InvalidStorageNameError
      )
      await expect(storage.save(name, { a: 1 })).rejects.toBeInstanceOf(InvalidStorageNameError)
      expect(await readdir(inner)).toEqual([])
      expect(await readdir(root)).toEqual(['storage'])
      expect(await readdir(dir)).toEqual(['root'])
    }
  )
})

describe('AC-4 older versions', () => {
  const v1 = '{"schemaVersion":1,"a":1}'
  const addB: Migrations = { 1: (d) => ({ ...d, b: 2 }) }

  it('F000_AC4_migratesV1ToV2', async () => {
    await put('settings.json', v1)
    const result = await h.create().load<Settings>('settings', opts(2, addB))
    expect(result).toEqual({ data: { a: 1, b: 2 }, readOnly: false })
    expect(JSON.parse(await read('settings.json'))).toEqual({ schemaVersion: 2, a: 1, b: 2 })
    expect(await read('settings.v1.bak.json')).toBe(v1)
    expect(h.notices).toEqual([])
  })

  it('F000_AC4_stepsRunInOrder', async () => {
    await put('settings.json', v1)
    const calls: string[] = []
    const migrations: Migrations = {
      1: (d) => {
        calls.push('1')
        return { ...d, step1: true }
      },
      2: (d) => {
        calls.push('2')
        expect(d).toEqual({ a: 1, step1: true })
        return { ...d, step2: true }
      }
    }
    const result = await h.create().load('settings', {
      defaults,
      currentVersion: 3,
      migrations
    })
    expect(calls).toEqual(['1', '2'])
    expect(result.data).toEqual({ a: 1, step1: true, step2: true })
    expect(JSON.parse(await read('settings.json'))).toEqual({
      schemaVersion: 3,
      a: 1,
      step1: true,
      step2: true
    })
  })

  it('F000_AC4_backupWrittenBeforeMigration', async () => {
    await put('settings.json', v1)
    const log: string[] = []
    const fs = makeFs({
      copyFile: (from, to) => {
        log.push(`copy ${to.split(/[\\/]/).pop() ?? ''}`)
        return nodeStorageFs.copyFile(from, to)
      },
      writeFileDurable: (path, text) => {
        log.push('write')
        return nodeStorageFs.writeFileDurable(path, text)
      }
    })
    let backupExistedAtStep1 = false
    const migrations: Migrations = {
      1: (d) => {
        backupExistedAtStep1 = existsSync(file('settings.v1.bak.json'))
        return { ...d, b: 2 }
      }
    }
    await h.create({ fs }).load<Settings>('settings', opts(2, migrations))
    expect(log).toEqual(['copy settings.v1.bak.json', 'write'])
    expect(backupExistedAtStep1).toBe(true)
  })

  it('F000_AC4_backupNameTakenGetsSuffix', async () => {
    await put('settings.json', v1)
    await put('settings.v1.bak.json', 'older backup')
    await h.create().load<Settings>('settings', opts(2, addB))
    expect(await read('settings.v1.bak-2.json')).toBe(v1)
    expect(await read('settings.v1.bak.json')).toBe('older backup')
  })

  const migrationFailed = {
    kind: 'migration-failed',
    file: 'settings.json',
    message:
      "Couldn't update settings.json to the new format. It was left unchanged; changes to it won't be saved."
  }

  async function expectFailedMigration(stepMap: Migrations): Promise<void> {
    await put('settings.json', v1)
    const storage = h.create()
    const result = await storage.load<Settings>('settings', opts(3, stepMap))
    expect(result).toEqual({ data: { a: 0 }, readOnly: true })
    expect(await read('settings.json')).toBe(v1)
    expect(h.notices).toEqual([migrationFailed])
    await expect(storage.save('settings', { a: 9 })).rejects.toBeInstanceOf(StorageReadOnlyError)
    expect(await read('settings.json')).toBe(v1)
  }

  it('F000_AC4_missingStepFails', async () => {
    await expectFailedMigration({ 2: (d) => d })
  })

  it('F000_AC4_throwingStepFails', async () => {
    await expectFailedMigration({
      1: () => {
        throw new Error('boom')
      },
      2: (d) => d
    })
  })
})

describe('AC-5 newer versions', () => {
  const newer = '{"schemaVersion":999,"a":1}'

  it('F000_AC5_newerVersionReadOnly', async () => {
    await put('settings.json', newer)
    const result = await h.create().load<Settings>('settings', opts())
    expect(result).toEqual({ data: { a: 1 }, readOnly: true })
    expect(await read('settings.json')).toBe(newer)
    expect(h.notices).toEqual([
      {
        kind: 'read-only',
        file: 'settings.json',
        message:
          "settings.json was made by a newer version of Book Reader. Update the app; changes to it won't be saved."
      }
    ])
  })

  it('F000_AC5_saveRejectsWithReadOnlyError', async () => {
    await put('settings.json', newer)
    const storage = h.create()
    await storage.load<Settings>('settings', opts())
    await expect(storage.save('settings', { a: 2 })).rejects.toBeInstanceOf(StorageReadOnlyError)
    expect(await read('settings.json')).toBe(newer)
    expect(existsSync(file('settings.json.tmp'))).toBe(false)
    expect(h.notices).toHaveLength(1)
  })
})

describe('AC-6 no file yet', () => {
  it('F000_AC6_missingFileReturnsDefaults', async () => {
    const result = await h.create().load<Settings>('settings', opts())
    expect(result).toEqual({ data: { a: 0 }, readOnly: false })
    expect(await listing()).toEqual([])
    expect(h.notices).toEqual([])
  })

  it('F000_AC6_missingFolderNotCreatedOnLoad', async () => {
    const base = join(dir, 'missing', 'BookReader')
    await h.create({ dir: base }).load<Settings>('settings', opts())
    expect(existsSync(base)).toBe(false)
    expect(existsSync(join(dir, 'missing'))).toBe(false)
  })
})

describe('storage extras', () => {
  it('storage_saveBeforeLoadRejects', async () => {
    const storage = h.create()
    await expect(storage.save('settings', { a: 1 })).rejects.toBeInstanceOf(StorageNotLoadedError)
    expect(await listing()).toEqual([])
  })

  it('B11_peekReadsWithoutKeepingAsideNotifyingOrLoading', async () => {
    const storage = h.create()
    await put('ok.json', '{"schemaVersion":1,"a":7}')
    await put('newer.json', '{"schemaVersion":9,"a":8}')
    await put('older.json', '{"schemaVersion":1,"a":6}')
    await put('broken.json', '{broken')
    await put('broken.json.tmp', '{"schemaVersion":1,"a":5}')
    const before = await listing()

    expect(await storage.peek('ok', 1)).toEqual({ a: 7 })
    expect(await storage.peek('newer', 1)).toEqual({ a: 8 })
    expect(await storage.peek('older', 2)).toBeNull()
    expect(await storage.peek('broken', 1)).toBeNull()
    expect(await storage.peek('missing', 1)).toBeNull()

    // nothing renamed, removed or written, no notice, and a peek is not a load
    expect(await listing()).toEqual(before)
    expect(await read('broken.json')).toBe('{broken')
    expect(h.notices).toEqual([])
    await expect(storage.save('ok', { a: 1 })).rejects.toBeInstanceOf(StorageNotLoadedError)
    // the real load still keeps the damaged file aside and tells the reader
    await storage.load<Settings>('broken', opts())
    expect(h.notices.map((n) => n.kind)).toEqual(['recovered'])
  })
})

describe('F-007 keepAside', () => {
  it('F007_AC4_keepAsideRenamesWithLabelAndTimestamp', async () => {
    await put('k.json', '{"schemaVersion":1,"a":7}')
    const storage = h.create()
    await storage.load<Settings>('k', opts())

    const keptAs = await storage.keepAside('k', 'changed')

    expect(keptAs).toBe('k.changed-20261120-143005.json')
    expect(await read('k.changed-20261120-143005.json')).toBe('{"schemaVersion":1,"a":7}')
    expect(existsSync(file('k.json'))).toBe(false)
    expect(h.notices).toEqual([])
  })

  it('F007_AC4_keepAsideClashAddsSuffix', async () => {
    const live = '{"schemaVersion":1,"a":1}'
    await put('k.json', live)
    await put('k.changed-20261120-143005.json', 'first')
    await put('k.changed-20261120-143005-2.json', 'second')
    const storage = h.create()
    await storage.load<Settings>('k', opts())

    const keptAs = await storage.keepAside('k', 'changed')

    expect(keptAs).toBe('k.changed-20261120-143005-3.json')
    expect(await read(keptAs)).toBe(live)
    expect(await read('k.changed-20261120-143005.json')).toBe('first')
    expect(await read('k.changed-20261120-143005-2.json')).toBe('second')
  })

  it('F007_AC4_keepAsideResetsState', async () => {
    await put('k.json', '{"schemaVersion":1,"a":3}')
    const storage = h.create()
    await storage.load<Settings>('k', opts())
    await storage.keepAside('k', 'changed')

    // as if never loaded: save needs a new load
    await expect(storage.save('k', { a: 9 })).rejects.toBeInstanceOf(StorageNotLoadedError)
    expect(existsSync(file('k.json'))).toBe(false)
    // the next load finds no file: defaults, writable
    const result = await storage.load<Settings>('k', opts())
    expect(result).toEqual({ data: { a: 0 }, readOnly: false })
    await storage.save('k', { a: 4 })
    expect(JSON.parse(await read('k.json'))).toEqual({ schemaVersion: 1, a: 4 })
  })

  it('F007_AC4_keepAsideRenameFailureLeavesFile', async () => {
    const original = '{"schemaVersion":1,"a":5}'
    await put('k.json', original)
    const failing = { on: true }
    const fs = makeFs({
      rename: (from, to) => {
        if (failing.on && from.endsWith('k.json')) return Promise.reject(fsError('EACCES'))
        return nodeStorageFs.rename(from, to)
      }
    })
    const storage = h.create({ fs })
    await storage.load<Settings>('k', opts())

    await expect(storage.keepAside('k', 'changed')).rejects.toMatchObject({ code: 'EACCES' })

    expect(await read('k.json')).toBe(original)
    expect(await listing()).toEqual(['k.json'])
    // the state is unchanged: save still works
    failing.on = false
    await storage.save('k', { a: 6 })
    expect(JSON.parse(await read('k.json'))).toEqual({ schemaVersion: 1, a: 6 })
  })

  it('F007_AC4_keepAsideRejectsWithoutFileOrBadLabel', async () => {
    const storage = h.create()
    await expect(storage.keepAside('k', 'changed')).rejects.toMatchObject({ code: 'ENOENT' })
    expect(await listing()).toEqual([])

    await put('k.json', '{"schemaVersion":1,"a":1}')
    await storage.load<Settings>('k', opts())
    for (const label of ['Changed', 'a-b', '', 'x1', 'ünï']) {
      await expect(storage.keepAside('k', label)).rejects.toBeInstanceOf(TypeError)
    }
    await expect(storage.keepAside('../k', 'changed')).rejects.toBeInstanceOf(InvalidStorageNameError)
    expect(await listing()).toEqual(['k.json'])
  })
})

describe('F-030 discard and restoreAside', () => {
  // wrong implementation caught: restoreAside that overwrites a present <name>.json, accepts a
  // name that isn't a kept-aside file of this name (or a path), or leaves the kept-aside copy behind
  it('F030_AC4_restoreAsideNeverReplacesAFile', async () => {
    const storage = h.create()
    await storage.load<Settings>('k', opts())
    await storage.save('k', { a: 1 })
    const original = await read('k.json')

    // a kept-aside file comes back under its own name, with its bytes
    const keptAs = await storage.keepAside('k', 'replaced')
    expect(await listing()).toEqual([keptAs])
    await storage.restoreAside('k', keptAs)
    expect(await listing()).toEqual(['k.json'])
    expect(await read('k.json')).toBe(original)

    // <name>.json present: rejects, both files keep their bytes
    const second = 'k.replaced-20261120-143005.json'
    await put(second, '{"schemaVersion":1,"a":2}')
    await expect(storage.restoreAside('k', second)).rejects.toBeDefined()
    expect(await read('k.json')).toBe(original)
    expect(await read(second)).toBe('{"schemaVersion":1,"a":2}')

    // not a kept-aside file of this name
    await storage.discard('k')
    for (const bad of ['k.json', 'j.replaced-20261120-143005.json', '../k.replaced-20261120-143005.json', 'k.Replaced-20261120-143005.json']) {
      await expect(storage.restoreAside('k', bad)).rejects.toBeDefined()
    }
    expect(await listing()).toEqual([second])

    // discard: an absent file is fine, and the state is forgotten (save needs a load again)
    await storage.discard('k')
    await put('k.json', '{"schemaVersion":1,"a":3}')
    await storage.discard('k')
    expect(await listing()).toEqual([second])
    await expect(storage.save('k', { a: 2 })).rejects.toBeInstanceOf(StorageNotLoadedError)
  })
})
