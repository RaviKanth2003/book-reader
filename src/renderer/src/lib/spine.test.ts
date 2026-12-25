// F-060 and F-069: a book's pure rules (row of a book, colour, size and binding), and what only
// the stylesheet and the colour table can prove (contrast, the Dark edge).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { contrastRatio } from './contrast'
import { bookLook, CLOTHS, folderName, rowOfBook, shelfCount, spineColour } from './spine'

/** The notes' part 3: cloth, its title, the cloth in Dark. */
const TABLE = [
  '#2f4a5c #ffffff #2f4a5c',
  '#7a2e3a #ffffff #7a2e3a',
  '#3d5a3a #ffffff #3d5a3a',
  '#6b4e2e #ffffff #6b4e2e',
  '#4b3f72 #ffffff #4b3f72',
  '#2b3034 #ffffff #2b3034',
  '#dddcd4 #14171a #a9a8a1',
  '#b7c4c9 #14171a #97a3a8'
]

const row = (c: { cloth: string; title: string; darkCloth: string }): string =>
  `${c.cloth} ${c.title} ${c.darkCloth}`.toLowerCase()

const TITLES = ['Deep Work', 'javabook', 'Emma', 'Dune', 'outline', 'two-pages', 'one-page', 'Walden', 'Ulysses', 'Iliad', '']
const MANY = Array.from({ length: 200 }, (_, i) => `Title number ${i}`)

const stylesheet = (): string =>
  readFileSync(resolve(__dirname, '..', 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

describe('spine rules (F-060)', () => {
  // Catches: the first matching folder wins, a plain string prefix, a case-sensitive match.
  it('F060_AC1_rowIsLongestHoldingFolder', () => {
    const outer = 'D:\\Books'
    const inner = 'D:\\Books\\SciFi'
    for (const folders of [[outer, inner], [inner, outer]]) {
      expect(rowOfBook('D:\\Books\\SciFi\\dune.pdf', folders)).toBe(inner)
      expect(rowOfBook('D:\\Books\\SciFi\\deep\\dune.pdf', folders)).toBe(inner)
      expect(rowOfBook('D:\\Books\\emma.pdf', folders)).toBe(outer)
    }
    expect(rowOfBook('d:\\books\\scifi\\dune.pdf', [outer, inner])).toBe(inner)
    expect(rowOfBook('D:\\Books2\\x.pdf', [outer])).toBeNull()
    expect(rowOfBook('D:\\x.pdf', ['D:\\'])).toBe('D:\\')
    expect(rowOfBook('E:\\x.pdf', [outer])).toBeNull()
    expect(folderName('D:\\Books\\SciFi')).toBe('SciFi')
    expect(folderName('D:\\')).toBe('D:')
  })

  // Catches: a random colour, a colour by order of asking, one colour for every book, five cloths.
  it('F060_AC2_colourFixedByTitle', async () => {
    expect(CLOTHS.map(row).sort()).toEqual([...TABLE].sort())
    const first = TITLES.map((title) => row(spineColour(title)))
    expect(TITLES.map((title) => row(spineColour(title)))).toEqual(first)
    for (const colour of first) expect(TABLE).toContain(colour)
    expect(new Set(MANY.map((title) => row(spineColour(title)))).size).toBe(8)
    // a fresh start of the app (the module loaded again), titles asked in another order
    vi.resetModules()
    const again = await import('./spine')
    const reversed = [...TITLES].reverse().map((title) => row(again.spineColour(title)))
    expect(reversed.reverse()).toEqual(first)
  })

  // Catches: a random or place-dependent look, a size by page count for length or binding, no 44 px
  // cap, one look for every book, ends that can differ by more than the steps allow.
  it('F069_AC3_bookLookAndColour', async () => {
    const looks = MANY.map((title) => bookLook(title))
    for (const look of looks) {
      expect([32, 34, 36]).toContain(look.thickness)
      expect([0, 10, 20]).toContain(look.lengthStep)
      expect([-4, 0, 4]).toContain(look.indent)
      expect(['plain', 'label', 'stamps']).toContain(look.binding)
    }
    for (const key of ['thickness', 'lengthStep', 'indent', 'binding'] as const) {
      expect(new Set(looks.map((look) => look[key])).size, key).toBe(3)
    }
    for (const title of TITLES) {
      const unopened = bookLook(title)
      expect(bookLook(title, 0)).toEqual(unopened)
      expect([65, 190, 641, 1313, 5000].map((pages) => bookLook(title, pages).thickness)).toEqual([33, 34, 38, 44, 44])
      const { lengthStep, indent, binding } = bookLook(title, 641)
      expect({ lengthStep, indent, binding }).toEqual({
        lengthStep: unopened.lengthStep,
        indent: unopened.indent,
        binding: unopened.binding
      })
    }
    vi.resetModules()
    const again = await import('./spine')
    expect([...MANY].reverse().map((title) => again.bookLook(title)).reverse()).toEqual(looks)
  })

  // Catches: a wrong plural, the missing ones not said.
  it('F069_AC5_shelfCountWords', () => {
    expect(shelfCount(1)).toBe('1 book')
    expect(shelfCount(2)).toBe('2 books')
    expect(shelfCount(2, 0)).toBe('2 books')
    expect(shelfCount(2, 1)).toBe("2 books, 1 can't be found")
  })

  // Catches: a cloth or label too light or dark for its title, a label pair not set for a theme.
  it('F069_AC3_titleContrast', () => {
    expect(CLOTHS).toHaveLength(8)
    for (const { cloth, title, darkCloth } of CLOTHS) {
      expect(contrastRatio(title, cloth), cloth).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(title, darkCloth), darkCloth).toBeGreaterThanOrEqual(4.5)
    }
    const css = stylesheet()
    for (const [theme, paper, ink] of [
      ['light', '#f5f5f1', '#14171a'],
      ['sepia', '#f3ead3', '#2b2416'],
      ['dark', '#d9d9d9', '#14171a']
    ] as const) {
      const selector = `html\\[data-look=['"]margin['"]\\]\\[data-theme=['"]${theme}['"]\\]\\s+\\[data-shelf-rows\\][^{]*\\{([^}]*)\\}`
      const rules = [...css.matchAll(new RegExp(selector, 'g'))].map((match) => match[1]).join(';')
      const value = (name: string): string | undefined =>
        new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(rules)?.[1]?.toLowerCase()
      expect([value('--label-paper'), value('--label-ink')], theme).toEqual([paper, ink])
      expect(contrastRatio(ink, paper), theme).toBeGreaterThanOrEqual(4.5)
    }
  })

  // Catches: a cloth too light for its title, a missing Dark edge.
  it('F060_AC7_whiteContrastAndDarkEdge', () => {
    expect(CLOTHS).toHaveLength(8)
    for (const { cloth, title, light } of CLOTHS) {
      expect(title.toLowerCase(), cloth).toBe(light ? '#14171a' : '#ffffff')
      expect(contrastRatio(title, cloth), cloth).toBeGreaterThanOrEqual(4.5)
    }
    expect(stylesheet()).toMatch(/\[data-theme=["']dark["']\]\s+\[data-spine\][^{]*\{[^}]*\b1px\b[^}]*#5e5e5e/i)
  })
})
