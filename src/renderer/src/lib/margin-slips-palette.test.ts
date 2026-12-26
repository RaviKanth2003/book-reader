// F-065 AC-3: the slips' colours, read from styles.css as text.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrastRatio } from './contrast'
import { parseTokenBlocks } from './css-tokens'

const css = readFileSync(resolve(__dirname, '..', 'styles.css'), 'utf8')
const blocks = [...parseTokenBlocks(css)]

/** The tokens of every block with `selector` among its comma-separated selectors. */
function tokens(selector: RegExp, what: string): Map<string, string> {
  const hit = blocks.filter(([name]) => name.split(',').some((part) => selector.test(part.trim())))
  expect(hit.length, `a block for ${what}`).toBeGreaterThan(0)
  return new Map(hit.flatMap(([, map]) => [...map]))
}

const MARKS = ['--mark-sunny', '--mark-pink', '--mark-sky', '--mark-mint', '--mark-lavender']

describe('margin slip colours (F-065)', () => {
  // Catches: squares with no mark colour outside the bar (or the page tint used), and muted text
  // too faint on the black Dark desk or on paper.
  it('F065_AC3_slipColours', () => {
    for (const theme of ['light', 'sepia', 'dark']) {
      const start = `^html\\[data-look=["']margin["']\\]\\[data-theme=["']${theme}["']\\]`
      const base = tokens(new RegExp(`${start}$`), `${theme} Margin`)
      const bar = tokens(new RegExp(`${start} \\[data-margin-bar\\]$`), `the ${theme} bar`)
      const slips = tokens(new RegExp(`${start} \\[data-margin-slips\\]$`), `the ${theme} slips`)
      for (const name of MARKS) expect(slips.get(name), `${theme} ${name}`).toBe(bar.get(name))
      const ratio = (fg: string, bg: string): number => contrastRatio(base.get(fg)!, base.get(bg)!)
      if (theme === 'dark') {
        expect(ratio('--text-muted', '--desk'), 'Dark muted text on the desk').toBeGreaterThanOrEqual(4.5)
      } else {
        for (const fg of ['--text', '--text-muted']) {
          expect(ratio(fg, '--surface'), `${theme} ${fg} on paper`).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })
})
