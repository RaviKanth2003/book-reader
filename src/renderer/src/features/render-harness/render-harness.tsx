// The render harness page (F-002 e2e tests only). Loaded lazily by root.tsx, and only when the
// preload exposed window.bookReaderE2E (BOOK_READER_E2E=1) and the hash is #render-harness.
import { useEffect, useRef, useState } from 'react'
import type { HarnessPage } from '../../../../shared/e2e'
import type { PdfDocument } from '../../pdf'
import { PageCanvas } from '../page-canvas/page-canvas'
import { createHarnessApi } from './harness-api'

interface Slots {
  doc: PdfDocument | null
  pages: HarnessPage[]
  /** Part of every key: each show() mounts fresh PageCanvas components; update() keeps them. */
  generation: number
  /** New on every setSlots, so the harness can tell when React has applied it. */
  revision: number
}

export default function RenderHarness(): React.JSX.Element {
  const slotsRef = useRef<HTMLDivElement>(null)
  const rawRef = useRef<HTMLDivElement>(null)
  const [slots, setSlots] = useState<Slots>({ doc: null, pages: [], generation: 0, revision: 0 })

  useEffect(() => {
    const api = createHarnessApi({
      setSlots: (doc, pages, generation, revision) => setSlots({ doc, pages, generation, revision }),
      slotsRoot: () => slotsRef.current,
      rawRoot: () => rawRef.current
    })
    window.__renderHarness = api
    return () => {
      delete window.__renderHarness
      api.dispose()
    }
  }, [])

  const { doc, pages, generation, revision } = slots
  return (
    <div className="h-full overflow-auto bg-reading-bg p-4">
      <h1 className="mb-4 text-lg font-extrabold text-text">Render harness</h1>
      <div ref={slotsRef} className="flex flex-wrap items-start gap-2">
        {doc !== null &&
          pages.map((page, index) => (
            <div
              key={`${generation}-${index}`}
              data-slot={index}
              data-generation={generation}
              data-revision={revision}
              className="shrink-0 shadow-page"
            >
              <PageCanvas
                doc={doc}
                pageNumber={page.pageNumber}
                cssWidth={page.cssWidth}
                cssHeight={page.cssHeight}
              />
            </div>
          ))}
      </div>
      <div ref={rawRef} className="mt-4 flex flex-wrap items-start gap-2" />
    </div>
  )
}
