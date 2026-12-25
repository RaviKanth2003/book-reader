// F-033 AC-3 and AC-4: the three Japanese token blocks of styles.css, read as text.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { blend, contrastRatio, parseHex } from './contrast'
import { parseTokenBlocks } from './css-tokens'

type ThemeName = 'light' | 'sepia' | 'dark'
const THEME_NAMES: readonly ThemeName[] = ['light', 'sepia', 'dark']

/** The spec's palette table, one column per theme (Light: Washi & Sumi, Sepia: Sakura Dusk, Dark: Aizome Night). */
const TABLE: Record<ThemeName, Record<string, string>> = {
  light: {
    '--bg': '#f3efe4',
    '--surface': '#faf7ef',
    '--surface-raised': '#fffdf8',
    '--reading-bg': '#e7e1d2',
    '--text': '#26252a',
    '--text-muted': '#5f5a50',
    '--border': '#d9d2c1',
    '--accent': '#165e83',
    '--accent-hover': '#0f4a69',
    '--accent-contrast': '#ffffff',
    '--accent-soft': '#dce8ee',
    '--coral': '#d9482b',
    '--success': '#2f7a4d',
    '--warning': '#b26a00',
    '--warning-text': '#855000',
    '--danger': '#b3243a',
    '--focus-ring': '#165e83',
    '--scrim': '#26252a66',
    '--page-shadow': '0 2px 6px #26252a1a, 0 12px 28px #165e831a',
    '--art-opacity': '0.08'
  },
  dark: {
    '--bg': '#000000',
    '--surface': '#000000',
    '--surface-raised': '#0e1420',
    '--reading-bg': '#000000',
    '--text': '#e9e6dc',
    '--text-muted': '#9fa9bc',
    '--border': '#33405a',
    '--accent': '#86b6dc',
    '--accent-hover': '#a8cdeb',
    '--accent-contrast': '#0c111b',
    '--accent-soft': '#22344f',
    '--coral': '#f2906f',
    '--success': '#6fcf9b',
    '--warning': '#f0b955',
    '--warning-text': '#f0b955',
    '--danger': '#ff8a93',
    '--focus-ring': '#a8cdeb',
    '--scrim': '#00000099',
    '--page-shadow': '0 0 0 1px var(--border)',
    '--art-opacity': '0.15'
  },
  sepia: {
    '--bg': '#f3e8e1',
    '--surface': '#faf1eb',
    '--surface-raised': '#fff8f3',
    '--reading-bg': '#e9dad1',
    '--text': '#3b2a2e',
    '--text-muted': '#645052',
    '--border': '#e0ccc5',
    '--accent': '#8e3b5c',
    '--accent-hover': '#732a48',
    '--accent-contrast': '#ffffff',
    '--accent-soft': '#f3dde3',
    '--coral': '#cc4a70',
    '--success': '#3f7a50',
    '--warning': '#a8660a',
    '--warning-text': '#825006',
    '--danger': '#b02a3b',
    '--focus-ring': '#8e3b5c',
    '--scrim': '#3b2a2e66',
    '--page-shadow': '0 2px 6px #3b2a2e1a, 0 12px 28px #8e3b5c1a',
    '--art-opacity': '0.1'
  }
}

