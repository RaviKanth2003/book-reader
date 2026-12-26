import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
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
import { nodeStorageFs } from '../storage/storage-fs'
import { createSavedFile, type SavedFile } from './saved-file'
import type { FieldSpec, FieldSpecs } from './saved-fields'

interface Data {
  alpha: string
  beta: string
}
const text: FieldSpec<string> = {
  default: '',
  isValid: (value: unknown): value is string => typeof value === 'string'
}
const fields: FieldSpecs<Data> = { alpha: text, beta: text }

let tmp: TempFolder
let h: Harness
let warn: ReturnType<typeof vi.fn<(message: string) => void>>

const path = (): string => join(tmp.dir, 'settings.json')
const raw = (): Promise<string> => readFile(path(), 'utf8')
const put = (content: string): Promise<void> => writeFile(path(), content, 'utf8')

function make(storage = h.create()): SavedFile<Data> {
  return createSavedFile<Data>({
    storage,
    name: 'settings',
    currentVersion: 1,
    migrations: {},
    fields,
    rendererFields: ['alpha', 'beta'],
    log: { warn }
  })
}

beforeEach(async () => {
  tmp = await makeTempFolder()
  h = makeHarness(tmp.dir)
  warn = vi.fn<(message: string) => void>()
})
afterEach(async () => {
  await tmp.cleanup()
})

describe('createSavedFile', () => {
  it('F023_AC3_twoPatchesWithin10msBothSurviveRestart', async () => {
    const file = make()
    await file.load()
    // No await between: the second patch starts before the first save has finished.
    const first = file.patch({ alpha: '1' })
    const second = file.patch({ beta: '2' })
    await Promise.all([first, second])

    const restarted = make(makeHarness(tmp.dir).create())
    await restarted.load()
    expect(restarted.get().data).toEqual({ alpha: '1', beta: '2' })
    expect(JSON.parse(await raw())).toEqual({ schemaVersion: 1, alpha: '1', beta: '2' })
  })

  it('F023_AC3_invalidStoredFieldDefaultUnknownKeptLoggedWithoutValue', async () => {
    await put(JSON.stringify({ schemaVersion: 1, alpha: 424242, beta: 'x', z: { q: 1 } }))
    const file = make()
    await file.load()

    expect(file.get()).toEqual({ data: { alpha: '', beta: 'x' }, readOnly: false })
    expect(warn).toHaveBeenCalledTimes(1)
    const line = String(warn.mock.calls[0]?.[0])
    expect(line).toContain('settings.json')
    expect(line).toContain('alpha')
    expect(line).not.toContain('424242')

    await file.patch({ beta: 'y' })
    const saved = JSON.parse(await raw()) as Record<string, unknown>
    expect(saved['z']).toEqual({ q: 1 })
    expect(saved['beta']).toBe('y')
    expect(saved['schemaVersion']).toBe(1)
  })

  it('F023_AC3_invalidPatchRejectsTypeErrorChangesNothing', async () => {
    const file = make()
    await file.load()
    await file.patch({ alpha: 'keep' })
    const before = await raw()

    const bad = file.patch({ alpha: 987654 } as never)
    await expect(bad).rejects.toBeInstanceOf(TypeError)
    await expect(bad).rejects.toThrow(/alpha/)
    const message = await file.patch({ alpha: 987654 } as never).catch((e: unknown) => String(e))
    expect(message).not.toContain('987654')

    // A valid field next to an invalid one: all or nothing.
    await expect(file.patch({ beta: 'new', alpha: 5 } as never)).rejects.toBeInstanceOf(TypeError)
    // An unknown field too.
    await expect(file.patch({ nope: 'x' } as never)).rejects.toBeInstanceOf(TypeError)

    expect(file.get().data).toEqual({ alpha: 'keep', beta: '' })
    expect(await raw()).toBe(before)
  })

  it('F023_AC3_readOnlyPatchChangesMemoryOnly', async () => {
    await put(JSON.stringify({ schemaVersion: 2, alpha: 'old' }))
    const before = await raw()
    const file = make()
    await file.load()
    expect(file.get().readOnly).toBe(true)

    const result = await file.patch({ alpha: 'new' })

    expect(result.readOnly).toBe(true)
    expect(result.data.alpha).toBe('new')
    expect(file.get().data.alpha).toBe('new')
    expect(await raw()).toBe(before)
  })

  it('F023_AC3_failedSaveKeepsMemoryAndNextPatchSavesAll', async () => {
    let renames = 0
    const fs = makeFs({
      rename: (from, to) => {
        renames += 1
        if (renames === 1) return Promise.reject(fsError('EACCES'))
        return nodeStorageFs.rename(from, to)
      }
    })
    const file = make(h.create({ fs }))
    await file.load()

    // The failed save does not reject: the change stays in memory, F-000 sent save-failed.
    const first = await file.patch({ alpha: '1' })
    expect(first.data.alpha).toBe('1')
    expect(file.get().data.alpha).toBe('1')
    expect(h.notices.map((n) => n.kind)).toEqual(['save-failed'])
    expect(warn).toHaveBeenCalledTimes(1)
    expect(existsSync(path())).toBe(false)

    await file.patch({ beta: '2' })
    expect(JSON.parse(await raw())).toEqual({ schemaVersion: 1, alpha: '1', beta: '2' })
  })

  it('F023_AC3_flushWaitsForStartedSaves', async () => {
    const file = make()
    await file.load()
    void file.patch({ alpha: '1' })
    void file.patch({ beta: '2' })
    await file.flush()
    expect(JSON.parse(await raw())).toEqual({ schemaVersion: 1, alpha: '1', beta: '2' })
  })

  it('F023_AC3_getBeforeLoadThrows', () => {
    expect(() => make().get()).toThrow(Error)
  })
})

