// The pdf/ module over real PDF.js (legacy build, in Node) and the generated fixtures.
import { createCanvas } from '@napi-rs/canvas'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readGenerated } from '../../../../test-utils/fixtures'
import { PdfLoadError } from './errors'
import { createPdfApi } from './pdf-api'
import { NODE_DOCUMENT_OPTIONS, createNodeEngine } from './test-support/node-engine'
import type { PdfDocument } from './types'

function setup() {
  const node = createNodeEngine()
  const api = createPdfApi({
    engine: node,
    options: NODE_DOCUMENT_OPTIONS,
    devicePixelRatio: () => 1,
    warn: vi.fn(),
    // F-011: only renderCover makes canvases; these tests don't call it.
    createCanvas: () => {
      throw new Error('this test makes no cover canvas')
    }
  })
  return { node, api }
}

const opened: PdfDocument[] = []
afterEach(async () => {
  await Promise.all(opened.splice(0).map((doc) => doc.destroy()))
})

async function open(api: ReturnType<typeof setup>['api'], name: string): Promise<PdfDocument> {
  const doc = await api.loadDocument(readGenerated(name))
  opened.push(doc)
  return doc
}

describe('real PDF.js', () => {
  it('F002_AC4_scriptedFieldKeepsOriginalValue', async () => {
    const { api, node } = setup()
    const doc = await open(api, 'scripted.pdf')
    // The AC says "loaded and rendered": render page 1 through the module, then read the field.
    const canvas = Object.assign(createCanvas(1, 1), { style: { width: '', height: '' } })
    const handle = api.renderPage(doc, 1, canvas, { cssWidth: 300, cssHeight: 400 })
    expect(await handle.done).toBe('rendered')
    const pdf = await node.tasks[0].promise
    // The fixture really carries the script (so "it did not run" means something) ...
    // (PDF.js 6 returns Maps here.)
    const actions = await pdf.getJSActions()
    expect((actions?.get('OpenAction') ?? []).join('\n')).toContain('app.alert("SCRIPT RAN")')
    // ... and the field keeps its original value.
    const fields = await pdf.getFieldObjects()
    const probe = fields?.get('probe')?.find((entry) => 'value' in entry)
    expect(probe?.value).toBe('untouched')
  })

  it('F002_AC5_rotatedPageSizesSwapped', async () => {
    const { api } = setup()
    const doc = await open(api, 'rotated.pdf')
    expect(await doc.getPageSizes()).toEqual([
      { width: 300, height: 400 },
      { width: 400, height: 300 },
      { width: 300, height: 400 },
      { width: 400, height: 300 }
    ])
  })

  it('F002_AC6_corruptPdfIsDamaged', async () => {
    const { api } = setup()
    const failure = await api.loadDocument(readGenerated('corrupt.pdf')).catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(PdfLoadError)
    expect(failure).toMatchObject({ reason: 'damaged' })
  })

  it('F002_AC6_notAPdfIsDamaged', async () => {
    const { api } = setup()
    const failure = await api.loadDocument(readGenerated('not-a-pdf.pdf')).catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(PdfLoadError)
    expect(failure).toMatchObject({ reason: 'damaged' })
  })

  it('F002_AC6_passwordPdfIsPassword', async () => {
    const { api } = setup()
    const failure = await api.loadDocument(readGenerated('password.pdf')).catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(PdfLoadError)
    expect(failure).toMatchObject({ reason: 'password' })
  })

  it('F002_AC6_ownerPasswordPdfLoads', async () => {
    const { api } = setup()
    const doc = await open(api, 'owner-password.pdf')
    expect(doc.pageCount).toBe(3)
    // The fingerprint changes with every regeneration of this fixture: never compare it to a value.
    expect(doc.fingerprint).toEqual(expect.any(String))
    expect(doc.fingerprint.length).toBeGreaterThan(0)
  })
})

describe('F-025 links in real PDF.js', () => {
  it('F025_AC2_linksPdfWithRealPdfjs', async () => {
    const { api } = setup()
    const doc = await open(api, 'links.pdf')
    const first = await doc.getLinks(1)
    expect(first.map((l) => l.target)).toEqual([
      { kind: 'page', page: 3 },
      { kind: 'page', page: 5 },
      { kind: 'web', url: 'https://example.com/' }
    ])
    // The rectangles have an area and lie inside the 432 x 648 page.
    for (const { rect } of first) {
      expect(rect[0]).toBeLessThan(rect[2])
      expect(rect[1]).toBeLessThan(rect[3])
      expect(rect[0]).toBeGreaterThanOrEqual(0)
      expect(rect[1]).toBeGreaterThanOrEqual(0)
      expect(rect[2]).toBeLessThanOrEqual(432)
      expect(rect[3]).toBeLessThanOrEqual(648)
    }
    expect((await doc.getLinks(3)).map((l) => l.target)).toEqual([{ kind: 'page', page: 1 }])
    expect((await doc.getLinks(5)).map((l) => l.target)).toEqual([{ kind: 'page', page: 1 }])
    expect((await doc.getLinks(2)).map((l) => l.target)).toEqual([])
    expect(await doc.getPageRotation(1)).toBe(0)
  })

  it('F025_AC2_rotatedPageRotationFromRealPdfjs', async () => {
    const { api } = setup()
    const doc = await open(api, 'rotated.pdf')
    const rotations = await Promise.all([1, 2, 3, 4].map((n) => doc.getPageRotation(n)))
    // The fixture's pages carry /Rotate 0, 90, 180 and 270.
    expect(rotations).toEqual([0, 90, 180, 270])
  })
})

describe('real PDF.js titles (F-027)', () => {
  it('F027_AC1_realPdfjsReadsRtlAndCjkTitles', async () => {
    const { api } = setup()
    const titleOf = async (name: string): Promise<string | null> => (await open(api, name)).getMetadataTitle()
    expect(await titleOf('rtl.pdf')).toBe('ספר בדיקה')
    expect(await titleOf('cjk.pdf')).toBe('中文测试书')
    // the raw string, before the sensible-title rule
    expect(await titleOf('bad-title.pdf')).toBe('Microsoft Word - report.docx')
    expect(await titleOf('long-title.pdf')).toHaveLength(120)
    // the generator leaves one-page.pdf without a title
    expect(await titleOf('one-page.pdf')).toBeNull()
  })
})
