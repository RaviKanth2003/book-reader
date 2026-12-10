import { describe, expect, it, vi } from 'vitest'
import type { SearchOpenResult } from '../../../../shared/ipc'
import type { SearchSite } from '../../../../shared/search-site'
import { createWebSearchRunner } from './run-web-search'

function setup(result: () => Promise<SearchOpenResult>, site: SearchSite = 'bing') {
  const searchWeb = vi.fn<(text: string, site: SearchSite) => Promise<SearchOpenResult>>(result)
  const toast = vi.fn<(tone: unknown, message: string) => void>()
  const runner = createWebSearchRunner({ searchWeb, site: () => site, toast: toast as never })
  return { runner, searchWeb, toast }
}

describe('createWebSearchRunner (F-035)', () => {
  // Catches: a toast for a normal or too-soon search, a missing or reworded truncation toast, a
  // rejection that escapes (unhandled) or shows no toast, a runner that sends a URL or reads the
  // text again instead of using the text it was given, a site other than the stored one.
  it('F035_AC1_runnerToasts', async () => {
    const opened = setup(() => Promise.resolve('opened'))
    await opened.runner.run('three selected words')
    expect(opened.searchWeb).toHaveBeenCalledTimes(1)
    expect(opened.searchWeb).toHaveBeenCalledWith('three selected words', 'bing')
    expect(opened.toast).not.toHaveBeenCalled()

    const soon = setup(() => Promise.resolve('too-soon'))
    await soon.runner.run('again')
    expect(soon.searchWeb).toHaveBeenCalledTimes(1)
    expect(soon.toast).not.toHaveBeenCalled()

    const cut = setup(() => Promise.resolve('truncated'), 'wikipedia')
    await cut.runner.run('long text')
    expect(cut.searchWeb).toHaveBeenCalledWith('long text', 'wikipedia')
    expect(cut.toast).toHaveBeenCalledTimes(1)
    expect(cut.toast.mock.calls[0]?.[1]).toBe('Searched for the first 300 characters only.')

    const failed = setup(() => Promise.reject(new Error('refused')))
    await expect(failed.runner.run('words')).resolves.toBeUndefined()
    expect(failed.toast).toHaveBeenCalledTimes(1)
    expect(failed.toast.mock.calls[0]?.[1]).toBe("Couldn't open your browser. Nothing was searched.")
  })
})
