import { describe, expect, it, vi } from 'vitest'
import { createWebSearch } from './web-search'

function setup(over: { pending?: boolean; openFails?: boolean } = {}) {
  const state = { time: 10_000, pending: over.pending ?? false }
  const openExternal = vi.fn<(url: string) => Promise<void>>(() =>
    over.openFails ? Promise.reject(new Error('no browser')) : Promise.resolve()
  )
  const log = vi.fn<(message: string) => void>()
  const search = createWebSearch({
    openExternal,
    linkQuestionPending: () => state.pending,
    log,
    now: () => state.time
  })
  return { search, state, openExternal, log }
}

const SECRET = 'zebra-secret-phrase'

describe('createWebSearch (F-035)', () => {
  // Catches: a missing sender check, a check that skips one argument type, a length limit on the
  // normalized text instead of `text.length`, an unknown site id that falls back to Google, a
  // wrong argument count, a log line that holds the text, more than one log line per refusal.
  it('F035_AC6_refusedCallsOpenNothing', async () => {
    const table: { name: string; args: unknown[]; main?: boolean; field: string }[] = [
      { name: 'number text', args: [5, 'google'], field: 'text' },
      { name: 'object text', args: [{ text: SECRET }, 'google'], field: 'text' },
      { name: 'null text', args: [null, 'google'], field: 'text' },
      { name: 'undefined text', args: [undefined, 'google'], field: 'text' },
      { name: 'empty text', args: ['', 'google'], field: 'text' },
      { name: 'blank text', args: ['  \n\t ', 'google'], field: 'text' },
      { name: 'only soft hyphens', args: ['\u00AD\u00AD', 'google'], field: 'text' },
      { name: 'over 10,000', args: ['a'.repeat(10_001), 'google'], field: 'text' },
      { name: 'unknown site', args: [SECRET, 'yahoo'], field: 'site' },
      { name: 'number site', args: [SECRET, 1], field: 'site' },
      { name: 'url as site', args: [SECRET, 'https://evil.test/'], field: 'site' },
      { name: 'missing site', args: [SECRET], field: 'arguments' },
      { name: 'no arguments', args: [], field: 'arguments' },
      { name: 'extra argument', args: [SECRET, 'google', 'https://evil.test/'], field: 'arguments' },
      { name: 'other sender', args: [SECRET, 'google'], main: false, field: 'sender' }
    ]
    for (const row of table) {
      const t = setup()
      await expect(t.search.open(row.args, row.main ?? true), row.name).rejects.toThrow()
      expect(t.openExternal, row.name).not.toHaveBeenCalled()
      expect(t.log, row.name).toHaveBeenCalledTimes(1)
      const line = String(t.log.mock.calls[0]?.[0])
      expect(line, row.name).toContain('[search] rejected')
      expect(line, row.name).toContain(row.field)
      expect(line, row.name).not.toContain(SECRET)
    }

    // Exactly 10,000 characters is accepted (the cap is "over 10,000").
    const edge = setup()
    await expect(edge.search.open(['a'.repeat(10_000), 'google'], true)).resolves.toBe('truncated')
    expect(edge.openExternal).toHaveBeenCalledTimes(1)

    // The link question is open: a valid call rejects and opens nothing.
    const pending = setup({ pending: true })
    await expect(pending.search.open([SECRET, 'google'], true)).rejects.toThrow()
    expect(pending.openExternal).not.toHaveBeenCalled()
    expect(pending.log).toHaveBeenCalledTimes(1)
    expect(String(pending.log.mock.calls[0]?.[0])).not.toContain(SECRET)
    // A refused call does not start the rate window.
    pending.state.pending = false
    await expect(pending.search.open([SECRET, 'google'], true)).resolves.toBe('opened')
  })

  // Catches: a window of 999 or 1,001 ms, a toast-worthy result for a too-soon call, a window
  // started by a refused call, a window not started by an opened one, a second log shape.
  it('F035_AC6_rateLimitTooSoon', async () => {
    const t = setup()
    await expect(t.search.open(['first words', 'google'], true)).resolves.toBe('opened')
    expect(t.openExternal).toHaveBeenCalledTimes(1)

    t.state.time += 999
    await expect(t.search.open(['second words', 'google'], true)).resolves.toBe('too-soon')
    expect(t.openExternal).toHaveBeenCalledTimes(1)
    expect(t.log).toHaveBeenLastCalledWith('[search] rejected (rate: too soon)')

    // The too-soon call did not move the window: 1,000 ms after the opened search it opens.
    t.state.time += 1
    await expect(t.search.open(['second words', 'google'], true)).resolves.toBe('opened')
    expect(t.openExternal).toHaveBeenCalledTimes(2)

    // A refused call (bad site) inside the window is a rejection, not 'too-soon'.
    t.state.time += 10
    await expect(t.search.open(['x', 'yahoo'], true)).rejects.toThrow()
  })

  // Catches: a log that holds the text or the URL, a log without the site id and the code point
  // count, a call to openExternal with the string from before the parse.
  it('F035_AC7_openedLogHasNoText', async () => {
    const t = setup()
    const text = `${SECRET} & more`
    await expect(t.search.open([text, 'google'], true)).resolves.toBe('opened')
    expect(t.openExternal).toHaveBeenCalledTimes(1)
    expect(t.openExternal).toHaveBeenCalledWith(
      `https://www.google.com/search?q=${encodeURIComponent(text)}`
    )
    expect(t.log).toHaveBeenCalledTimes(1)
    expect(t.log).toHaveBeenCalledWith(`[search] google: opened (${[...text].length} chars)`)
    for (const [line] of t.log.mock.calls) {
      expect(line).not.toContain(SECRET)
      expect(line).not.toContain('http')
    }

    const wiki = setup()
    await wiki.search.open(['emoji 😀', 'wikipedia'], true)
    expect(wiki.log).toHaveBeenCalledWith('[search] wikipedia: opened (7 chars)')
    expect(wiki.openExternal).toHaveBeenCalledWith(
      `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent('emoji 😀')}`
    )

    // Normalization happens before the encode; the count is of what was sent.
    const messy = setup()
    await messy.search.open(['  infor\u00ADmation \n  now  ', 'duckduckgo'], true)
    expect(messy.openExternal).toHaveBeenCalledWith('https://duckduckgo.com/?q=information%20now')
    expect(messy.log).toHaveBeenCalledWith('[search] duckduckgo: opened (15 chars)')

    // Over 300 code points: 'truncated', 300 sent, the log counts 300.
    const long = setup()
    await expect(long.search.open(['w'.repeat(450), 'bing'], true)).resolves.toBe('truncated')
    expect(long.openExternal).toHaveBeenCalledWith(`https://www.bing.com/search?q=${'w'.repeat(300)}`)
    expect(long.log).toHaveBeenCalledWith('[search] bing: opened (300 chars)')
  })

  // Catches: a swallowed openExternal failure (the renderer would show no toast), and a rate
  // window started by an open that failed (the retry would be 'too-soon').
  it('F035_AC1_openFailureRejects', async () => {
    const t = setup({ openFails: true })
    await expect(t.search.open(['some words', 'google'], true)).rejects.toThrow()
    expect(t.openExternal).toHaveBeenCalledTimes(1)
    expect(t.log.mock.calls.map((c) => String(c[0])).join('\n')).not.toContain('some words')
    expect(t.log.mock.calls.map((c) => String(c[0])).join('\n')).not.toContain(': opened')

    // The failed open did not start the window: the next call is tried at once, and again fails
    // (not 'too-soon').
    await expect(t.search.open(['some words', 'google'], true)).rejects.toThrow()
    expect(t.openExternal).toHaveBeenCalledTimes(2)
  })

  // Catches: marking the rate window only after openExternal resolves (a double click while the
  // first open is still pending would open two tabs).
  it('F035_AC1_secondCallWhilePendingIsTooSoon', async () => {
    const t = setup()
    let release: () => void = () => {}
    t.openExternal.mockImplementationOnce(
      () => new Promise<void>((resolve) => (release = resolve))
    )
    const first = t.search.open(['some words', 'google'], true)
    const second = t.search.open(['some words', 'google'], true)
    await expect(second).resolves.toBe('too-soon')
    expect(t.openExternal).toHaveBeenCalledTimes(1)
    release()
    await expect(first).resolves.toBe('opened')
    expect(t.openExternal).toHaveBeenCalledTimes(1)
  })

  // Catches: a rate window counted from when openExternal resolves (a slow open would stretch it
  // past 1,000 ms).
  it('F035_AC6_rateWindowStartsWhenOpenExternalIsReached', async () => {
    const t = setup()
    let release: () => void = () => {}
    t.openExternal.mockImplementationOnce(
      () => new Promise<void>((resolve) => (release = resolve))
    )
    const slow = t.search.open(['first words', 'google'], true)
    t.state.time += 400
    release()
    await expect(slow).resolves.toBe('opened')

    t.state.time += 599
    await expect(t.search.open(['second words', 'google'], true)).resolves.toBe('too-soon')
    t.state.time += 1
    await expect(t.search.open(['second words', 'google'], true)).resolves.toBe('opened')
    expect(t.openExternal).toHaveBeenCalledTimes(2)
  })
})
