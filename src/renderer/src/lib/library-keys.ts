// F-011: the library's key, `Ctrl+L` (F-004's input map). Pure: works on any event-like object.

/** `l` or `L` (Caps Lock) with Ctrl only: not with Alt, Shift or Meta. */
export function isLibraryKey(e: {
  key: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey?: boolean
}): boolean {
  return (e.key === 'l' || e.key === 'L') && e.ctrlKey && !e.altKey && !e.shiftKey && e.metaKey !== true
}
