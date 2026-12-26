// F-024: builds PDF.js's text layer off the page. PDF.js adds one span per piece of text and then
// measures the next piece, and each measurement makes Chromium lay the whole document out again if
// the page changed since the last one: 159 layouts for one spread of Effective Java, a freeze of
// seconds on a busy PC. The spans are built in a detached element instead and moved in together.
import type { EngineTextLayer } from './engine'

/** What the move touches of an element; HTMLElement satisfies it, so unit tests pass plain objects. */
export interface StageElement<N> {
  readonly childNodes: ArrayLike<N>
  append(...nodes: N[]): void
  getAttribute(name: string): string | null
  setAttribute(name: string, value: string): void
  readonly style: {
    readonly length: number
    item(index: number): string
    getPropertyValue(name: string): string
    setProperty(name: string, value: string): void
  }
}

/**
 * `create` builds the layer in `stage` (detached). Once it is rendered, its content, and the size
 * and rotation PDF.js set on the stage, go to `container`; after cancel() nothing does.
 */
export function stagedTextLayer<N, E extends StageElement<N>>(
  container: StageElement<N>,
  stage: E,
  create: (stage: E) => EngineTextLayer
): EngineTextLayer {
  const layer = create(stage)
  let cancelled = false
  return {
    async render() {
      await layer.render()
      if (cancelled) return
      for (let i = 0; i < stage.style.length; i++) {
        const name = stage.style.item(i)
        container.style.setProperty(name, stage.style.getPropertyValue(name))
      }
      const rotation = stage.getAttribute('data-main-rotation')
      if (rotation !== null) container.setAttribute('data-main-rotation', rotation)
      // One at a time: a call takes only so many arguments, fewer than an extreme page's spans.
      // The array is a copy, because an element's childNodes shrinks as its nodes move out.
      for (const node of Array.from(stage.childNodes)) container.append(node)
    },
    cancel() {
      cancelled = true
      layer.cancel()
    }
  }
}
