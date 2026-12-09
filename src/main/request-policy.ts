import { isAbsolute, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

export interface RequestPolicy {
  /** Folder holding the built renderer (out/renderer). Only files inside it may load. */
  rendererRoot: string
  /** Vite dev server URL in development; undefined in production and tests. */
  devServerUrl?: string
}

/**
 * Decides whether the app may make a request. Everything that isn't the app's own files
 * (or, in development, the Vite dev server) is blocked, so the app never touches the network.
 *
 * Never throws: it runs inside the `onBeforeRequest` listener, where an exception would leave
 * the request hanging and crash the main process. Any URL it can't make sense of is refused.
 */
export function isAllowedRequest(url: string, policy: RequestPolicy): boolean {
  try {
    return decide(new URL(url), policy)
  } catch {
    // For example `new URL('not a url')`, or `fileURLToPath` on a file: URL with an encoded
    // `\` or `/` (ERR_INVALID_FILE_URL_PATH on Windows).
    return false
  }
}

function decide(parsed: URL, policy: RequestPolicy): boolean {
  switch (parsed.protocol) {
    case 'file:':
      return isInside(fileURLToPath(parsed), policy.rendererRoot)
    case 'data:':
    case 'blob:':
    case 'devtools:':
      return true
    case 'http:':
    case 'https:':
    case 'ws:':
    case 'wss:':
      return isDevServer(parsed, policy.devServerUrl)
    default:
      return false
  }
}

function isInside(target: string, root: string): boolean {
  const rel = relative(root, target)
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

function isDevServer(url: URL, devServerUrl: string | undefined): boolean {
  if (devServerUrl === undefined) return false
  const dev = new URL(devServerUrl)
  return url.hostname === dev.hostname && url.port === dev.port
}
