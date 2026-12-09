// Proves that every generated fixture has the properties test-fixtures/FIXTURES.md describes
// (chore C-002). Loads each file with PDF.js 6.5.438, the version the app uses, with the app's
// options. Run with `npm run verify-fixtures`; exits 1 and names every failed property.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { PDFDict, PDFDocument, PDFName, PDFStream } from '@cantoo/pdf-lib'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import {
  BAD_TITLE,
  BROKEN,
  CJK_PAGES,
  CJK_TITLE,
  GENERATED_DIR,
  HIGHLIGHT_TEXT,
  LINKS,
  LONG_TITLE,
  MIXED_SCANNED,
  MIXED_SIZES,
  OUTLINE,
  PASSWORDS,
  ROTATED,
  ROTATED_REF_DIR,
  RTL_PAGES,
  RTL_TITLE,
  SCANNED_PAGES,
  SCRIPTED,
  TWO_UP
} from './lib/fixture-spec.mjs'
import { openPdf, pdfjs, renderPage } from './lib/pdfjs-node.mjs'
import { CJK_LINES, HEBREW_SENTENCES, hebrewHeading } from './lib/synthetic-text.mjs'

const MAX_TOTAL_BYTES = 2 * 1024 * 1024
// F-002 AC-3 needs at least 1% of each page's pixels to differ from the page background for
// non-embedded-fonts.pdf and cjk.pdf. The verifier asks for 3x that, counting only pixels that
// clearly differ (any channel more than `tolerance` away from white), at AC-1's render size
// (1000 px tall) and at device pixel ratio 1.5, so a fixture can't drift close to the limit.
const AC3 = { minShare: 0.03, heights: [1000, 1500], tolerance: 32 }
const { OPS } = pdfjs
const TEXT_OPS = new Set([OPS.showText, OPS.showSpacedText, OPS.nextLineShowText, OPS.nextLineSetSpacingShowText])
const IMAGE_OPS = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageXObjectRepeat])

const failures = []
let checks = 0

function expect(fixture, condition, message) {
  checks++
  if (!condition) failures.push(`${fixture}: ${message}`)
  return Boolean(condition)
}

const read = (name) => readFileSync(join(GENERATED_DIR, name))

/** Resolves to the error getDocument rejects with, or null if the document opened. */
async function openError(data, options) {
  try {
    const pdf = await openPdf(data, options)
    await pdf.loadingTask.destroy()
    return null
  } catch (error) {
    return error
  }
}

async function withPdf(name, fn, options) {
  let pdf
  try {
    pdf = await openPdf(read(name), options)
  } catch (error) {
    expect(name, false, `PDF.js could not open it: ${error.message}`)
    return
  }
  try {
    await fn(pdf)
  } finally {
    await pdf.loadingTask.destroy()
  }
}

async function pageText(pdf, n) {
  const content = await (await pdf.getPage(n)).getTextContent()
  return content.items.filter((item) => 'str' in item)
}

/** What a page draws: text, images, or both. */
async function pageContent(pdf, n) {
  const page = await pdf.getPage(n)
  const { fnArray } = await page.getOperatorList()
  const text = (await pageText(pdf, n)).some((item) => item.str.trim() !== '')
  return {
    text: text || fnArray.some((fn) => TEXT_OPS.has(fn)),
    image: fnArray.some((fn) => IMAGE_OPS.has(fn))
  }
}

function countPixels(canvas, test) {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
  let count = 0
  let sumX = 0
  let sumY = 0
  for (let i = 0; i < data.length; i += 4) {
    if (test(data[i], data[i + 1], data[i + 2], data[i + 3])) {
      const p = i / 4
      count++
      sumX += p % canvas.width
      sumY += Math.floor(p / canvas.width)
    }
  }
  return { count, x: count ? sumX / count / canvas.width : 0, y: count ? sumY / count / canvas.height : 0 }
}

const isDark = (r, g, b, a) => a > 0 && r < 128 && g < 128 && b < 128
const isRed = (r, g, b, a) => a > 0 && r > 160 && g < 90 && b < 90

/**
 * Smallest share (0-1) of page n's pixels that clearly differ from the white page background,
 * over the AC3 render heights.
 */
