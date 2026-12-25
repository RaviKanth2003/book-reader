import { describe, expect, it } from 'vitest'
import { childEnv, testsOfReport } from './playwright-tests.mjs'
import {
  checkList,
  listedNames,
  namePattern,
  ranCount,
  runGroups,
  runProblems,
  staleReason,
  VISIBLE_WINDOW_TESTS,
  withCase
} from './regression-list.mjs'

const test = (name, status = 'passed') => ({ name, project: 'parallel', status })
const tests = [test('F001_AC1_a'), test('F002_AC1_b'), test('plain')]
const report = (...specs) => ({
  suites: [{ suites: [{ specs: specs.map(([title, ...statuses]) => ({ title, tests: statuses.map((status) => ({ status, expectedStatus: 'passed' })) })) }] }]
})

describe('namePattern', () => {
  it('matches exactly the named test, with or without a tag', () => {
    const pattern = new RegExp(namePattern(['F001_AC1_a', 'x (1)']))
    expect(pattern.test('parallel a.spec.ts F001_AC1_a')).toBe(true)
    expect(pattern.test('serial a.spec.ts F001_AC1_a @serial')).toBe(true)
    expect(pattern.test('parallel a.spec.ts x (1)')).toBe(true)
    expect(pattern.test('parallel a.spec.ts F001_AC1_abc')).toBe(false)
    expect(pattern.test('parallel a.spec.ts xF001_AC1_a')).toBe(false)
  })
})

describe('checkList', () => {
  const problems = (list, found = tests) => checkList(list, found).join('\n')

  it('accepts cases and a reason in place of cases', () => {
    expect(checkList({ 'F-001': { F001_AC1_a: 'x', plain: 'y' }, 'F-009': 'only visible windows' }, tests)).toEqual([])
  })
  it('reports an unknown name', () => {
    expect(problems({ 'F-001': { F001_AC9_gone: 'x' } })).toContain('no test in e2e/ has this name')
  })
  it('reports a name used by two tests', () => {
    expect(problems({ 'F-001': { F001_AC1_a: 'x' } }, [...tests, test('F001_AC1_a')])).toContain('name of 2 tests')
  })
  it('reports a test listed twice', () => {
    expect(problems({ 'F-001': { plain: 'x' }, 'F-002': { plain: 'x' } })).toContain('listed twice')
  })
  it('reports a case with no reason, an empty feature and an empty reason', () => {
    expect(problems({ 'F-001': { plain: ' ' } })).toContain("doesn't say what it protects")
    expect(problems({ 'F-001': {} })).toContain('no regression case')
    expect(problems({ 'F-001': ' ' })).toContain('is empty')
  })
  it('reports a test listed under the wrong feature', () => {
    expect(problems({ 'F-001': { F002_AC1_b: 'x' } })).toContain('must be listed under F-002')
  })
  it('refuses a test that is not expected to pass', () => {
    for (const status of ['skipped', 'failed']) {
      expect(problems({ 'F-001': { plain: 'x' } }, [test('plain', status)])).toContain('protects nothing')
    }
  })
  it('refuses the tests that show a window', () => {
    for (const name of VISIBLE_WINDOW_TESTS) {
      expect(problems({ 'F-023': { [name]: 'x' } }, [test(name)])).toContain('shows a window')
    }
  })
  it('reports a bad feature id', () => {
    expect(problems({ 'F-1': 'reason' })).toContain('not a feature id')
  })
})

describe('withCase and listedNames', () => {
  it('adds a case and keeps the features in order', () => {
    const next = withCase({ 'F-002': { b: 'y' } }, 'F-001', 'a', 'x')
    expect(Object.keys(next)).toEqual(['F-001', 'F-002'])
    expect(listedNames(next)).toEqual(['a', 'b'])
    expect(listedNames(next, 'F-002')).toEqual(['b'])
  })
  it('replaces a reason with the case instead of spreading its letters', () => {
    expect(withCase({ 'F-001': 'why' }, 'F-001', 'a', 'x')['F-001']).toEqual({ a: 'x' })
    expect(listedNames({ 'F-001': 'why' })).toEqual([])
  })
  it('refuses a test that is already listed and missing arguments', () => {
    expect(() => withCase({ 'F-001': { a: 'x' }, 'F-002': 'why' }, 'F-002', 'a', 'x')).toThrow('already')
    expect(() => withCase({}, 'F-001', 'a', ' ')).toThrow('Usage')
  })
})

