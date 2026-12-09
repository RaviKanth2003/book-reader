import { lazy, Suspense, useSyncExternalStore } from 'react'
import { App } from './app'

// Test-only page (F-002). Its chunk loads only when the harness is actually shown.
const RenderHarness = lazy(() => import('./features/render-harness/render-harness'))

const HARNESS_HASH = '#render-harness'

function subscribeToHash(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/**
 * The app, or (only under e2e tests) the render harness. window.bookReaderE2E exists only when
 * main runs in test mode, so a normal run can never reach the harness. A hash change is not a
 * navigation: will-navigate doesn't fire for it.
 */
export function Root(): React.JSX.Element {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash)
  if (window.bookReaderE2E !== undefined && hash === HARNESS_HASH) {
    return (
      <Suspense fallback={null}>
        <RenderHarness />
      </Suspense>
    )
  }
  return <App />
}
