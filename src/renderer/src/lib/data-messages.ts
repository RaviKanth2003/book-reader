// F-031: every Settings-side sentence of backup and restore (AC-1, AC-2, AC-3, AC-5). Pure.
import type { BackupInvalidReason, ExportReason } from '../../../shared/ipc'

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`

/** AC-1, plus AC-5's sentences for the files left out. */
export function backupSavedMessage(r: {
  fileName: string
  bookCount: number
  highlightCount: number
  damaged: number
  newer: number
}): string {
  const parts = [
    `Backed up ${plural(r.bookCount, 'book', 'books')} and ${plural(r.highlightCount, 'highlight', 'highlights')} to "${r.fileName}".`
  ]
  if (r.damaged > 0) {
    parts.push(`${plural(r.damaged, 'damaged file', 'damaged files')} ${r.damaged === 1 ? 'was' : 'were'} left out.`)
  }
  if (r.newer > 0) {
    parts.push(
      `${plural(r.newer, 'file', 'files')} from a newer version ${r.newer === 1 ? 'was' : 'were'} left out.`
    )
  }
  return parts.join(' ')
}

const WRITE_REASONS: Record<ExportReason, string> = {
  'folder-not-writable': "the folder can't be written to",
  'file-locked': 'another program is using the file',
  'disk-full': 'the disk is full',
  other: 'something on this PC stopped the file from being written'
}

/** AC-5: the backup file couldn't be written. */
export function backupFailedMessage(fileName: string, reason: ExportReason): string {
  return `Couldn't save the backup to "${fileName}": ${WRITE_REASONS[reason]}.`
}

/** AC-5 when the chosen file's name didn't come back (a refused or broken call). */
export function backupFailedNoNameMessage(reason: ExportReason): string {
  return `Couldn't save the backup: ${WRITE_REASONS[reason]}.`
}

/** AC-5 (decision 9): more data than one backup file can hold. */
export function backupTooBigMessage(): string {
  return 'Your data is too big for one backup file (over 2,000 files or 25 MB). No backup was written.'
}

const INVALID_REASONS: Record<BackupInvalidReason, string> = {
  'not-json': "it isn't a JSON file",
  unreadable: "it couldn't be read",
  format: "its format isn't 1",
  'too-big': 'it is over 25 MB',
  shape: 'its date, version or file list is missing',
  'too-many': 'it holds over 2,000 files',
  name: "it holds a file Book Reader doesn't save",
  entry: 'a file in it has no schemaVersion',
  'unc-path': "a book path in it isn't on a drive of this PC"
}

/** AC-3: the chosen file isn't a backup Book Reader can restore. */
export function invalidBackupMessage(fileName: string, reason: BackupInvalidReason): string {
  return `"${fileName}" isn't a Book Reader backup (${INVALID_REASONS[reason]}). Nothing was changed.`
}

/** AC-3: the backup holds a file from a newer version. */
export function newerBackupMessage(fileName: string): string {
  return `"${fileName}" was made by a newer version of Book Reader. Nothing was changed.`
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
] as const

const pad2 = (n: number): string => String(n).padStart(2, '0')

/** P3: `28 November 2026, 14:05` in local time, built by hand (no locale dependence). */
export function backupDateLabel(createdAt: string): string {
  const date = new Date(createdAt)
  return `${date.getDate()} ${MONTHS[date.getMonth()] ?? ''} ${date.getFullYear()}, ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

/** AC-2: the confirm's question. */
export function restoreConfirmText(createdAt: string): string {
  return `Restore your data from ${backupDateLabel(createdAt)}? Your current data is set aside first, and Book Reader restarts.`
}

/** The confirm's count line: `2 books, 5 highlights`. */
export function backupCountsText(bookCount: number, highlightCount: number): string {
  return `${plural(bookCount, 'book', 'books')}, ${plural(highlightCount, 'highlight', 'highlights')}`
}

/** AC-4's sentence when the confirm itself fails (restore-pending.json couldn't be written). */
export function restoreConfirmFailedMessage(fileName: string): string {
  return `Couldn't restore from "${fileName}": a file couldn't be written. Your data is as it was before.`
}