async function inkShare(pdf, n) {
  const { height } = (await pdf.getPage(n)).getViewport({ scale: 1 })
  const limit = 255 - AC3.tolerance
  let smallest = 1
  for (const target of AC3.heights) {
    const canvas = await renderPage(pdf, n, { scale: target / height, background: 'rgb(255, 255, 255)' })
    const { count } = countPixels(canvas, (r, g, b) => r < limit || g < limit || b < limit)
    smallest = Math.min(smallest, count / (canvas.width * canvas.height))
  }
  return smallest
}

/** Asserts F-002 AC-3's measure, with headroom, on every page of pdf. */
async function expectAc3Ink(name, pdf) {
  for (let n = 1; n <= pdf.numPages; n++) {
    const share = await inkShare(pdf, n)
    expect(name, share >= AC3.minShare,
      `page ${n}: only ${(share * 100).toFixed(2)}% of pixels differ from the background; ` +
      `F-002 AC-3 needs 1%, the fixture must give at least ${AC3.minShare * 100}%`)
  }
}

/** Link annotations on page n, and the 1-based pages its internal links point to. */
async function linksOnPage(pdf, n) {
  const annotations = (await (await pdf.getPage(n)).getAnnotations()).filter((a) => a.subtype === 'Link')
  const targets = []
  for (const link of annotations.filter((a) => Array.isArray(a.dest))) {
    targets.push((await pdf.getPageIndex(link.dest[0])) + 1)
  }
  return { annotations, targets }
}

/** The fonts PDF.js loads for all pages, by name. Needs the fontExtraProperties option. */
async function usedFonts(pdf) {
  const fonts = new Map()
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n)
    const { fnArray, argsArray } = await page.getOperatorList()
    fnArray.forEach((fn, i) => {
      if (fn === OPS.setFont) {
        const font = page.commonObjs.get(argsArray[i][0])
        fonts.set(font.name, font)
      }
    })
  }
  return fonts
}

/** Error message for a load that had to fail with InvalidPDFException (F-002 AC-6: "damaged"). */
function invalidPdfMessage(error) {
  return `getDocument must reject it with InvalidPDFException, got ${error ? `${error.name}: ${error.message}` : 'an open document'}`
}

