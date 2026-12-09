// Bundles PDF.js's cMaps, standard fonts and image decoders with the renderer (F-002, F-024),
// so the app never fetches them from the internet.
//
//   build: node_modules/pdfjs-dist/<dir>/<file>  →  out/renderer/pdfjs/<dir>/<file>
//   dev:   GET /pdfjs/<dir>/<file>  is served from the same allow-listed files; anything else
//          under /pdfjs/ (other names, `..`) is a 404.
//
// The image decoders: openjpeg.wasm and jbig2.wasm (useWasm: true, F-024), plus their JS
// fallbacks, which PDF.js uses if WebAssembly fails. The scripting engine (wasm/quickjs-eval.*)
// is never copied: the app never runs PDF JavaScript. qcms_bg.wasm (ICC colours) isn't copied
// either: PDF.js only uses it with useWorkerFetch: true, and the app sets false.
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { Plugin } from 'vite'
import { PDFJS_ASSET_DIRS, PDFJS_ASSET_ROOT } from '../src/shared/pdfjs-options.mjs'

/**
 * From wasm/, only the JPEG 2000 and JBIG2 decoders (WebAssembly and JS fallback) and their
 * licenses. The QuickJS and QCMS licenses
 * stay out with the code they cover, so no `quickjs` file is ever in the build.
 */
const isAllowedWasmFile = (name: string): boolean =>
  name === 'openjpeg.wasm' ||
  name === 'jbig2.wasm' ||
  name === 'openjpeg_nowasm_fallback.js' ||
  name === 'jbig2_nowasm_fallback.js' ||
  /^LICENSE_(PDFJS_)?(OPENJPEG|JBIG2)$/.test(name)

/** Every file to bundle, keyed by its published path (`pdfjs/<dir>/<file>`) → source path. */
function collectAssets(pdfjsDir: string): Map<string, string> {
  const assets = new Map<string, string>()
  for (const dir of Object.values(PDFJS_ASSET_DIRS)) {
    const sourceDir = join(pdfjsDir, dir)
    for (const entry of readdirSync(sourceDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue
      if (dir === PDFJS_ASSET_DIRS.wasm && !isAllowedWasmFile(entry.name)) continue
      assets.set(`${PDFJS_ASSET_ROOT}/${dir}/${entry.name}`, join(sourceDir, entry.name))
    }
  }
  return assets
}

const CONTENT_TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.wasm': 'application/wasm',
  '.bcmap': 'application/octet-stream',
  '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf'
}

function contentType(path: string): string {
  const dot = path.lastIndexOf('.')
  return (dot >= 0 ? CONTENT_TYPES[path.slice(dot)] : undefined) ?? 'text/plain'
}

export function pdfjsAssets(): Plugin {
  const require = createRequire(import.meta.url)
  const pdfjsDir = dirname(require.resolve('pdfjs-dist/package.json'))
  let assets: Map<string, string> | undefined
  const getAssets = (): Map<string, string> => (assets ??= collectAssets(pdfjsDir))

  return {
    name: 'book-reader:pdfjs-assets',

    generateBundle() {
      for (const [fileName, source] of getAssets()) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(source) })
      }
    },

    configureServer(server) {
      const prefix = `/${PDFJS_ASSET_ROOT}/`
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url ?? '').split(/[?#]/)[0]
        if (!pathname.startsWith(prefix)) {
          next()
          return
        }
        // An exact match against the allow-list: `..`, encoded names and other files never match.
        const source = getAssets().get(pathname.slice(1))
        if (source === undefined) {
          res.statusCode = 404
          res.end()
          return
        }
        res.setHeader('Content-Type', contentType(source))
        res.end(readFileSync(source))
      })
    }
  }
}
