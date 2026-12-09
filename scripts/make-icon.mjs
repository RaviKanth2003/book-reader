// F-018: `npm run icon` renders build/icon.svg at the six Windows icon sizes with @napi-rs/canvas
// (tooling, pinned) and writes build/icon.ico with PNG entries. Both files are committed; run it
// again only after changing the SVG.
import { Buffer } from 'node:buffer'
import { readFile, writeFile } from 'node:fs/promises'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { icoFromPngs } from './lib/ico.mjs'

const SIZES = [16, 24, 32, 48, 64, 256]
const svgPath = new URL('../build/icon.svg', import.meta.url)
const icoPath = new URL('../build/icon.ico', import.meta.url)

const svg = await readFile(svgPath)
const entries = []
for (const size of SIZES) {
  // Load the SVG at the target size, so small sizes are rasterised sharply, not scaled down.
  const image = await loadImage(
    Buffer.from(svg.toString('utf8').replace(/width="256" height="256"/, `width="${size}" height="${size}"`))
  )
  const canvas = createCanvas(size, size)
  canvas.getContext('2d').drawImage(image, 0, 0, size, size)
  entries.push({ size, png: canvas.toBuffer('image/png') })
}
await writeFile(icoPath, icoFromPngs(entries))
console.log(`Wrote build/icon.ico (${SIZES.join(', ')} px)`)
