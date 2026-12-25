// F-060: the spine's pure rules (colour, width, band, lines, row of a book), and what only the
// stylesheet and the colour table can prove (contrast, the Dark edge).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { contrastRatio } from './contrast'
import { bandHeight, folderName, rowOfBook, SPINE_COLOURS, SPINE_HEIGHT, spineColour, spineWidth, titleLines } from './spine'

/** The spec's table: spine colour and its band, in order. */
const TABLE = [
  ['#2f4a5c', '#506776'],
  ['#7a2e3a', '#8f4f5a'],
  ['#3d5a3a', '#5c745a'],
  ['#6b4e2e', '#836a4f'],
  ['#4b3f72', '#685e89']
]

const pair = (colour: { spine: string; band: string }): string => `${colour.spine} ${colour.band}`.toLowerCase()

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

  // Catches: a random colour, a colour by order of asking, one colour for every book, a sixth colour.
  it('F060_AC2_colourFixedByTitle', async () => {
    expect(SPINE_COLOURS.map(pair)).toEqual(TABLE.map(([spine, band]) => `${spine} ${band}`))
    const titles = ['Deep Work', 'javabook', 'Emma', 'Dune', 'outline', 'two-pages', 'one-page', 'Walden', 'Ulysses', 'Iliad', '']
    const first = titles.map((title) => pair(spineColour(title)))
    expect(titles.map((title) => pair(spineColour(title)))).toEqual(first)
    for (const colour of first) expect(SPINE_COLOURS.map(pair)).toContain(colour)
    expect(new Set(first).size).toBeGreaterThan(2)
    // a fresh start of the app (the module loaded again), titles asked in another order
    vi.resetModules()
    const again = await import('./spine')
    const reversed = [...titles].reverse().map((title) => pair(again.spineColour(title)))
    expect(reversed.reverse()).toEqual(first)
  })

  // Catches: a wrong divisor or rounding, no 64 px cap, a never-opened width by the rule, a band
  // by page - 1, an uncapped band, a title on two lines in a narrow spine.
  it('F060_AC3_widthBandAndLines', () => {
    expect(SPINE_HEIGHT).toBe(150)
    expect([65, 190, 641, 1313, 5000].map((n) => spineWidth(n))).toEqual([30, 33, 46, 64, 64])
    expect(spineWidth(undefined)).toBe(40)
    expect(spineWidth(0)).toBe(40)
    expect(bandHeight(95, 190)).toBe(75)
    expect(bandHeight(190, 190)).toBe(150)
    expect(bandHeight(500, 190)).toBe(150)
    expect(bandHeight(1, 0)).toBe(0)
    expect(titleLines(30)).toBe(1)
    expect(titleLines(31)).toBe(1)
    expect(titleLines(32)).toBe(2)
    expect(titleLines(64)).toBe(2)
  })

  // Catches: a band colour too light for the white title, a missing Dark edge.
  it('F060_AC7_whiteContrastAndDarkEdge', () => {
    expect(SPINE_COLOURS).toHaveLength(5)
    for (const { spine, band } of SPINE_COLOURS) {
      expect(contrastRatio('#ffffff', spine), spine).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio('#ffffff', band), band).toBeGreaterThanOrEqual(4.5)
    }
    const css = readFileSync(resolve(__dirname, '..', 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).toMatch(/\[data-theme=["']dark["']\]\s+\[data-spine\][^{]*\{[^}]*\b1px\b[^}]*#5e5e5e/i)
  })
})
