import { describe, expect, it, vi } from 'vitest'
import { documentOptions, pdfjsAssetUrls } from './document-options'
import { createPdfApi } from './pdf-api'
import { createFakeEngine, type FakeEngineOptions } from './test-support/fake-engine'
import type { CoverCanvas, OutlineEntry } from './types'

const options = documentOptions(pdfjsAssetUrls('file:///C:/app/out/renderer/index.html'))
const BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46])
const ref = (num: number) => ({ num, gen: 0 })

function setup(engineOptions: FakeEngineOptions = {}) {
  const fake = createFakeEngine(engineOptions)
  const warn = vi.fn<(message: string) => void>()
  const createCanvas = (): CoverCanvas => {
    throw new Error('no covers in these tests')
  }
  const api = createPdfApi({ engine: fake.engine, options, devicePixelRatio: () => 1, warn, createCanvas })
  return { fake, warn, api }
}

const named = (name: string, message = ''): Error => Object.assign(new Error(message), { name })

/** Every entry, depth first (document order), with its level. */
function walk(entries: OutlineEntry[], level = 0): Array<{ entry: OutlineEntry; level: number }> {
  return entries.flatMap((entry) => [{ entry, level }, ...walk(entry.children, level + 1)])
}

describe('PdfDocument.getOutline', () => {
  it('F013_AC4_getOutlineTargetsAndTitles', async () => {
    // null (no outline) gives [].
    const none = setup({ numPages: 10, outline: null })
    expect(await (await none.api.loadDocument(BYTES)).getOutline()).toEqual([])
    const empty = setup({ numPages: 10, outline: [] })
    expect(await (await empty.api.loadDocument(BYTES)).getOutline()).toEqual([])

    const { api, fake, warn } = setup({
      numPages: 10,
      outline: [
        {
          title: '  Spaced \n\t  out   title  ',
          dest: [ref(12), { name: 'XYZ' }, 0, 0, null],
          items: [
            { title: 'Named', dest: 'chapter2', items: [] },
            { title: 'Index', dest: [6, { name: 'Fit' }] }
          ]
        },
        { title: 'Missing name', dest: 'does-not-exist' },
        { title: 'Page ref fails', dest: [ref(99), { name: 'Fit' }] },
        { title: 'Name lookup fails', dest: 'explodes' },
        { title: 'Web', url: 'https://example.com' },
        { title: 'Script', url: 'javascript:alert(1)' },
        { title: 'File', url: 'file:///C:/secret.pdf' },
        { title: 'Mail', url: 'mailto:a@example.com' },
        { title: '   \n ', dest: [0, { name: 'Fit' }] },
        { title: 'Nothing at all' },
        { title: 'Out of range', dest: [10, { name: 'Fit' }] }
      ],
      destinations: { chapter2: [ref(20), { name: 'Fit' }] },
      pageIndexes: { 12: 2, 20: 4 },
      pageIndexErrors: { 99: named('UnknownRefError', 'Secret Title Text') },
      destinationErrors: { explodes: named('FormatError', 'Secret Title Text') }
    })
    const doc = await api.loadDocument(BYTES)
    const outline = await doc.getOutline()

    expect(outline).toEqual([
      {
        id: '0',
        title: 'Spaced out title',
        target: { kind: 'page', page: 3 },
        children: [
          { id: '0.0', title: 'Named', target: { kind: 'page', page: 5 }, children: [] },
          { id: '0.1', title: 'Index', target: { kind: 'page', page: 7 }, children: [] }
        ]
      },
      { id: '1', title: 'Missing name', target: { kind: 'none' }, children: [] },
      { id: '2', title: 'Page ref fails', target: { kind: 'none' }, children: [] },
      { id: '3', title: 'Name lookup fails', target: { kind: 'none' }, children: [] },
      { id: '4', title: 'Web', target: { kind: 'web', url: 'https://example.com/' }, children: [] },
      { id: '5', title: 'Script', target: { kind: 'none' }, children: [] },
      { id: '6', title: 'File', target: { kind: 'none' }, children: [] },
      { id: '7', title: 'Mail', target: { kind: 'none' }, children: [] },
      { id: '8', title: 'Untitled', target: { kind: 'page', page: 1 }, children: [] },
      { id: '9', title: 'Nothing at all', target: { kind: 'none' }, children: [] },
      { id: '10', title: 'Out of range', target: { kind: 'none' }, children: [] }
    ])

    // Computed once and cached: the second call doesn't ask the engine again.
    expect(fake.outlineCalls.count).toBe(1)
    expect(await doc.getOutline()).toEqual(outline)
    expect(fake.outlineCalls.count).toBe(1)

    // A destination that can't be resolved never puts a title into a log line (D10).
    for (const [message] of warn.mock.calls) expect(message).not.toContain('Secret Title Text')
  })

  it('F013_AC4_getOutlineLimits', async () => {
    // A chain 20 levels deep whose root has a 1,000-character title, then 5,980 more top-level
    // entries: 6,000 entries in all.
    const chain = (depth: number): Record<string, unknown> => ({
      title: depth === 20 ? 'L'.repeat(1000) : `Level ${21 - depth}`,
      dest: [0, { name: 'Fit' }],
      items: depth > 1 ? [chain(depth - 1)] : []
    })
    const flat = Array.from({ length: 5980 }, (_, i) => ({ title: `Flat ${i}`, dest: [1, { name: 'Fit' }] }))
    const { api, warn } = setup({ numPages: 10, outline: [chain(20), ...flat] })
    const outline = await (await api.loadDocument(BYTES)).getOutline()

    const all = walk(outline)
    // The first 5,000 entries in document order, at most 16 levels.
    expect(all.length).toBe(5000)
    expect(Math.max(...all.map((e) => e.level))).toBeLessThanOrEqual(15) // levels 0..15 are 16 levels
    expect(Math.max(...all.map((e) => e.level))).toBe(15)
    expect(outline.at(-1)?.title).toBe('Flat 4983')
    expect(outline[1]?.title).toBe('Flat 0')
    // The long title is cut to 300 characters plus an ellipsis.
    expect(outline[0]?.title).toBe(`${'L'.repeat(300)}…`)
    expect(outline[0]?.title.length).toBe(301)

    // One log line, counts only: no title text.
    expect(warn).toHaveBeenCalledTimes(1)
    const message = warn.mock.calls[0]?.[0] ?? ''
    expect(message).toMatch(/^\[pdf\] outline/)
    expect(message).toMatch(/\d/)
    expect(message).not.toContain('LLLL')
    expect(message).not.toContain('Flat')
    expect(message).not.toContain('Level')

    // A cyclic raw tree ends: the limits stop the walk.
    const loop: { title: string; dest: unknown[]; items: unknown[] } = { title: 'Loop', dest: [0], items: [] }
    loop.items.push(loop)
    const cyclic = setup({ numPages: 10, outline: [loop] })
    const loopOutline = await (await cyclic.api.loadDocument(BYTES)).getOutline()
    const loopAll = walk(loopOutline)
    expect(loopAll.length).toBeGreaterThanOrEqual(1)
    expect(loopAll.length).toBeLessThanOrEqual(5000)
    expect(Math.max(...loopAll.map((e) => e.level))).toBeLessThanOrEqual(15)
  })

  it('F013_AC4_outlineLimitLogCountsEverythingCut', async () => {
    // 5,000 entries are kept: 4,000 flat, then 334 parents with 666 children.
    const flat = Array.from({ length: 6000 }, (_, i) => ({ title: `Flat ${i}`, dest: [0] }))
    const nested = Array.from({ length: 1000 }, (_, i) => ({
      title: `Nested ${i}`,
      dest: [0],
      items: [{ title: 'a', dest: [0] }, { title: 'b', dest: [0] }]
    }))
    const { api, warn } = setup({ numPages: 10, outline: [...flat.slice(0, 4000), ...nested, ...flat.slice(4000)] })
    await (await api.loadDocument(BYTES)).getOutline()
    expect(warn).toHaveBeenCalledTimes(1)
    // Cut: the other 666 parents, their 1,334 children, and the 2,000 flat entries after them.
    expect(warn.mock.calls[0]?.[0]).toContain('4000 entries left out')
  })

  it('F013_AC4_getOutlineFailureRejectsAndIsNotCached', async () => {
    const { api, fake, warn } = setup({
      numPages: 10,
      outline: [{ title: 'Secret Chapter Title', dest: [2, { name: 'Fit' }] }],
      outlineFailures: [named('FormatError', 'Secret Chapter Title is broken')]
    })
    const doc = await api.loadDocument(BYTES)

    await expect(doc.getOutline()).rejects.toMatchObject({ name: 'FormatError' })
    // One log line with the error name; no title (D10).
    const outlineLines = warn.mock.calls.map(([m]) => m).filter((m) => /outline/i.test(m))
    expect(outlineLines).toHaveLength(1)
    expect(outlineLines[0]).toContain('FormatError')
    expect(outlineLines[0]).not.toContain('Secret Chapter Title')

    // Not cached: the next call asks the engine again and can succeed.
    expect(await doc.getOutline()).toEqual([
      { id: '0', title: 'Secret Chapter Title', target: { kind: 'page', page: 3 }, children: [] }
    ])
    expect(fake.outlineCalls.count).toBe(2)
  })
})
