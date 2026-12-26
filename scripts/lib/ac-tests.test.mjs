import { describe, expect, it } from 'vitest'
import { isBuilt, missingAcs, specStatus, suiteProblems } from './ac-tests.mjs'

const spec = (status, body = '- AC-1: a\n- AC-2 (note): b') => `---\nid: F-001\nstatus: ${status}\n---\n${body}\n`
const names = [{ name: 'F001_AC1_x' }, { name: 'F001_AC2_y' }]
const list = { 'F-001': { F001_AC1_x: 'x' } }
const problems = (text, l = list, t = names) => suiteProblems([{ id: 'F-001', text }], l, t).join('\n')

describe('status', () => {
  it('is read from the front matter only', () => {
    expect(specStatus(spec('done (review)').replaceAll('\n', '\r\n'))).toBe('done (review)')
    expect(specStatus('# title\nstatus: done\n')).toBeUndefined()
  })
  it('tells built, not built and unknown apart', () => {
    for (const s of ['done', 'done (gate v0.4)', 'in-review', 'in-progress']) expect(isBuilt(s), s).toBe(true)
    for (const s of ['draft', 'ready', 'dropped (learner, 2026-12-26)']) expect(isBuilt(s), s).toBe(false)
    for (const s of ['don', 'doneish', 'Done', 'in review', undefined]) expect(isBuilt(s), String(s)).toBeUndefined()
  })
})

describe('missingAcs', () => {
  it('lists the ACs without a test name', () => {
    expect(missingAcs('F-001', [1, 2, 12], names)).toEqual([12])
  })
})

describe('suiteProblems', () => {
  it('passes a built feature with a case and tests for its ACs, or with a reason', () => {
    expect(problems(spec('done'))).toBe('')
    expect(problems(spec('done'), { 'F-001': 'needs a visible window' })).toBe('')
  })
  it('ignores a feature that is not built', () => {
    expect(problems(spec('ready'), {}, [])).toBe('')
  })
  it('ignores a retired feature, even with AC tests left', () => {
    for (const s of ['retired', 'retired (F-067)']) expect(problems(spec(s), {}), s).toBe('')
    expect(problems(spec('retiredish'))).toContain('unknown status "retiredish"')
  })
  it('names a draft, ready or dropped spec that already has AC tests', () => {
    for (const s of ['draft', 'ready', 'dropped (learner, 2026-12-26)']) expect(problems(spec(s), {}), s).toContain('already has AC tests')
  })
  it('names a built feature with no case', () => {
    expect(problems(spec('in-review'), {})).toContain('F-001: no regression case')
  })
  it('names the ACs without a test', () => {
    expect(problems(spec('done'), list, [])).toContain('F-001: no test for AC-1, AC-2.')
  })
  it('fails a built feature with no ACs', () => {
    expect(problems(spec('done', 'text'))).toContain('no acceptance criteria')
  })
  it('fails an unknown or missing status', () => {
    expect(problems(spec('dnoe'))).toContain('unknown status "dnoe"')
    expect(problems('no front matter')).toContain('unknown status "(none)"')
  })
})
