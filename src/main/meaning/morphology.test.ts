// F-036 AC-3: the word-form rules (WordNet's detachment rules): the exception table first, then the endings.
import { describe, expect, it } from 'vitest'
import { baseForms } from './morphology'

const none = () => null

describe('baseForms (F-036)', () => {
  // Catches: the exception table consulted after the ending rules (or not at all), an ending rule that
  // is missing (each row below is one rule), a candidate list in the wrong order (`bake` must come
  // before `bak`, as the data's own rules order them), an empty candidate for a word that is only an ending.
  it('F036_AC3_wordFormRules', () => {
    // the exception table first
    const exception = (form: string) => (form === 'children' ? 'child' : form === 'went' ? 'go' : null)
    expect(baseForms('children', exception)[0]).toBe('child')
    expect(baseForms('went', exception)[0]).toBe('go')
    // a word the table doesn't hold still gets the ending rules (the table did not stop them)
    expect(baseForms('walked', exception)).toContain('walk')

    // each ending rule: [form, expected candidate]
    const rows: Array<[string, string]> = [
      ['walks', 'walk'], // s
      ['buses', 'bus'], // ses -> s
      ['boxes', 'box'], // xes -> x
      ['quizzes', 'quiz'], // zes -> z
      ['churches', 'church'], // ches -> ch
      ['dishes', 'dish'], // shes -> sh
      ['women', 'woman'], // men -> man
      ['cities', 'city'], // ies -> y
      ['tries', 'try'], // ies -> y
      ['walked', 'walk'], // ed
      ['baked', 'bake'], // ed -> e
      ['walking', 'walk'], // ing
      ['making', 'make'], // ing -> e
      ['taller', 'tall'], // er
      ['larger', 'large'], // er -> e
      ['tallest', 'tall'], // est
      ['largest', 'large'] // est -> e
    ]
    for (const [form, base] of rows) {
      expect(baseForms(form, none), `${form} -> ${base}`).toContain(base)
    }

    // order of candidates: the rule listed first comes first
    const baked = baseForms('baked', none)
    expect(baked.indexOf('bake'), 'bake before bak').toBeGreaterThanOrEqual(0)
    expect(baked.indexOf('bake')).toBeLessThan(baked.indexOf('bak'))
    const larger = baseForms('larger', none)
    expect(larger.indexOf('large')).toBeGreaterThanOrEqual(0)

    // a word that is only an ending has no empty candidate
    for (const word of ['s', 'ed', 'ing', 'er', 'est', 'es']) {
      expect(baseForms(word, none), word).not.toContain('')
    }
  })
})
