// File names, window titles and "same book" for open books (F-001). Pure: no DOM, no I/O.

/** The part after the last '\' or '/'. */
export function fileNameOf(path: string): string {
  return path.slice(Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/')) + 1)
}

/** The file name without one trailing .pdf (any case). */
export function bookTitle(fileName: string): string {
  return fileName.replace(/\.pdf$/i, '')
}

/** "Book Reader", or "<display title> — Book Reader" while a book is open (F-027: the title is final). */
export function windowTitle(title: string | null): string {
  return title === null ? 'Book Reader' : `${title} — Book Reader`
}

/**
 * For an absolute Windows path (drive 'X:\' / 'X:/' or UNC '\\server\share'): '/' → '\', empty
 * and '.' segments dropped, '..' applied (never above the root), no trailing '\', lower case.
 * null for anything else. Equal to path.win32.resolve(p).toLowerCase() for absolute paths; the
 * renderer has no Node `path`, so it is written out here.
 */
export function normalizeWindowsPath(path: string): string | null {
  const p = path.replace(/\//g, '\\')
  let root: string
  let rest: string
  const drive = /^([a-zA-Z]):\\/.exec(p)
  if (drive !== null) {
    root = `${drive[1]}:\\`
    rest = p.slice(3)
  } else {
    // UNC: \\server\share, then the path inside the share.
    const unc = /^\\\\([^\\]+)\\([^\\]+)(?:\\|$)/.exec(p)
    if (unc === null) return null
    root = `\\\\${unc[1]}\\${unc[2]}\\`
    rest = p.slice(unc[0].length)
  }
  const parts: string[] = []
  for (const segment of rest.split('\\')) {
    if (segment === '' || segment === '.') continue
    if (segment === '..') parts.pop()
    else parts.push(segment)
  }
  // A bare root keeps its trailing '\' ('C:\', '\\server\share\'), as win32.resolve does.
  return (root + parts.join('\\')).toLowerCase()
}

/** A network share path: it starts with two slashes, as main's own rule says. */
export const isSharePath = (path: string): boolean => /^[\\/]{2}/.test(path)

/** Both paths are absolute and equal after normalizeWindowsPath (the F-001 "same book" rule). */
export function isSameBookPath(a: string, b: string | null): boolean {
  if (b === null) return false
  const left = normalizeWindowsPath(a)
  return left !== null && left === normalizeWindowsPath(b)
}
