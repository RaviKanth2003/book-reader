// Bundles the OCR engine's files with the renderer (F-019), so text recognition never fetches
// anything from the internet (tesseract.js's defaults point at a CDN).
//
//   build: node_modules/<package>/<file>  →  out/renderer/ocr/<name>
//   dev:   GET /ocr/<name>  is served from the same allow-listed files; anything else under
//          /ocr/ (other names, `..`) is a 404.
//
// Only six files: tesseract.js's prebuilt worker script, the two LSTM-only WebAssembly cores
// (relaxed SIMD and SIMD; the worker picks one by what the CPU supports; each as `.wasm.js` with
// the module inlined, plus the bare `.wasm`) and the English `best_int` data. The legacy (non-LSTM)
// cores, the plain no-SIMD core and every other language stay out of the app.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { Plugin } from 'vite'

/** Folder in out/renderer and URL prefix on the dev server (engine.ts builds its paths on it). */
export const OCR_ASSET_ROOT = 'ocr'

/** Published name → [package, path inside the package]. */
const OCR_FILES: ReadonlyArray<readonly [name: string, pkg: string, path: string]> = [
  ['worker.min.js', 'tesseract.js', 'dist/worker.min.js'],
  ['tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract.js-core', 'tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['tesseract-core-relaxedsimd-lstm.wasm', 'tesseract.js-core', 'tesseract-core-relaxedsimd-lstm.wasm'],
  ['tesseract-core-simd-lstm.wasm.js', 'tesseract.js-core', 'tesseract-core-simd-lstm.wasm.js'],
  ['tesseract-core-simd-lstm.wasm', 'tesseract.js-core', 'tesseract-core-simd-lstm.wasm'],
  ['eng.traineddata.gz', '@tesseract.js-data/eng', '4.0.0_best_int/eng.traineddata.gz']
]

/** Every file to bundle, keyed by its published path (`ocr/<name>`) → source path. */
function collectAssets(): Map<string, string> {
  const require = createRequire(import.meta.url)
  const assets = new Map<string, string>()
  for (const [name, pkg, path] of OCR_FILES) {
    const packageDir = dirname(require.resolve(`${pkg}/package.json`))
    assets.set(`${OCR_ASSET_ROOT}/${name}`, join(packageDir, path))
  }
  return assets
}

const CONTENT_TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip'
}

function contentType(path: string): string {
  const dot = path.lastIndexOf('.')
  return (dot >= 0 ? CONTENT_TYPES[path.slice(dot)] : undefined) ?? 'application/octet-stream'
}

export function ocrAssets(): Plugin {
  let assets: Map<string, string> | undefined
  const getAssets = (): Map<string, string> => (assets ??= collectAssets())

  return {
    name: 'book-reader:ocr-assets',

    generateBundle() {
      for (const [fileName, source] of getAssets()) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(source) })
      }
    },

    configureServer(server) {
      const prefix = `/${OCR_ASSET_ROOT}/`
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
