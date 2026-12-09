import { describe, expect, it, vi } from 'vitest'
import type { OcrPage } from '../../../../shared/ipc'
import { createOcrMemory, readOcrPageFrom } from './ocr-memory'

const result = (page: number): OcrPage => ({
  format: 1,
  lang: 'eng',
  engine: 'test',
  book: { fingerprint: 'f', pageCount: 100, fileSize: 1 },
  page,
  lines: [{ words: [{ text: `word${page}`, rect: [0, 0, 10, 10], conf: 90 }] }],
  createdAt: '2026-11-28T00:00:00.000Z'
})

describe('OCR memory read by search (F-020)', () => {
  it('F020_AC3_searchReadsDontFillOcrMemory', async () => {
    // Memory holds 2 results already (neither is a window page); the latest-10 rule applies.
    const memory = createOcrMemory({ windowPages: () => [], latest: 10 })
    memory.remember(1, result(1))
    memory.remember(2, result(2))
    expect(memory.size()).toBe(2)

    // 30 searched pages: each is fetched, none is remembered.
    const fetch = vi.fn((page: number) => Promise.resolve<OcrPage | null>(result(page)))
    for (let page = 31; page <= 60; page++) {
      const read = await readOcrPageFrom(memory, fetch, page)
      expect(read?.page, `page ${page} is returned`).toBe(page)
    }
    expect(fetch, 'one fetch per page').toHaveBeenCalledTimes(30)
    expect(memory.size(), 'search left memory as it was').toBe(2)
    expect(memory.get(31)).toBeUndefined()

    // A page already in memory is answered from memory: no fetch, the same object.
    fetch.mockClear()
    const kept = result(2)
    memory.remember(2, kept)
    expect(await readOcrPageFrom(memory, fetch, 2)).toBe(kept)
    expect(fetch).not.toHaveBeenCalled()

    // A cache without a result is null; a rejecting fetch is null too, never a throw.
    expect(await readOcrPageFrom(memory, () => Promise.resolve(null), 40)).toBeNull()
    await expect(readOcrPageFrom(memory, () => Promise.reject(new Error('OcrReadError')), 41)).resolves.toBeNull()
    expect(memory.size()).toBe(2)
  })
})
