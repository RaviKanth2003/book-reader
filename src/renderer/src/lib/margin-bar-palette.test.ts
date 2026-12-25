// F-059 AC-3: the mark colours of the Margin bar, read from styles.css as text. They are drawn on
// the bar, which is painted in the theme's Margin --surface.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrastRatio } from './contrast'
import { parseTokenBlocks } from './css-tokens'

type ThemeName = 'light' | 'sepia' | 'dark'

/** The spec's table (`sunny` is Yellow, `sky` is Blue): Light, Sepia and Dark. `ink` is the theme's Ink. */
const MARKS: ReadonlyArray<[string, string, string, string]> = [
  ['--mark-sunny', '#a37a00', '#a37a00', '#f2c200'],
  ['--mark-pink', '#d93f7c', '#d93f7c', '#ff6fa8'],
  ['--mark-sky', '#2a7fd0', '#2a7fd0', '#5aaeff'],
  ['--mark-mint', '#178a63', '#178a63', '#3fd0a0'],
  ['--mark-lavender', '#8a5cf0', '#8a5cf0', '#a98bff'],
  ['--mark-ink', '#14171a', '#2b2416', '#ffffff']
]

const css = readFileSync(resolve(__dirname, '..', 'styles.css'), 'utf8')
const blocks = [...parseTokenBlocks(css)]

function block(selector: RegExp, what: string): Map<string, string> {
  const hit = blocks.filter(([name]) => selector.test(name))
  expect(hit, `exactly one block for ${what}`).toHaveLength(1)
  return hit[0]![1]
}

describe('Margin bar mark colours (F-059)', () => {
  // Catches: a highlight's page tint (#ffe27a) used as its mark, one theme's colours used in all
  // three, and Dark ink marks left in the text grey instead of white.
  it('F059_AC3_markColourContrast', () => {
    const themes: readonly ThemeName[] = ['light', 'sepia', 'dark']
    themes.forEach((theme, column) => {
      const start = `^html\\[data-look=["']margin["']\\]\\[data-theme=["']${theme}["']\\]`
      const surface = block(new RegExp(`${start}$`), `the ${theme} Margin theme`).get('--surface') ?? ''
      const marks = block(new RegExp(`${start} \\[data-margin-bar\\]$`), `the ${theme} bar`)
      for (const [name, ...values] of MARKS) {
        const value = (marks.get(name) ?? '').trim().toLowerCase()
        expect(value, `${theme} ${name}`).toBe(values[column])
        expect(contrastRatio(value, surface), `${theme}: ${name} on the bar`).toBeGreaterThanOrEqual(3)
      }
    })
  })
})
