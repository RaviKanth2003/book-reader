import { describe, expect, it } from 'vitest'
import { stagedTextLayer, type StageElement } from './staged-text-layer'

function fakeElement(): StageElement<string> & { childNodes: string[]; values: Map<string, string> } {
  const childNodes: string[] = []
  const attributes = new Map<string, string>()
  const values = new Map<string, string>()
  return {
    childNodes,
    values,
    append: (...nodes) => void childNodes.push(...nodes),
    getAttribute: (name) => attributes.get(name) ?? null,
    setAttribute: (name, value) => void attributes.set(name, value),
    style: {
      get length() {
        return values.size
      },
      item: (index) => [...values.keys()][index] ?? '',
      getPropertyValue: (name) => values.get(name) ?? '',
      setProperty: (name, value) => void values.set(name, value)
    }
  }
}

function setUp() {
  const container = fakeElement()
  const stage = fakeElement()
  let finish!: () => void
  const layer = stagedTextLayer(container, stage, (element) => ({
    render() {
      element.append('one', 'two')
      element.style.setProperty('width', '10px')
      element.setAttribute('data-main-rotation', '90')
      return new Promise<void>((resolve) => {
        finish = resolve
      })
    },
    cancel() {}
  }))
  return { container, stage, layer, finish: () => finish() }
}

describe('stagedTextLayer', () => {
  it('F024_textLayerReachesThePageOnlyWhenFinished', async () => {
    const { container, layer, finish } = setUp()
    container.style.setProperty('--scale-factor', '2')
    const done = layer.render()
    expect(container.childNodes).toEqual([])
    finish()
    await done
    expect(container.childNodes).toEqual(['one', 'two'])
    expect(container.getAttribute('data-main-rotation')).toBe('90')
    expect([...container.values]).toEqual([
      ['--scale-factor', '2'],
      ['width', '10px']
    ])
  })

  it('F024_aPageWithVeryManySpansStillGetsItsTextLayer', async () => {
    const { container, stage, layer, finish } = setUp()
    const done = layer.render()
    // More nodes than one call can take as arguments.
    for (let i = 0; i < 200_000; i++) stage.childNodes.push('span')
    finish()
    await done
    expect(container.childNodes).toHaveLength(200_002)
  })

  it('F024_cancelledTextLayerNeverReachesThePage', async () => {
    const { container, layer, finish } = setUp()
    const done = layer.render()
    // The layer is finished, but its cancel comes before the move.
    finish()
    layer.cancel()
    await done
    expect(container.childNodes).toEqual([])
    expect(container.values.size).toBe(0)
  })
})
