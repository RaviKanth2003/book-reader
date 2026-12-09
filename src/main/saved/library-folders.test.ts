import { describe, expect, it, vi } from 'vitest'
import { savedGet, savedPatch, type SavedIpcDeps } from '../ipc/saved-ipc'
import { createAppSavedFiles } from './app-files'
import { folderKey, libraryFoldersField, MAX_LIBRARY_FOLDERS } from './library-folders'

const folders = (count: number): string[] => Array.from({ length: count }, (_, i) => `D:\\Books${i}`)

describe('libraryFoldersField', () => {
  it('F011_AC1_libraryFoldersFieldRules', async () => {
    expect(MAX_LIBRARY_FOLDERS).toBe(20)
    expect(libraryFoldersField.default).toEqual([])

    // Valid lists (drive paths, UNC paths, empty, exactly 20, exactly 32,767 characters).
    expect(libraryFoldersField.isValid([])).toBe(true)
    expect(libraryFoldersField.isValid(['D:\\Books'])).toBe(true)
    expect(libraryFoldersField.isValid(['D:\\Books', 'E:\\Scans', '\\\\server\\share\\pdfs'])).toBe(true)
    expect(libraryFoldersField.isValid(folders(20))).toBe(true)
    expect(libraryFoldersField.isValid([`D:\\${'a'.repeat(32_764)}`])).toBe(true)

    const invalid: Array<[string, unknown]> = [
      ['21 entries', folders(21)],
      ['a relative path', ['Books\\sub']],
      ['a drive-relative path', ['D:Books']],
      ['a rooted path without a drive', ['\\Books']],
      ['a NUL', ['D:\\Bo\0oks']],
      ['32,768 characters', [`D:\\${'a'.repeat(32_765)}`]],
      ['a non-string entry', ['D:\\Books', 42]],
      ['null entry', [null]],
      ['an empty string', ['']],
      ['two spellings of one folder', ['D:\\Books', 'd:/books/']],
      ['two spellings with a trailing slash', ['D:\\Books\\', 'D:\\books']],
      ['a string instead of a list', 'D:\\Books'],
      ['an object', { 0: 'D:\\Books' }],
      ['null', null],
      ['undefined', undefined]
    ]
    for (const [label, value] of invalid) expect(libraryFoldersField.isValid(value), label).toBe(false)

    // Through a saved file: an invalid stored list falls back to [] and the warning names the field.
    const warn = vi.fn<(message: string) => void>()
    const storage = {
      load: vi.fn(() =>
        Promise.resolve({ data: { libraryFolders: ['D:\\Books', 'd:/books/'] }, readOnly: false })
      ),
      save: vi.fn(() => Promise.resolve())
    }
    const files = createAppSavedFiles({
      storage: storage as never,
      log: { info: vi.fn(), warn, error: vi.fn() },
      testMode: false
    })
    await files.settings.load()
    expect((files.settings.get().data as unknown as { libraryFolders: string[] }).libraryFolders).toEqual([])
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0]?.[0])).toContain('libraryFolders')
    expect(String(warn.mock.calls[0]?.[0])).not.toContain('Books')
  })

  it('F011_AC1_folderKeyIsResolvedLowerCaseWithoutTrailingSeparator', () => {
    expect(folderKey('D:\\Books')).toBe('d:\\books')
    expect(folderKey('d:/books/')).toBe('d:\\books')
    expect(folderKey('D:\\Books\\')).toBe(folderKey('D:\\Books'))
    expect(folderKey('D:\\Books\\sub\\..')).toBe('d:\\books')
    expect(folderKey('D:\\')).toBe('d:\\')
    expect(folderKey('D:\\Books')).not.toBe(folderKey('D:\\Books2'))
    // Unicode NFC
    expect(folderKey('D:\\caf\u00e9')).toBe(folderKey('D:\\cafe\u0301'))
  })
})

describe('libraryFolders and the page', () => {
  async function setup() {
    const warn = vi.fn<(message: string) => void>()
    const stored = { libraryFolders: ['D:\\Books'], theme: 'dark' }
    const save = vi.fn<(name: string, data: object) => Promise<void>>(() => Promise.resolve())
    const storage = {
      load: vi.fn((name: string) =>
        Promise.resolve({ data: structuredClone(name === 'settings' ? stored : {}), readOnly: false })
      ),
      save
    }
    const files = createAppSavedFiles({
      storage: storage as never,
      log: { info: vi.fn(), warn, error: vi.fn() },
      testMode: false
    })
    await Promise.all([files.settings.load(), files.session.load()])
    const deps: SavedIpcDeps = { files, log: { warn } }
    return { files, deps, warn, save }
  }

  it('F011_AC5_libraryFoldersNotWritableByThePage', async () => {
    const { files, deps, warn, save } = await setup()
    const before = files.settings.get()
    for (const value of [['E:\\Scans'], [], 'E:\\Scans', null]) {
      await expect(savedPatch(deps, 'settings', { libraryFolders: value })).rejects.toBeInstanceOf(Error)
    }
    // memory and disk unchanged
    expect(files.settings.get()).toEqual(before)
    expect(save).not.toHaveBeenCalled()
    // one [saved] line each, with the file, the field and the reason, never the value
    expect(warn).toHaveBeenCalledTimes(4)
    for (const call of warn.mock.calls) {
      const line = String(call[0])
      expect(line).toContain('[saved]')
      expect(line).toContain('settings.json')
      expect(line).toContain('libraryFolders')
      expect(line).toContain('not-writable')
      expect(line).not.toContain('Scans')
    }
    // the page never sees the field
    const view = savedGet(deps, 'settings')
    expect(Object.keys(view.data)).not.toContain('libraryFolders')
    expect(JSON.stringify(view)).not.toContain('Books')
    // control: main's own patch works and is saved with the field
    await files.settings.patch({ libraryFolders: ['E:\\Scans'] } as never)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0]?.[1]).toMatchObject({ libraryFolders: ['E:\\Scans'], theme: 'dark' })
  })
})
