// F-011: is an element in, or next to, the visible part of its scroll container? Cards load their
// cover image (and ask for a cover to be made) only then, so a library of thousands of books
// decodes only the covers around the view (plan R1). One IntersectionObserver per container.
import { createContext, useContext, useEffect, useState } from 'react'

/** The library's scroll container: the IntersectionObserver root. */
export const NearViewRootContext = createContext<HTMLElement | null>(null)

/** Half a view above and below counts as "next to the view". */
const MARGIN = '50% 0px 50% 0px'

type Listener = (near: boolean) => void
const observers = new WeakMap<HTMLElement, { observer: IntersectionObserver; listeners: Map<Element, Listener> }>()

function observe(root: HTMLElement, element: Element, listener: Listener): () => void {
  let entry = observers.get(root)
  if (entry === undefined) {
    const listeners = new Map<Element, Listener>()
    const observer = new IntersectionObserver(
      (records) => {
        for (const record of records) listeners.get(record.target)?.(record.isIntersecting)
      },
      { root, rootMargin: MARGIN }
    )
    entry = { observer, listeners }
    observers.set(root, entry)
  }
  const { observer, listeners } = entry
  listeners.set(element, listener)
  observer.observe(element)
  return () => {
    observer.unobserve(element)
    listeners.delete(element)
  }
}

/** True while `element` is in or next to the view of the NearViewRootContext container. */
export function useNearView(element: Element | null): boolean {
  const root = useContext(NearViewRootContext)
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (root === null || element === null) return
    const stop = observe(root, element, setNear)
    return () => {
      stop()
      setNear(false)
    }
  }, [root, element])
  return near
}