function pngSize(bytes) {
  // IHDR: width and height are big-endian at bytes 16 and 20
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

// ---------------------------------------------------------------- checks per fixture

async function corrupt() {
  const name = 'corrupt.pdf'
  const bytes = read(name)
  expect(name, bytes.subarray(0, 5).toString('latin1') === '%PDF-', 'must keep the %PDF- header')
  // F-002 AC-6 maps InvalidPDFException to "damaged"; a password or other error would be wrong
  const error = await openError(bytes)
  expect(name, error?.name === 'InvalidPDFException', invalidPdfMessage(error))
}

async function notAPdf() {
  const name = 'not-a-pdf.pdf'
  const bytes = read(name)
  expect(name, bytes.subarray(0, 5).toString('latin1') !== '%PDF-', 'must not start with %PDF-')
  const error = await openError(bytes)
  expect(name, error?.name === 'InvalidPDFException', invalidPdfMessage(error))
}

async function password() {
  const name = 'password.pdf'
  const bytes = read(name)
  const none = await openError(bytes)
  expect(
    name,
    none?.name === 'PasswordException' && none.code === pdfjs.PasswordResponses.NEED_PASSWORD,
    `without a password, expected a "need password" PasswordException, got ${none ? `${none.name} ${none.message}` : 'an open document'}`
  )
  const wrong = await openError(bytes, { password: 'wrong-password' })
  expect(
    name,
    wrong?.name === 'PasswordException' && wrong.code === pdfjs.PasswordResponses.INCORRECT_PASSWORD,
    'a wrong password must be rejected as incorrect'
  )
  await withPdf(
    name,
    async (pdf) => {
      const text = (await pageText(pdf, 1)).map((item) => item.str).join(' ')
      expect(name, text.includes('Page 1'), 'opened with the password, but page 1 text is unreadable')
      // FIXTURES.md: fully restricted when opened with the user password
      const permissions = await pdf.getPermissions()
      expect(name, permissions !== null && permissions.size === 0,
        `opened with the user password, no permission may be granted, found ${permissions ? [...permissions].join(', ') || 'none' : 'no encryption permissions'}`)
    },
    { password: PASSWORDS.user }
  )
}

async function ownerPassword() {
  const name = 'owner-password.pdf'
  await withPdf(name, async (pdf) => {
    const permissions = await pdf.getPermissions()
    expect(name, permissions !== null, 'opens, but has no encryption permissions (no owner password)')
    if (permissions) {
      const { PRINT, COPY, MODIFY_CONTENTS } = pdfjs.PermissionFlag
      expect(name, ![PRINT, COPY, MODIFY_CONTENTS].some((flag) => permissions.has(flag)), 'printing, copying and modifying must be restricted')
    }
    const text = (await pageText(pdf, 1)).map((item) => item.str).join(' ')
    expect(name, text.includes('Page 1'), 'page 1 text must be readable without a password')
  })
}

async function rotated() {
  const name = 'rotated.pdf'
  await withPdf(name, async (pdf) => {
    expect(name, pdf.numPages === ROTATED.rotations.length, `expected ${ROTATED.rotations.length} pages, found ${pdf.numPages}`)
    for (let n = 1; n <= Math.min(pdf.numPages, ROTATED.rotations.length); n++) {
      const page = await pdf.getPage(n)
      const rotation = ROTATED.rotations[n - 1]
      expect(name, page.rotate === rotation, `page ${n}: expected /Rotate ${rotation}, found ${page.rotate}`)
      const [x1, y1, x2, y2] = page.view
      expect(name, x2 - x1 < y2 - y1, `page ${n}: the unrotated page must be portrait`)

      const ref = `rotated-ref/page-${n}.png`
      let refBytes
      try {
        refBytes = readFileSync(join(ROTATED_REF_DIR, `page-${n}.png`))
      } catch {
        expect(name, false, `${ref} is missing`)
        continue
      }
      const viewport = page.getViewport({ scale: 1 })
      const expectedHeight = Math.round((ROTATED.refWidth * viewport.height) / viewport.width)
      const size = pngSize(refBytes)
      expect(name, size.width === ROTATED.refWidth && size.height === expectedHeight,
        `${ref}: expected ${ROTATED.refWidth} x ${expectedHeight} px, found ${size.width} x ${size.height}`)

      // The reference must show the page upright: the red arrow centred near the top,
      // the black word TOP below it.
      const image = await loadImage(refBytes)
      const refCanvas = createCanvas(image.width, image.height)
      refCanvas.getContext('2d').drawImage(image, 0, 0)
      const arrow = countPixels(refCanvas, isRed)
      const word = countPixels(refCanvas, isDark)
      expect(name, arrow.count > 0 && arrow.y < 0.4 && Math.abs(arrow.x - 0.5) < 0.05 && word.y > arrow.y,
        `${ref}: not upright (arrow centre at ${arrow.x.toFixed(2)}, ${arrow.y.toFixed(2)} of the image)`)

      // ...and match what PDF.js renders now (catches a stale reference).
      const fresh = await renderPage(pdf, n, { width: ROTATED.refWidth })
      if (fresh.width === refCanvas.width && fresh.height === refCanvas.height) {
        const a = fresh.getContext('2d').getImageData(0, 0, fresh.width, fresh.height).data
        const b = refCanvas.getContext('2d').getImageData(0, 0, fresh.width, fresh.height).data
        // count pixels that clearly differ; anti-aliasing noise stays below the threshold
        let differing = 0
        for (let i = 0; i < a.length; i += 4) {
          const delta = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]))
          if (delta > 24) differing++
        }
        const share = differing / (a.length / 4)
        expect(name, share < 0.001, `${ref}: differs from a fresh PDF.js render (${(share * 100).toFixed(2)}% of pixels)`)
      } else {
        expect(name, false, `${ref}: a fresh render is ${fresh.width} x ${fresh.height} px`)
      }
    }
  })
}

async function mixedSizes() {
  const name = 'mixed-sizes.pdf'
  await withPdf(name, async (pdf) => {
    expect(name, pdf.numPages === MIXED_SIZES.length, `expected ${MIXED_SIZES.length} pages, found ${pdf.numPages}`)
    const sizes = []
    for (let n = 1; n <= pdf.numPages; n++) {
      const { width, height } = (await pdf.getPage(n)).getViewport({ scale: 1 })
      sizes.push([width, height])
      expect(name, width < height, `page ${n} must be portrait`)
    }
    expect(name, sizes[1] && sizes[2] && sizes[1][1] !== sizes[2][1], 'pages 2 and 3 must have different heights')
    expect(name, JSON.stringify(sizes) === JSON.stringify(MIXED_SIZES), `page sizes ${JSON.stringify(sizes)} differ from the spec`)
  })
}

