// A fake file system for the library scan (F-011): a flat map of absolute path → kind. Case and
// slash insensitive like Windows. `entries` may be changed between calls; `state.hold` makes every
// readdir that starts while it is set wait for it (to overlap two scans).
import { win32 } from 'node:path'

export type FakeKind = 'file' | 'dir' | 'link-dir' | 'link-file'

export interface ScanEntryStatLike {
  isFile(): boolean
  isDirectory(): boolean
  isSymbolicLink(): boolean
}

/** The same shape as ScanFs in main/library/library-scan.ts. */
export interface FakeScanFs {
  realpath(path: string): Promise<string>
  readdir(path: string): Promise<string[]>
  lstat(path: string): Promise<ScanEntryStatLike>
}

export const normKey = (path: string): string => win32.resolve(path).toLowerCase()

const fsError = (code: string): Error => Object.assign(new Error(code), { code })

export function createFakeScanFs(
  entries: Record<string, FakeKind>,
  failures: { realpath?: string[]; readdir?: string[] } = {}
) {
  const state: { hold: Promise<void> | null } = { hold: null }
  const calls = { realpath: [] as string[], readdir: [] as string[], lstat: [] as string[] }

  const index = (): { kinds: Map<string, { name: string; kind: FakeKind }>; dirs: Map<string, string> } => {
    const kinds = new Map<string, { name: string; kind: FakeKind }>()
    // implied folders (the ancestors of an entry), with the spelling first seen
    const dirs = new Map<string, string>()
    for (const [path, kind] of Object.entries(entries)) {
      kinds.set(normKey(path), { name: win32.basename(path), kind })
      let parent = win32.dirname(path)
      while (parent !== win32.dirname(parent)) {
        if (!dirs.has(normKey(parent))) dirs.set(normKey(parent), win32.basename(parent))
        parent = win32.dirname(parent)
      }
      if (!dirs.has(normKey(parent))) dirs.set(normKey(parent), parent)
    }
    return { kinds, dirs }
  }
  const noRealpath = new Set((failures.realpath ?? []).map(normKey))
  const noReaddir = new Set((failures.readdir ?? []).map(normKey))

  const fs: FakeScanFs = {
    realpath: (path) => {
      calls.realpath.push(path)
      return noRealpath.has(normKey(path)) ? Promise.reject(fsError('ENOENT')) : Promise.resolve(win32.resolve(path))
    },
    readdir: async (path) => {
      calls.readdir.push(path)
      if (state.hold !== null) await state.hold
      const key = normKey(path)
      if (noReaddir.has(key)) throw fsError('EPERM')
      const { kinds, dirs } = index()
      const kind = kinds.get(key)?.kind
      if (!dirs.has(key) && kind !== 'dir' && kind !== 'link-dir') throw fsError('ENOENT')
      const children = new Map<string, string>()
      for (const [child, value] of kinds) if (win32.dirname(child) === key) children.set(child, value.name)
      for (const [child, name] of dirs) {
        if (child !== key && win32.dirname(child) === key && !children.has(child)) children.set(child, name)
      }
      return [...children.values()]
    },
    lstat: (path) => {
      calls.lstat.push(path)
      const key = normKey(path)
      const { kinds, dirs } = index()
      const kind: FakeKind | undefined = kinds.get(key)?.kind ?? (dirs.has(key) ? 'dir' : undefined)
      if (kind === undefined) return Promise.reject(fsError('ENOENT'))
      return Promise.resolve({
        isFile: () => kind === 'file',
        isDirectory: () => kind === 'dir' || kind === 'link-dir',
        isSymbolicLink: () => kind === 'link-dir' || kind === 'link-file'
      })
    }
  }
  return { fs, calls, entries, state }
}
