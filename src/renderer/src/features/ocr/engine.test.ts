import { describe, expect, it, vi } from 'vitest'
import { engineOptions, startEngine } from './engine'

// A worker that, like tesseract.js 7, never settles a job that is running when it is terminated.
const hungJob = vi.hoisted(() => ({ terminate: undefined as undefined | ReturnType<typeof vi.fn> }))
vi.mock('tesseract.js', () => {
  const terminate = vi.fn(() => Promise.resolve())
  hungJob.terminate = terminate
  return {
    OEM: { LSTM_ONLY: 1 },
    createWorker: () =>
      Promise.resolve({
        setParameters: () => Promise.resolve(),
        recognize: () => new Promise(() => undefined),
        terminate
      })
  }
})

describe('engine options', () => {
  it('F019_AC5_engineOptionsLocalCacheOff', () => {
    const base = 'file:///C:/Program%20Files/Book%20Reader/resources/app.asar/out/renderer/index.html'
    const ocrFolder = new URL('ocr/', base).href
    const options = engineOptions(base)

    // Every path is one of the app's own files, under the renderer's `ocr/` folder.
    for (const key of ['workerPath', 'corePath', 'langPath'] as const) {
      const value = options[key]
      expect(value.startsWith('file:'), `${key} is a file: URL`).toBe(true)
      expect(value.startsWith(ocrFolder), `${key} is under ${ocrFolder}`).toBe(true)
    }

    // No cache in IndexedDB, gzipped data, the worker script loaded from its file, no logger.
    expect(options.cacheMethod).toBe('none')
    expect(options.gzip).toBe(true)
    expect(options.workerBlobURL).toBe(false)
    expect(options.logger).toBeUndefined()

    // Nothing in the options points at the network.
    expect(JSON.stringify(options)).not.toMatch(/https?:/i)
    expect(JSON.stringify(options)).not.toMatch(/cdn|jsdelivr|unpkg/i)
  })
})

describe('engine ended rejection', () => {
  const options = engineOptions('file:///C:/app/out/renderer/index.html')

  it('F019_AC2_runningRecognitionRejectsAbortErrorOnTerminate: rejects a running recognition with an AbortError when the engine is terminated', async () => {
    const engine = await startEngine(options)
    const running = engine.recognize(new Blob(['png']))
    const outcome = running.then(
      () => 'resolved',
      (error: Error) => error.name
    )
    await engine.terminate()
    expect(await outcome).toBe('AbortError')
    expect(hungJob.terminate).toHaveBeenCalledTimes(1)
  })

  it('F019_AC2_recognitionAfterTerminateRejectsAtOnce: rejects a recognition started after terminate at once, with an AbortError', async () => {
    const engine = await startEngine(options)
    await engine.terminate()
    await expect(engine.recognize(new Blob(['png']), 300)).rejects.toMatchObject({ name: 'AbortError' })
    // A second terminate is a no-op.
    await engine.terminate()
    expect(hungJob.terminate).toHaveBeenCalledTimes(1)
  })
})