/** F-027: the title PDF.js reads (XMP first, then the Info dictionary); null when the book has none. */
async function titleOf(pdf) {
  const { info, metadata } = await pdf.getMetadata()
  const xmp = metadata?.get('dc:title')
  if (typeof xmp === 'string' && xmp.trim() !== '') return xmp
  return typeof info?.Title === 'string' ? info.Title : null
}

/** F-027: the book has exactly this title inside (null: none), and `pages` pages. */
async function titledBook(name, pages, title) {
  await withPdf(name, async (pdf) => {
    expect(name, pdf.numPages === pages, `expected ${pages} pages, found ${pdf.numPages}`)
    const found = await titleOf(pdf)
    expect(name, found === title, `expected the title ${JSON.stringify(title)}, found ${JSON.stringify(found)}`)
  })
}

async function rtl() {
  const name = 'rtl.pdf'
  await withPdf(name, async (pdf) => {
    expect(name, pdf.numPages >= 10 && pdf.numPages === RTL_PAGES, `expected ${RTL_PAGES} pages, found ${pdf.numPages}`)
    const preferences = await pdf.getViewerPreferences()
    expect(name, preferences?.get('Direction') === 'R2L', `/ViewerPreferences /Direction must be R2L, found ${preferences?.get('Direction')}`)
    for (let n = 1; n <= pdf.numPages; n++) {
      const items = await pageText(pdf, n)
      const heading = items.find((item) => item.str === hebrewHeading(n))
      expect(name, heading?.dir === 'rtl', `page ${n}: heading "${hebrewHeading(n)}" not extracted as right-to-left text`)
      const sentences = items.filter((item) => HEBREW_SENTENCES.includes(item.str) && item.dir === 'rtl')
      expect(name, sentences.length > 0, `page ${n}: no Hebrew sentence extracted in logical order`)
    }
    const ink = countPixels(await renderPage(pdf, 1), isDark)
    expect(name, ink.count > 1000, 'page 1 renders (almost) no text')
    const title = await titleOf(pdf)
    expect(name, title === RTL_TITLE, `expected the title ${JSON.stringify(RTL_TITLE)}, found ${JSON.stringify(title)}`)
  })
}

async function imageOnlyBook(name, pages, landscape) {
  await withPdf(name, async (pdf) => {
    expect(name, pdf.numPages === pages, `expected ${pages} pages, found ${pdf.numPages}`)
    for (let n = 1; n <= pdf.numPages; n++) {
      const content = await pageContent(pdf, n)
      expect(name, content.image && !content.text, `page ${n} must be image-only (image: ${content.image}, text: ${content.text})`)
      if (landscape) {
        const { width, height } = (await pdf.getPage(n)).getViewport({ scale: 1 })
        expect(name, width > height, `page ${n} must be landscape`)
      }
    }
  })
}

async function mixedScanned() {
  const name = 'mixed-scanned.pdf'
  await withPdf(name, async (pdf) => {
    expect(name, pdf.numPages === MIXED_SCANNED.pages, `expected ${MIXED_SCANNED.pages} pages, found ${pdf.numPages}`)
    for (let n = 1; n <= pdf.numPages; n++) {
      const content = await pageContent(pdf, n)
      if (MIXED_SCANNED.imageOnlyPages.includes(n)) {
        expect(name, content.image && !content.text, `page ${n} must be image-only`)
      } else {
        expect(name, content.text && !content.image, `page ${n} must be a text page`)
      }
    }
  })
}

