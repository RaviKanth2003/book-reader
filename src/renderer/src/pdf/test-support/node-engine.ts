// Real PDF.js (the legacy build, which runs in Node) behind the pdf/ module's engine interface.
// It records every getDocument call and loading task so tests can look inside the document.
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import type { PDFDocumentLoadingTask } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { documentOptions } from '../document-options'
import type { DocumentParams, EngineLoadingTask, PdfEngine } from '../engine'

const require = createRequire(import.meta.url)
const pdfjsDir = dirname(require.resolve('pdfjs-dist/package.json'))
// PDF.js reads these with fs in Node and insists on a trailing slash.
const dirUrl = (...parts: string[]): string => `${join(pdfjsDir, ...parts).replaceAll('\\', '/')}/`

/** The app's options (`documentOptions`) with the asset folders of node_modules instead of URLs. */
export const NODE_DOCUMENT_OPTIONS = documentOptions({
  cMapUrl: dirUrl('cmaps'),
  standardFontDataUrl: dirUrl('standard_fonts'),
  wasmUrl: dirUrl('wasm')
})

export interface NodeEngine extends PdfEngine {
  readonly calls: DocumentParams[]
  readonly tasks: PDFDocumentLoadingTask[]
}

export function createNodeEngine(): NodeEngine {
  const calls: DocumentParams[] = []
  const tasks: PDFDocumentLoadingTask[] = []
  return {
    calls,
    tasks,
    getDocument(params: DocumentParams): EngineLoadingTask {
      calls.push(params)
      // Spread into a plain object: PDF.js 6 has no `enableScripting`/`isEvalSupported` options
      // and its types would reject them in an object literal.
      const task = pdfjs.getDocument({ ...params, verbosity: 0 } as unknown as Parameters<
        typeof pdfjs.getDocument
      >[0])
      tasks.push(task)
      return task as unknown as EngineLoadingTask
    }
  }
}
