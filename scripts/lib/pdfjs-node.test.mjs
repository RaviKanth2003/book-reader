import { describe, expect, it } from 'vitest'
import { SAFE_PDFJS_OPTIONS } from '../../src/shared/pdfjs-options.mjs'
import { APP_OPTIONS } from './pdfjs-node.mjs'

describe('APP_OPTIONS', () => {
  it('pdfjsNode_usesSharedSafeOptions', () => {
    for (const [key, value] of Object.entries(SAFE_PDFJS_OPTIONS)) {
      expect(APP_OPTIONS).toHaveProperty(key, value)
    }
    expect(APP_OPTIONS.verbosity).toBe(0)
    for (const key of ['cMapUrl', 'standardFontDataUrl', 'wasmUrl']) {
      expect(APP_OPTIONS[key]).toMatch(/\/$/)
    }
  })
})
