// WCAG 2.x contrast helpers (F-033's palette test). Pure.

/** '#rrggbb' or '#rrggbbaa' to channels (0 to 255) and alpha (0 to 1). */
export function parseHex(hex: string): { r: number; g: number; b: number; a: number } {
  const match = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(hex.trim())
  if (match === null) throw new Error(`not a #rrggbb or #rrggbbaa colour: ${hex}`)
  const value = parseInt(match[1]!, 16)
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
    a: match[2] === undefined ? 1 : parseInt(match[2], 16) / 255
  }
}

function luminance(hex: string): number {
  const { r, g, b } = parseHex(hex)
  const lin = (c: number): number => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** The WCAG contrast ratio (1 to 21) of two opaque #rrggbb colours. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** `ink` at `alpha` over the opaque colour `over`, as #rrggbb. */
export function blend(ink: string, alpha: number, over: string): string {
  const top = parseHex(ink)
  const bottom = parseHex(over)
  const mix = (t: number, u: number): string =>
    Math.round(t * alpha + u * (1 - alpha))
      .toString(16)
      .padStart(2, '0')
  return `#${mix(top.r, bottom.r)}${mix(top.g, bottom.g)}${mix(top.b, bottom.b)}`
}
