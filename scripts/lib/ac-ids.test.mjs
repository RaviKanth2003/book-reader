import { describe, expect, it } from 'vitest'
import { findAcIds } from './ac-ids.mjs'

describe('findAcIds', () => {
  it('reads plain "- AC-n:" lines', () => {
    expect(findAcIds('- AC-1: a\n- AC-2: b\n')).toEqual([1, 2])
  })

  it('reads lines with a note in brackets', () => {
    expect(findAcIds('- AC-5: a\n- AC-6 (unit, fake events): b\n- AC-7 (saved data):c')).toEqual([5, 6, 7])
  })

  it('ignores AC mentions that are not list items', () => {
    expect(findAcIds('See AC-3: later.\n  - AC-4: nested\n- AC-8 (open: no close: x\n')).toEqual([])
  })

  it('skips a criterion marked removed, but not one that merely starts with the word', () => {
    expect(findAcIds('- AC-2: a\n- AC-3: removed (learner): no test\n- AC-4: removed items are hidden\n- AC-5: removed\n')).toEqual([2, 4])
  })

  it('reads a note in brackets that runs over two lines', () => {
    // F-057's AC-10 as it stood before Gate 2, with both line endings.
    const lines = [
      '- AC-10 (it looks like the design; measured at 1280 x 800, Light, two shelves of mine and one',
      '  folder): each shelf of mine passes F-069 AC-6',
      '- AC-11: b'
    ]
    expect(findAcIds(lines.join('\n'))).toEqual([10, 11])
    expect(findAcIds(lines.join('\r\n'))).toEqual([10, 11])
  })

  it('does not let a note that is never closed swallow the next criterion', () => {
    expect(findAcIds('- AC-1 (open\n- AC-2: b (c): d\n- AC-3 (open\n  - nested): e\n- AC-4 (open\n\n  later): f\n')).toEqual([2])
  })
})
