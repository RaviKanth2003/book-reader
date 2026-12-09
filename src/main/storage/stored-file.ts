/** Pure helpers for stored files: name check, parsing, and the names of kept-aside copies. */

export type StoredObject = Record<string, unknown>

/** Lower-case letters, digits and dashes only: no dots, slashes or drive letters. */
export const STORAGE_NAME_PATTERN = /^[a-z0-9-]+$/

/**
 * Windows device names: `nul.json` and the like can open a device instead of a file, so writes
 * would silently go nowhere. Only the exact names; `console`, `com10` or `aux-1` are ordinary.
 */
export const WINDOWS_DEVICE_NAME_PATTERN = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/

export function isValidStorageName(name: unknown): name is string {
  return (
    typeof name === 'string' &&
    STORAGE_NAME_PATTERN.test(name) &&
    !WINDOWS_DEVICE_NAME_PATTERN.test(name)
  )
}

export type ParsedFile = { ok: true; version: number; data: StoredObject } | { ok: false }

function isPlainObject(value: unknown): value is StoredObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * ok only for a JSON object whose `schemaVersion` is an integer ≥ 1.
 * `data` is the object without `schemaVersion`.
 */
export function parseStoredFile(text: string): ParsedFile {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return { ok: false }
  }
  if (!isPlainObject(value)) return { ok: false }
  const { schemaVersion, ...data } = value
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1) {
    return { ok: false }
  }
  return { ok: true, version: schemaVersion, data }
}

const pad2 = (n: number): string => String(n).padStart(2, '0')

/** 'YYYYMMDD-HHmmss' in local time. */
export function formatLocalTimestamp(date: Date): string {
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
    `-${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`
  )
}

/** `-n` before `.json` for n ≥ 2, nothing for n = 1. */
const suffix = (n: number): string => (n <= 1 ? '' : `-${n}`)

/**
 * A kept-aside copy's name: ('k', 'changed', d, 1) → 'k.changed-20261120-143005.json';
 * n = 2 → '…-143005-2.json'. Used for damaged files ('corrupt', F-000) and for the highlights of
 * a book that changed ('changed', F-007).
 */
export function keptAsideFileName(name: string, label: string, date: Date, n: number): string {
  return `${name}.${label}-${formatLocalTimestamp(date)}${suffix(n)}.json`
}

/** n = 1 → 'settings.corrupt-20261120-143005.json'; n = 2 → '…-143005-2.json' */
export function corruptFileName(name: string, date: Date, n: number): string {
  return keptAsideFileName(name, 'corrupt', date, n)
}

/** n = 1 → 'settings.v1.bak.json'; n = 2 → 'settings.v1.bak-2.json' */
export function backupFileName(name: string, version: number, n: number): string {
  return `${name}.v${version}.bak${suffix(n)}.json`
}
