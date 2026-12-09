// Test mode only (BOOK_READER_E2E=1): lets the F-002 render harness read fixture PDFs.
// Until F-001 brings the real open flow, this is how e2e tests get a book's bytes. The renderer
// gets bytes, never a path it could open itself.
import { ipcMain, type BrowserWindow } from 'electron'
import { realpathSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { TestReadPdfResult } from '../../shared/e2e'
import { IpcChannel } from '../../shared/ipc'

const MAX_PATH_LENGTH = 1024
const MAX_FILE_BYTES = 256 * 1024 * 1024

/**
 * `path` with every symlink and junction resolved. A part that doesn't exist yet is kept as
 * written on top of its nearest existing parent, so a missing file still validates and then
 * fails as `unreadable`, as before. Null if a link can't be resolved (a loop, no access).
 */
function resolveLinks(path: string): string | null {
  const missing: string[] = []
  let current = resolve(path)
  for (;;) {
    try {
      return join(realpathSync.native(current), ...missing)
    } catch (error) {
      const code = error instanceof Error && 'code' in error ? error.code : undefined
      if (code !== 'ENOENT' && code !== 'ENOTDIR') return null
      const parent = dirname(current)
      // Nothing on the way up exists (for example another drive): there is no link to follow.
      if (parent === current) return resolve(path)
      missing.unshift(basename(current))
      current = parent
    }
  }
}

/** True if `target` is strictly inside `root` (both absolute): no `..` escape, same drive. */
function isInside(root: string, target: string): boolean {
  const rel = relative(root, target)
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

/**
 * The real absolute path (links resolved), or null unless `input` is a string of at most 1024
 * characters, an absolute path, ends in .pdf (any case), and is inside `fixturesRoot` once both
 * are resolved: no `..` escape, same drive, and no symlink or junction leading outside.
 *
 * The path is checked as text first, with no I/O, so a UNC path (`\\host\share\x.pdf`), another
 * drive or a `..` escape is refused without touching the disk or the network (opening a UNC path
 * would be an SMB call, and a synchronous one could freeze the main process). Only a path that
 * passes has its links resolved, and is then checked again.
 */
export function validateTestPdfPath(input: unknown, fixturesRoot: string): string | null {
  if (typeof input !== 'string' || input.length > MAX_PATH_LENGTH) return null
  if (!isAbsolute(input) || !/\.pdf$/i.test(input)) return null
  if (!isInside(resolve(fixturesRoot), resolve(input))) return null
  const root = resolveLinks(fixturesRoot)
  const target = resolveLinks(input)
  if (root === null || target === null) return null
  return isInside(root, target) ? target : null
}

/** Registers the `test:read-pdf` handler for this window's page only; returns its cleanup. */
export function registerTestReadPdf(win: BrowserWindow, fixturesRoot: string): () => void {
  const contents = win.webContents
  ipcMain.handle(IpcChannel.testReadPdf, async (event, input: unknown): Promise<TestReadPdfResult> => {
    const path = event.sender === contents ? validateTestPdfPath(input, fixturesRoot) : null
    if (path === null) return { ok: false, reason: 'invalid-path' }
    try {
      const info = await stat(path)
      if (!info.isFile() || info.size > MAX_FILE_BYTES) return { ok: false, reason: 'unreadable' }
      return { ok: true, bytes: new Uint8Array(await readFile(path)) }
    } catch {
      return { ok: false, reason: 'unreadable' }
    }
  })
  return () => ipcMain.removeHandler(IpcChannel.testReadPdf)
}
