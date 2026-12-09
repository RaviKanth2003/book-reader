// Which drops can open a book (F-001 AC-4). Pure.

export interface DropEntry {
  name: string
  isDirectory: boolean
}

/**
 * True only for exactly one entry that isn't a directory and whose name ends in .pdf (any case).
 * So 'x.lnk', 'x.pdf.lnk', 'notes.md', a folder 'Books.pdf' and two files are all refused.
 */
export function checkDrop(entries: readonly DropEntry[]): boolean {
  if (entries.length !== 1) return false
  const [entry] = entries
  return entry !== undefined && !entry.isDirectory && /\.pdf$/i.test(entry.name)
}
