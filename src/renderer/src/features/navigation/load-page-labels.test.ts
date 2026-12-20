import { describe, expect, it, vi } from 'vitest'
import type { PdfDocument } from '../../pdf'
import { loadLabelsWithOffset, loadPageLabels } from './load-page-labels'

const docWith = (getPageLabels: () => Promise<string[] | null>): PdfDocument =>
  ({ pageCount: 2, fingerprint: 'fp', getPageLabels }) as unknown as PdfDocument

describe('loadPageLabels', () => {
  it('navigation_pageLabelsOrNull', async () => {
    const warn = vi.fn()
    expect(await loadPageLabels(docWith(() => Promise.resolve(['i', 'ii'])), warn)).toEqual([
      'i',
      'ii'
    ])
    expect(await loadPageLabels(docWith(() => Promise.resolve(null)), warn)).toBeNull()
    expect(warn).not.toHaveBeenCalled()

    const failing = Object.assign(new Error('secret-label-text'), { name: 'LabelError' })
    expect(await loadPageLabels(docWith(() => Promise.reject(failing)), warn)).toBeNull()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith('[navigation] page labels unavailable: LabelError')

    const wrong = ['secret-a', 'secret-b', 'secret-c']
    expect(await loadPageLabels(docWith(() => Promise.resolve(wrong)), warn)).toBeNull()
    expect(warn).toHaveBeenCalledTimes(2)
    expect(warn).toHaveBeenLastCalledWith('[navigation] page labels unavailable: wrong count')
    for (const [message] of warn.mock.calls as string[][]) {
      expect(message).not.toContain('secret')
    }
  })
})

describe('loadLabelsWithOffset (F-040)', () => {
  const four = (getPageLabels: () => Promise<string[] | null>): PdfDocument =>
    ({ pageCount: 4, fingerprint: 'fp', getPageLabels }) as unknown as PdfDocument

  // Catches: a source that skips applyPageOffset, one that applies it over real labels, and one
  // that gives up (null) when the labels can't be read although an offset is set.
  it('F040_AC4_loadLabelsWithOffset', async () => {
    const warn = vi.fn()
    // no labels + offset 2: the offset labels; offset 0: null as today
    expect(await loadLabelsWithOffset(four(() => Promise.resolve(null)), 2, warn)).toEqual([
      'i',
      'ii',
      '1',
      '2'
    ])
    expect(await loadLabelsWithOffset(four(() => Promise.resolve(null)), 0, warn)).toBeNull()
    // real labels are untouched
    const real = ['Cover', 'i', 'ii', '1']
    expect(await loadLabelsWithOffset(four(() => Promise.resolve(real)), 2, warn)).toEqual(real)
    expect(warn).not.toHaveBeenCalled()

    // labels can't be read: still the offset labels; the warning has the error name only
    const failing = Object.assign(new Error('secret-label-text'), { name: 'LabelError' })
    expect(await loadLabelsWithOffset(four(() => Promise.reject(failing)), 2, warn)).toEqual([
      'i',
      'ii',
      '1',
      '2'
    ])
    expect(warn).toHaveBeenCalledTimes(1)
    for (const [message] of warn.mock.calls as string[][]) expect(message).not.toContain('secret')

    // not exactly one label per page counts as "no labels" (F-004): the offset still applies
    expect(
      await loadLabelsWithOffset(four(() => Promise.resolve(['a', 'b', 'c'])), 2, warn)
    ).toEqual(['i', 'ii', '1', '2'])
  })
})