async function nonEmbeddedFonts() {
  const name = 'non-embedded-fonts.pdf'

  // Structure, read by a second parser (pdf-lib): the only fonts are /Type1 Helvetica and
  // Times-Roman, and no object anywhere carries a font file.
  const doc = await PDFDocument.load(read(name), { updateMetadata: false })
  const fontFileKeys = ['FontFile', 'FontFile2', 'FontFile3'].map((key) => PDFName.of(key))
  const fonts = []
  let fontFiles = 0
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    const dict = object instanceof PDFStream ? object.dict : object
    if (!(dict instanceof PDFDict)) continue
    if (fontFileKeys.some((key) => dict.has(key))) fontFiles++
    if (dict.get(PDFName.of('Type')) === PDFName.of('Font')) {
      fonts.push(`${dict.get(PDFName.of('Subtype'))} ${dict.get(PDFName.of('BaseFont'))}`)
    }
  }
  expect(name, fontFiles === 0, `${fontFiles} object(s) carry a /FontFile, /FontFile2 or /FontFile3`)
  fonts.sort()
  expect(name, JSON.stringify(fonts) === JSON.stringify(['/Type1 /Helvetica', '/Type1 /Times-Roman']),
    `the fonts must be exactly /Type1 /Helvetica and /Type1 /Times-Roman, found ${fonts.join(', ') || 'none'}`)

  // Without standard font data, PDF.js reports a font with no font file as missingFile.
  await withPdf(
    name,
    async (pdf) => {
      const used = await usedFonts(pdf)
      const names = [...used.keys()]
      expect(name, names.includes('Helvetica') && names.includes('Times-Roman'), `must use Helvetica and Times-Roman, uses ${names.join(', ')}`)
      for (const [fontName, font] of used) {
        expect(name, font.missingFile === true, `${fontName} must not be embedded`)
      }
    },
    { standardFontDataUrl: undefined, fontExtraProperties: true }
  )

  // With the app's options (local standard font data), the way F-002 AC-3 renders it: PDF.js
  // finds font data for every font, and every page shows clearly visible text.
  await withPdf(
    name,
    async (pdf) => {
      for (const [fontName, font] of await usedFonts(pdf)) {
        expect(name, font.missingFile === false, `with the app's options, PDF.js found no font data for ${fontName}`)
      }
      await expectAc3Ink(name, pdf)
    },
    { fontExtraProperties: true }
  )
}

async function cjk() {
  const name = 'cjk.pdf'
  const bytes = read(name)
  // Per page: the extracted text and the number of dark pixels at scale 1.
  const inspect = async (options) => {
    const pdf = await openPdf(bytes, options)
    try {
      const pages = []
      for (let n = 1; n <= pdf.numPages; n++) {
        const text = (await pageText(pdf, n)).map((item) => item.str).join('')
        const ink = countPixels(await renderPage(pdf, n), isDark).count
        pages.push({ text, ink })
      }
      return { pdf, pages }
    } catch (error) {
      await pdf.loadingTask.destroy()
      throw error
    }
  }
  const withCMaps = await inspect({})
  try {
    expect(name, withCMaps.pages.length === CJK_PAGES, `expected ${CJK_PAGES} pages, found ${withCMaps.pages.length}`)
    // the app's options, the way F-002 AC-3 renders it
    await expectAc3Ink(name, withCMaps.pdf)
    const title = await titleOf(withCMaps.pdf)
    expect(name, title === CJK_TITLE, `expected the title ${JSON.stringify(CJK_TITLE)}, found ${JSON.stringify(title)}`)
  } finally {
    await withCMaps.pdf.loadingTask.destroy()
  }
  const withoutCMaps = await inspect({ cMapUrl: undefined })
  await withoutCMaps.pdf.loadingTask.destroy()
  withCMaps.pages.forEach((page, i) => {
    const n = i + 1
    const without = withoutCMaps.pages[i]
    expect(name, CJK_LINES.every((line) => page.text.includes(line)), `page ${n}: with cMaps, the Chinese text must be extracted; got "${page.text}"`)
    expect(name, !CJK_LINES.some((line) => without.text.includes(line)), `page ${n}: without cMaps the text was still extracted: the font does not need a cMap`)
    expect(name, without.ink < page.ink / 10, `page ${n}: without cMaps the text still renders: the font does not need a cMap`)
  })
}

async function scripted() {
  const name = 'scripted.pdf'
  await withPdf(name, async (pdf) => {
    const actions = await pdf.getJSActions()
    const openAction = (actions?.get('OpenAction') ?? []).join('\n')
    expect(name, openAction.includes('app.alert("SCRIPT RAN")'), 'needs a JavaScript open action that calls app.alert("SCRIPT RAN")')
    expect(name, openAction.includes('getField("probe").value = "SCRIPT RAN"'), 'the open action must set the field probe to "SCRIPT RAN"')
    const fields = await pdf.getFieldObjects()
    // PDF.js lists the field and its widget; the widget carries the value
    const probe = fields?.get(SCRIPTED.field)?.find((entry) => 'value' in entry)
    expect(name, probe?.value === SCRIPTED.value, `text field "${SCRIPTED.field}" must have the value "${SCRIPTED.value}", found ${JSON.stringify(probe?.value)}`)
  })
}

