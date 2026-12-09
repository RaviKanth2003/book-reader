import { describe, expect, it } from 'vitest'
import { SAFE_PDFJS_OPTIONS } from '../../../shared/pdfjs-options.mjs'
import { documentOptions, pdfjsAssetUrls } from './document-options'

const PAGE = 'file:///C:/app/out/renderer/index.html'

describe('documentOptions', () => {
  it('F002_AC4_documentOptionsAreSafe', () => {
    const options = documentOptions(pdfjsAssetUrls(PAGE))
    expect(options).toMatchObject({
      enableScripting: false,
      isEvalSupported: false,
      enableXfa: false,
      cMapPacked: true,
      useSystemFonts: false,
      useWasm: true,
      useWorkerFetch: false,
      disableWorkerRendering: true,
      verbosity: 1
    })
    expect(Object.isFrozen(options)).toBe(true)
    for (const [key, value] of Object.entries(SAFE_PDFJS_OPTIONS)) {
      expect(options).toHaveProperty(key, value)
    }
  })
})

describe('pdfjsAssetUrls', () => {
  it('F002_AC3_assetUrlsAreLocal', () => {
    expect(pdfjsAssetUrls(PAGE)).toEqual({
      cMapUrl: 'file:///C:/app/out/renderer/pdfjs/cmaps/',
      standardFontDataUrl: 'file:///C:/app/out/renderer/pdfjs/standard_fonts/',
      wasmUrl: 'file:///C:/app/out/renderer/pdfjs/wasm/'
    })
  })
})
