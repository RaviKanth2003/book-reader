import { describe, expect, it, vi } from 'vitest'
import { followLink, linkTitle, OTHER_LINK_MESSAGE, type FollowLinkDeps } from './follow-link'

function setup(current: number | null = 1, answer: 'opened' | 'cancelled' | 'rejected' = 'opened') {
  const deps = {
    currentPage: vi.fn(() => current),
    setCurrentPage: vi.fn<(page: number) => void>(),
    openExternal: vi.fn<(url: string) => Promise<'opened' | 'cancelled' | 'rejected'>>(() => Promise.resolve(answer)),
    toast: vi.fn<(message: string) => void>(),
    warn: vi.fn<(message: string) => void>()
  }
  return { deps: deps as FollowLinkDeps, spies: deps }
}

describe('followLink', () => {
  it('F025_AC2_pageTargetSetsCurrentPage', () => {
    const { deps, spies } = setup(1)
    followLink({ kind: 'page', page: 3 }, deps)
    expect(spies.setCurrentPage).toHaveBeenCalledTimes(1)
    expect(spies.setCurrentPage).toHaveBeenCalledWith(3)

    const same = setup(3)
    followLink({ kind: 'page', page: 3 }, same.deps)
    expect(same.spies.setCurrentPage).not.toHaveBeenCalled()
    expect(same.spies.toast).not.toHaveBeenCalled()
    expect(same.spies.openExternal).not.toHaveBeenCalled()
  })

  it('F025_AC3_webTargetCallsOpenExternal', () => {
    const { deps, spies } = setup()
    followLink({ kind: 'web', url: 'https://example.com/' }, deps)
    expect(spies.openExternal).toHaveBeenCalledTimes(1)
    expect(spies.openExternal).toHaveBeenCalledWith('https://example.com/')
    expect(spies.toast).not.toHaveBeenCalled()
    expect(spies.setCurrentPage).not.toHaveBeenCalled()
  })

  it('F025_AC3_rejectedOrFailedOpenOnlyWarns', async () => {
    const rejected = setup(1, 'rejected')
    followLink({ kind: 'web', url: 'https://example.com/' }, rejected.deps)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(rejected.spies.warn).toHaveBeenCalledTimes(1)
    expect(rejected.spies.toast).not.toHaveBeenCalled()

    const failed = setup()
    failed.spies.openExternal.mockRejectedValueOnce(new Error('ipc failed'))
    followLink({ kind: 'web', url: 'https://example.com/' }, failed.deps)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(failed.spies.warn).toHaveBeenCalledTimes(1)
    expect(failed.spies.toast).not.toHaveBeenCalled()

    const cancelled = setup(1, 'cancelled')
    followLink({ kind: 'web', url: 'https://example.com/' }, cancelled.deps)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(cancelled.spies.warn).not.toHaveBeenCalled()
  })

  it('F025_AC5_otherTargetShowsToast', () => {
    expect(OTHER_LINK_MESSAGE).toBe(
      "This link can't be opened: Book Reader opens only web links (http and https)."
    )
    const { deps, spies } = setup()
    followLink({ kind: 'other' }, deps)
    expect(spies.toast).toHaveBeenCalledTimes(1)
    expect(spies.toast).toHaveBeenCalledWith(OTHER_LINK_MESSAGE)
    expect(spies.openExternal).not.toHaveBeenCalled()
    expect(spies.setCurrentPage).not.toHaveBeenCalled()
  })
})

describe('linkTitle', () => {
  it('F025_AC6_linkTitle', () => {
    const labels = ['i', 'ii', 'iii', 'xii']
    expect(linkTitle({ kind: 'page', page: 4 }, labels)).toBe('Go to page xii')
    expect(linkTitle({ kind: 'page', page: 3 }, null)).toBe('Go to page 3')
    expect(linkTitle({ kind: 'web', url: 'https://example.com/' }, labels)).toBe('https://example.com/')
    expect(linkTitle({ kind: 'other' }, null)).toBe('')
  })
})
