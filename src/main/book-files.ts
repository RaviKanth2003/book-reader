// Reading a book file for the renderer (F-001). Pure: the file system, the log and the sleep are
// injected, and nothing here imports Electron, so every branch has a unit test.
import { readFile, stat } from 'node:fs/promises'
import { win32 } from 'node:path'
import type { ReadBookFailure, ReadBookResult } from '../shared/ipc'
import type { BookAccess } from './book-access'

/** IPC copies the bytes into the renderer; above this a file is refused as "couldn't be read". */
export const MAX_BOOK_BYTES = 512 * 1024 * 1024
export const MAX_BOOK_PATH_LENGTH = 4096

export type BookPathCheck = { ok: true; path: string } | { ok: false; reason: ReadBookFailure }

/** Why a path was refused before any disk access; only the code reaches the log. */
type PathCheck = BookPathCheck & { code?: 'invalid-path' | 'not-pdf' | 'not-allowed' }

function checkPath(input: unknown, access: BookAccess): PathCheck {
  if (
    typeof input !== 'string' ||
    input === '' ||
    input.length > MAX_BOOK_PATH_LENGTH ||
    input.includes('\0') ||
    !win32.isAbsolute(input) ||
    // win32.isAbsolute accepts a rooted path without a drive ('\book.pdf'): it depends on the
    // current drive, so it is refused too. A drive path ('C:\') or a UNC path ('\\server\share')
    // is fine.
    !/^(?:[a-zA-Z]:[\\/]|[\\/]{2}[^\\/])/.test(input)
  ) {
    return { ok: false, reason: 'unreadable', code: 'invalid-path' }
  }
  if (!/\.pdf$/i.test(input)) return { ok: false, reason: 'not-pdf', code: 'not-pdf' }
  if (!access.isAllowed(input)) return { ok: false, reason: 'unreadable', code: 'not-allowed' }
  return { ok: true, path: win32.resolve(input) }
}

/**
 * In order, with no disk access: not a string, '' or longer than MAX_BOOK_PATH_LENGTH, contains
 * '\0', not absolute ('C:book.pdf' and 'book.pdf' fail), or rooted without a drive ('\book.pdf',
 * which depends on the current drive; a drive path or a UNC path is fine) → 'unreadable'; doesn't
 * end in .pdf (any case) → 'not-pdf'; not allowed → 'unreadable'; else ok with
 * win32.resolve(input).
 */
export function checkBookPath(input: unknown, access: BookAccess): BookPathCheck {
  const result = checkPath(input, access)
  return result.ok ? result : { ok: false, reason: result.reason }
}

/** bytes[0..4] are exactly '%PDF-'. */
export function hasPdfHeader(bytes: Uint8Array): boolean {
  const header = [0x25, 0x50, 0x44, 0x46, 0x2d] // %PDF-
  return bytes.length >= header.length && header.every((byte, i) => bytes[i] === byte)
}

export interface BookFs {
  /** `mtimeMs` is read by F-011's cover stamp (node's Stats has it). */
  stat(path: string): Promise<{ isFile(): boolean; size: number; mtimeMs?: number }>
  readFile(path: string): Promise<Uint8Array>
}

export const nodeBookFs: BookFs = {
  stat: (path) => stat(path),
  readFile: async (path) => {
    const buffer = await readFile(path)
    // A view on the Buffer's memory: no copy of a file that can be hundreds of MB.
    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  }
}

export interface ReadBookOptions {
  fs?: BookFs
  /** The app passes the log file's warn (F-023). */
  log?: (line: string) => void
  /** Test seam (BOOK_READER_E2E only): wait this long before reading. 0 in a normal run. */
  delayMs?: number
  sleep?: (ms: number) => Promise<void>
  /** F-011: a lower size limit (library:read uses 128 MiB); default MAX_BOOK_BYTES. */
  maxBytes?: number
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

/** An fs error's code ('ENOENT', 'EACCES', …); never its message, which holds the path. */
function errorCode(error: unknown): string {
  const code = error instanceof Error && 'code' in error ? error.code : undefined
  return typeof code === 'string' && /^[A-Z0-9_]{1,32}$/.test(code) ? code : 'read-error'
}

/**
 * checkBookPath → sleep(delayMs) if > 0 → stat (not a file, or size > MAX → 'unreadable') →
 * readFile (any error, or length > MAX → 'unreadable') → hasPdfHeader (else 'not-pdf') → ok.
 * `path` is the resolved path ('' for a non-string); `fileName` its last part.
 * Every failure logs one line, never the path or bytes: `[open] couldn't open a book: <code>` for
 * a path refused before any disk access (it may be anything the page sent), else
 * `[open] couldn't open <file name>: <code>` for a book the user chose (F-023).
 */
export async function readBook(
  input: unknown,
  access: BookAccess,
  options: ReadBookOptions = {}
): Promise<ReadBookResult> {
  const fs = options.fs ?? nodeBookFs
  const log = options.log ?? ((line: string) => console.warn(line))
  const sleep = options.sleep ?? defaultSleep
  const maxBytes = options.maxBytes ?? MAX_BOOK_BYTES

  const reportedPath =
    typeof input !== 'string' ? '' : win32.isAbsolute(input) ? win32.resolve(input) : input
  const fail = (reason: ReadBookFailure, code: string, named: boolean): ReadBookResult => {
    const fileName = win32.basename(reportedPath)
    log(`[open] couldn't open ${named ? fileName : 'a book'}: ${code}`)
    return { ok: false, path: reportedPath, fileName, reason }
  }

  const check = checkPath(input, access)
  if (!check.ok) return fail(check.reason, check.code ?? 'invalid-path', false)
  const path = check.path

  const delayMs = options.delayMs ?? 0
  if (delayMs > 0) await sleep(delayMs)

  let bytes: Uint8Array
  try {
    const info = await fs.stat(path)
    if (!info.isFile()) return fail('unreadable', 'not-a-file', true)
    if (info.size > maxBytes) return fail('unreadable', 'too-large', true)
    bytes = await fs.readFile(path)
  } catch (error) {
    return fail('unreadable', errorCode(error), true)
  }
  // The file may have grown between stat and read.
  if (bytes.length > maxBytes) return fail('unreadable', 'too-large', true)
  if (!hasPdfHeader(bytes)) return fail('not-pdf', 'not-pdf', true)
  return { ok: true, path, fileName: win32.basename(path), bytes }
}

export type OpenDialogOptions = {
  properties: ['openFile']
  filters: [{ name: 'PDF'; extensions: ['pdf'] }]
}

/** A new object each call, so no caller can change another's options. */
export function openDialogOptions(): OpenDialogOptions {
  return { properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }] }
}

/**
 * Shows the dialog. Cancelled, no file, or the dialog failed (logged) → null. Otherwise the first
 * chosen path, which is now allowed for `readBook`.
 */
export async function chooseBookPath(
  show: () => Promise<{ canceled: boolean; filePaths: string[] }>,
  access: BookAccess,
  log: (line: string) => void
): Promise<string | null> {
  let result: { canceled: boolean; filePaths: string[] }
  try {
    result = await show()
  } catch (error) {
    log(`[open] the file dialog failed: ${error instanceof Error ? error.name : 'unknown'}`)
    return null
  }
  const path = result.filePaths[0]
  if (result.canceled || path === undefined) return null
  access.allow(path)
  return path
}