/** Classic (F-005) values of the same tokens: this feature must not change them. */
const CLASSIC: Record<ThemeName, Record<string, string>> = {
  light: {
    '--bg': '#f7f5ff', '--surface': '#ffffff', '--surface-raised': '#ffffff', '--reading-bg': '#ede9fb',
    '--text': '#2b2440', '--text-muted': '#6b6385', '--border': '#e4dff5', '--accent': '#6d4aff',
    '--accent-hover': '#5a36f0', '--accent-contrast': '#ffffff', '--accent-soft': '#ece6ff', '--coral': '#ff7a59',
    '--success': '#1f9d6b', '--warning': '#c27c0e', '--warning-text': '#946009', '--danger': '#d33b4c',
    '--focus-ring': '#6d4aff', '--scrim': '#2b244066', '--page-shadow': '0 2px 6px #2b244014, 0 12px 32px #6d4aff1f'
  },
  sepia: {
    '--bg': '#f4ecd8', '--surface': '#fbf5e6', '--surface-raised': '#fffaef', '--reading-bg': '#eadfc6',
    '--text': '#3e2f1c', '--text-muted': '#705e46', '--border': '#e3d5b8', '--accent': '#7a4fe0',
    '--accent-hover': '#6840cc', '--accent-contrast': '#ffffff', '--accent-soft': '#eee3fa', '--coral': '#e8684a',
    '--success': '#3c8a55', '--warning': '#a9690a', '--warning-text': '#855508', '--danger': '#b83a3a',
    '--focus-ring': '#7a4fe0', '--scrim': '#3e2f1c66', '--page-shadow': '0 2px 6px #3e2f1a1a, 0 12px 28px #7a4fe014'
  },
  dark: {
    '--bg': '#000000', '--surface': '#000000', '--surface-raised': '#131019', '--reading-bg': '#000000',
    '--text': '#ede9f7', '--text-muted': '#a9a1c2', '--border': '#3a3450', '--accent': '#9b87ff',
    '--accent-hover': '#b1a1ff', '--accent-contrast': '#17141f', '--accent-soft': '#2f2852', '--coral': '#ff9478',
    '--success': '#5fd3a0', '--warning': '#f2b84b', '--warning-text': '#f2b84b', '--danger': '#ff7a88',
    '--focus-ring': '#b1a1ff', '--scrim': '#00000099', '--page-shadow': '0 0 0 1px var(--border)'
  }
}

