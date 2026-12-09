import { describe, expect, it } from 'vitest'
import { runMigrations } from './migrate'

describe('runMigrations', () => {
  it('F000_AC4_runMigrationsMissingStep', () => {
    expect(runMigrations({ a: 1 }, 1, 3, { 2: (d) => d })).toEqual({
      ok: false,
      reason: 'missing-step',
      fromVersion: 1
    })
  })

  it('F000_AC4_runMigrationsNonObjectResult', () => {
    const nullStep = runMigrations({}, 1, 2, { 1: () => null as never })
    expect(nullStep).toMatchObject({ ok: false, reason: 'not-an-object' })
    const arrayStep = runMigrations({}, 1, 2, { 1: () => [] as never })
    expect(arrayStep).toMatchObject({ ok: false, reason: 'not-an-object' })
    const throwing = runMigrations({}, 1, 2, {
      1: () => {
        throw new Error('boom')
      }
    })
    expect(throwing).toMatchObject({ ok: false, reason: 'threw' })
  })
})
