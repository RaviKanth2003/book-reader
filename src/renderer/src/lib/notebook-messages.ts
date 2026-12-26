// F-051: what the Notebook says when a row can't be followed, or the filter matches nothing.

/** The folder of a Windows path; a drive's root keeps its `\`. */
function folderOf(path: string): string {
  const folder = path.slice(0, Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/')))
  return /^[a-z]:$/i.test(folder) ? `${folder}\\` : folder
}

export function cantOpenMessage(fileName: string, path: string): string {
  return `Can't open ${fileName}: the file isn't at ${folderOf(path)} any more. If it is in Recent, use "Relocate book…" there.`
}

export function networkRowMessage(fileName: string): string {
  return `Can't open ${fileName} from the Notebook: it is on a network drive. Open it once from the Library, then it opens from here too.`
}

export const HIGHLIGHT_GONE = "That highlight isn't in this book any more."

export const noMatchMessage = (typed: string): string => `No highlights or notes match "${typed}".`
