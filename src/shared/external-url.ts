// F-025 AC-4: the one rule for which web addresses may be opened in the system browser. Main
// checks every `link:open-external` call with it; pdf/ uses it to classify a PDF link as `web`
// or `other`, so a link main would refuse shows AC-5's toast instead of failing silently.

export const MAX_EXTERNAL_URL_LENGTH = 2048

export type ExternalUrlRejection = 'not-a-string' | 'too-long' | 'not-a-url' | 'scheme' | 'credentials'

export type ExternalUrlCheck =
  /** `url` is the canonical form (`new URL(input).href`): what is shown and what is opened. */
  | { ok: true; url: string }
  /** `scheme` is the URL's protocol cut to 20 characters, or '-': safe to log, never the URL. */
  | { ok: false; reason: ExternalUrlRejection; scheme: string }

const MAX_SCHEME_LENGTH = 20

/** The scheme part of a string (before the first ':'), cut to 20 characters, or '-'. */
function schemeOf(input: string): string {
  const colon = input.indexOf(':')
  if (colon <= 0) return '-'
  const scheme = input.slice(0, colon).replace(/[^A-Za-z0-9+.-]/g, '').slice(0, MAX_SCHEME_LENGTH)
  return scheme === '' ? '-' : scheme.toLowerCase()
}

/**
 * A string of at most 2,048 characters that `new URL()` parses, with protocol `http:` or
 * `https:` and no user name or password.
 */
export function checkExternalUrl(input: unknown): ExternalUrlCheck {
  if (typeof input !== 'string') return { ok: false, reason: 'not-a-string', scheme: '-' }
  if (input.length > MAX_EXTERNAL_URL_LENGTH) {
    return { ok: false, reason: 'too-long', scheme: schemeOf(input) }
  }
  let url: URL
  try {
    url = new URL(input)
  } catch {
    return { ok: false, reason: 'not-a-url', scheme: schemeOf(input) }
  }
  const scheme = url.protocol.replace(/:$/, '').slice(0, MAX_SCHEME_LENGTH) || '-'
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, reason: 'scheme', scheme }
  if (url.username !== '' || url.password !== '') return { ok: false, reason: 'credentials', scheme }
  // The canonical form can be a little longer than the input (a '/' added): checked again.
  if (url.href.length > MAX_EXTERNAL_URL_LENGTH) return { ok: false, reason: 'too-long', scheme }
  return { ok: true, url: url.href }
}
