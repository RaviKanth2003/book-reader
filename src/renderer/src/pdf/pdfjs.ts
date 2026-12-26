// The only runtime import of pdfjs-dist in the app. Everything else goes through ./index.ts.
import { getDocument, GlobalWorkerOptions, TextLayer, type PageViewport, type PDFPageProxy } from 'pdfjs-dist'
// Vite copies the worker into out/renderer/assets/ and gives its URL. From a file:// page PDF.js
// starts it through a one-line blob: module (allowed by `worker-src 'self' blob:`).
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { EngineDocument, EngineLoadingTask, EnginePage, PdfEngine } from './engine'
import { stagedTextLayer } from './staged-text-layer'

GlobalWorkerOptions.workerSrc = workerUrl

type InitParameters = Parameters<typeof getDocument>[0]
/** F-008: what PDF.js's TextLayer takes as text: getTextContent()'s result (or a stream of it). */
type TextContentSource = ConstructorParameters<typeof TextLayer>[0]['textContentSource']

/**
 * Narrows a PDF.js page to the engine interface. The two casts are safe by construction:
 * index.ts only accepts HTMLCanvasElement canvases, and pdf-api.ts passes the viewport that this
 * same page's getViewport returned.
 */
function adaptPage(page: PDFPageProxy): EnginePage {
  return {
    view: page.view,
    rotate: page.rotate,
    userUnit: page.userUnit,
    getViewport: (params) => page.getViewport(params),
    render: ({ canvas, viewport, transform }) =>
      page.render({
        canvas: canvas as HTMLCanvasElement,
        viewport: viewport as PageViewport,
        transform
      }),
    getTextContent: () => page.getTextContent(),
    getAnnotations: (params) => page.getAnnotations(params),
    cleanup: () => {
      page.cleanup()
    }
  }
}

export const pdfjsEngine: PdfEngine = {
  getDocument(params): EngineLoadingTask {
    // pdfjs-dist 6 no longer declares enableScripting and isEvalSupported (plan R2). Passing the
    // params through a typed variable, not an object literal, keeps them in the call.
    const init: InitParameters = params
    const task = getDocument(init)
    const promise = task.promise.then(
      (pdf): EngineDocument => ({
        numPages: pdf.numPages,
        fingerprints: pdf.fingerprints,
        getPageLabels: () => pdf.getPageLabels(),
        getMetadata: async () => {
          const { info, metadata } = await pdf.getMetadata()
          return { info, metadata }
        },
        getViewerPreferences: () => pdf.getViewerPreferences(),
        getPage: async (pageNumber) => adaptPage(await pdf.getPage(pageNumber)),
        getDestination: (id) => pdf.getDestination(id),
        getOutline: () => pdf.getOutline(),
        getPageIndex: (ref) => pdf.getPageIndex(ref),
        cleanup: () => pdf.cleanup()
      })
    )
    return { promise, destroy: () => task.destroy() }
  },
  // F-008. The casts are safe by construction: pdf-api.ts passes the text content and the viewport
  // that this engine's own page gave, and index.ts only accepts HTMLElement containers.
  // F-024: built off the page (staged-text-layer.ts says why).
  createTextLayer: ({ textContent, container, viewport }) =>
    stagedTextLayer<ChildNode, HTMLElement>(container as HTMLElement, document.createElement('div'), (stage) =>
      new TextLayer({
        textContentSource: textContent as TextContentSource,
        container: stage,
        viewport: viewport as PageViewport
      })
    )
}
