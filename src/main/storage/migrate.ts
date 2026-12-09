import type { StoredObject } from './stored-file'

/** One step: data at version N (without schemaVersion) → data at version N+1. Must be pure. */
export type Migration = (data: StoredObject) => StoredObject
/** Key N: the step from version N to N+1. */
export type Migrations = Readonly<Record<number, Migration>>

export type MigrationResult =
  | { ok: true; data: StoredObject }
  | { ok: false; reason: 'missing-step' | 'threw' | 'not-an-object'; fromVersion: number }

/** Runs the steps fromVersion → fromVersion+1 → … → toVersion in order; stops at the first problem. */
export function runMigrations(
  data: StoredObject,
  fromVersion: number,
  toVersion: number,
  migrations: Migrations
): MigrationResult {
  let current = data
  for (let version = fromVersion; version < toVersion; version += 1) {
    const step = Object.hasOwn(migrations, version) ? migrations[version] : undefined
    if (typeof step !== 'function') return { ok: false, reason: 'missing-step', fromVersion: version }
    let next: unknown
    try {
      next = step(current)
    } catch {
      return { ok: false, reason: 'threw', fromVersion: version }
    }
    if (typeof next !== 'object' || next === null || Array.isArray(next)) {
      return { ok: false, reason: 'not-an-object', fromVersion: version }
    }
    current = next as StoredObject
  }
  return { ok: true, data: current }
}
