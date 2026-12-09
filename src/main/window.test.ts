import { describe, expect, it, vi } from 'vitest'

// window.ts imports `electron`; under Vitest there is no app, so a stub stands in.
vi.mock('electron', () => ({ BrowserWindow: class {} }))

import { setOuterBounds } from './window'

type Rect = { x: number; y: number; width: number; height: number }

/** A fake window whose getBounds reads back the asked size plus `extra` px (DIP rounding). */
function fakeWindow(extra: { width: number; height: number }) {
  let current: Rect = { x: 0, y: 0, width: 0, height: 0 }
  const asked: Rect[] = []
  return {
    asked,
    win: {
      setBounds: (r: Rect) => {
        asked.push({ ...r })
        current = { ...r, width: r.width + extra.width, height: r.height + extra.height }
      },
      getBounds: () => ({ ...current })
    }
  }
}

const WANTED: Rect = { x: 10, y: 20, width: 802, height: 600 }

describe('setOuterBounds', () => {
  it('sets once when the window reads back exactly', () => {
    const { win, asked } = fakeWindow({ width: 0, height: 0 })
    setOuterBounds(win, WANTED)
    expect(asked).toEqual([WANTED])
  })

  it('corrects a 1 px rounding error until getBounds equals the wanted size', () => {
    const { win, asked } = fakeWindow({ width: 1, height: 1 })
    setOuterBounds(win, WANTED)
    expect(asked).toHaveLength(2)
    expect(asked[1]).toEqual({ x: 10, y: 20, width: 801, height: 599 })
  })

  it('gives up after 4 tries when the size can never be hit exactly', () => {
    const setBounds = vi.fn()
    // a window that always reads back 1 px too wide, whatever is asked
    const getBounds = () => ({ x: 10, y: 20, width: WANTED.width + 1, height: WANTED.height })
    setOuterBounds({ setBounds, getBounds }, WANTED)
    expect(setBounds).toHaveBeenCalledTimes(4)
  })
})
