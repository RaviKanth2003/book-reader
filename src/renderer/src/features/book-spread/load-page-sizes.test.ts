import { describe, expect, it, vi } from 'vitest'
import type { PdfDocument, Size } from '../../pdf'
import { loadPageSizes } from './load-page-sizes'

const docWith = (getPageSizes: () => Promise<Size[]>): PdfDocument =>
  ({ pageCount: 2, fingerprint: 'fp', getPageSizes }) as unknown as PdfDocument

describe('loadPageSizes', () => {
  it('bookView_pageSizesOrNull', async () => {
    const warn = vi.fn()
    const a = { width: 432, height: 648 }
    const b = { width: 100, height: 100 }
    expect(await loadPageSizes(docWith(() => Promise.resolve([a, b])), warn)).toEqual([a, b])
    expect(warn).not.toHaveBeenCalled()

    const failing = Object.assign(new Error('secret page text'), { name: 'SizeError' })
    expect(await loadPageSizes(docWith(() => Promise.reject(failing)), warn)).toBeNull()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith('[book-view] page sizes unavailable: SizeError')

    expect(await loadPageSizes(docWith(() => Promise.resolve([a])), vi.fn())).toBeNull()
  })
})
