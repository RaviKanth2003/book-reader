// F-033 AC-7 (and the markup half of AC-6): the Library art layer's markup scan. A `.ts` file
// (vitest only includes `*.test.ts`), so no JSX: the component is rendered with createElement.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LibraryArt } from './library-art'

const MOTIFS = ['fibres', 'hills', 'ring', 'waves', 'moon', 'asanoha', 'dusk', 'branch', 'mist', 'petals']
const ALLOWED_COLOURS = new Set(['none', 'currentcolor', 'var(--text)', 'var(--accent)', 'var(--coral)'])
const FORBIDDEN_TAGS = ['image', 'img', 'foreignobject', 'filter', 'set', 'script', 'style', 'a', 'button', 'input', 'textarea', 'select']

/** Everything the spec forbids in the layer's markup, as a list of messages (empty when clean). */
function violations(markup: string): string[] {
  const found: string[] = []
  const lower = markup.toLowerCase()
  for (const tag of FORBIDDEN_TAGS) {
    if ([' ', '>', '/'].some((c) => lower.includes('<' + tag + c))) found.push(`<${tag}>`)
  }
  if (/<animate/.test(lower)) found.push('<animate*>')
  for (const word of ['@keyframes', 'data:', 'mix-blend-mode', 'background-attachment', 'tabindex', 'http:', 'https:']) {
    if (lower.includes(word)) found.push(word)
  }
  for (const match of lower.matchAll(/url\(([^)]*)\)/g)) {
    if (!(match[1] ?? '').trim().replace(/^['"]/, '').startsWith('#')) found.push(`url(${match[1]})`)
  }

  // Colours: white and black only inside a <mask>; everywhere else the art ink tokens.
  const insideMask = [...markup.matchAll(/<mask[\s>][\s\S]*?<\/mask>/g)].map((m) => m[0])
  const outsideMask = markup.replace(/<mask[\s>][\s\S]*?<\/mask>/g, '')
  const colourOf = (text: string, extra: Set<string>): void => {
    for (const match of text.matchAll(/\s(?:fill|stroke|stop-color|flood-color|color)="([^"]*)"/g)) {
      const value = (match[1] ?? '').trim().toLowerCase()
      if (!ALLOWED_COLOURS.has(value) && !extra.has(value) && !/^url\(#[\w-]+\)$/.test(value)) {
        found.push(`colour ${value}`)
      }
    }
    for (const match of text.matchAll(/style="([^"]*)"/g)) {
      for (const decl of (match[1] ?? '').split(';')) {
        const [prop, ...rest] = decl.split(':')
        const value = rest.join(':').trim().toLowerCase()
        if (['fill', 'stroke', 'color', 'stop-color'].includes((prop ?? '').trim().toLowerCase())) {
          if (!ALLOWED_COLOURS.has(value) && !extra.has(value) && !/^url\(#[\w-]+\)$/.test(value)) {
            found.push(`style colour ${value}`)
          }
        }
      }
    }
    // No literal colour anywhere (a hex, rgb(), hsl() or a named colour in a value).
    const bare = text.replace(/\s(?:id|href|xlink:href)="[^"]*"/g, '').replace(/url\(#[^)]*\)/g, '')
    if (/#[0-9a-f]{3,8}\b/i.test(bare) || /\b(?:rgba?|hsla?|oklch|lab|lch)\(/i.test(bare)) found.push('literal colour')
  }
  colourOf(outsideMask, new Set())
  for (const mask of insideMask) colourOf(mask, new Set(['white', 'black']))
  return found
}

const markup = renderToStaticMarkup(createElement(LibraryArt))

describe('LibraryArt markup (F-033)', () => {
  // Catches: an art layer that is not decoration (focusable, a link or button inside, not
  // aria-hidden), one that takes clicks, one that ignores --art-opacity, or a missing/extra motif.
  it('F033_AC7_artMarkupHasOnlyAllowedParts', () => {
    // Root: one <svg>, decorative.
    expect(markup.startsWith('<svg')).toBe(true)
    expect((markup.match(/<svg[\s>]/g) ?? []).length, 'one <svg> (one layer)').toBe(1)
    const root = /^<svg\b[^>]*>/.exec(markup)?.[0] ?? ''
    expect(root).toMatch(/\sdata-art-layer(=""|\s|>)/)
    expect(root).toContain('aria-hidden="true"')
    expect(root).toContain('focusable="false"')
    expect(root).toContain('preserveAspectRatio="xMidYMax slice"')
    expect(root).toMatch(/pointer-events-none/)
    expect(root).toMatch(/opacity:\s*var\(--art-opacity\)/)
    expect(root).not.toMatch(/tabindex/i)
    expect(markup).not.toMatch(/role="/)

    // The ten motif groups, each a <g data-art="..."> exactly once.
    const groups = [...markup.matchAll(/<g\b[^>]*\sdata-art="([^"]+)"/g)].map((m) => m[1])
    expect([...groups].sort()).toEqual([...MOTIFS].sort())

    // Nothing the spec forbids.
    expect(violations(markup)).toEqual([])
  })

  // Catches: a scanner that can't fail (each forbidden thing is seen when present).
  it('F033_AC7_scanSeesEveryForbiddenThing', () => {
    const bad: Array<[string, string]> = [
      ['<svg><image href="x.png"/></svg>', '<image>'],
      ['<svg><foreignObject/></svg>', '<foreignobject>'],
      ['<svg><filter id="f"/></svg>', '<filter>'],
      ['<svg><animate attributeName="x"/></svg>', '<animate*>'],
      ['<svg><set attributeName="x"/></svg>', '<set>'],
      ['<svg><path fill="#fff"/></svg>', 'colour #fff'],
      ['<svg><path fill="white"/></svg>', 'colour white'],
      ['<svg><path style="fill: rgb(1,2,3)"/></svg>', 'style colour rgb(1,2,3)'],
      ['<svg><path fill="url(https://x.test/a.svg#p)"/></svg>', 'url(https://x.test/a.svg#p)'],
      ['<svg><a href="#">x</a></svg>', '<a>'],
      ['<svg><path d="" style="mix-blend-mode:multiply"/></svg>', 'mix-blend-mode']
    ]
    for (const [sample, expected] of bad) expect(violations(sample), sample).toContain(expected)
    // White and black are fine inside a mask only; a local url(#id) is fine.
    expect(violations('<svg><mask id="m"><rect fill="white"/><rect fill="black"/></mask><path fill="url(#p)" stroke="var(--accent)"/></svg>')).toEqual([])
  })
})
