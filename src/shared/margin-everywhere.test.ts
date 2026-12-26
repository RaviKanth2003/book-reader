// F-067: the regression suite and the e2e specs after Margin became the only look (AC-5, AC-6).
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/** Cases per feature on 2026-12-26 before F-067 (118); F-033, retired, is left out. */
const BEFORE: Record<string, number> = {
  'C-001': 1, 'F-000': 1, 'F-001': 3, 'F-002': 3, 'F-003': 1, 'F-004': 3, 'F-005': 2, 'F-006': 2, 'F-007': 2,
  'F-008': 4, 'F-009': 1, 'F-010': 2, 'F-011': 3, 'F-012': 3, 'F-013': 1, 'F-014': 1, 'F-016': 2, 'F-017': 1,
  'F-018': 1, 'F-019': 1, 'F-020': 1, 'F-021': 1, 'F-022': 2, 'F-023': 4, 'F-024': 1, 'F-025': 2, 'F-026': 1,
  'F-027': 1, 'F-028': 2, 'F-029': 2, 'F-030': 2, 'F-031': 1, 'F-032': 1, 'F-035': 1, 'F-036': 1, 'F-037': 1,
  'F-038': 1, 'F-039': 2, 'F-040': 1, 'F-041': 3, 'F-043': 1, 'F-045': 1, 'F-047': 1, 'F-048': 3, 'F-049': 3,
  'F-050': 2, 'F-051': 3, 'F-052': 1, 'F-057': 3, 'F-058': 3, 'F-059': 3, 'F-060': 3, 'F-061': 3, 'F-062': 3,
  'F-063': 2, 'F-064': 2, 'F-065': 2, 'F-066': 3, 'F-069': 3, 'F-070': 3
}

/**
 * An old look's name as a whole quoted string: what a seed (`look: 'classic'`), a loop over looks or
 * a click on a Look radio writes. The bare word in a comment or in `Classics` doesn't match.
 */
const OLD_LOOK = /(['"])(classic|japanese)\1/i

/** The one spec that must write old looks: it proves a saved one still opens (AC-2, AC-3, AC-4). */
const MAY_NAME_THEM = 'margin-for-everyone.spec.ts'

describe('Margin for everyone', () => {
  it('F067_AC5_regressionListCounts', () => {
    const suite = JSON.parse(readFileSync(resolve('e2e/regression.json'), 'utf8')) as Record<string, Record<string, string>>
    expect(Object.values(BEFORE).reduce((sum, count) => sum + count, 0)).toBe(117)
    expect(suite).not.toHaveProperty('F-033')
    expect(Object.keys(suite['F-067'] ?? {}).sort()).toEqual([
      'F067_AC2_savedClassicOrJapaneseLosesNothing', 'F067_AC3_backupsOldAndNew', 'F067_AC4_noLookInSettings'
    ])
    const fewer = Object.entries(BEFORE).filter(([feature, count]) => Object.keys(suite[feature] ?? {}).length < count)
    expect(fewer, 'features with fewer cases than before').toEqual([])
  })

  it('F067_AC6_noSpecChoosesAnOldLook', () => {
    const files = readdirSync(resolve('e2e'), { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.ts'))
    const named = files.filter((name) => OLD_LOOK.test(readFileSync(resolve('e2e', name), 'utf8')))
    expect(files.length, 'the specs were read').toBeGreaterThan(90)
    // The allowed spec is found, so the pattern does see an old look.
    expect(named).toEqual([MAY_NAME_THEM])
  })
})
