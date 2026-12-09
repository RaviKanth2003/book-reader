// An element's content-box size, kept up to date with a ResizeObserver.
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Size } from '../../lib/render-size'

/**
 * The element's content box; { 0, 0 } until the first measurement.
 *
 * The new size is committed synchronously inside the ResizeObserver callback (flushSync), which
 * runs after layout and before paint. So when the window shrinks, whatever is sized from this
 * (the fitted page) changes in the same frame, instead of showing one frame too big.
 */
export function useElementSize<T extends HTMLElement>(): [ref: React.RefObject<T | null>, size: Size] {
  const ref = useRef<T>(null)
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })

  useEffect(() => {
    const element = ref.current
    if (element === null) return
    const observer = new ResizeObserver((entries) => {
      const entry = entries.at(-1)
      if (entry === undefined) return
      const { width, height } = entry.contentRect
      // The same size keeps the same object, so nothing re-renders.
      flushSync(() =>
        setSize((previous) =>
          previous.width === width && previous.height === height ? previous : { width, height }
        )
      )
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return [ref, size]
}
