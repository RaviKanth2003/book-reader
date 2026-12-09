import { describe, expect, it, vi } from 'vitest'
import type { PdfDocument } from '../../pdf'
import { loadPageLabels } from './load-page-labels'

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
