// F-060: the pure rules of a spine on the Margin look's shelf: its colour, width and band, its
// button's name, and which folder's row a book stands in.

export const SPINE_HEIGHT = 150

/** The spine's colour and the lighter one of its progress band; white is at least 4.5:1 on each. */
export const SPINE_COLOURS: readonly { spine: string; band: string }[] = [
  { spine: '#2f4a5c', band: '#506776' },
  { spine: '#7a2e3a', band: '#8f4f5a' },
  { spine: '#3d5a3a', band: '#5c745a' },
  { spine: '#6b4e2e', band: '#836a4f' },
  { spine: '#4b3f72', band: '#685e89' }
]

/** The same title gives the same colour, also after a restart (FNV-1a of the title). */
export function spineColour(title: string): { spine: string; band: string } {
  let hash = 0x811c9dc5
  for (let i = 0; i < title.length; i++) hash = Math.imul(hash ^ title.charCodeAt(i), 0x01000193)
  return SPINE_COLOURS[(hash >>> 0) % SPINE_COLOURS.length] as { spine: string; band: string }
}

/** 40 px for a book never opened, else wider with more pages, at most 64 px. */
export function spineWidth(pageCount: number | undefined): number {
  return pageCount === undefined || pageCount <= 0 ? 40 : Math.min(64, Math.round(28 + pageCount / 36))
}

/** The band's height in px: the share of the pages read. */
export function bandHeight(page: number, pageCount: number): number {
  return pageCount <= 0 ? 0 : Math.min(SPINE_HEIGHT, Math.round((SPINE_HEIGHT * page) / pageCount))
}

/** Lines of 16 px that fit across a spine. */
export function titleLines(width: number): 1 | 2 {
  return width < 32 ? 1 : 2
}

/** The spine button's accessible name. A page count of 0 means no saved position. */
export function spineLabel(title: string, page?: number, pageCount?: number): string {
  const read = page !== undefined && pageCount !== undefined && pageCount > 0
  return `${title}, ${read ? `page ${page} of ${pageCount}` : 'not started'}`
}

/** F-062: how many spines of these widths fit in the row's first `lines` lines (they wrap). */
export function spinesInLines(widths: readonly number[], rowWidth: number, gap = 4, lines = 2): number {
  let line = 1
  let used = 0
  for (const [index, width] of widths.entries()) {
    const next = used === 0 ? width : used + gap + width
    if (used > 0 && next > rowWidth) {
      line += 1
      if (line > lines) return index
      used = width
    } else used = next
  }
  return widths.length
}

const withoutEndSlash = (path: string): string => path.replace(/\\+$/, '')

/** The longest library folder that holds the book, else null. */
export function rowOfBook(bookPath: string, folders: readonly string[]): string | null {
  const path = bookPath.toLowerCase()
  let best: string | null = null
  for (const folder of folders) {
    if (!path.startsWith(`${withoutEndSlash(folder).toLowerCase()}\\`)) continue
    if (best === null || withoutEndSlash(folder).length > withoutEndSlash(best).length) best = folder
  }
  return best
}

/** The last segment of a folder's path; `D:` for a drive root. */
export function folderName(path: string): string {
  const trimmed = withoutEndSlash(path)
  return trimmed.slice(trimmed.lastIndexOf('\\') + 1)
}