async function brokenPage() {
  const name = 'broken-page.pdf'
  await withPdf(name, async (pdf) => {
    expect(name, pdf.numPages === BROKEN.pages, `expected ${BROKEN.pages} pages, found ${pdf.numPages}`)
    for (let n = 1; n <= pdf.numPages; n++) {
      let error = null
      try {
        await renderPage(pdf, n, { scale: 0.5 })
      } catch (e) {
        error = e
      }
      if (n === BROKEN.brokenPage) {
        expect(name, error !== null, `rendering page ${n} must fail, but it rendered`)
      } else {
        expect(name, error === null, `page ${n} must render, but failed: ${error?.message}`)
      }
    }
  })
}

async function links() {
  const name = 'links.pdf'
  await withPdf(name, async (pdf) => {
    expect(name, pdf.numPages === LINKS.pages, `expected ${LINKS.pages} pages, found ${pdf.numPages}`)
    const { annotations, targets } = await linksOnPage(pdf, 1)
    expect(name, LINKS.contentsTargets.every((t) => targets.includes(t)), `page 1 must link to pages ${LINKS.contentsTargets.join(' and ')}, links to ${targets.join(', ') || 'none'}`)
    const external = annotations.filter((a) => typeof a.url === 'string' && a.url.startsWith('https://'))
    expect(name, external.some((a) => a.url === LINKS.url), `page 1 must have an https:// link to ${LINKS.url}`)
    for (const n of LINKS.contentsTargets.filter((t) => t <= pdf.numPages)) {
      const back = await linksOnPage(pdf, n)
      expect(name, back.targets.includes(1), `page ${n} must link back to page 1, links to ${back.targets.join(', ') || 'none'}`)
    }
  })
}

/** F-013: outline.pdf's outline as PDF.js reads it: [title, level, 1-based page | 'web:<url>' | null], in document order. */
async function outlineEntries(pdf) {
  const pageOf = async (item) => {
    if (typeof item.url === 'string') return `web:${item.url}`
    let dest = item.dest
    if (typeof dest === 'string') dest = await pdf.getDestination(dest)
    if (!Array.isArray(dest)) return null
    return (await pdf.getPageIndex(dest[0])) + 1
  }
  const walk = async (items, level) => {
    const out = []
    for (const item of items ?? []) {
      out.push([item.title, level, await pageOf(item)])
      out.push(...(await walk(item.items, level + 1)))
    }
    return out
  }
  return walk(await pdf.getOutline(), 0)
}

async function outline() {
  const name = 'outline.pdf'
  await withPdf(name, async (pdf) => {
    expect(name, pdf.numPages === OUTLINE.pages, `must have ${OUTLINE.pages} pages, has ${pdf.numPages}`)
    for (let n = 1; n <= pdf.numPages; n++) {
      const [x1, y1, x2, y2] = (await pdf.getPage(n)).view
      expect(name, x2 - x1 === 432 && y2 - y1 === 648, `page ${n} must be 432 x 648 pt, is ${x2 - x1} x ${y2 - y1}`)
    }
    const labels = await pdf.getPageLabels()
    expect(name, JSON.stringify(labels) === JSON.stringify(OUTLINE.labels), `page labels must be ${OUTLINE.labels.join(', ')}, are ${labels?.join(', ') ?? 'missing'}`)
    const flatten = (entries, level = 0) =>
      entries.flatMap((e) => [
        [e.title, level, e.page ?? (e.url !== undefined ? `web:${e.url}` : (OUTLINE.namedDests[e.dest] ?? null))],
        ...flatten(e.children ?? [], level + 1)
      ])
    const wanted = flatten(OUTLINE.entries)
    const found = await outlineEntries(pdf)
    expect(name, JSON.stringify(found) === JSON.stringify(wanted), `outline must be ${JSON.stringify(wanted)}, is ${JSON.stringify(found)}`)
    expect(name, (await pdf.getDestination('missing')) === null, 'the named destination "missing" must not exist')
  })
}

