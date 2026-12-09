import { describe, expect, it } from 'vitest'
import { reopenTarget } from './reopen-target'

const saved = { page: 120, pageCount: 190, fingerprint: 'fp-a', fileSize: 5_000_000 }
const same = { pageCount: 190, fingerprint: 'fp-a', fileSize: 5_000_000 }

describe('reopenTarget', () => {
  it('F026_AC4_reopenTargetTable', () => {
    expect(reopenTarget(saved, same)).toEqual({ page: 120, changed: false })

    expect(reopenTarget(saved, { ...same, fingerprint: 'fp-b' }), 'fingerprint').toEqual({
      page: 1,
      changed: true
    })
    expect(reopenTarget(saved, { ...same, pageCount: 191 }), 'pageCount').toEqual({
      page: 1,
      changed: true
    })
    expect(reopenTarget(saved, { ...same, fileSize: 5_000_001 }), 'fileSize').toEqual({
      page: 1,
      changed: true
    })
    // All three differ.
    expect(reopenTarget(saved, { pageCount: 1, fingerprint: 'x', fileSize: 1 })).toEqual({
      page: 1,
      changed: true
    })
  })

  it('F026_AC4_savedPageLargerThanNewPageCountOpensPageOne', () => {
    expect(reopenTarget({ ...saved, page: 150 }, { ...same, pageCount: 119 })).toEqual({
      page: 1,
      changed: true
    })
  })

  it('F026_AC1_savedPageOneIsKept', () => {
    expect(reopenTarget({ ...saved, page: 1 }, same)).toEqual({ page: 1, changed: false })
  })
})
