// Book identity (D4, F-007): the normalized path and the book key that names a highlights file.
// Only `node:` imports: the e2e helper imports this file to name the files it writes.
//
//   'D:\Books\sub\..\x.pdf' ─► win32.resolve ─► realpath (8.3 names, junctions, links)
//                           ─► NFC ─► lower case ─► sha256 ─► first 32 hex = the book key
//
// Two spellings of one file give one key, so its highlights are found however it is opened.
import { createHash } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { win32 } from 'node:path'

/** Resolves a path to the file's real, long-name path; throws when it can't (file gone). */
export type Realpath = (path: string) => string

/**
 * `realpath(win32.resolve(path))`, or the `win32.resolve` form when realpath fails (the file is
 * gone, no permission); then Unicode NFC and lower case. Pure apart from the injected realpath.
 */
export function normalizeBookPath(path: string, realpath: Realpath = realpathSync.native): string {
  const resolved = win32.resolve(path)
  let real: string
  try {
    real = realpath(resolved)
  } catch {
    real = resolved
  }
  return real.normalize('NFC').toLowerCase()
}

/**
 * The book key of an already normalized path (F-011): the library scan computes the normalized
 * form itself (real root + relative path, async), so it needs no sync realpath per book.
 */
export function bookKeyFromNormalized(normalized: string): string {
  return createHash('sha256').update(normalized, 'utf8').digest('hex').slice(0, 32)
}

/** The first 32 lowercase hex characters of sha256(normalizeBookPath(path)). */
export function bookKey(path: string, realpath?: Realpath): string {
  return bookKeyFromNormalized(normalizeBookPath(path, realpath))
}