describe('runProblems', () => {
  it('accepts every test passing the wanted number of times', () => {
    expect(runProblems(report(['a', 'expected']), ['a'])).toEqual([])
    expect(runProblems(report(['a', 'expected'], ['a', 'expected'], ['a', 'expected']), ['a'], 3)).toEqual([])
  })
  it('fails on a skipped, failed, missing or extra test and on a global error', () => {
    expect(runProblems(report(['a', 'skipped']), ['a'])).toEqual(['a was skipped.'])
    expect(runProblems(report(['a', 'expected'], ['a', 'unexpected'], ['a', 'expected']), ['a'], 3)).toEqual(['a failed.'])
    expect(runProblems(report(), ['a'])).toEqual(['a ran 0 times instead of 1.'])
    expect(runProblems(report(['a', 'expected'], ['b', 'expected']), ['a'])[0]).toContain('b ran but')
    expect(runProblems({ errors: [{ message: 'boom' }], suites: [] }, [])).toEqual(['Playwright error: boom'])
  })
  it('fails a test that called test.fail() and then failed', () => {
    const failing = { suites: [{ specs: [{ title: 'a', tests: [{ status: 'expected', expectedStatus: 'failed' }] }] }] }
    expect(runProblems(failing, ['a'])).toEqual(['a is expected to fail.'])
  })
})

describe('runGroups', () => {
  const passing = (project, names) => ({ problems: [], ran: names.length })
  it('runs each project with its own names', () => {
    const calls = []
    const found = [test('a'), { ...test('b'), project: 'serial' }]
    const problems = runGroups(['a', 'b'], found, 1, (project, names, workers) => {
      calls.push([project, names, workers])
      return passing(project, names)
    })
    expect(problems).toEqual([])
    expect(calls).toEqual([['parallel', ['a'], 2], ['serial', ['b'], 1]])
  })
  it('fails when there is nothing to run', () => {
    expect(runGroups([], tests, 1, passing)[0]).toContain('No test to run')
  })
  it('fails a listed test that is in neither project', () => {
    const problems = runGroups(['plain', 'x'], [...tests, { ...test('x'), project: 'other' }], 1, passing)
    expect(problems).toEqual(['x is in no project that the runner runs, so it would not run.', '1 tests ran instead of 2.'])
  })
  it('fails when fewer or more tests ran than listed', () => {
    const ran = (count) => () => ({ problems: [], ran: count })
    expect(runGroups(['plain'], tests, 3, ran(2))).toEqual(['2 tests ran instead of 3.'])
    expect(runGroups(['plain'], tests, 1, ran(2))).toEqual(['2 tests ran instead of 1.'])
  })
  it('counts the tests that ran in a report', () => {
    expect(ranCount(report(['a', 'expected', 'expected'], ['b', 'expected']))).toBe(3)
    expect(ranCount({})).toBe(0)
  })
})

describe('staleReason', () => {
  const outputs = [
    { path: 'main', mtime: 20 },
    { path: 'page', mtime: 10 }
  ]
  it('passes a build newer than every input', () => {
    expect(staleReason(outputs, [{ path: 'src/a.ts', mtime: 9 }])).toBeUndefined()
  })
  it('compares with the oldest output', () => {
    expect(staleReason(outputs, [{ path: 'src/a.ts', mtime: 15 }])).toContain('src/a.ts is newer than page')
  })
  it('reports a missing output', () => {
    expect(staleReason([...outputs, { path: 'preload', mtime: null }], [])).toContain('preload is missing')
  })
})

describe('playwright-tests', () => {
  it('drops BOOK_READER_FULL in any letter case', () => {
    expect(childEnv({ Book_Reader_Full: '1', PATH: 'p' })).toEqual({ PATH: 'p' })
  })
  it('reads names, projects and expected statuses from the JSON list', () => {
    const list = { suites: [{ specs: [], suites: [{ specs: [{ title: 'a', tests: [{ projectName: 'serial', expectedStatus: 'skipped' }] }] }] }] }
    expect(testsOfReport(list)).toEqual([{ name: 'a', project: 'serial', status: 'skipped' }])
  })
})
