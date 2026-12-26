// F-051 "The allow rule": which paths of a Notebook answer may be opened with library:open. The
// strings come from the highlights files (a saved or restored file can hold anything), so each is
// checked here. Exact strings: nothing is normalized. Pure.
import { isAbsoluteBookPath, MAX_LAST_BOOK_PATH_LENGTH } from '../saved/last-book'

/** A network share (`\\`, `//` or a mix) is never offered: browsing notes touches no network (D1). */
export function openablePaths(books: readonly { path: string }[]): string[] {
  return books
    .map((book) => book.path)
    .filter(
      (path) =>
        path.length <= MAX_LAST_BOOK_PATH_LENGTH &&
        !path.includes('\0') &&
        isAbsoluteBookPath(path) &&
        /\.pdf$/i.test(path) &&
        !/^[\\/]{2}/.test(path)
    )
}
