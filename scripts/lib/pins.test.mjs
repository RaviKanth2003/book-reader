import { describe, expect, it } from 'vitest'
import { findUnpinned } from './pins.mjs'

describe('findUnpinned', () => {
  it('accepts exact versions', () => {
    const pkg = {
      dependencies: { react: '19.3.1' },
      devDependencies: { vite: '8.3.8', pre: '1.0.0-beta.1' }
    }
    expect(findUnpinned(pkg)).toEqual([])
  })

  it('reports ranges, tags and URLs in every dependency section', () => {
    const pkg = {
      dependencies: { a: '^1.0.0' },
      devDependencies: { b: '~1.0.0', c: 'latest' },
      optionalDependencies: { d: '>=1.0.0' },
      peerDependencies: { e: 'npm:other@1.0.0' }
    }
    expect(findUnpinned(pkg)).toEqual([
      'dependencies: a "^1.0.0"',
      'devDependencies: b "~1.0.0"',
      'devDependencies: c "latest"',
      'optionalDependencies: d ">=1.0.0"',
      'peerDependencies: e "npm:other@1.0.0"'
    ])
  })

  it('checks overrides, including nested ones', () => {
    const pkg = {
      dependencies: { react: '19.3.1' },
      overrides: {
        ok: '1.2.3',
        loose: '^1.2.3',
        reuse: '$react',
        unknown: '$missing',
        parent: { '.': '2.0.0', child: '~3.0.0', deeper: { leaf: '1.x' } }
      }
    }
    expect(findUnpinned(pkg)).toEqual([
      'overrides: loose "^1.2.3"',
      'overrides: unknown "$missing"',
      'overrides: parent > child "~3.0.0"',
      'overrides: parent > deeper > leaf "1.x"'
    ])
  })
})
