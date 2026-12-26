// F-063 AC-5: the Margin look's search marks are ink outlines, read from styles.css as text.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrastRatio } from './contrast'
import { parseTokenBlocks } from './css-tokens'

const css = readFileSync(resolve(__dirname, '..', 'styles.css'), 'utf8')
const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selector: m[1]!.trim(),
  body: m[2]!
}))

describe('Margin search marks (F-063)', () => {
  // Catches: a tint left as the match's background, an outline in a colour other than the ink, a
  // current match no thicker, and an ink too faint against the page in one theme.
  it('F063_AC5_markContrast', () => {
    const marks = rules.filter((r) => /data-look=["']margin["']/.test(r.selector) && r.selector.includes('.search-mark'))
    const match = marks.filter((r) => !r.selector.includes('data-current'))
    const current = marks.filter((r) => r.selector.includes('data-current'))
    expect(match, 'one Margin rule for a match').toHaveLength(1)
    expect(current, 'one Margin rule for the current match').toHaveLength(1)
    expect(match[0]!.body).toMatch(/background(-color)?:\s*(none|transparent)\s*;/)
    expect(match[0]!.body).toMatch(/outline:\s*1px solid var\(--text\)/)
    expect(current[0]!.body).toMatch(/outline(-width)?:\s*2px( solid var\(--text\))?\s*;/)
    for (const rule of marks) expect(rule.body).not.toContain('--search-hit')

    const blocks = [...parseTokenBlocks(css)]
    for (const theme of ['light', 'sepia', 'dark']) {
      const selector = new RegExp(`^html\\[data-look=["']margin["']\\]\\[data-theme=["']${theme}["']\\]$`)
      const tokens = blocks.find(([name]) => selector.test(name))?.[1]
      expect(tokens, `the ${theme} Margin theme`).toBeDefined()
      expect(contrastRatio(tokens!.get('--text')!, tokens!.get('--surface')!), theme).toBeGreaterThanOrEqual(3)
    }
  })
})
