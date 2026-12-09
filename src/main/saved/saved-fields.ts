// Pure rules of the saved-data contract (v0.1b, F-023): per-field validation, defaults merged in,
// unknown fields kept, and what a patch may contain. No I/O, so every rule has a unit test.

/** One field of a saved file: its default and its validator (an object field is valid only whole). */
export interface FieldSpec<T> {
  default: T
  isValid(value: unknown): value is T
}

export type FieldSpecs<D> = { readonly [K in keyof D]-?: FieldSpec<D[K]> }

export interface MergeResult<D> {
  data: D
  /** Stored keys that aren't fields (e.g. from a newer app): kept and written back unchanged. */
  unknown: Record<string, unknown>
  /** Fields whose stored value failed the validator (their default is used). */
  invalid: string[]
}

const has = (object: object, key: string): boolean => Object.prototype.hasOwnProperty.call(object, key)

/**
 * The defaults, with each valid stored field on top. An invalid stored field gets its default
 * and is named in `invalid`; a missing one just gets its default. Keys not in `fields` go to
 * `unknown`, unchanged. Every value is deep-copied, so the result shares nothing with `stored`.
 */
export function mergeStored<D extends object>(
  stored: Record<string, unknown>,
  fields: FieldSpecs<D>
): MergeResult<D> {
  const data: Record<string, unknown> = {}
  const unknown: Record<string, unknown> = {}
  const invalid: string[] = []
  const specs = fields as Readonly<Record<string, FieldSpec<unknown>>>

  for (const key of Object.keys(specs)) {
    const spec = specs[key]
    if (spec === undefined) continue
    if (has(stored, key) && spec.isValid(stored[key])) {
      data[key] = structuredClone(stored[key])
    } else {
      if (has(stored, key)) invalid.push(key)
      data[key] = structuredClone(spec.default)
    }
  }
  for (const key of Object.keys(stored)) {
    if (!has(specs, key)) unknown[key] = structuredClone(stored[key])
  }
  return { data: data as D, unknown, invalid }
}

export type PatchRejection = 'not-an-object' | 'unknown-field' | 'not-writable' | 'invalid-value'

export type PatchCheck =
  | { ok: true; changes: Record<string, unknown> }
  | { ok: false; field: string | null; reason: PatchRejection }

/** An object literal or a null-prototype object: not an array, Map, Date, class instance… */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const prototype: unknown = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

/**
 * A patch is a plain object whose every key is a field, writable by this caller (`'all'` for
 * main's own writes) and whose value passes the field's validator. Stops at the first problem.
 * `changes` on success is a shallow copy holding only those keys.
 */
export function checkPatch(
  changes: unknown,
  fields: FieldSpecs<object>,
  writable: readonly string[] | 'all'
): PatchCheck {
  if (!isPlainObject(changes)) return { ok: false, field: null, reason: 'not-an-object' }
  const specs = fields as Readonly<Record<string, FieldSpec<unknown>>>
  const copy: Record<string, unknown> = {}
  for (const key of Object.keys(changes)) {
    const spec = has(specs, key) ? specs[key] : undefined
    if (spec === undefined) return { ok: false, field: key, reason: 'unknown-field' }
    if (writable !== 'all' && !writable.includes(key)) {
      return { ok: false, field: key, reason: 'not-writable' }
    }
    if (!spec.isValid(changes[key])) return { ok: false, field: key, reason: 'invalid-value' }
    copy[key] = changes[key]
  }
  return { ok: true, changes: copy }
}

/** A deep copy of only `keys` of `data` (the renderer's view of a file). */
export function pickFields(data: object, keys: readonly string[]): Record<string, unknown> {
  const source = data as Record<string, unknown>
  const view: Record<string, unknown> = {}
  for (const key of keys) {
    if (has(source, key)) view[key] = structuredClone(source[key])
  }
  return view
}
