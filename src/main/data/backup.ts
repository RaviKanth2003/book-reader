// F-031: what goes into a backup. Lists the saved files on disk under their allowed names and
// reads each one whole (every field kept, unknown ones too). A damaged file or one from a newer
// version is left out and counted (AC-5); nothing on disk changes.
import { join } from 'node:path'
import {
  BACKUP_FORMAT,
  KNOWN_VERSIONS,
  countBackup,
  diskPath,
  isSavedEntry,
  kindOf,
  type Backup
} from './backup-rules'
import type { DataFs } from './data-fs'
import { errorCode } from '../storage/storage-fs'
import type { StoredObject } from '../storage/stored-file'

/**
 * The allowed names on disk now, sorted. Only exact names count, so `.tmp`, `.corrupt-`,
 * `.changed-`, `.bak` files, `covers`, `ocr`, `logs`, `before-restore-*` folders and
 * `restore-pending*` files are never listed.
 */
export async function listOriginals(dir: string, fs: DataFs): Promise<string[]> {
  const names: string[] = []
  for (const name of await fs.readdir(dir)) {
    if (kindOf(name) !== null) names.push(name)
  }
  for (const folder of ['titles', 'highlights', 'books']) {
    for (const name of await fs.readdir(join(dir, folder))) {
      const relative = `${folder}/${name}`
      if (kindOf(relative) !== null) names.push(relative)
    }
  }
  return names.sort()
}

export interface CollectedBackup {
  backup: Backup
  bookCount: number
  highlightCount: number
  /** Files left out: not JSON, not a saved file, or unreadable. */
  damaged: number
  /** Files left out: a `schemaVersion` above what this app reads (they stay on disk, D9). */
  newer: number
}

export async function collectBackup(deps: {
  dir: string
  fs: DataFs
  now(): Date
  appVersion: string
}): Promise<CollectedBackup> {
  const files: Record<string, StoredObject> = {}
  let damaged = 0
  let newer = 0
  for (const name of await listOriginals(deps.dir, deps.fs)) {
    const kind = kindOf(name)
    if (kind === null) continue
    let text: string
    try {
      text = await deps.fs.readFile(diskPath(deps.dir, name))
    } catch (error) {
      // Gone since it was listed: nothing to back up, nothing damaged.
      if (errorCode(error) !== 'ENOENT') damaged += 1
      continue
    }
    let value: unknown
    try {
      value = JSON.parse(text)
    } catch {
      damaged += 1
      continue
    }
    if (!isSavedEntry(value)) {
      damaged += 1
      continue
    }
    if (value.schemaVersion > KNOWN_VERSIONS[kind]) {
      newer += 1
      continue
    }
    files[name] = value
  }
  const backup: Backup = {
    format: BACKUP_FORMAT,
    createdAt: deps.now().toISOString(),
    appVersion: deps.appVersion,
    files
  }
  return { backup, ...countBackup(files), damaged, newer }
}
