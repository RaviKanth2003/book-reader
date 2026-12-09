import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createBookAccess } from '../book-access'
import { allowTestPath } from './test-allow-open-path'

describe('allowTestPath', () => {
  it('testAllowOpenPath_onlyFixturesAndTemp', () => {
    const fixtures = 'C:\\app\\test-fixtures'
    const temp = tmpdir()
    const roots = [fixtures, temp]
    const access = createBookAccess()

    const accepted = [`${fixtures}\\books\\Some Book.pdf`, join(temp, 'x', 'gone.pdf')]
    for (const path of accepted) {
      expect(allowTestPath(path, roots, access), path).toBe(true)
      expect(access.isAllowed(path), path).toBe(true)
    }

    const refused: unknown[] = [
      'C:\\other\\a.pdf',
      `${fixtures}\\..\\secret.pdf`,
      `${fixtures}\\notes.txt`,
      join(temp, 'x', 'notes.txt'),
      '\\\\host\\share\\x.pdf',
      42
    ]
    for (const path of refused) {
      expect(allowTestPath(path, roots, access), String(path)).toBe(false)
      if (typeof path === 'string') expect(access.isAllowed(path), path).toBe(false)
    }
  })
})
