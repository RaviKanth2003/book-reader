// The OCR engine (F-019): one tesseract.js worker (LSTM WebAssembly core, English `best_int` data).
// The only importer of `tesseract.js`, and only through a dynamic import, so the engine's code is
// loaded the first time a scanned page is read, never for a book of text pages.
//
// Every file comes from the app itself (vite-plugins/ocr-assets.ts copies them to out/renderer/ocr):
// the worker script, the core (the worker picks the relaxed-SIMD or SIMD build) and the data.
// No IndexedDB cache (cacheMethod 'none'): the OCR results are cached by main instead.
import type { TesseractLike } from '../../lib/ocr-result'

/** The engine's name in every cache file. */
export const ENGINE_NAME = 'tesseract.js 7.0.0 LSTM eng best_int'

/** Page segmentation mode 3, fully automatic (spike S4: modes 4 and 6 fail on the /Rotate 90 page). */
const PAGE_SEGMENTATION_MODE = '3'

/** The folder the OCR files are published in, next to index.html. */
const OCR_FOLDER = 'ocr/'

export interface EngineOptions {
  workerPath: string
  corePath: string
  langPath: string
  cacheMethod: 'none'
  gzip: true
  /** false: the worker script is loaded from its own file (spike S1), not through a blob: wrapper. */
  workerBlobURL: boolean
  /** No progress logger. Left out of the object: tesseract.js would call an undefined one. */
  logger?: undefined
}

/**
 * All paths under `new URL('ocr/', baseURI)`; never http(s). `missingCore` (test hook) points the
 * core at a file that doesn't exist, so the engine can't start.
 */
export function engineOptions(baseURI: string, options: { missingCore?: boolean } = {}): EngineOptions {
  const folder = new URL(OCR_FOLDER, baseURI).href
  return {
    workerPath: new URL('worker.min.js', folder).href,
    corePath: options.missingCore === true ? new URL('missing-core.wasm.js', folder).href : folder,
    langPath: folder,
    cacheMethod: 'none',
    gzip: true,
    workerBlobURL: false
  }
}

/**
 * Tesseract accepts a resolution of 70 to 2,400 dpi; outside it (or with none) it estimates one and
 * prints "Estimating resolution as …" to the console as an error.
 */
const MIN_DPI = 70
const MAX_DPI = 2400

export interface OcrEngine {
  /**
   * Reads one page image (a PNG blob); the result's word boxes are in image pixels. `dpi`: the
   * image's resolution (renderForOcr's scale × 72), so the engine doesn't have to guess it.
   */
  recognize(image: Blob, dpi?: number): Promise<TesseractLike & { confidence: number }>
  terminate(): Promise<void>
}

interface TesseractModule {
  createWorker(
    langs: string,
    oem: number,
    options: Record<string, unknown>
  ): Promise<{
    setParameters(params: Record<string, string>): Promise<unknown>
    recognize(
      image: Blob,
      options: Record<string, unknown>,
      output: Record<string, boolean>
    ): Promise<{ data: TesseractLike & { confidence: number } }>
    terminate(): Promise<unknown>
  }>
  OEM: { LSTM_ONLY: number }
}

/** tesseract.js is CommonJS: its API is the module itself or its `default`, depending on the bundler. */
async function loadTesseract(): Promise<TesseractModule> {
  const module = (await import('tesseract.js')) as unknown as TesseractModule & { default?: TesseractModule }
  return typeof module.createWorker === 'function' ? module : (module.default as TesseractModule)
}

/**
 * createWorker('eng', OEM.LSTM_ONLY, options) with page segmentation mode 3. Rejects when the
 * worker, the core or the data can't load.
 */
export async function startEngine(options: EngineOptions): Promise<OcrEngine> {
  const tesseract = await loadTesseract()
  const settings: Record<string, unknown> = {
    workerPath: options.workerPath,
    corePath: options.corePath,
    langPath: options.langPath,
    cacheMethod: options.cacheMethod,
    gzip: options.gzip,
    workerBlobURL: options.workerBlobURL,
    // A failed job already rejects its own promise; without a handler tesseract.js would also
    // throw from its message listener (an uncaught page error).
    errorHandler: () => undefined
  }
  const worker = await tesseract.createWorker('eng', tesseract.OEM.LSTM_ONLY, settings)
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PAGE_SEGMENTATION_MODE })
  } catch (error) {
    await worker.terminate().catch(() => undefined)
    throw error
  }
  // In tesseract.js 7 a job sent after terminate() (or still running when it comes) never settles.
  // So `ended` rejects every waiting call with an AbortError, and a call after it rejects at once:
  // a terminated worker can never hang the queue (code review F-019 round 1).
  let ended = false
  let endedSignal!: () => void
  const whenEnded = new Promise<never>((_resolve, reject) => {
    endedSignal = () => reject(engineEndedError())
  })
  whenEnded.catch(() => undefined)
  const unlessEnded = <T>(job: Promise<T>): Promise<T> => {
    if (ended) {
      job.catch(() => undefined)
      return Promise.reject(engineEndedError())
    }
    return Promise.race([job, whenEnded])
  }
  let dpiSet: string | null = null
  return {
    async recognize(image, dpi) {
      if (ended) throw engineEndedError()
      if (dpi !== undefined && Number.isFinite(dpi)) {
        const value = String(Math.round(Math.min(MAX_DPI, Math.max(MIN_DPI, dpi))))
        if (value !== dpiSet) {
          await unlessEnded(worker.setParameters({ user_defined_dpi: value }))
          dpiSet = value
        }
      }
      const result = await unlessEnded(worker.recognize(image, {}, { blocks: true }))
      return result.data
    },
    async terminate() {
      if (ended) return
      ended = true
      endedSignal()
      await worker.terminate()
    }
  }
}

/** An abort, not a page failure: the page stays pending and is read again by the next worker. */
function engineEndedError(): Error {
  return Object.assign(new Error('The OCR engine was ended.'), { name: 'AbortError' })
}
