import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkPlaces } from './place'

const NETWORK = '\\\\nas\\books\\far.pdf'

afterEach(() => {
  vi.useRealTimers()
})

describe('notebook places', () => {
  it('F050_AC3_forwardSlashSharePathNeverTouched', async () => {
    const exists = vi.fn(() => Promise.resolve(true))
    const shares = ['//nas/books/far.pdf', '\\/nas\\books\\far.pdf', '/\\nas/books/far.pdf']
    const places = await checkPlaces(shares, { exists, isKnownPath: () => false })
    // catches: only a leading `\\` counted as a share (a `//` path is the same UNC share on Windows)
    for (const share of shares) expect(places.get(share)).toBe('network')
    expect(exists).not.toHaveBeenCalled()
  })

  it('F050_AC3_networkPathNeverTouched', async () => {
    const exists = vi.fn<(path: string) => Promise<boolean>>(() => Promise.resolve(true))
    const places = await checkPlaces([NETWORK, 'D:\\Books\\a.pdf'], { exists, isKnownPath: () => false })
    // catches: a check made on a share (network contact because the reader looked at the Notebook)
    expect(places.get(NETWORK)).toBe('network')
    expect(places.get('D:\\Books\\a.pdf')).toBe('ok')
    expect(exists.mock.calls.map(([path]) => path)).toEqual(['D:\\Books\\a.pdf'])
  })

  it('F050_AC3_knownNetworkPathIsCheckedLikeAnyOther', async () => {
    const exists = vi.fn((path: string) => Promise.resolve(path === NETWORK))
    const places = await checkPlaces([NETWORK, '\\\\nas\\books\\other.pdf'], {
      exists,
      isKnownPath: (path) => path === NETWORK
    })
    // catches: every `\\` path called "network" (a share the reader chose in the Library or Recent is checked)
    expect(places.get(NETWORK)).toBe('ok')
    expect(places.get('\\\\nas\\books\\other.pdf')).toBe('network')
    expect(exists.mock.calls.map(([path]) => path)).toEqual([NETWORK])
  })

  it('F050_AC3_okMissingAndAnErrorIsMissing', async () => {
    const places = await checkPlaces(['D:\\there.pdf', 'D:\\gone.pdf', 'D:\\locked.pdf'], {
      exists: (path) =>
        path === 'D:\\there.pdf' ? Promise.resolve(true) : path === 'D:\\gone.pdf' ? Promise.resolve(false) : Promise.reject(new Error('EPERM')),
      isKnownPath: () => false
    })
    // catches: a rejection that fails the whole answer, or is called ok
    expect(Object.fromEntries(places)).toEqual({
      'D:\\there.pdf': 'ok',
      'D:\\gone.pdf': 'missing',
      'D:\\locked.pdf': 'missing'
    })
  })

  it('F050_AC3_checksThatNeverAnswerGiveMissingWithin4sAtMost8AtOnce', async () => {
    vi.useFakeTimers()
    // never answers
    const exists = vi.fn(() => new Promise<boolean>(() => undefined))
    const paths = Array.from({ length: 20 }, (_, i) => `D:\\Missing\\book-${i}.pdf`)
    let result: Map<string, string> | null = null
    void checkPlaces(paths, { exists, isKnownPath: () => false }).then((map) => {
      result = map
    })
    await vi.advanceTimersByTimeAsync(0)
    // catches: all 20 started at once; no concurrency limit
    expect(exists).toHaveBeenCalledTimes(8)
    expect(result).toBeNull()
    await vi.advanceTimersByTimeAsync(990)
    expect(exists).toHaveBeenCalledTimes(8)
    await vi.advanceTimersByTimeAsync(30)
    expect(exists).toHaveBeenCalledTimes(16)
    await vi.advanceTimersByTimeAsync(2_900)
    // catches: no cut-off (the Notebook would hang on one dead drive); a cut-off longer than 1 s per wave
    expect(result).not.toBeNull()
    expect(exists).toHaveBeenCalledTimes(20)
    for (const path of paths) expect((result as unknown as Map<string, string>).get(path)).toBe('missing')
  })

  it('F050_AC3_aSlowCheckIsCutOffAtOneSecondNotBefore', async () => {
    vi.useFakeTimers()
    const exists = (): Promise<boolean> => new Promise((resolve) => setTimeout(() => resolve(true), 900))
    const slow = checkPlaces(['D:\\slow.pdf'], { exists, isKnownPath: () => false })
    await vi.advanceTimersByTimeAsync(950)
    // catches: a cut-off shorter than the spec's 1 s (a slow disk called missing)
    expect((await slow).get('D:\\slow.pdf')).toBe('ok')
  })
})
