// `titles.json` (F-027): the PDF titles read by the cover pass or the open flow, cached by book
// key with the cover stamp they were read at. Main-only: the page never sees or writes it. A
// title is book content, so nothing here logs one.
import type { Log } from '../log'
import type { Storage } from '../storage/storage'
import { createSavedFile, type SavedFile } from './saved-file'
import { isPlainObject, type FieldSpec } from './saved-fields'

/** The longest title kept (code points). */
export const MAX_TITLE_CHARS = 400
/** The longest title `library:save-title` accepts (code points); main cuts it to 400. */
export const MAX_SAVE_TITLE_CHARS = 4000

export interface TitleEntry {
  stamp: string
  /** The raw metadata title, or null for "read, none". */
  title: string | null
}

export interface TitlesFile {
  titles: Record<string, TitleEntry>
}

const STAMP = /^\d+-\d+$/

/** True when `text` has more than `limit` code points. */
export function exceeds(text: string, limit: number): boolean {
  // A code point is at most two UTF-16 units: up to `limit` units can't exceed it, and more than
  // `limit * 2` units always do, so a huge text is refused without being spread into an array.
  if (text.length <= limit) return false
  if (text.length > limit * 2) return true
  return [...text].length > limit
}

function isEntry(value: unknown): value is TitleEntry {
  if (!isPlainObject(value)) return false
  const keys = Object.keys(value)
  if (keys.length !== 2 || !keys.includes('stamp') || !keys.includes('title')) return false
  const { stamp, title } = value
  if (typeof stamp !== 'string' || !STAMP.test(stamp)) return false
  if (title === null) return true
  return typeof title === 'string' && !exceeds(title, MAX_TITLE_CHARS)
}

/** A plain object whose every entry is exactly `{ stamp: "<size>-<mtime>", title: null | ≤ 400 code points }`. */
export const titlesField: FieldSpec<Record<string, TitleEntry>> = {
  default: {},
  isValid: (value: unknown): value is Record<string, TitleEntry> =>
    isPlainObject(value) && Object.values(value).every(isEntry)
}

/** The first 400 code points of `title`; a surrogate pair is never split. */
export function cutTitle(title: string): string {
  if (!exceeds(title, MAX_TITLE_CHARS)) return title
  return [...title].slice(0, MAX_TITLE_CHARS).join('')
}

export function createTitlesFile(deps: {
  storage: Pick<Storage, 'load' | 'save'>
  log: Pick<Log, 'warn'>
}): SavedFile<TitlesFile> {
  return createSavedFile<TitlesFile>({
    storage: deps.storage,
    name: 'titles',
    currentVersion: 1,
    migrations: {},
    fields: { titles: titlesField },
    rendererFields: [],
    log: deps.log
  })
}
