import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'electron-vite'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ocrAssets } from './vite-plugins/ocr-assets'
import { pdfjsAssets } from './vite-plugins/pdfjs-assets'

/** F-018: package.json's version, shown in the settings screen ("Book Reader 0.4.0"). */
const appVersion = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string })
  .version

const here = (path: string): string => resolve(import.meta.dirname, path)

export default defineConfig({
  main: {},
  preload: {
    build: {
      // F-028: two preloads (the main page's and the link question's). Each is built as one
      // standalone file: a sandboxed preload can't load a shared chunk with require().
      isolatedEntries: true,
      rolldownOptions: {
        input: {
          index: here('src/preload/index.ts'),
          'link-dialog': here('src/preload/link-dialog.ts')
        }
      }
    }
  },
  renderer: {
    // pdfjsAssets: PDF.js cMaps, standard fonts and image decoders (wasm + JS), bundled offline.
    // ocrAssets (F-019): the OCR worker script, its two LSTM cores and the English data, offline.
    plugins: [tailwindcss(), pdfjsAssets(), ocrAssets()],
    define: { __APP_VERSION__: JSON.stringify(appVersion) },
    build: {
      // Never inline assets as data: URIs; the CSP only allows fonts and scripts from 'self'.
      assetsInlineLimit: 0,
      rolldownOptions: {
        // F-028: the link question's page, loaded in its own locked-down view.
        input: {
          index: here('src/renderer/index.html'),
          'link-dialog': here('src/renderer/link-dialog.html')
        }
      }
    }
  }
})
