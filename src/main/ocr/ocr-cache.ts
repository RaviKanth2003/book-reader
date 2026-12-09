// The OCR cache folder (F-019): `<storage dir>\ocr\<key>\page-<n>.json`, one file per recognized
// page. Main builds every name (the key is checked by index.ts, the page is a number), reads at
// most 1 MB per file, and writes each file atomically (tmp, flush, rename with F-000's retry).
// It never deletes anything: a failed write leaves the folder as it was (at most a `.tmp`).
import { mkdir, readdir, readFile, rename, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { OcrPage } from '../../shared/ipc'
import { RENAME_RETRY_DELAYS_MS } from '../storage/storage'
import { errorCode, nodeStorageFs } from '../storage/storage-fs'
import { OCR_FILE_PATTERN, OCR_LIMITS, ocrFileName } from './ocr-rules'

/** The node:fs subset the cache uses; tests pass fakes. */
export interface OcrCacheFs {
  /** Creates the folder and any missing parents. */
  mkdir(path: string): Promise<unknown>
  readdir(path: string): Promise<string[]>
  stat(path: string): Promise<{ size: number }>
  /** UTF-8. */
  readFile(path: string): Promise<string>
  /** Writes the whole file and flushes it to disk before resolving. */
  writeFileDurable(path: string, text: string): Promise<void>
  rename(from: string, to: string): Promise<void>
}

export const nodeOcrCacheFs: OcrCacheFs = {
  mkdir: (path) => mkdir(path, { recursive: true }),
  readdir: (path) => readdir(path),
  stat: (path) => stat(path),
  readFile: (path) => readFile(path, 'utf8'),
  writeFileDurable: (path, text) => nodeStorageFs.writeFileDurable(path, text),
  rename: (from, to) => rename(from, to)
}

/** The cache file couldn't be written (the folder is blocked, the disk is full, …). */
export class OcrCacheWriteError extends Error {
  constructor(options?: { cause?: unknown }) {
    super("The OCR cache couldn't be written.", options)
    this.name = 'OcrCacheWriteError'
  }
}

export interface OcrCache {
  /** The pages with a `page-<n>.json`, ascending; [] when the folder is missing or unreadable. */
  pages(key: string): Promise<number[]>
  /** The file's text; null when missing, unreadable or over 1 MB (checked before reading). */
  read(key: string, page: number): Promise<string | null>
  /** mkdir, write `page-<n>.json.tmp`, rename. Rejects OcrCacheWriteError; never deletes anything. */
  save(key: string, page: number, file: OcrPage): Promise<void>
}

/** Windows reports a file briefly locked by antivirus, indexing or sync tools as EPERM or EBUSY. */
const RETRYABLE_RENAME_CODES = new Set(['EPERM', 'EBUSY'])

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

export function createOcrCache(deps: {
  dir: string
  fs?: OcrCacheFs
  sleep?: (ms: number) => Promise<void>
}): OcrCache {
  const fs = deps.fs ?? nodeOcrCacheFs
  const sleep = deps.sleep ?? defaultSleep
  const folderOf = (key: string): string => join(deps.dir, key)

  async function renameWithRetry(from: string, to: string): Promise<void> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        await fs.rename(from, to)
        return
      } catch (error) {
        const code = errorCode(error)
        const delay = RENAME_RETRY_DELAYS_MS[attempt]
        if (code === undefined || !RETRYABLE_RENAME_CODES.has(code) || delay === undefined) throw error
        await sleep(delay)
      }
    }
  }

  return {
    async pages(key) {
      let names: string[]
      try {
        names = await fs.readdir(folderOf(key))
      } catch {
        return []
      }
      const pages: number[] = []
      for (const name of names) {
        const match = OCR_FILE_PATTERN.exec(name)
        if (match !== null) pages.push(Number(match[1]))
      }
      return pages.sort((a, b) => a - b)
    },

    async read(key, page) {
      const path = join(folderOf(key), ocrFileName(page))
      try {
        if ((await fs.stat(path)).size > OCR_LIMITS.maxBytes) return null
        return await fs.readFile(path)
      } catch {
        return null
      }
    },

    async save(key, page, file) {
      const folder = folderOf(key)
      const target = join(folder, ocrFileName(page))
      try {
        await fs.mkdir(folder)
        await fs.writeFileDurable(`${target}.tmp`, JSON.stringify(file))
        await renameWithRetry(`${target}.tmp`, target)
      } catch (error) {
        throw new OcrCacheWriteError({ cause: error })
      }
    }
  }
}
