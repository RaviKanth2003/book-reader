import { describe, expect, it, vi } from 'vitest'
import { createTitlesFile, cutTitle, exceeds, MAX_SAVE_TITLE_CHARS, MAX_TITLE_CHARS, titlesField } from './titles-file'

const entry = (title: string | null = 'A title', stamp = '1234-5678'): { stamp: string; title: string | null } => ({
  stamp,
  title
})

describe('titlesField (F-027)', () => {
  it('F027_AC6_titlesFieldRejectsBadEntries', async () => {
    expect(MAX_TITLE_CHARS).toBe(400)
    expect(MAX_SAVE_TITLE_CHARS).toBe(4000)
    expect(titlesField.default).toEqual({})

    // valid: empty, a title, null (read, none), exactly 400 code points (astral ones count once)
    expect(titlesField.isValid({})).toBe(true)
    expect(titlesField.isValid({ key_a: entry(), key_b: entry(null, '0-0') })).toBe(true)
    expect(titlesField.isValid({ key_a: entry('x'.repeat(400)) })).toBe(true)
    expect(titlesField.isValid({ key_a: entry('\u{1F4DA}'.repeat(400)) })).toBe(true)
    expect(titlesField.isValid({ key_a: entry('ספר בדיקה') })).toBe(true)

    const invalid: Array<[string, unknown]> = [
      ['a stamp with letters', { k: entry('T', '12-ab') }],
      ['a stamp with no dash', { k: entry('T', '12345') }],
      ['an empty stamp', { k: entry('T', '') }],
      ['a negative stamp', { k: entry('T', '-5-6') }],
      ['a numeric stamp', { k: { stamp: 5, title: 'T' } }],
      ['an extra key', { k: { stamp: '1-1', title: 'T', author: 'X' } }],
      ['a missing title', { k: { stamp: '1-1' } }],
      ['a missing stamp', { k: { title: 'T' } }],
      ['a title of 401 characters', { k: entry('x'.repeat(401)) }],
      ['a title of 401 code points', { k: entry('\u{1F4DA}'.repeat(401)) }],
      ['a numeric title', { k: { stamp: '1-1', title: 5 } }],
      ['an entry that is a string', { k: 'T' }],
      ['an entry that is null', { k: null }],
      ['a list', [entry()]],
      ['a string', 'titles'],
      ['null', null]
    ]
    for (const [label, value] of invalid) expect(titlesField.isValid(value), label).toBe(false)

    // through a saved file: a bad stored map resets to {}, the warning names the field, not the text
    const warn = vi.fn<(message: string) => void>()
    const storage = {
      load: vi.fn(() =>
        Promise.resolve({
          data: { titles: { k: entry('Secret Text', 'bad') }, schemaVersion: 1 },
          readOnly: false
        })
      ),
      save: vi.fn(() => Promise.resolve())
    }
    const file = createTitlesFile({ storage: storage as never, log: { info: vi.fn(), warn } as never })
    await file.load()
    expect(file.get().data.titles).toEqual({})
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0]?.[0])).toContain('titles')
    expect(String(warn.mock.calls[0]?.[0])).not.toContain('Secret')

    // valid entries survive a load; the file is named titles and the page sees no field
    storage.load.mockResolvedValueOnce({
      data: { titles: { key_a: entry('Kept'), key_b: entry(null) }, schemaVersion: 1 },
      readOnly: false
    } as never)
    const again = createTitlesFile({ storage: storage as never, log: { info: vi.fn(), warn: vi.fn() } as never })
    await again.load()
    expect(again.get().data.titles).toEqual({ key_a: entry('Kept'), key_b: entry(null) })
    expect(again.name).toBe('titles')
    expect(again.rendererFields).toEqual([])
    expect(storage.load).toHaveBeenLastCalledWith('titles', expect.objectContaining({ currentVersion: 1 }))
  })

  it('F027_AC6_cutTitleKeepsTheFirst400CodePoints', () => {
    expect(cutTitle('short')).toBe('short')
    expect(cutTitle('x'.repeat(400))).toBe('x'.repeat(400))
    expect(cutTitle('x'.repeat(401))).toBe('x'.repeat(400))
    // a surrogate pair is one code point and is never split
    const cut = cutTitle(`${'a'.repeat(399)}\u{1F4DA}${'b'.repeat(50)}`)
    expect(cut).toBe(`${'a'.repeat(399)}\u{1F4DA}`)
    expect([...cut]).toHaveLength(400)
    expect(cutTitle('\u{1F4DA}'.repeat(500))).toBe('\u{1F4DA}'.repeat(400))
  })
})

describe('exceeds (F-027 review)', () => {
  it('F027_exceedsRefusesAHugeTextAtOnce', () => {
    const huge = 'x'.repeat(10_000_000)
    const start = performance.now()
    expect(exceeds(huge, MAX_SAVE_TITLE_CHARS)).toBe(true)
    expect(performance.now() - start, 'a huge title was counted slowly').toBeLessThan(50)
    expect(exceeds('x'.repeat(4000), 4000)).toBe(false)
    expect(exceeds('\u{1F4DA}'.repeat(4000), 4000)).toBe(false)
    expect(exceeds('\u{1F4DA}'.repeat(4001), 4000)).toBe(true)
  })
})
