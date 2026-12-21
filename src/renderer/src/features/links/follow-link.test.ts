import { describe, expect, it, vi } from 'vitest'
import type { JumpSource } from '../navigation/jump'
import { followLink, linkTitle, OTHER_LINK_MESSAGE, type FollowLinkDeps } from './follow-link'

function setup(current: number | null = 1, answer: 'opened' | 'cancelled' | 'rejected' = 'opened') {
  const deps = {
    currentPage: vi.fn(() => current),
    jumpToPage: vi.fn<(page: number, source: JumpSource) => boolean>(() => true),
    openExternal: vi.fn<(url: string) => Promise<'opened' | 'cancelled' | 'rejected'>>(() => Promise.resolve(answer)),
    toast: vi.fn<(message: string) => void>(),
    warn: vi.fn<(message: string) => void>()
  }
  return { deps: deps as FollowLinkDeps, spies: deps }
}

describe('followLink', () => {
  // F-037 AC-1: followLink takes the source and is the one call to jumpToPage (one click, one entry)
  it('F025_AC2_pageTargetSetsCurrentPage', () => {
    const { deps, spies } = setup(1)
    followLink({ kind: 'page', page: 3 }, 'link', deps)
    expect(spies.jumpToPage).toHaveBeenCalledTimes(1)
    expect(spies.jumpToPage).toHaveBeenCalledWith(3, 'link')

    const same = setup(3)
    followLink({ kind: 'page', page: 3 }, 'link', same.deps)
    expect(same.spies.jumpToPage).not.toHaveBeenCalled()
    expect(same.spies.toast).not.toHaveBeenCalled()
    expect(same.spies.openExternal).not.toHaveBeenCalled()
  })

  // wrong implementation caught: a Contents click that passes 'link', or one that calls jumpToPage
  // twice (followLink and jumpTo both calling it: two entries for one click)
  it('F037_AC1_followLinkPassesItsSourceOnce', () => {
    for (const source of ['link', 'contents'] as const) {
      const { deps, spies } = setup(2)
      followLink({ kind: 'page', page: 6 }, source, deps)
      expect(spies.jumpToPage, source).toHaveBeenCalledTimes(1)
      expect(spies.jumpToPage, source).toHaveBeenCalledWith(6, source)
    }
    // web and other targets are not jumps
    const web = setup(2)
    followLink({ kind: 'web', url: 'https://example.com/' }, 'contents', web.deps)
    followLink({ kind: 'other' }, 'contents', web.deps)
    expect(web.spies.jumpToPage).not.toHaveBeenCalled()
  })

  it('F025_AC3_webTargetCallsOpenExternal', () => {
    const { deps, spies } = setup()
    followLink({ kind: 'web', url: 'https://example.com/' }, 'link', deps)
    expect(spies.openExternal).toHaveBeenCalledTimes(1)
    expect(spies.openExternal).toHaveBeenCalledWith('https://example.com/')
    expect(spies.toast).not.toHaveBeenCalled()
    expect(spies.jumpToPage).not.toHaveBeenCalled()
  })

  it('F025_AC3_rejectedOrFailedOpenOnlyWarns', async () => {
    const rejected = setup(1, 'rejected')
    followLink({ kind: 'web', url: 'https://example.com/' }, 'link', rejected.deps)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(rejected.spies.warn).toHaveBeenCalledTimes(1)
    expect(rejected.spies.toast).not.toHaveBeenCalled()

    const failed = setup()
    failed.spies.openExternal.mockRejectedValueOnce(new Error('ipc failed'))
    followLink({ kind: 'web', url: 'https://example.com/' }, 'link', failed.deps)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(failed.spies.warn).toHaveBeenCalledTimes(1)
    expect(failed.spies.toast).not.toHaveBeenCalled()

    const cancelled = setup(1, 'cancelled')
    followLink({ kind: 'web', url: 'https://example.com/' }, 'link', cancelled.deps)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(cancelled.spies.warn).not.toHaveBeenCalled()
  })

  it('F025_AC5_otherTargetShowsToast', () => {
    expect(OTHER_LINK_MESSAGE).toBe(
      "This link can't be opened: Book Reader opens only web links (http and https)."
    )
    const { deps, spies } = setup()
    followLink({ kind: 'other' }, 'link', deps)
    expect(spies.toast).toHaveBeenCalledTimes(1)
    expect(spies.toast).toHaveBeenCalledWith(OTHER_LINK_MESSAGE)
    expect(spies.openExternal).not.toHaveBeenCalled()
    expect(spies.jumpToPage).not.toHaveBeenCalled()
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
