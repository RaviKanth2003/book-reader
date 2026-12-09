// The library folder scan (F-011, release doc open question 1). Pure apart from the injected file
// system, so every rule has a unit test with a fake one.
//
//   roots (list order) ─► realpath(root) ─► walk (entries in collator order, depth ≤ 5)
//        │                                     │ lstat every entry: a link or junction is skipped,
//        │                                     │ hidden/system folder names are skipped
//        │                                     ▼
//        └─ realpath/readdir fails ─► 'unreachable'   .pdf regular file ─► dedupe by book key
//                                                     (first spelling wins; 5,001st sets truncated)
//
// The book key is computed from the root's real path plus the relative path, so a scan of 5,000
// books needs one async realpath per root instead of a sync one per book (plan, conflicts).
import { win32 } from 'node:path'
import type { LibraryFolder } from '../../shared/ipc'
import { bookKeyFromNormalized, normalizeBookPath } from '../highlights/book-key'

export interface ScanEntryStat {
  isFile(): boolean
  isDirectory(): boolean
  isSymbolicLink(): boolean
}
export interface ScanFs {
  /** Used for the roots only. */
  realpath(path: string): Promise<string>
  /** Entry names. */
  readdir(path: string): Promise<string[]>
  lstat(path: string): Promise<ScanEntryStat>
}
export interface ScannedBook {
  path: string
  fileName: string
  /** The dedupe key: `keyOf(real root + relative path)` (F-007's book key by default). */
  key: string
}
export interface ScanResult {
  folders: LibraryFolder[]
  books: ScannedBook[]
  truncated: boolean
}

export const SCAN_LIMITS = { maxDepth: 5, maxBooks: 5000 } as const
/** lstat calls in flight at once within one folder. */
const LSTAT_BATCH = 64

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** Folders the walk never enters: names starting with '.', the recycle bin, system restore data. */
export function isSkippedFolder(name: string): boolean {
  const lower = name.toLowerCase()
  return name.startsWith('.') || lower === '$recycle.bin' || lower === 'system volume information'
}

const titleOf = (fileName: string): string => fileName.replace(/\.pdf$/i, '')

/**
 * By title (the file name without `.pdf`), case-insensitive and with numbers in natural order;
 * ties by full path. Returns a new array.
 */
export function sortBooks<T extends { fileName: string; path: string }>(books: readonly T[]): T[] {
  return [...books].sort((a, b) => {
    const byTitle = collator.compare(titleOf(a.fileName), titleOf(b.fileName))
    if (byTitle !== 0) return byTitle
    const byPath = collator.compare(a.path, b.path)
    if (byPath !== 0) return byPath
    return a.path < b.path ? -1 : a.path > b.path ? 1 : 0
  })
}

const identity = (path: string): string => path
const defaultKeyOf = (realPath: string): string => bookKeyFromNormalized(normalizeBookPath(realPath, identity))

async function lstatAll(fs: ScanFs, paths: readonly string[]): Promise<Array<ScanEntryStat | null>> {
  const stats: Array<ScanEntryStat | null> = []
  for (let i = 0; i < paths.length; i += LSTAT_BATCH) {
    const batch = paths.slice(i, i + LSTAT_BATCH)
    stats.push(...(await Promise.all(batch.map((path) => fs.lstat(path).catch(() => null)))))
  }
  return stats
}

/**
 * Scans `roots` in list order. A root whose realpath or readdir fails is 'unreachable'; a subfolder
 * that can't be listed is skipped silently. Books are `.pdf` (any case) regular files; links and
 * junctions (by lstat) are never followed or listed, though a root itself may be one (the reader
 * chose it). `book.path` is the root as stored joined with the relative path. Sorted with sortBooks.
 */
export async function scanLibrary(
  roots: readonly string[],
  fs: ScanFs,
  options: { maxDepth?: number; maxBooks?: number; keyOf?: (realPath: string) => string } = {}
): Promise<ScanResult> {
  const maxDepth = options.maxDepth ?? SCAN_LIMITS.maxDepth
  const maxBooks = options.maxBooks ?? SCAN_LIMITS.maxBooks
  const keyOf = options.keyOf ?? defaultKeyOf

  const folders: LibraryFolder[] = []
  const books: ScannedBook[] = []
  const keys = new Set<string>()
  let truncated = false

  /** Walks one folder's entries (`names`); `relative` is '' for the root. Stops once `truncated`. */
  async function walk(root: string, realRoot: string, relative: string, depth: number, names: string[]): Promise<void> {
    const sorted = [...names].sort((a, b) => collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0))
    const stats = await lstatAll(
      fs,
      sorted.map((name) => win32.join(realRoot, relative, name))
    )
    for (let i = 0; i < sorted.length && !truncated; i += 1) {
      const name = sorted[i] as string
      const stat = stats[i]
      if (stat === null || stat === undefined || stat.isSymbolicLink()) continue
      const childRelative = relative === '' ? name : win32.join(relative, name)
      if (stat.isDirectory()) {
        if (depth + 1 > maxDepth || isSkippedFolder(name)) continue
        let children: string[]
        try {
          children = await fs.readdir(win32.join(realRoot, childRelative))
        } catch {
          continue
        }
        await walk(root, realRoot, childRelative, depth + 1, children)
      } else if (stat.isFile() && /\.pdf$/i.test(name)) {
        const key = keyOf(win32.join(realRoot, childRelative))
        if (keys.has(key)) continue
        if (books.length >= maxBooks) {
          truncated = true
          return
        }
        keys.add(key)
        books.push({ path: win32.join(root, childRelative), fileName: name, key })
      }
    }
  }

  for (const root of roots) {
    let realRoot: string
    let names: string[]
    try {
      realRoot = await fs.realpath(root)
      names = await fs.readdir(realRoot)
    } catch {
      folders.push({ path: root, status: 'unreachable' })
      continue
    }
    folders.push({ path: root, status: 'ok' })
    if (!truncated) await walk(root, realRoot, '', 0, names)
  }

  return { folders, books: sortBooks(books), truncated }
}
