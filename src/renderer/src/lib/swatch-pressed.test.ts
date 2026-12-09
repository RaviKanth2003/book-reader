import { describe, expect, it } from 'vitest'
import { swatchPressed } from './swatch-pressed'

describe('swatchPressed', () => {
  // The same rule in both pills (create and recolor): only the current color is pressed.
  it('F016_swatch_marksOnlyTheCurrentColorInEitherMode', () => {
    expect(swatchPressed('mint', 'mint')).toBe(true)
    expect(swatchPressed('sky', 'mint')).toBe(false)
  })
})
