import { describe, expect, it } from 'vitest'
import { DEFAULT_ZOOM, isDefaultZoom } from './zoom'

describe('defaultZoom (F-006)', () => {
  it('F006_AC6_defaultZoomValidator', () => {
    expect(DEFAULT_ZOOM).toBe('fit-spread')
    for (const good of ['fit-spread', 'fit-width']) expect(isDefaultZoom(good), good).toBe(true)
    for (const bad of ['huge', 'percent', 'Fit-Width', ' fit-width', '', 150, null, undefined, {}, ['fit-width'], true]) {
      expect(isDefaultZoom(bad), String(bad)).toBe(false)
    }
  })
})