async function highlightText() {
  const name = 'highlight-text.pdf'
  await withPdf(name, async (pdf) => {
    expect(name, pdf.numPages === HIGHLIGHT_TEXT.pages, `must have ${HIGHLIGHT_TEXT.pages} pages, has ${pdf.numPages}`)
    const rotate = (await pdf.getPage(HIGHLIGHT_TEXT.rotatedPage)).rotate
    expect(name, rotate === 90, `page ${HIGHLIGHT_TEXT.rotatedPage} must have /Rotate 90, has ${rotate}`)
    for (const [id, sentence] of Object.entries(HIGHLIGHT_TEXT.sentences)) {
      for (const line of sentence.lines) {
        const items = await pageText(pdf, line.page)
        const item = items.find((i) => i.str === line.text)
        if (!expect(name, item, `${id}: the line "${line.text}" must be a text item of page ${line.page}`)) continue
        const [x1, , x2] = line.box
        expect(name, Math.abs(item.transform[4] - line.x) <= 0.5, `${id}: item x ${item.transform[4]} must be within 0.5 pt of ${line.x}`)
        expect(name, Math.abs(item.transform[5] - line.baseline) <= 0.5, `${id}: baseline ${item.transform[5]} must be within 0.5 pt of ${line.baseline}`)
        expect(name, Math.abs(item.width - (x2 - x1)) <= 0.5, `${id}: item width ${item.width} must be within 0.5 pt of ${x2 - x1}`)
        expect(name, x2 - x1 <= HIGHLIGHT_TEXT.size[0] - 108, `${id}: a line must fit in 324 pt`)
      }
    }
  })
}

async function ocrText() {
  const name = 'ocr-text.pdf'
  await withPdf(name, async (pdf) => {
    expect(name, pdf.numPages === HIGHLIGHT_TEXT.pages, `must have ${HIGHLIGHT_TEXT.pages} pages, has ${pdf.numPages}`)
    for (let n = 1; n <= pdf.numPages; n++) {
      const content = await pageContent(pdf, n)
      expect(name, content.image && !content.text, `page ${n} must be image-only (image: ${content.image}, text: ${content.text})`)
    }
    const rotate = (await pdf.getPage(HIGHLIGHT_TEXT.rotatedPage)).rotate
    expect(name, rotate === 90, `page ${HIGHLIGHT_TEXT.rotatedPage} must have /Rotate 90, has ${rotate}`)
  })
}

async function totalSize() {
  const files = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) walk(path)
      else files.push(statSync(path).size)
    }
  }
  walk(GENERATED_DIR)
  const total = files.reduce((a, b) => a + b, 0)
  expect('generated/', total < MAX_TOTAL_BYTES, `fixtures total ${(total / 1024).toFixed(0)} KB, over the 2 MB budget`)
  return total
}

// ---------------------------------------------------------------- main

const VERIFIERS = [
  ['one-page.pdf', () => titledBook('one-page.pdf', 1, null)],
  ['two-pages.pdf', () => titledBook('two-pages.pdf', 2, null)],
  ['scanned.pdf', () => imageOnlyBook('scanned.pdf', SCANNED_PAGES, false)],
  ['mixed-scanned.pdf', mixedScanned],
  ['two-up-scan.pdf', () => imageOnlyBook('two-up-scan.pdf', TWO_UP.pages, true)],
  ['password.pdf', password],
  ['owner-password.pdf', ownerPassword],
  ['corrupt.pdf', corrupt],
  ['not-a-pdf.pdf', notAPdf],
  ['rtl.pdf', rtl],
  ['rotated.pdf', rotated],
  ['mixed-sizes.pdf', mixedSizes],
  ['links.pdf', links],
  ['outline.pdf', outline],
  ['highlight-text.pdf', highlightText],
  ['ocr-text.pdf', ocrText],
  ['non-embedded-fonts.pdf', nonEmbeddedFonts],
  ['cjk.pdf', cjk],
  ['bad-title.pdf', () => titledBook('bad-title.pdf', 1, BAD_TITLE)],
  ['long-title.pdf', () => titledBook('long-title.pdf', 1, LONG_TITLE)],
  ['scripted.pdf', scripted],
  ['broken-page.pdf', brokenPage]
]

async function main() {
  for (const [name, verify] of VERIFIERS) {
    const before = failures.length
    try {
      statSync(join(GENERATED_DIR, name))
      await verify()
    } catch (error) {
      expect(name, false, error.code === 'ENOENT' ? 'file is missing (run npm run fixtures)' : `check crashed: ${error.stack}`)
    }
    console.log(`${failures.length === before ? 'ok  ' : 'FAIL'} ${name}`)
  }
  const total = await totalSize()
  console.log(`\n${checks} checks, ${failures.length} failed; fixtures total ${(total / 1024).toFixed(0)} KB.`)
  if (failures.length > 0) {
    console.error('\nFailed properties:')
    for (const failure of failures) console.error(`  - ${failure}`)
    process.exit(1)
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
