import { describe, expect, it, vi } from 'vitest'
import { nodeStorageFs, type StorageFs } from '../storage/storage-fs'
import { RENAME_RETRY_DELAYS_MS } from '../storage/storage'
import { ExportWriteError, reasonOf, writeExportFile } from './write-export-file'

const FOLDER = 'C:\\Docs'
const TARGET = `${FOLDER}\\book - highlights.md`
const TMP = `${TARGET}.tmp`

function codeError(code: string): Error {
  return Object.assign(new Error(code), { code })
}

/** An in-memory file system with hooks to make a step fail. */
function memoryFs(
  options: {
    files?: Record<string, string>
    folders?: string[]
    writeError?: Error
    renameErrors?: Error[]
    alwaysRenameError?: Error
  } = {}
) {
  const files = new Map(Object.entries(options.files ?? {}))
  const folders = new Set(options.folders ?? [FOLDER])
  const renameErrors = [...(options.renameErrors ?? [])]
  const fs: StorageFs = {
    ...nodeStorageFs,
    readFile: (path) => {
      const text = files.get(path)
      return text === undefined ? Promise.reject(codeError('ENOENT')) : Promise.resolve(text)
    },
    writeFileDurable: (path, text) => {
      const folder = path.slice(0, path.lastIndexOf('\\'))
      if (!folders.has(folder)) return Promise.reject(codeError('ENOENT'))
      if (options.writeError !== undefined) {
        files.set(path, text.slice(0, 3)) // a half-written file is left behind
        return Promise.reject(options.writeError)
      }
      files.set(path, text)
      return Promise.resolve()
    },
    rename: (from, to) => {
      const error = options.alwaysRenameError ?? renameErrors.shift()
      if (error !== undefined) return Promise.reject(error)
      const text = files.get(from)
      if (text === undefined) return Promise.reject(codeError('ENOENT'))
      files.delete(from)
      files.set(to, text)
      return Promise.resolve()
    },
    unlink: (path) => {
      files.delete(path)
      return Promise.resolve()
    },
    exists: (path) => Promise.resolve(files.has(path)),
    mkdir: vi.fn(() => Promise.resolve())
  }
  return { fs, files }
}

const noSleep = (): Promise<void> => Promise.resolve()

describe('writeExportFile', () => {
  it('F017_AC3_atomicWrite_successReplacesTheOldFileWithTheFullText', async () => {
    const { fs, files } = memoryFs({ files: { [TARGET]: 'OLD CONTENT' } })
    await writeExportFile(TARGET, 'NEW CONTENT\n', fs, noSleep)
    expect(files.get(TARGET)).toBe('NEW CONTENT\n')
    expect(files.has(TMP)).toBe(false)
  })

  it('F017_AC3_atomicWrite_failingWriteKeepsTheOldFileAndLeavesNoTmp', async () => {
    const { fs, files } = memoryFs({ files: { [TARGET]: 'OLD CONTENT' }, writeError: codeError('ENOSPC') })
    const result = writeExportFile(TARGET, 'NEW CONTENT\n', fs, noSleep)
    await expect(result).rejects.toBeInstanceOf(ExportWriteError)
    await expect(result).rejects.toMatchObject({ reason: 'disk-full' })
    expect(files.get(TARGET)).toBe('OLD CONTENT')
    expect(files.has(TMP)).toBe(false)
  })

  it('F017_AC3_atomicWrite_failingRenameKeepsTheOldFileAndLeavesNoTmp', async () => {
    const { fs, files } = memoryFs({ files: { [TARGET]: 'OLD CONTENT' }, renameErrors: [codeError('EACCES')] })
    await expect(writeExportFile(TARGET, 'NEW CONTENT\n', fs, noSleep)).rejects.toMatchObject({
      reason: 'folder-not-writable'
    })
    expect(files.get(TARGET)).toBe('OLD CONTENT')
    expect(files.has(TMP)).toBe(false)
  })

  it('F017_AC3_atomicWrite_retriesTheRenameWhileTheFileIsBusy', async () => {
    const sleep = vi.fn(noSleep)
    const { fs, files } = memoryFs({ files: { [TARGET]: 'OLD' }, renameErrors: [codeError('EPERM'), codeError('EBUSY')] })
    await writeExportFile(TARGET, 'NEW\n', fs, sleep)
    expect(files.get(TARGET)).toBe('NEW\n')
    expect(files.has(TMP)).toBe(false)
    expect(sleep.mock.calls.map((c) => (c as unknown[])[0])).toEqual([...RENAME_RETRY_DELAYS_MS].slice(0, 2))
  })

  it('F017_AC3_atomicWrite_aLockedFileGivesUpAfterTheRetries', async () => {
    const sleep = vi.fn(noSleep)
    const { fs, files } = memoryFs({ files: { [TARGET]: 'OLD' }, alwaysRenameError: codeError('EBUSY') })
    await expect(writeExportFile(TARGET, 'NEW\n', fs, sleep)).rejects.toMatchObject({ reason: 'file-locked' })
    expect(sleep).toHaveBeenCalledTimes(RENAME_RETRY_DELAYS_MS.length)
    expect(files.get(TARGET)).toBe('OLD')
    expect(files.has(TMP)).toBe(false)
  })

  it('F017_AC3_atomicWrite_aMissingFolderIsNotCreated', async () => {
    const { fs, files } = memoryFs({ folders: [] })
    await expect(writeExportFile(TARGET, 'NEW\n', fs, noSleep)).rejects.toMatchObject({
      reason: 'folder-not-writable'
    })
    expect(fs.mkdir).not.toHaveBeenCalled()
    expect([...files.keys()]).toEqual([])
  })
})

describe('reasonOf', () => {
  it.each([
    ['ENOENT', 'folder-not-writable'],
    ['ENOTDIR', 'folder-not-writable'],
    ['EACCES', 'folder-not-writable'],
    ['EISDIR', 'folder-not-writable'],
    ['EBUSY', 'file-locked'],
    ['EPERM', 'file-locked'],
    ['ENOSPC', 'disk-full'],
    ['EIO', 'other']
  ])('F017_AC3_failureReasons: %s -> %s', (code, reason) => {
    expect(reasonOf(codeError(code))).toBe(reason)
  })

  it('F017_AC3_failureReasons: anything without a code is "other"', () => {
    expect(reasonOf(new Error('boom'))).toBe('other')
    expect(reasonOf('text')).toBe('other')
    expect(reasonOf(undefined)).toBe('other')
  })
})
