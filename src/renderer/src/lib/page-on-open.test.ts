import { describe, expect, it } from 'vitest'
import { pageOnOpen } from './page-on-open'

describe('pageOnOpen', () => {
  it('F012_AC1_pageOnOpenTable', () => {
    const ok = { status: 'ok' as const, page: 120 }
    const changed = { status: 'changed' as const, page: 1 }
    const target = { page: 40, changed: false }
    const changedTarget = { page: 1, changed: true }

    // not the reopen route: the book state decides
    expect(pageOnOpen('other', ok, null)).toEqual({ page: 120, toast: false })
    expect(pageOnOpen('other', changed, null)).toEqual({ page: 1, toast: true })
    expect(pageOnOpen('other', null, null)).toEqual({ page: 1, toast: false })
    // a stray reopen target does not matter on the other route
    expect(pageOnOpen('other', ok, target)).toEqual({ page: 120, toast: false })
    expect(pageOnOpen('other', null, changedTarget)).toEqual({ page: 1, toast: false })

    // the reopen route keeps F-026's page and never toasts here (F-026 shows its own)
    expect(pageOnOpen('reopen', ok, target)).toEqual({ page: 40, toast: false })
    expect(pageOnOpen('reopen', changed, changedTarget)).toEqual({ page: 1, toast: false })
    expect(pageOnOpen('reopen', null, target)).toEqual({ page: 40, toast: false })
    expect(pageOnOpen('reopen', ok, changedTarget)).toEqual({ page: 1, toast: false })
    expect(pageOnOpen('reopen', changed, target)).toEqual({ page: 40, toast: false })
  })
})
