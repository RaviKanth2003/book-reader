// F-058 AC-2: the three Margin token blocks of styles.css, read as text. The base blocks
// are read by look-palette.test.ts.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrastRatio } from './contrast'
import { parseTokenBlocks } from './css-tokens'

type ThemeName = 'light' | 'sepia' | 'dark'
const THEME_NAMES: readonly ThemeName[] = ['light', 'sepia', 'dark']

/** One row of the spec's colour table: the CSS tokens it fills, then Light, Sepia and Dark. */
const ROWS: ReadonlyArray<[string[], string, string, string]> = [
  [['--bg', '--reading-bg', '--desk'], '#d5d7d3', '#d8cdb4', '#000000'],
  [['--surface', '--surface-raised', '--accent-contrast'], '#ffffff', '#f3ead3', '#000000'],
  [['--text', '--accent'], '#14171a', '#2b2416', '#d9d9d9'],
  [['--focus-ring'], '#14171a', '#2b2416', '#ffffff'],
  [['--text-muted'], '#4a4f4b', '#5c5240', '#9a9a9a'],
  [['--border', '--hairline'], '#b9bcb6', '#c4b797', '#262626'],
  [['--control-border'], '#6f736d', '#7d7052', '#5e5e5e'],
  [['--accent-hover'], '#33383c', '#463c28', '#ffffff'],
  [['--accent-soft'], '#ecedea', '#e8ddc1', '#262626'],
  [['--disabled-fill'], '#ecedea', '#e8ddc1', '#000000'],
  [['--disabled-text'], '#5e625d', '#665b46', '#808080'],
  [['--danger'], '#7a2e3a', '#7a2e3a', '#ff9aa2'],
  [['--warning', '--warning-text'], '#8a5a00', '#8a5a00', '#f2b84b'],
  [['--scrim'], '#14171a66', '#2b241666', '#00000099'],
  // The values the base blocks already had.
  [['--success'], '#1f9d6b', '#3c8a55', '#5fd3a0'],
  [['--coral'], '#ff7a59', '#e8684a', '#ff9478'],
  // The page edge: no shadow; a 1px ring in Dark.
  [['--page-shadow'], 'none', 'none', '0 0 0 1px #5e5e5e']
]

const css = readFileSync(resolve(__dirname, '..', 'styles.css'), 'utf8')

function marginBlock(theme: ThemeName): Map<string, string> {
  const wanted = new RegExp(`^html\\[data-look=["']margin["']\\]\\[data-theme=["']${theme}["']\\]$`)
  const hit = [...parseTokenBlocks(css)].filter(([selector]) => wanted.test(selector))
  expect(hit, `exactly one Margin block for ${theme}`).toHaveLength(1)
  return hit[0]![1]
}
const token = (block: Map<string, string>, name: string): string =>
  (block.get(name) ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

describe('Margin token blocks (F-058)', () => {
  // Catches: a wrong or missing cell (it would fall through to the base block's violet), a pair too faint
  // to read, and a Dark that is grey instead of black.
  it('F058_AC2_marginTokensAndContrast', () => {
    THEME_NAMES.forEach((theme, column) => {
      const block = marginBlock(theme)
      for (const [names, ...values] of ROWS) {
        for (const name of names) expect(token(block, name), `${theme} ${name}`).toBe(values[column])
      }
      const ratio = (fg: string, bg: string): number => contrastRatio(token(block, fg), token(block, bg))
      for (const bg of ['--desk', '--surface', '--accent-soft']) {
        for (const fg of ['--text', '--text-muted']) {
          expect(ratio(fg, bg), `${theme}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
        }
      }
      for (const fg of ['--danger', '--warning-text']) {
        expect(ratio(fg, '--surface'), `${theme}: ${fg} on paper`).toBeGreaterThanOrEqual(4.5)
      }
      for (const bg of ['--desk', '--surface']) {
        expect(ratio('--control-border', bg), `${theme}: control border on ${bg}`).toBeGreaterThanOrEqual(3)
      }
    })
  })
})
