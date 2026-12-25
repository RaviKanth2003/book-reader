// F-038 AC-7: the scrubber's colour pairs over the token values of styles.css (3 themes x 2 looks).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrastRatio } from './contrast'
import { parseTokenBlocks } from './css-tokens'

const THEMES = ['light', 'sepia', 'dark'] as const
const LOOKS = ['classic', 'japanese'] as const

const css = readFileSync(resolve(__dirname, '..', 'styles.css'), 'utf8')

/** The tokens in force for a theme and look: the Japanese block laid over the theme's own. */
function tokens(theme: string, look: string): Map<string, string> {
  const blocks = [...parseTokenBlocks(css)]
  const one = (pattern: RegExp): Map<string, string> => {
    const hit = blocks.filter(([selector]) => pattern.test(selector))
    expect(hit, `exactly one block ${String(pattern)}`).toHaveLength(1)
    return hit[0]![1]
  }
  const base = one(new RegExp(`^html\\[data-theme=["']${theme}["']\\]$`))
  if (look === 'classic') return base
  const japanese = one(new RegExp(`^html\\[data-look=["']japanese["']\\]\\[data-theme=["']${theme}["']\\]$`))
  return new Map([...base, ...japanese])
}

/** [what, foreground, background, needs] */
const PAIRS: ReadonlyArray<readonly [string, string, string, number]> = [
  ['fill on track', '--accent', '--border', 3],
  ['dot on track', '--text', '--border', 3],
  ['dot on its ring', '--text', '--surface', 3],
  ['ring on the fill', '--surface', '--accent', 3],
  ['tick on track', '--text-muted', '--border', 3],
  ['tick on the row background', '--text-muted', '--bg', 3],
  ['knob on its ring', '--accent', '--surface', 3],
  // F-039 AC-8: the bookmark flag stands above the track, on the row's background.
  ['bookmark flag on the row background', '--accent', '--bg', 3],
  ['label text', '--text', '--surface-raised', 4.5]
]

describe('scrubber colours (F-038)', () => {
  // Catches: a token value (in any theme or look) that makes a mark, the fill or the label unreadable.
  it('F038_AC7_contrastPairsInEveryThemeAndLook', () => {
    for (const theme of THEMES) {
      for (const look of LOOKS) {
        const block = tokens(theme, look)
        for (const [what, fg, bg, needs] of PAIRS) {
          const ratio = contrastRatio(block.get(fg) ?? '', block.get(bg) ?? '')
          expect(ratio, `${theme} ${look}: ${what} (${fg} on ${bg})`).toBeGreaterThanOrEqual(needs)
        }
      }
    }
  })
})
