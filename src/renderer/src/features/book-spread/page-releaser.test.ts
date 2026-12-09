import { describe, expect, it, vi } from 'vitest'
import { createPageReleaser } from './page-releaser'

describe('page releaser', () => {
  it('F024_AC2_releasedOnceWhenPageLeaves', () => {
    const release = vi.fn<(pageNumber: number) => void>()
    const releaser = createPageReleaser(release)

    // The first update only records the window.
    releaser.update([1, 2, 3, 4, 5])
    expect(release).not.toHaveBeenCalled()

    // The window moves: one call for each page that left, none for the pages that stay or arrive.
    releaser.update([3, 4, 5, 6, 7])
    expect(release.mock.calls.map(([page]) => page).sort()).toEqual([1, 2])

    // The same window again: nothing.
    release.mockClear()
    releaser.update([3, 4, 5, 6, 7])
    releaser.update([7, 6, 5, 4, 3]) // order alone changes nothing
    expect(release).not.toHaveBeenCalled()

    // A page that leaves, comes back and leaves again is released again.
    releaser.update([4, 5, 6, 7, 8]) // 3 leaves
    expect(release.mock.calls.map(([page]) => page)).toEqual([3])
    releaser.update([3, 4, 5, 6, 7]) // 3 returns, 8 leaves
    expect(release.mock.calls.map(([page]) => page)).toEqual([3, 8])
    releaser.update([4, 5, 6, 7, 8]) // 3 leaves again
    expect(release.mock.calls.map(([page]) => page)).toEqual([3, 8, 3])

    // Every page of a window that jumps far away leaves once.
    release.mockClear()
    releaser.update([100, 101])
    expect(release.mock.calls.map(([page]) => page).sort((a, b) => a - b)).toEqual([4, 5, 6, 7, 8])
  })
})
