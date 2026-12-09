import { describe, expect, it, vi } from 'vitest'
import { createPdfApi } from '../../pdf/pdf-api'
import { documentOptions, pdfjsAssetUrls } from '../../pdf/document-options'
import { createFakeEngine, flush } from '../../pdf/test-support/fake-engine'
import type { PdfDocument, RenderCanvas } from '../../pdf/types'
import type { DrawnDetail } from '../../lib/detail-region'
import { createDetailDrawer, type DetailInput } from './detail-drawer'

const options = documentOptions(pdfjsAssetUrls('file:///C:/app/out/renderer/index.html'))
const BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46])
const DPR = 1.5

async function setup() {
  const fake = createFakeEngine({ numPages: 10 })
  const api = createPdfApi({ engine: fake.engine, options, devicePixelRatio: () => DPR,
    warn: vi.fn(),
    createCanvas: () => {
      throw new Error('no cover canvas in this test')
    }
  })
  const doc: PdfDocument = await api.loadDocument(BYTES)
  const canvas: RenderCanvas = { width: 300, height: 150, style: { width: '', height: '' } }
  const reports: Array<DrawnDetail | null> = []
  const drawer = createDetailDrawer({
    canvas,
    render: api.renderPage,
    onDrawn: (d: DrawnDetail | null) => reports.push(d)
  })
  const input = (over: Partial<DetailInput> = {}): DetailInput => ({
    doc,
    pageNumber: 1,
    box: { width: 1200, height: 3200 },
    pageBox: { x: 0, y: 0, width: 1200, height: 3200 },
    visibleArea: { x: 0, y: 0, width: 1200, height: 800 },
    dpr: DPR,
    ...over
  })
  return { fake, doc, canvas, reports, drawer, input }
}

type Setup = Awaited<ReturnType<typeof setup>>

/** The reports that are a finished drawing (not the "nothing drawn" one). */
const drawnReports = (reports: Array<DrawnDetail | null>): DrawnDetail[] =>
  reports.filter((r): r is DrawnDetail => r !== null)

