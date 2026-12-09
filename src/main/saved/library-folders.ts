// `settings.json` → `libraryFolders` (F-011, v0.3 saved-data contract): the folders the library
// scans. Main-only: filled only through main's own folder dialog, never by the page.
import { win32 } from 'node:path'
import type { FieldSpec } from './saved-fields'

export const MAX_LIBRARY_FOLDERS = 20
/** The longest path Windows accepts (with the `\\?\` prefix rules); longer is never a folder. */
const MAX_PATH_CHARS = 32_767

/**
 * The compare form of a folder path: `win32.resolve` (no trailing `\` except on a root such as
 * `D:\`), Unicode NFC, lower case. Pure: no realpath, so it works for a folder that is gone.
 */
export function folderKey(path: string): string {
  return win32.resolve(path).normalize('NFC').toLowerCase()
}

/** A drive path (`D:\…`, `D:/…`) or a UNC path (`\\server\share…`); not `D:Books` or `\Books`. */
function isAbsoluteFolder(path: string): boolean {
  return /^[A-Za-z]:[\\/]/.test(path) || /^[\\/]{2}[^\\/]+[\\/][^\\/]+/.test(path)
}

function isFolderPath(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_PATH_CHARS &&
    !value.includes('\0') &&
    isAbsoluteFolder(value)
  )
}

/** A list of at most 20 absolute, NUL-free paths of at most 32,767 characters, no two the same folder. */
export const libraryFoldersField: FieldSpec<string[]> = {
  default: [],
  isValid(value: unknown): value is string[] {
    if (!Array.isArray(value) || value.length > MAX_LIBRARY_FOLDERS) return false
    const keys = new Set<string>()
    for (const entry of value as unknown[]) {
      if (!isFolderPath(entry)) return false
      const key = folderKey(entry)
      if (keys.has(key)) return false
      keys.add(key)
    }
    return true
  }
}
