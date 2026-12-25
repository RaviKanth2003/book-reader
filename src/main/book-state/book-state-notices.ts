// F-000's notices for book-state files, reworded to name the book instead of the key (F-012):
// `<key>.json` means nothing to the reader; "Rahula.pdf" does.
import type { StorageNotice, StorageNoticeKind } from '../../shared/ipc'

const UNCHANGED = (name: string): string =>
  `Couldn't read the reading position and bookmarks for "${name}". They were left unchanged; changes won't be saved.`

const MESSAGES: Record<StorageNoticeKind, (name: string) => string> = {
  recovered: (name) =>
    `Couldn't read the reading position and bookmarks for "${name}". They were kept aside and the book opens at the first page.`,
  unreadable: UNCHANGED,
  'migration-failed': UNCHANGED,
  'read-only': (name) =>
    `The reading position and bookmarks for "${name}" were saved by a newer version of Book Reader. Changes won't be saved.`,
  'save-failed': (name) => `Couldn't save the reading position and bookmarks for "${name}". Book Reader will keep trying.`
}

/**
 * Wraps the app's notice sink for the books storage: the message is replaced by the reading-position
 * text for the book's file name (`fileNameOf(key)`, 'this book' when unknown); `kind` and `file`
 * stay as F-000 sent them. `save-failed` passes once per book and session: a book's saves can fail
 * after every page turn, and one toast says it.
 */
export function wrapBookStateNotices(
  sink: (notice: StorageNotice) => void,
  fileNameOf: (key: string) => string | undefined
): (notice: StorageNotice) => void {
  const saveFailedFor = new Set<string>()
  return (notice) => {
    const key = notice.file.replace(/\.json$/, '')
    if (notice.kind === 'save-failed') {
      if (saveFailedFor.has(key)) return
      saveFailedFor.add(key)
    }
    const name = fileNameOf(key) ?? 'this book'
    sink({ kind: notice.kind, file: notice.file, message: MESSAGES[notice.kind](name) })
  }
}
