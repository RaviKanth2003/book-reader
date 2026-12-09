// An in-memory DataFs (F-031's port: StorageFs + readdir, rmdir, size) with the failure modes the
// restore tests need: a crash (the operation never answers, as if the process died), a failing
// operation, and a log of every mutating call. Behaves like node's fs where it matters: a write
// or rename needs its folder, `unlink` of a missing file rejects with ENOENT, `rmdir` of a folder
// with anything in it rejects with ENOTEMPTY, a rename replaces its target.
import { dirname, normalize } from 'node:path'
import type { DataFs } from '../src/main/data/data-fs'

export type OpKind = 'writeFileDurable' | 'rename' | 'copyFile' | 'unlink' | 'mkdir' | 'rmdir'

export interface Op {
  kind: OpKind
  path: string
  to?: string
}

export function fsError(code: string): NodeJS.ErrnoException {
  return Object.assign(new Error(`${code}: simulated`), { code })
}

export interface MemoryDataFs {
  fs: DataFs
  /** Every mutating call so far, in order (also the ones that failed or never answered). */
  ops: Op[]
  /** A file's text, or undefined. */
  read(path: string): string | undefined
  /** Creates the file (and its folders) without being an operation. */
  put(path: string, text: string): void
  /** Every file path now, sorted. */
  files(): string[]
  /** path → text of every file now. */
  snapshot(): Record<string, string>
  /** The names (not paths) directly inside a folder, sorted. */
  list(folder: string): string[]
  /** Whatever returns an Error here is thrown instead of doing the operation. Cleared with null. */
  failWhen(rule: ((op: Op) => Error | undefined) | null): void
  /**
   * The operation number `index` (1-based, counting mutating operations from now on) never
   * answers: 'before' = it does not touch the files, 'after' = it is applied, then the process
   * "dies". Every later call hangs too. `crashed` resolves when it happens.
   */
  crashAt(index: number, mode: 'before' | 'after'): { crashed: Promise<void> }
  /** How many mutating operations ran since the last `crashAt` or the start. */
  opCount(): number
}

export function memoryDataFs(initial: Record<string, string> = {}, folders: string[] = []): MemoryDataFs {
  const key = (path: string): string => normalize(path)
  const files = new Map<string, string>()
  const dirs = new Set<string>()
  const ops: Op[] = []
  let rule: ((op: Op) => Error | undefined) | null = null
  let count = 0
  let crash: { index: number; mode: 'before' | 'after'; resolve(): void } | null = null
  let dead = false

  const makeDirs = (folder: string): void => {
    let current = key(folder)
    for (;;) {
      if (dirs.has(current)) return
      dirs.add(current)
      const parent = dirname(current)
      if (parent === current) return
      current = parent
    }
  }
  const put = (path: string, text: string): void => {
    makeDirs(dirname(key(path)))
    files.set(key(path), text)
  }
  for (const folder of folders) makeDirs(folder)
  for (const [path, text] of Object.entries(initial)) put(path, text)

  const never = (): Promise<never> => new Promise<never>(() => undefined)

  /** Runs a mutating operation through the failure rules. */
  function mutate<T>(op: Op, apply: () => T): Promise<T> {
    if (dead) return never()
    ops.push(op)
    count += 1
    if (crash !== null && count === crash.index) {
      dead = true
      if (crash.mode === 'after') apply()
      crash.resolve()
      return never()
    }
    const error = rule?.(op)
    if (error !== undefined) return Promise.reject(error)
    try {
      return Promise.resolve(apply())
    } catch (caught) {
      return Promise.reject(caught as Error)
    }
  }
  const needFolder = (path: string): void => {
    if (!dirs.has(dirname(key(path)))) throw fsError('ENOENT')
  }
  const children = (folder: string): string[] => {
    const base = key(folder)
    const names = new Set<string>()
    for (const path of [...files.keys(), ...dirs]) {
      if (path !== base && dirname(path) === base) names.add(path.slice(base.length).replace(/^[\\/]+/, ''))
    }
    return [...names].sort()
  }

  const fs: DataFs = {
    readFile: (path) => {
      if (dead) return never()
      const text = files.get(key(path))
      return text === undefined ? Promise.reject(fsError('ENOENT')) : Promise.resolve(text)
    },
    writeFileDurable: (path, text) =>
      mutate({ kind: 'writeFileDurable', path }, () => {
        needFolder(path)
        files.set(key(path), text)
      }),
    rename: (from, to) =>
      mutate({ kind: 'rename', path: from, to }, () => {
        const text = files.get(key(from))
        if (text === undefined) throw fsError('ENOENT')
        needFolder(to)
        files.delete(key(from))
        files.set(key(to), text)
      }),
    copyFile: (from, to) =>
      mutate({ kind: 'copyFile', path: from, to }, () => {
        const text = files.get(key(from))
        if (text === undefined) throw fsError('ENOENT')
        needFolder(to)
        if (files.has(key(to))) throw fsError('EEXIST')
        files.set(key(to), text)
      }),
    exists: (path) => {
      if (dead) return never()
      return Promise.resolve(files.has(key(path)) || dirs.has(key(path)))
    },
    unlink: (path) =>
      mutate({ kind: 'unlink', path }, () => {
        if (!files.delete(key(path))) throw fsError('ENOENT')
      }),
    mkdir: (path) =>
      mutate({ kind: 'mkdir', path }, () => {
        makeDirs(path)
      }),
    rmdir: (path) =>
      mutate({ kind: 'rmdir', path }, () => {
        if (!dirs.has(key(path))) throw fsError('ENOENT')
        if (children(path).length > 0) throw fsError('ENOTEMPTY')
        dirs.delete(key(path))
      }),
    readdir: (path) => {
      if (dead) return never()
      return Promise.resolve(dirs.has(key(path)) ? children(path) : [])
    },
    size: (path) => {
      if (dead) return never()
      const text = files.get(key(path))
      return Promise.resolve(text === undefined ? null : Buffer.byteLength(text, 'utf8'))
    }
  }

  return {
    fs,
    ops,
    read: (path) => files.get(key(path)),
    put,
    files: () => [...files.keys()].sort(),
    snapshot: () => Object.fromEntries([...files.entries()].sort(([a], [b]) => (a < b ? -1 : 1))),
    list: (folder) => children(folder),
    failWhen: (next) => {
      rule = next
    },
    crashAt: (index, mode) => {
      count = 0
      dead = false
      let resolve!: () => void
      const crashed = new Promise<void>((r) => {
        resolve = r
      })
      crash = { index, mode, resolve }
      return { crashed }
    },
    opCount: () => count
  }
}