describe('createDetailDrawer', () => {
  it('F032_AC8_detailDrawerCancelsAndFrees', async () => {
    // Each mid-render event cancels the running render; the cancelled one never reports a drawing.
    const cases: Array<{ name: string; redraws: boolean; apply: (s: Setup) => Promise<void> }> = [
      {
        name: 'zoom (new box)',
        redraws: true,
        apply: async (s) => {
          s.drawer.update(
            s.input({
              box: { width: 1600, height: 4267 },
              pageBox: { x: 0, y: 0, width: 1600, height: 4267 }
            })
          )
        }
      },
      {
        name: 'scroll (new visible area)',
        redraws: true,
        apply: async (s) => {
          s.drawer.update(s.input({ visibleArea: { x: 0, y: 2200, width: 1200, height: 800 } }))
        }
      },
      {
        name: 'release (turn or close)',
        redraws: false,
        apply: async (s) => {
          s.drawer.release()
        }
      },
      {
        name: 'doc.destroy()',
        redraws: false,
        apply: async (s) => {
          await s.doc.destroy()
        }
      }
    ]

    for (const c of cases) {
      const s = await setup()
      s.drawer.update(s.input())
      await flush()
      expect(s.fake.renderCalls, c.name).toHaveLength(1)
      // The first render covers the top: the area grown by 25% of 800 = 200 px, so 0..1000 at dpr 1.5.
      expect(s.canvas.width, c.name).toBe(1800)
      expect(s.canvas.height, c.name).toBe(1500)
      expect(s.drawer.drawn(), c.name).toBeNull()

      await c.apply(s)
      await flush()
      expect(s.fake.renderCalls[0].task.cancel, c.name).toHaveBeenCalled()

      if (c.redraws) {
        expect(s.fake.renderCalls, c.name).toHaveLength(2)
        // The earlier render ended cancelled: nothing was reported for it.
        expect(drawnReports(s.reports), c.name).toEqual([])
        s.fake.renderCalls[1].task.resolve()
        await flush()
        expect(drawnReports(s.reports), c.name).toHaveLength(1)
        expect(s.drawer.drawn(), c.name).toEqual(drawnReports(s.reports)[0])
      } else {
        // Released or destroyed: no 'rendered' ever follows.
        s.fake.renderCalls[0].task.resolve()
        await flush()
        expect(drawnReports(s.reports), c.name).toEqual([])
        expect(s.drawer.drawn(), c.name).toBeNull()
      }
    }
  })

  it('F032_AC8_detailDrawerReleaseFreesTheCanvasAndForgets', async () => {
    const s = await setup()
    s.drawer.update(s.input())
    await flush()
    s.fake.renderCalls[0].task.resolve()
    await flush()
    // The finished detail: whole width, top 0..1000 of the page, at dpr 1.5.
    expect(s.drawer.drawn()).toEqual({
      region: { x: 0, y: 0, width: 1200, height: 1000 },
      box: { width: 1200, height: 3200 },
      dpr: DPR
    })
    expect(s.canvas).toMatchObject({ width: 1800, height: 1500 })
    // The drawer never sets the CSS size (the page places the canvas).
    expect(s.canvas.style).toEqual({ width: '', height: '' })

    s.drawer.release()
    expect(s.canvas).toMatchObject({ width: 0, height: 0 })
    expect(s.drawer.drawn()).toBeNull()

    // After a release the same input draws again (nothing is remembered).
    s.drawer.update(s.input())
    await flush()
    expect(s.fake.renderCalls).toHaveLength(2)
  })

  it('F032_AC8_detailDrawerCancelKeepsAFinishedDrawingAndStopsARunningRender', async () => {
    const s = await setup()
    s.drawer.update(s.input())
    await flush()
    s.fake.renderCalls[0].task.resolve()
    await flush()
    const finished = s.drawer.drawn()
    expect(finished).not.toBeNull()
    const reportsBefore = s.reports.length

    // Nothing is running: cancel keeps the canvas, the drawing and the reports (release would not).
    s.drawer.cancel()
    expect(s.canvas).toMatchObject({ width: 1800, height: 1500 })
    expect(s.drawer.drawn()).toEqual(finished)
    expect(s.reports).toHaveLength(reportsBefore)
    expect(s.fake.renderCalls[0].task.cancel).not.toHaveBeenCalled()

    // A running render is stopped and its outcome ignored; the next update draws again.
    s.drawer.update(s.input({ visibleArea: { x: 0, y: 2200, width: 1200, height: 800 } }))
    await flush()
    expect(s.fake.renderCalls).toHaveLength(2)
    s.drawer.cancel()
    await flush()
    expect(s.fake.renderCalls[1].task.cancel).toHaveBeenCalled()
    s.fake.renderCalls[1].task.resolve()
    await flush()
    expect(s.drawer.drawn()).toBeNull()
    expect(drawnReports(s.reports)).toHaveLength(1)
    s.drawer.update(s.input({ visibleArea: { x: 0, y: 2200, width: 1200, height: 800 } }))
    await flush()
    expect(s.fake.renderCalls).toHaveLength(3)
  })

  it('F032_AC4_detailDrawerRedrawsOnlyWhenNeeded', async () => {
    const s = await setup()
    s.drawer.update(s.input())
    await flush()
    s.fake.renderCalls[0].task.resolve()
    await flush()
    // Same input, and a scroll that stays inside the drawn 0..1000: no new render.
    s.drawer.update(s.input())
    s.drawer.update(s.input({ visibleArea: { x: 0, y: 100, width: 1200, height: 800 } }))
    await flush()
    expect(s.fake.renderCalls).toHaveLength(1)
    // Scrolling past the drawn region renders again.
    s.drawer.update(s.input({ visibleArea: { x: 0, y: 2200, width: 1200, height: 800 } }))
    await flush()
    expect(s.fake.renderCalls).toHaveLength(2)
    // A dpr change counts as a size change.
    s.fake.renderCalls[1].task.resolve()
    await flush()
    s.drawer.update(s.input({ visibleArea: { x: 0, y: 2200, width: 1200, height: 800 }, dpr: 1 }))
    await flush()
    expect(s.fake.renderCalls).toHaveLength(3)
  })
})
