import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { StorageNotice } from '../src/shared/ipc'
import { nodeStorageFs, type StorageFs } from '../src/main/storage/storage-fs'
import { createStorage, type StorageOptions } from '../src/main/storage/storage'

/** 2026-11-20 14:30:05 local time: names read `...-20261120-143005...`. */
export const FIXED_NOW = new Date(2026, 10, 20, 14, 30, 5)

export function fsError(code: string): NodeJS.ErrnoException {
  const error: NodeJS.ErrnoException = new Error(`${code}: simulated`)
  error.code = code
  return error
}

export interface TempFolder {
  dir: string
  cleanup(): Promise<void>
}

export async function makeTempFolder(): Promise<TempFolder> {
  const dir = await mkdtemp(join(tmpdir(), 'book-reader-storage-'))
  return { dir, cleanup: () => rm(dir, { recursive: true, force: true }) }
}

export function makeFs(overrides: Partial<StorageFs> = {}): StorageFs {
  return { ...nodeStorageFs, ...overrides }
}

export interface Harness {
  notices: StorageNotice[]
  sleeps: number[]
  create(options?: Partial<StorageOptions>): ReturnType<typeof createStorage>
}

/** A storage factory over `dir` with a recording notify and a recording, instant sleep. */
export function makeHarness(dir: string): Harness {
  const notices: StorageNotice[] = []
  const sleeps: number[] = []
  return {
    notices,
    sleeps,
    create: (options = {}) =>
      createStorage({
        dir,
        notify: (notice) => notices.push(notice),
        sleep: (ms) => {
          sleeps.push(ms)
          return Promise.resolve()
        },
        now: () => FIXED_NOW,
        ...options
      })
  }
}

/** A promise you settle by hand. */
export function deferred(): { promise: Promise<void>; resolve(): void } {
  let resolve!: () => void
  const promise = new Promise<void>((r) => {
    resolve = r
  })
  return { promise, resolve }
}
