import { describe, expect, it } from 'vitest'
import { findTestNames, stripComments } from './test-names.mjs'

describe('findTestNames', () => {
  it('finds plain test and it calls with any quote style', () => {
    const src = `
      test('F999_AC1_a', () => {})
      it("F999_AC2_b", () => {})
      test(\`F999_AC3_c\`, async () => {})
    `
    expect(findTestNames(src)).toEqual(['F999_AC1_a', 'F999_AC2_b', 'F999_AC3_c'])
  })

  it('counts .only, .serial and .concurrent', () => {
    const src = `
      test.only('F999_AC1_a', () => {})
      it.only('F999_AC2_b', () => {})
      test.serial('F999_AC3_c', () => {})
      test.concurrent('F999_AC4_d', () => {})
    `
    expect(findTestNames(src)).toEqual(['F999_AC1_a', 'F999_AC2_b', 'F999_AC3_c', 'F999_AC4_d'])
  })

  it('does not count tests that never run or are expected to fail (fixme, fail, skip, todo)', () => {
    const src = `
      test.fixme('F999_AC1_a', () => {})
      test.fail('F999_AC2_b', () => {})
      test.skip('F999_AC3_c', () => {})
      it.skip('F999_AC4_d', () => {})
      test.todo('F999_AC5_e')
      it.fails('F999_AC6_f', () => {})
      test.skipIf(true)('F999_AC7_g', () => {})
    `
    expect(findTestNames(src)).toEqual([])
  })

  it('does not count tests in comments', () => {
    const src = `
      // test('F999_AC1_a', () => {})
      /* it('F999_AC2_b', () => {}) */
      /**
       * test('F999_AC3_c', () => {})
       */
      test('F999_AC4_d', () => {}) // trailing comment
    `
    expect(findTestNames(src)).toEqual(['F999_AC4_d'])
  })

  it('keeps strings that contain comment markers intact', () => {
    const src = `test('F999_AC1_opens http://example.com // not a comment', () => {})`
    expect(findTestNames(src)).toEqual(['F999_AC1_opens http://example.com // not a comment'])
    expect(stripComments(`'a // b' // c`)).toBe(`'a // b'     `)
  })

  it('does not count tests inside skipped describe blocks', () => {
    const src = `
      describe.skip('group', () => {
        it('F999_AC1_a', () => { fn(() => {}) })
      })
      test.describe.skip('group', () => {
        test('F999_AC2_b', () => {})
      })
      test.describe.fixme('group', () => {
        test('F999_AC3_c', () => {})
      })
      xdescribe('group', () => {
        describe.todo('inner', () => { it('F999_AC4_d', () => {}) })
      })
      describe('group', () => {
        it('F999_AC5_e', () => {})
      })
    `
    expect(findTestNames(src)).toEqual(['F999_AC5_e'])
  })

  it('recognizes .each with an array table or a template table', () => {
    const src = `
      it.each([[1, 2], [3, (4)]])('F999_AC1_a %i', (a, b) => {})
      test.each\`
        a    | b
        \${1} | \${2}
      \`('F999_AC2_b $a', ({ a, b }) => {})
      test.concurrent.each([1])('F999_AC3_c', () => {})
    `
    expect(findTestNames(src)).toEqual(['F999_AC1_a %i', 'F999_AC2_b $a', 'F999_AC3_c'])
  })

  it('ignores calls that are not tests', () => {
    const src = `
      test.describe('F999_AC1_group', () => {})
      test.step('F999_AC2_step', async () => {})
      /F999_AC3_/.test('F999_AC3_x')
      contest('F999_AC4_x')
      for (const it of items) {}
    `
    expect(findTestNames(src)).toEqual([])
  })

  it('does not count a test that skips itself at runtime', () => {
    const src = `
      test('F999_AC1_a', async () => {
        test.skip(process.platform !== 'win32', 'windows only')
      })
      test('F999_AC2_b', async () => {
        test.fixme()
      })
      test('F999_AC3_c', async ({ page }, ctx) => {
        ctx.skip()
      })
      test('F999_AC4_d', async ({ page }, testInfo) => {
        await page.goto('x')
        testInfo.skip()
      })
      test('F999_AC5_e', async ({ skip }) => {
        skip()
      })
      test('F999_AC6_f', async () => {
        expect(1).toBe(1)
      })
    `
    expect(findTestNames(src)).toEqual(['F999_AC6_f'])
  })

  it('does not count tests inside describe.skipIf or describe.runIf blocks', () => {
    const src = `
      describe.skipIf(process.platform === 'win32')('group', () => {
        it('F999_AC1_a', () => { fn(() => {}) })
      })
      test.describe.skipIf(cond)('group', () => {
        test('F999_AC2_b', () => {})
      })
      describe.runIf(cond)('group', () => {
        it('F999_AC3_c', () => {})
        describe('nested', () => {
          it('F999_AC4_d', () => {})
        })
      })
      test.describe.runIf(cond)('group', () => {
        test('F999_AC5_e', () => {})
      })
      describe('group', () => {
        it('F999_AC6_f', () => {})
      })
    `
    expect(findTestNames(src)).toEqual(['F999_AC6_f'])
  })

  it('still counts a test that only mentions skip in a string or comment', () => {
    const src = `
      test('F999_AC1_a', async () => {
        expect(x).toBe('skip(')
      })
      test('F999_AC2_b', async () => {
        // test.skip(cond)
        /* ctx.fixme() */
        expect(y).toBe("fixme(")
      })
    `
    expect(findTestNames(src)).toEqual(['F999_AC1_a', 'F999_AC2_b'])
  })
})
