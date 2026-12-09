// F-032: the DOM read behind the test hook's pageDrawing(n) (test mode only).

import type { HookBox } from '../../../../shared/e2e'

export interface PageDrawingState {
  /** The page shows a loading or error placeholder instead of a drawing. */
  placeholder: boolean
  /** Above fit: the drawn backdrop's pixels and the part of the page box it covers. */
  backdrop: { pixels: number; covers: HookBox } | null
  /** Above fit: the drawn detail's region (CSS px of the page box as it is now) and pixel size. */
  detail: { region: HookBox; pixelWidth: number; pixelHeight: number } | null
}

const numbers = (text: string | undefined): number[] | null => {
  if (text === undefined) return null
  const values = text.split(',').map(Number)
  return values.every(Number.isFinite) ? values : null
}

/**
 * Page `n` in [data-testid="book-view"]. At or below fit there is no backdrop or detail canvas,
 * so both are null (the page's one canvas is found through renderedPages()). A page not shown
 * has no placeholder and no drawing.
 */
export function pageDrawingIn(root: ParentNode, n: number): PageDrawingState {
  const wrapper = root.querySelector<HTMLElement>(
    `[data-testid="book-view"] [data-testid="page-canvas"][data-page-number="${n}"]`
  )
  if (wrapper === null) return { placeholder: false, backdrop: null, detail: null }
  const placeholder = wrapper.getAttribute('data-state') !== 'rendered'
  const boxWidth = parseFloat(wrapper.style.width)
  const boxHeight = parseFloat(wrapper.style.height)

  const backdropCanvas = wrapper.querySelector<HTMLCanvasElement>('canvas[data-testid="page-backdrop"]')
  const backdrop =
    !placeholder && backdropCanvas !== null && backdropCanvas.width > 0 && backdropCanvas.height > 0
      ? {
          pixels: backdropCanvas.width * backdropCanvas.height,
          covers: { x: 0, y: 0, width: boxWidth, height: boxHeight }
        }
      : null

  let detail: PageDrawingState['detail'] = null
  const detailCanvas = wrapper.querySelector<HTMLCanvasElement>('canvas[data-testid="page-detail"]')
  const region = numbers(detailCanvas?.dataset.region)
  const drawnBox = numbers(detailCanvas?.dataset.box)
  if (
    detailCanvas !== null &&
    detailCanvas.width > 0 &&
    detailCanvas.height > 0 &&
    detailCanvas.style.visibility !== 'hidden' &&
    region !== null &&
    region.length === 4 &&
    drawnBox !== null &&
    drawnBox.length === 2
  ) {
    // The region was drawn for the box size then; a zoom since stretches it with the box.
    const kx = boxWidth === drawnBox[0] ? 1 : boxWidth / drawnBox[0]
    const ky = boxHeight === drawnBox[1] ? 1 : boxHeight / drawnBox[1]
    detail = {
      region: { x: region[0] * kx, y: region[1] * ky, width: region[2] * kx, height: region[3] * ky },
      pixelWidth: detailCanvas.width,
      pixelHeight: detailCanvas.height
    }
  }
  return { placeholder, backdrop, detail }
}
