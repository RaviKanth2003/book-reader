// F-060 and F-069: the pure rules of a book on the Margin look's shelves: its cloth, how it lies,
// its button's name, a shelf's count and which folder's shelf a book stands on.
import { nameHash } from './piles'

export interface Cloth {
  cloth: string
  /** The title's colour on it, in every theme. */
  title: string
  darkCloth: string
  /** Light cloth: dark stamps and a weaker texture. */
  light: boolean
}

const dark = (cloth: string): Cloth => ({ cloth, title: '#ffffff', darkCloth: cloth, light: false })
const pale = (cloth: string, darkCloth: string): Cloth => ({ cloth, title: '#14171a', darkCloth, light: true })

export const CLOTHS: readonly Cloth[] = [
  dark('#2f4a5c'),
  dark('#7a2e3a'),
  dark('#3d5a3a'),
  dark('#6b4e2e'),
  dark('#4b3f72'),
  dark('#2b3034'),
  pale('#dddcd4', '#a9a8a1'),
  pale('#b7c4c9', '#97a3a8')
]

/** The same title gives the same cloth, also after a restart. */
export function spineColour(title: string): Cloth {
  return CLOTHS[nameHash(title) % CLOTHS.length] as Cloth
}

export interface BookLook {
  thickness: number
  /** How much shorter than its pile's width. */
  lengthStep: 0 | 10 | 20
  indent: -4 | 0 | 4
  binding: 'plain' | 'label' | 'stamps'
}

/** All from the title (and the page count for the thickness), never from the place in a pile. */
export function bookLook(title: string, pageCount?: number): BookLook {
  const h = nameHash(title)
  const opened = pageCount !== undefined && pageCount > 0
  return {
    thickness: opened ? Math.min(44, Math.round(32 + pageCount / 100)) : ([32, 34, 36] as const)[(h >>> 12) % 3]!,
    lengthStep: ([0, 10, 20] as const)[h % 3]!,
    indent: ([-4, 0, 4] as const)[(h >>> 4) % 3]!,
    binding: (['plain', 'label', 'stamps', 'stamps'] as const)[(h >>> 8) % 4]!
  }
}

/** The book button's accessible name. A page count of 0 means no saved position. */
export function spineLabel(title: string, page?: number, pageCount?: number): string {
  const read = page !== undefined && pageCount !== undefined && pageCount > 0
  return `${title}, ${read ? `page ${page} of ${pageCount}` : 'not started'}`
}

/** The words after a shelf's name. */
export function shelfCount(total: number, missing = 0): string {
  const books = `${total} ${total === 1 ? 'book' : 'books'}`
  return missing > 0 ? `${books}, ${missing} can't be found` : books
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
