// Reads the custom properties of a stylesheet's plain rule blocks (F-033's palette test). Pure.

/**
 * Selector (whitespace-normalised) to token name to raw value, for every innermost `selector { ... }`
 * block. Comments are dropped; at-rule wrappers (`@media`, `@theme`) are skipped, but their inner
 * blocks are read. Blocks with the same selector are merged (the later declaration wins).
 */
export function parseTokenBlocks(css: string): Map<string, Map<string, string>> {
  const result = new Map<string, Map<string, string>>()
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '')
  for (const match of clean.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const selector = (match[1] ?? '').trim().replace(/\s+/g, ' ')
    if (selector.startsWith('@')) continue
    const tokens = result.get(selector) ?? new Map<string, string>()
    for (const declaration of (match[2] ?? '').split(';')) {
      const colon = declaration.indexOf(':')
      if (colon < 0) continue
      const name = declaration.slice(0, colon).trim()
      if (name.startsWith('--')) tokens.set(name, declaration.slice(colon + 1).trim())
    }
    result.set(selector, tokens)
  }
  return result
}