const css = readFileSync(resolve(__dirname, '..', 'styles.css'), 'utf8')
const norm = (value: string | undefined): string => (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

function blocks(): Map<string, Map<string, string>> {
  return parseTokenBlocks(css)
}
/** The block of one look and theme (quote style of the selector doesn't matter). */
function japaneseBlock(theme: ThemeName): Map<string, string> {
  const wanted = new RegExp(`^html\\[data-look=["']japanese["']\\]\\[data-theme=["']${theme}["']\\]$`)
  const hit = [...blocks()].filter(([selector]) => wanted.test(selector))
  expect(hit, `exactly one Japanese block for ${theme}`).toHaveLength(1)
  return hit[0]![1]
}
function classicBlock(theme: ThemeName): Map<string, string> {
  const wanted = new RegExp(`^html\\[data-theme=["']${theme}["']\\]$`)
  const hit = [...blocks()].filter(([selector]) => wanted.test(selector))
  expect(hit, `exactly one Classic block for ${theme}`).toHaveLength(1)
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

describe('Japanese token blocks (F-033)', () => {
  // Catches: a wrong palette value in any of the 60 cells, a missing block, `--art-opacity` out
  // of (0, 0.15], an `--art-opacity` leaking into a Classic block, or a changed Classic value.
  it('F033_AC3_japaneseBlocksHaveTableValues', () => {
    for (const theme of THEME_NAMES) {
      const block = japaneseBlock(theme)
      for (const [name, value] of Object.entries(TABLE[theme])) {
        if (name === '--art-opacity') continue
        expect(token(block, name), `${theme} ${name}`).toBe(value)
      }
      const opacity = Number(token(block, '--art-opacity'))
      expect(Number.isFinite(opacity), `${theme} --art-opacity is a number`).toBe(true)
      expect(opacity, `${theme} --art-opacity`).toBeGreaterThan(0)
      expect(opacity, `${theme} --art-opacity`).toBeLessThanOrEqual(0.15)

      const classic = classicBlock(theme)
      expect(classic.has('--art-opacity'), `${theme} Classic has no --art-opacity`).toBe(false)
      for (const [name, value] of Object.entries(CLASSIC[theme])) {
        expect(token(classic, name), `Classic ${theme} ${name}`).toBe(value)
      }
    }
    // The three themes differ: a block copied three times can't pass.
    expect(new Set(THEME_NAMES.map((t) => token(japaneseBlock(t), '--bg'))).size).toBe(3)
  })

  const PAIRS: Array<{ fg: string; bgs: string[]; needs: number }> = [
    { fg: '--text', bgs: ['--bg', '--surface', '--surface-raised', '--reading-bg'], needs: 4.5 },
    { fg: '--text-muted', bgs: ['--bg', '--surface', '--surface-raised', '--reading-bg'], needs: 4.5 },
    { fg: '--accent-contrast', bgs: ['--accent', '--accent-hover'], needs: 4.5 },
    { fg: '--accent', bgs: ['--surface', '--accent-soft'], needs: 4.5 },
    { fg: '--warning-text', bgs: ['--surface'], needs: 4.5 },
    { fg: '--danger', bgs: ['--surface'], needs: 4.5 },
    { fg: '--success', bgs: ['--surface'], needs: 4.5 },
    { fg: '--warning', bgs: ['--surface', '--reading-bg'], needs: 3 },
    { fg: '--coral', bgs: ['--surface', '--reading-bg'], needs: 3 },
    { fg: '--focus-ring', bgs: ['--surface', '--reading-bg'], needs: 3 }
  ]

  // Catches: any palette pair under its threshold (text 4.5, non-text 3), art ink that lets
  // --text or --text-muted fall under 4.5 behind the art, a Japanese block that redefines a
  // page filter, highlight or search token (or leaves a table token out), and an art opacity
  // that is too strong (0.15 is only allowed while the ink rule passes).
  it('F033_AC4_contrastAndArtInkAndTokenSet', () => {
    for (const theme of THEME_NAMES) {
      const block = japaneseBlock(theme)
      for (const { fg, bgs, needs } of PAIRS) {
        for (const bg of bgs) {
          const ratio = contrastRatio(token(block, fg), token(block, bg))
          expect(ratio, `${theme}: ${fg} on ${bg} needs ${needs}`).toBeGreaterThanOrEqual(needs)
        }
      }

      const opacity = Number(token(block, '--art-opacity'))
      const readingBg = token(block, '--reading-bg')
      for (const ink of ['--text', '--accent', '--coral']) {
        const behind = blend(token(block, ink), opacity, readingBg)
        for (const label of ['--text', '--text-muted']) {
          const ratio = contrastRatio(token(block, label), behind)
          expect(ratio, `${theme}: ${label} over ${ink} art at ${opacity}`).toBeGreaterThanOrEqual(4.5)
        }
      }

      // The exact token set: nothing more, nothing less.
      expect([...block.keys()].sort(), `${theme} token set`).toEqual(Object.keys(TABLE[theme]).sort())
    }
  })
})

describe('black Dark (F-052)', () => {
  // Catches (broken-code check): a brightness cap other than the learner's "about 85%" (0.8 or 0.87
  // still passes the pixel limits), and a scanned-page filter that drifts from the text one.
  it('F052_AC3_darkPageFilterValue', () => {
    const block = classicBlock('dark')
    for (const name of ['--page-filter', '--page-filter-scanned']) {
      expect(token(block, name), name).toBe('invert(1) hue-rotate(180deg) brightness(0.85)')
    }
  })

  // Catches (broken-code check): a fill that is not the one decided after the measuring spike, e.g.
  // the weaker #ff94786b (still above every ratio) or the stronger #ff947873 (under the 4.7 margin).
  it('F052_AC6_darkSearchAndHighlightValues', () => {
    const block = classicBlock('dark')
    expect(token(block, '--search-hit')).toBe('#ff947863')
    expect(token(block, '--search-hit-current')).toBe('#ff94786f')
    expect(token(block, '--highlight-opacity')).toBe('0.35')
  })

  // Catches: the tinted grey kept for floating things (or plain black, so they don't stand out),
  // a border too faint on black, pure white text (glare) or dim text, and a lost focus ring.
  it('F052_AC5_darkTokenContrast', () => {
    for (const [look, block] of [['classic', classicBlock('dark')], ['japanese', japaneseBlock('dark')]] as const) {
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
