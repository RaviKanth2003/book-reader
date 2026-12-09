import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { memoryDataFs } from '../../../test-utils/memory-data-fs'
import { createStorage } from '../storage/storage'
import { createFreezableFs } from './data-fs'

const DIR = 'C:\\Users\\reader\\AppData\\Roaming\\BookReader'
const OPTIONS = { defaults: { theme: 'light' }, currentVersion: 1, migrations: {} }

describe('createFreezableFs', () => {
  it('F031_AC2_savesAfterFreezeAreDropped', async () => {
    const m = memoryDataFs({}, [DIR])
    const freezable = createFreezableFs(m.fs)
    const storage = createStorage({ dir: DIR, fs: freezable.fs, sleep: () => Promise.resolve() })
    const path = join(DIR, 'settings.json')

    await storage.load('settings', OPTIONS)
    await storage.save('settings', { theme: 'sepia' })
    expect(freezable.isFrozen()).toBe(false)
    expect(JSON.parse(m.read(path) ?? '{}')).toMatchObject({ schemaVersion: 1, theme: 'sepia' })
    const before = m.read(path)

    freezable.freeze()
    expect(freezable.isFrozen()).toBe(true)
    const opsBefore = m.ops.length
    // a save after the freeze resolves (the page is not told) and changes nothing on disk
    await expect(storage.save('settings', { theme: 'dark' })).resolves.toBeUndefined()
    expect(m.read(path)).toBe(before)
    expect(m.files().filter((p) => p.endsWith('.tmp'))).toEqual([])
    expect(m.files()).toEqual([path])
    // none of the mutating calls reached the disk
    expect(m.ops.length).toBe(opsBefore)

    // reads still work
    expect(await freezable.fs.readFile(path)).toBe(before)
    expect(await freezable.fs.exists(path)).toBe(true)
    // the other mutating calls are dropped too
    await freezable.fs.unlink(path)
    await freezable.fs.rename(path, join(DIR, 'other.json'))
    await freezable.fs.writeFileDurable(join(DIR, 'new.json'), 'x')
    await freezable.fs.copyFile(path, join(DIR, 'copy.json'))
    await freezable.fs.mkdir(join(DIR, 'sub'))
    expect(m.files()).toEqual([path])
    expect(m.read(path)).toBe(before)
  })

  // Catches: a thaw that only flips isFrozen but leaves writes dropped (or no thaw at all).
  it('F031_AC2_thawWritesAgainAfterAFreeze', async () => {
    const m = memoryDataFs({}, [DIR])
    const freezable = createFreezableFs(m.fs)
    const storage = createStorage({ dir: DIR, fs: freezable.fs, sleep: () => Promise.resolve() })
    const path = join(DIR, 'settings.json')
    await storage.load('settings', OPTIONS)

    freezable.freeze()
    await storage.save('settings', { theme: 'dark' })
    expect(m.read(path) ?? '').not.toContain('dark')

    freezable.thaw()
    expect(freezable.isFrozen()).toBe(false)
    await storage.save('settings', { theme: 'sepia' })
    expect(JSON.parse(m.read(path) ?? '{}')).toMatchObject({ theme: 'sepia' })
  })
})