describe('F-007 rejectOnSaveFailure', () => {
  it('F007_AC6_rejectOnSaveFailureRestoresMemoryAndRejects', async () => {
    const failing = { on: false }
    const fs = makeFs({
      rename: (from, to) => {
        if (failing.on) return Promise.reject(fsError('EACCES'))
        return nodeStorageFs.rename(from, to)
      }
    })
    const file = make(h.create({ fs }))
    await file.load()
    await file.patch({ alpha: 'before' })
    const beforePatch = file.get()
    expect(warn).not.toHaveBeenCalled()

    failing.on = true
    const failed = file.patch({ alpha: 'lost', beta: 'lost too' }, { rejectOnSaveFailure: true })
    await expect(failed).rejects.toMatchObject({ name: 'StorageSaveError' })
    failing.on = false

    expect(file.get()).toEqual(beforePatch)
    expect(h.notices.map((n) => n.kind)).toEqual(['save-failed'])
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0]?.[0])).toContain("couldn't save")

    // the next patch saves without the failed change
    await file.patch({ beta: 'kept' }, { rejectOnSaveFailure: true })
    expect(JSON.parse(await raw())).toEqual({ schemaVersion: 1, alpha: 'before', beta: 'kept' })
    expect(file.get().data).toEqual({ alpha: 'before', beta: 'kept' })
  })

  it('F007_AC6_rejectOnSaveFailureReadOnlyRejectsWithoutChange', async () => {
    await put(JSON.stringify({ schemaVersion: 2, alpha: 'old' }))
    const before = await raw()
    const file = make()
    await file.load()
    expect(file.get().readOnly).toBe(true)

    await expect(file.patch({ alpha: 'new' }, { rejectOnSaveFailure: true })).rejects.toMatchObject({
      name: 'StorageReadOnlyError'
    })

    expect(file.get().data.alpha).toBe('old')
    expect(await raw()).toBe(before)
    expect(h.notices.map((n) => n.kind)).toEqual(['read-only'])
  })
})

describe('F-057 rejectOnSaveFailure beside another change', () => {
  // Catches: the failed shelf save putting memory back to before it, dropping a theme chosen while
  // it was pending; the refused shelf left on disk by the other patch's write.
  it('F057_AC9_failedStrictPatchKeepsOtherChange', async () => {
    const real = h.create()
    const reached = deferred()
    const release = deferred()
    let calls = 0
    // alpha plays the theme, beta the shelves: the first strict save of beta fails late
    const failing = {
      load: real.load.bind(real),
      save: (name: string, data: object): Promise<void> => {
        calls += 1
        if (calls !== 2) return real.save(name, data)
        reached.resolve()
        return release.promise.then(() => Promise.reject(fsError('EACCES')))
      }
    }
    const file = make(failing as never)
    await file.load()
    await file.patch({ alpha: 'light', beta: 'before' })

    const strict = file.patch({ beta: 'refused' }, { rejectOnSaveFailure: true })
    await reached.promise
    const other = file.patch({ alpha: 'dark' })
    release.resolve()
    await expect(strict).rejects.toThrow()
    await other
    await file.flush()

    expect(file.get().data).toEqual({ alpha: 'dark', beta: 'before' })
    expect(JSON.parse(await raw())).toEqual({ schemaVersion: 1, alpha: 'dark', beta: 'before' })
  })
})
