import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { OcrPage } from '../../shared/ipc'
import { createOcrCache, OcrCacheWriteError } from './ocr-cache'

const DIR = 'C:\\Users\\reader\\AppData\\BookReader\\ocr'
const KEY = '0123456789abcdef0123456789abcdef'
const FOLDER = join(DIR, KEY)
const FILE = join(FOLDER, 'page-2.json')

const page = {
  format: 1,
  lang: 'eng',
  engine: 'tesseract.js 7.0.0',
  book: { fingerprint: 'abc123', pageCount: 4, fileSize: 120_000 },
  page: 2,
  lines: [{ words: [{ text: 'Hello', rect: [10, 10, 50, 30], conf: 90 }] }],
  createdAt: '2026-11-26T10:00:00.000Z'
} as unknown as OcrPage

function codeError(code: string): Error {
  return Object.assign(new Error(`${code}: simulated`), { code })
}

/** An in-memory file system that records every call; the delete calls are there to be caught. */
function fakeFs(options: { mkdirError?: Error; writeError?: Error } = {}) {
  const calls: string[] = []
  const files = new Map<string, string>()
  const fs = {
    mkdir: (path: string) => {
      calls.push(`mkdir ${path}`)
      return options.mkdirError === undefined ? Promise.resolve(undefined) : Promise.reject(options.mkdirError)
    },
    readdir: () => Promise.resolve([] as string[]),
    stat: () => Promise.reject(codeError('ENOENT')),
    readFile: () => Promise.reject(codeError('ENOENT')),
    writeFileDurable: (path: string, text: string) => {
      calls.push(`write ${path}`)
      if (options.writeError !== undefined) return Promise.reject(options.writeError)
      files.set(path, text)
      return Promise.resolve()
    },
    rename: (from: string, to: string) => {
      calls.push(`rename ${from} -> ${to}`)
      const text = files.get(from)
      if (text === undefined) return Promise.reject(codeError('ENOENT'))
      files.delete(from)
      files.set(to, text)
      return Promise.resolve()
    },
    // Not part of the cache's file system: any of these being called is a deletion.
    unlink: () => {
      calls.push('DELETE unlink')
      return Promise.resolve()
    },
    rm: () => {
      calls.push('DELETE rm')
      return Promise.resolve()
    },
    rmdir: () => {
      calls.push('DELETE rmdir')
      return Promise.resolve()
    }
  }
  return { fs, calls, files }
}

async function failureOf(run: () => Promise<void>): Promise<unknown> {
  try {
    await run()
    return null
  } catch (error) {
    return error
  }
}

describe('ocr cache save', () => {
  it('F019_AC3_cacheWriteFailureRejectsDeletesNothing', async () => {
    // `ocr\<key>` is a file: mkdir fails with ENOTDIR.
    const blocked = fakeFs({ mkdirError: codeError('ENOTDIR') })
    const failure = await failureOf(() => createOcrCache({ dir: DIR, fs: blocked.fs }).save(KEY, 2, page))
    expect(failure).toBeInstanceOf(OcrCacheWriteError)
    expect(blocked.calls.some((call) => call.startsWith('DELETE'))).toBe(false)
    expect(blocked.calls.some((call) => call.startsWith('write'))).toBe(false)
    expect(blocked.files.size).toBe(0)

    // A failed write rejects the same way and deletes nothing (no tidying up of the folder).
    const full = fakeFs({ writeError: codeError('ENOSPC') })
    const failed = await failureOf(() => createOcrCache({ dir: DIR, fs: full.fs }).save(KEY, 2, page))
    expect(failed).toBeInstanceOf(OcrCacheWriteError)
    expect(full.calls.some((call) => call.startsWith('DELETE'))).toBe(false)
    expect(full.files.has(FILE)).toBe(false)
  })

  it('F019_AC3_cacheSaveWritesTmpThenRenames', async () => {
    const { fs, calls, files } = fakeFs()
    await createOcrCache({ dir: DIR, fs }).save(KEY, 2, page)
    expect(calls).toEqual([`mkdir ${FOLDER}`, `write ${FILE}.tmp`, `rename ${FILE}.tmp -> ${FILE}`])
    expect(JSON.parse(files.get(FILE) ?? 'null')).toEqual(page)
    expect(files.has(`${FILE}.tmp`)).toBe(false)
  })
})
