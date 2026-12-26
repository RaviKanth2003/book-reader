// F-033 AC-4's contrast helpers and F-052's black Dark: token blocks of styles.css, read as text.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { blend, contrastRatio, parseHex } from './contrast'
import { parseTokenBlocks } from './css-tokens'

type ThemeName = 'light' | 'sepia' | 'dark'

const css = readFileSync(resolve(__dirname, '..', 'styles.css'), 'utf8')
const norm = (value: string | undefined): string => (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

function blocks(): Map<string, Map<string, string>> {
  return parseTokenBlocks(css)
}
/** The base block of one theme (quote style of the selector doesn't matter). */
function baseBlock(theme: ThemeName): Map<string, string> {
  const wanted = new RegExp(`^html\\[data-theme=["']${theme}["']\\]$`)
  const hit = [...blocks()].filter(([selector]) => wanted.test(selector))
  expect(hit, `exactly one base block for ${theme}`).toHaveLength(1)
  return hit[0]![1]
}
const token = (block: Map<string, string>, name: string): string => norm(block.get(name))

describe('contrast helpers (F-033)', () => {
  // Catches: a luminance without the sRGB gamma step, and a ratio that isn't (L1+.05)/(L2+.05).
  it('F033_AC4_contrastHelpersAreWcag', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5)
    expect(contrastRatio('#336699', '#336699')).toBeCloseTo(1, 5)
    // The well-known #777 on white: 4.48:1 (below 4.5).
    expect(contrastRatio('#777777', '#ffffff')).toBeGreaterThan(4.47)
    expect(contrastRatio('#777777', '#ffffff')).toBeLessThan(4.49)
    expect(parseHex('#165e83')).toEqual({ r: 0x16, g: 0x5e, b: 0x83, a: 1 })
    expect(parseHex('#26252a66').a).toBeCloseTo(0x66 / 255, 5)
    expect(blend('#000000', 0, '#ffffff')).toBe('#ffffff')
    expect(blend('#000000', 1, '#ffffff')).toBe('#000000')
    expect(blend('#000000', 0.25, '#ffffff')).toBe('#bfbfbf')
  })
})

describe('black Dark (F-052)', () => {
  // Catches (broken-code check): a brightness cap other than the learner's "about 85%" (0.8 or 0.87
  // still passes the pixel limits), and a scanned-page filter that drifts from the text one.
  it('F052_AC3_darkPageFilterValue', () => {
    const block = baseBlock('dark')
    for (const name of ['--page-filter', '--page-filter-scanned']) {
      expect(token(block, name), name).toBe('invert(1) hue-rotate(180deg) brightness(0.85)')
    }
  })

  // Catches (broken-code check): a fill that is not the one decided after the measuring spike, e.g.
  // the weaker #ff94786b (still above every ratio) or the stronger #ff947873 (under the 4.7 margin).
  it('F052_AC6_darkSearchAndHighlightValues', () => {
    const block = baseBlock('dark')
    expect(token(block, '--search-hit')).toBe('#ff947863')
    expect(token(block, '--search-hit-current')).toBe('#ff94786f')
    expect(token(block, '--highlight-opacity')).toBe('0.35')
  })

  // Catches: the tinted grey kept for floating things (or plain black, so they don't stand out),
  // a border too faint on black, pure white text (glare) or dim text, and a lost focus ring.
  it('F052_AC5_darkTokenContrast', () => {
    for (const [look, block] of [['base', baseBlock('dark')]] as const) {
      const onBlack = (name: string): number => contrastRatio(token(block, name), '#000000')
      expect(token(block, '--surface-raised'), `${look}: --surface-raised is not black`).not.toBe('#000000')
      // Relative luminance at most 0.01 is a contrast of at most 1.2 against black.
      expect(onBlack('--surface-raised'), `${look}: --surface-raised luminance`).toBeLessThanOrEqual(1.2)
      expect(onBlack('--border'), `${look}: --border`).toBeGreaterThanOrEqual(1.5)
      expect(onBlack('--text'), `${look}: --text`).toBeGreaterThanOrEqual(12)
      expect(onBlack('--text'), `${look}: --text glare cap`).toBeLessThanOrEqual(18)
      expect(token(block, '--text'), `${look}: --text is off-white`).not.toBe('#ffffff')
      expect(onBlack('--text-muted'), `${look}: --text-muted`).toBeGreaterThanOrEqual(7)
      expect(onBlack('--focus-ring'), `${look}: --focus-ring`).toBeGreaterThanOrEqual(3)
    }
  })
})
