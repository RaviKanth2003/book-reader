// ADV-04: the toast after "Remove folder". It names the folder by its own name (a whole path is long
// and the pill already shows it) and says the files on disk were not touched.

/** The folder's own name (its last part), or the whole path for a drive root such as `D:\`. */
export function folderName(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, '')
  const name = trimmed.slice(Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/')) + 1)
  return name === '' || name.endsWith(':') ? path : name
}

export function removedFolderMessage(path: string): string {
  return `Removed "${folderName(path)}" from the library. Your files were not deleted.`
}

/** The toast when the Recent card of the open book is "Missing": the book stays open, the Library stays. */
export function missingOpenBookMessage(title: string): string {
  return `"${title}" can't be found at its old place. It is still open; reopen it from its new folder to keep reading there.`
}
