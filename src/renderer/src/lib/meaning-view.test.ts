// F-036 AC-1: how many senses the popup shows before and after "Show more".
import { describe, expect, it } from 'vitest'
import { visibleSenses } from './meaning-view'

const senses = (n: number) => Array.from({ length: n }, (_, i) => `sense ${i + 1}`)

describe('visibleSenses (F-036)', () => {
  // Catches: a first view of 3 or 5 senses, "Show more" offered for a word with exactly 4 senses (or
  // missing for 5), "Show more" still offered after it is pressed, expanded view cut at 4 or reordered.
  it('F036_AC1_sensesCapAndShowMore', () => {
    const six = senses(6)
    expect(visibleSenses(six, false)).toEqual({ shown: six.slice(0, 4), canExpand: true })
    expect(visibleSenses(six, true)).toEqual({ shown: six, canExpand: false })

    const five = senses(5)
    expect(visibleSenses(five, false)).toEqual({ shown: five.slice(0, 4), canExpand: true })
    expect(visibleSenses(five, true)).toEqual({ shown: five, canExpand: false })

    for (const n of [0, 1, 3, 4]) {
      const few = senses(n)
      expect(visibleSenses(few, false), `${n} senses`).toEqual({ shown: few, canExpand: false })
      expect(visibleSenses(few, true), `${n} senses expanded`).toEqual({ shown: few, canExpand: false })
    }
    // the data is cut to 12 in main; the view shows what it is given
    const twelve = senses(12)
    expect(visibleSenses(twelve, true).shown).toHaveLength(12)
  })
})
