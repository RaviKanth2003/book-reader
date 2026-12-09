// F-000's notices for highlight files, reworded to name the book instead of the key (F-007).
// `<key>.json` means nothing to the reader; "Rahula.pdf" does.
import type { StorageNotice, StorageNoticeKind } from '../../shared/ipc'

const MESSAGES: Record<StorageNoticeKind, (name: string) => string> = {
  recovered: (name) =>
    `Couldn't read the highlights for "${name}". They were kept aside and the book opens without them.`,
  unreadable: (name) =>
    `Couldn't read the highlights for "${name}". They were left unchanged and can't be changed now.`,
  'migration-failed': (name) =>
    `Couldn't read the highlights for "${name}". They were left unchanged and can't be changed now.`,
  'read-only': (name) =>
    `The highlights for "${name}" were saved by a newer version of Book Reader. You can see them but not change them.`,
  'save-failed': (name) => `Couldn't save the highlights for "${name}". Your last change wasn't saved.`
}

/**
 * Wraps the app's notice sink for the highlights storage: the message is replaced by the
 * highlights text for the book's file name (`fileNameOf(key)`, 'this book' when unknown); `kind`
 * and `file` stay as F-000 sent them.
 */
export function wrapHighlightNotices(
  sink: (notice: StorageNotice) => void,
  fileNameOf: (key: string) => string | undefined
): (notice: StorageNotice) => void {
  return (notice) => {
    const key = notice.file.replace(/\.json$/, '')
    const name = fileNameOf(key) ?? 'this book'
    sink({ kind: notice.kind, file: notice.file, message: MESSAGES[notice.kind](name) })
  }
}
