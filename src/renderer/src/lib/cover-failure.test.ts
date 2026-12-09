import { describe, expect, it } from 'vitest'
import type { ReadBookResult } from '../../../shared/ipc'
import { PageRenderError, PdfLoadError } from '../pdf/errors'
import { COVER_FAILURE_LABEL, coverFailureOf, coverFailureOfRead } from './cover-failure'

describe('cover failures', () => {
  it('F011_AC5_coverFailureMapping', () => {
    expect(coverFailureOf(new PdfLoadError('damaged'))).toBe('damaged')
    expect(coverFailureOf(new PdfLoadError('password'))).toBe('password')
    expect(coverFailureOf(new PageRenderError(1))).toBe('damaged')
    expect(coverFailureOf(new Error('anything else'))).toBe('unreadable')
    expect(coverFailureOf(new TypeError('type'))).toBe('unreadable')
    expect(coverFailureOf('a string')).toBe('unreadable')
    expect(coverFailureOf(null)).toBe('unreadable')
    expect(coverFailureOf(undefined)).toBe('unreadable')

    const ok: ReadBookResult = { ok: true, path: 'D:\\a.pdf', fileName: 'a.pdf', bytes: new Uint8Array(1) }
    expect(coverFailureOfRead(ok)).toBeNull()
    expect(coverFailureOfRead({ ok: false, path: 'D:\\a.pdf', fileName: 'a.pdf', reason: 'not-pdf' })).toBe(
      'not-pdf'
    )
    expect(
      coverFailureOfRead({ ok: false, path: 'D:\\a.pdf', fileName: 'a.pdf', reason: 'unreadable' })
    ).toBe('unreadable')
  })

  it('F011_AC5_coverFailureLabelsAreTheSpecsWords', () => {
    expect(COVER_FAILURE_LABEL).toEqual({
      damaged: 'Damaged',
      password: 'Password-protected',
      'not-pdf': 'Not a PDF',
      unreadable: "Can't be read"
    })
  })
})
