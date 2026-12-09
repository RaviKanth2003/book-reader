import { describe, expect, it } from 'vitest'
import {
  checkPatch,
  mergeStored,
  pickFields,
  type FieldSpec,
  type FieldSpecs
} from './saved-fields'

interface Data {
  a: string
  b: string
}
const text: FieldSpec<string> = {
  default: '',
  isValid: (value: unknown): value is string => typeof value === 'string'
}
const fields: FieldSpecs<Data> = { a: text, b: text }

describe('mergeStored', () => {
  it('F023_AC3_mergeFallsBackPerFieldAndKeepsUnknown', () => {
    const z = [1]
    const result = mergeStored<Data>({ a: 5, b: 'ok', z }, fields)

    expect(result.data).toEqual({ a: '', b: 'ok' })
    expect(result.unknown).toEqual({ z: [1] })
    expect(result.invalid).toEqual(['a'])
    // Deep copy: later changes to the stored object never reach memory.
    expect(result.unknown['z']).not.toBe(z)
  })

  it('F023_AC3_mergeMissingFieldGetsItsDefault', () => {
    const result = mergeStored<Data>({ b: 'ok' }, fields)
    expect(result.data).toEqual({ a: '', b: 'ok' })
    expect(result.unknown).toEqual({})
    // A missing field is not an invalid one: nothing to log.
    expect(result.invalid).toEqual([])
  })

  it('F023_AC3_mergeCopiesValidObjectValues', () => {
    interface Boxed {
      w: { n: number } | null
    }
    const boxed: FieldSpecs<Boxed> = {
      w: {
        default: null,
        isValid: (v: unknown): v is { n: number } | null =>
          v === null || (typeof v === 'object' && typeof (v as { n?: unknown }).n === 'number')
      }
    }
    const stored = { w: { n: 1 } }
    const result = mergeStored<Boxed>(stored, boxed)
    expect(result.data.w).toEqual({ n: 1 })
    expect(result.data.w).not.toBe(stored.w)
  })
})

describe('checkPatch', () => {
  const writable = ['a'] as const

  it.each([
    ['null', null],
    ['an array', ['a']],
    ['a string', 'a'],
    ['a number', 7],
    ['a Map', new Map([['a', 'x']])]
  ])('F023_AC3_checkPatchRejectsNotAnObject: %s', (_label, value) => {
    expect(checkPatch(value, fields, 'all')).toEqual({
      ok: false,
      field: null,
      reason: 'not-an-object'
    })
  })

  it('F023_AC3_checkPatchRejectsUnknownField', () => {
    expect(checkPatch({ z: 1 }, fields, 'all')).toEqual({
      ok: false,
      field: 'z',
      reason: 'unknown-field'
    })
    // One bad key rejects the whole patch, even next to a valid one.
    expect(checkPatch({ a: 'x', z: 1 }, fields, 'all')).toMatchObject({
      ok: false,
      reason: 'unknown-field'
    })
  })

  it('F023_AC3_checkPatchRejectsNotWritableField', () => {
    expect(checkPatch({ b: 'x' }, fields, writable)).toEqual({
      ok: false,
      field: 'b',
      reason: 'not-writable'
    })
    // 'all' (main's own writes) allows it.
    expect(checkPatch({ b: 'x' }, fields, 'all')).toEqual({ ok: true, changes: { b: 'x' } })
  })

  it('F023_AC3_checkPatchRejectsInvalidValue', () => {
    expect(checkPatch({ a: 5 }, fields, writable)).toEqual({
      ok: false,
      field: 'a',
      reason: 'invalid-value'
    })
  })

  it('F023_AC3_checkPatchAcceptsAValidPatch', () => {
    expect(checkPatch({ a: 'x' }, fields, writable)).toEqual({ ok: true, changes: { a: 'x' } })
    expect(checkPatch({}, fields, writable)).toEqual({ ok: true, changes: {} })
    // A plain object with no prototype is still a plain object.
    expect(checkPatch(Object.assign(Object.create(null), { a: 'x' }), fields, writable)).toEqual({
      ok: true,
      changes: { a: 'x' }
    })
  })
})

describe('pickFields', () => {
  it('F023_AC3_pickFieldsCopiesOnlyTheNamedKeys', () => {
    const data = { a: 'x', b: 'y', c: 'z' }
    expect(pickFields(data, ['a', 'c'])).toEqual({ a: 'x', c: 'z' })
    expect(pickFields(data, [])).toEqual({})
  })
})
