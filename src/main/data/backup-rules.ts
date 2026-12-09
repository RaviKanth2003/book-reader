// F-031: the pure rules of a backup file: which saved files belong in it (allowed names), the
// versions this app can read, the checks a chosen backup must pass, the counts and the names of
// the files and folders the feature makes. No I/O.
//
//   backup file = { format: 1, createdAt, appVersion, files: { "<allowed name>": <parsed file> } }
//   allowed names: settings.json · session.json · titles/titles.json · highlights/<hex32>.json · books/<hex32>.json
import { join } from 'node:path'
import type { BackupInvalidReason } from '../../shared/ipc'
import { BOOK_STATE_FILE } from '../book-state/book-state'
import { HIGHLIGHTS_FILE } from '../highlights/highlights'
import { formatLocalTimestamp, type StoredObject } from '../storage/stored-file'

export const BACKUP_FORMAT = 1
/** S1 (decision 9): checked on the file's size before it is read, and on the text "Back up…" would write. */
export const MAX_BACKUP_BYTES = 25 * 1024 * 1024
/** S1 (decision 9): about 8 s with no window at the next start. */
export const MAX_BACKUP_ENTRIES = 2_000

export type FileKind = 'settings' | 'session' | 'titles' | 'highlights' | 'books'

const NAME_PATTERN = /^(settings\.json|session\.json|titles\/titles\.json|(highlights|books)\/[0-9a-f]{32}\.json)$/

/** The kind of an allowed name (forward slashes), or null for any other name. */
export function kindOf(name: string): FileKind | null {
  const match = NAME_PATTERN.exec(name)
  if (match === null) return null
  if (name === 'settings.json') return 'settings'
  if (name === 'session.json') return 'session'
  if (name === 'titles/titles.json') return 'titles'
  return match[2] === 'highlights' ? 'highlights' : 'books'
}

/** The newest `schemaVersion` this app reads, per kind. */
export const KNOWN_VERSIONS: Record<FileKind, number> = {
  settings: 1,
  session: 1,
  titles: 1,
  highlights: HIGHLIGHTS_FILE.currentVersion,
  books: BOOK_STATE_FILE.currentVersion
}

export interface Backup {
  format: 1
  createdAt: string
  appVersion: string
  files: Record<string, StoredObject>
}

/** AC-3's reasons; the page words them (P3). */
export type InvalidReason = BackupInvalidReason

export type BackupCheck =
  | { ok: true; backup: Backup; bookCount: number; highlightCount: number }
  | { ok: false; status: 'invalid'; reason: InvalidReason }
  | { ok: false; status: 'newer' }

export function isPlainObject(value: unknown): value is StoredObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** A parsed saved file: a plain object whose `schemaVersion` is an integer ≥ 1. */
export function isSavedEntry(value: unknown): value is StoredObject & { schemaVersion: number } {
  if (!isPlainObject(value)) return false
  const version = value['schemaVersion']
  return typeof version === 'number' && Number.isInteger(version) && version >= 1
}

/** A path on a drive letter of this PC (`C:\…`, `d:/…`); a UNC path (`\\server\share`) is not. */
const LOCAL_DRIVE_PATH = /^[A-Za-z]:[\\/]/

const invalid = (reason: InvalidReason): BackupCheck => ({ ok: false, status: 'invalid', reason })

/** The book paths main reads at start without asking (P7): `lastBook.path` and each `recentBooks[].path`. */
function sessionPaths(session: StoredObject): string[] {
  const paths: string[] = []
  const lastBook = session['lastBook']
  if (isPlainObject(lastBook) && typeof lastBook['path'] === 'string') paths.push(lastBook['path'])
  const recent = session['recentBooks']
  if (Array.isArray(recent)) {
    for (const item of recent as unknown[]) {
      if (isPlainObject(item) && typeof item['path'] === 'string') paths.push(item['path'])
    }
  }
  return paths
}

/**
 * AC-3's checks, in this order: format, shape (createdAt an ISO date string, appVersion a string of
 * at most 50 characters, files a plain object), too-many, name, entry (a plain object with an
 * integer schemaVersion ≥ 1), newer (any entry above KNOWN_VERSIONS), unc-path (session.json).
 */
export function checkBackup(value: unknown): BackupCheck {
  if (!isPlainObject(value) || value['format'] !== BACKUP_FORMAT) return invalid('format')
  const { createdAt, appVersion, files } = value
  if (
    typeof createdAt !== 'string' ||
    createdAt.length > 40 ||
    Number.isNaN(Date.parse(createdAt)) ||
    typeof appVersion !== 'string' ||
    appVersion.length > 50 ||
    !isPlainObject(files)
  ) {
    return invalid('shape')
  }
  const names = Object.keys(files)
  if (names.length > MAX_BACKUP_ENTRIES) return invalid('too-many')
  const kinds = new Map<string, FileKind>()
  for (const name of names) {
    const kind = kindOf(name)
    if (kind === null) return invalid('name')
    kinds.set(name, kind)
  }
  for (const name of names) {
    if (!isSavedEntry(files[name])) return invalid('entry')
  }
  for (const name of names) {
    const entry = files[name] as { schemaVersion: number }
    if (entry.schemaVersion > KNOWN_VERSIONS[kinds.get(name) ?? 'settings']) return { ok: false, status: 'newer' }
  }
  const session = files['session.json']
  if (isPlainObject(session) && sessionPaths(session).some((path) => !LOCAL_DRIVE_PATH.test(path))) {
    return invalid('unc-path')
  }
  const backup = value as unknown as Backup
  return { ok: true, backup, ...countBackup(backup.files) }
}

/** `not-json` for text that doesn't parse, then checkBackup. */
export function checkBackupText(text: string): BackupCheck {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return invalid('not-json')
  }
  return checkBackup(value)
}

/** Books = `books/` files; highlights = the items in `highlights/` files. */
export function countBackup(files: Record<string, StoredObject>): { bookCount: number; highlightCount: number } {
  let bookCount = 0
  let highlightCount = 0
  for (const [name, entry] of Object.entries(files)) {
    const kind = kindOf(name)
    if (kind === 'books') bookCount += 1
    else if (kind === 'highlights') {
      const items = entry['highlights']
      if (Array.isArray(items)) highlightCount += items.length
    }
  }
  return { bookCount, highlightCount }
}

const pad2 = (n: number): string => String(n).padStart(2, '0')

/** `Book Reader backup YYYY-MM-DD.json`, the local date: the save dialog's suggested name. */
export function backupFileName(now: Date): string {
  return `Book Reader backup ${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}.json`
}

/** The folder the data from before a restore is moved into. */
export const SET_ASIDE_PATTERN = /^before-restore-\d{8}-\d{6}(-\d+)?$/

/** `before-restore-<YYYYMMDD-HHmmss>` (local time), `-n` added for n ≥ 2. */
export function setAsideName(now: Date, n: number): string {
  return `before-restore-${formatLocalTimestamp(now)}${n >= 2 ? `-${n}` : ''}`
}

/** An allowed name (forward slashes) as a path under `dir`. */
export function diskPath(dir: string, name: string): string {
  return join(dir, ...name.split('/'))
}
