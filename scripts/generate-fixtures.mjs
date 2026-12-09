// Generates the synthetic test fixtures in test-fixtures/generated/ (chore C-002).
// Run with `npm run fixtures`; prove them with `npm run verify-fixtures`.
//
// All content is made here: placeholder text, shapes and rendered images. The real books in
// test-fixtures/books/ are never read. Each fixture is described in test-fixtures/FIXTURES.md.
import { Buffer } from 'node:buffer'
import { readFileSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import fontkit from '@cantoo/fontkit'
import {
  PDFArray,
  PDFDocument,
  PDFName,
  PDFRef,
  PDFString,
  ReadingDirection,
  StandardFonts,
  closePath,
  concatTransformationMatrix,
  degrees,
  fill,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  setFillingRgbColor
} from '@cantoo/pdf-lib'
import { createCanvas } from '@napi-rs/canvas'
import { readBcmap } from './lib/bcmap.mjs'
import {
  BOOK_SIZE,
  BAD_TITLE,
  BROKEN,
  CJK_PAGES,
  CJK_TITLE,
  GENERATED_DIR,
  HIGHLIGHT_TEXT,
  LONG_TITLE,
  LINKS,
  MIXED_SCANNED,
  MIXED_SIZES,
  NOT_A_PDF_TEXT,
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
import { CMAP_URL, PDFJS_DIR, openPdf, renderPage } from './lib/pdfjs-node.mjs'
import {
  CJK_LINES,
  HEBREW_SENTENCES,
  createRandom,
  hebrewHeading,
  paragraph,
  wrapText
} from './lib/synthetic-text.mjs'

const require = createRequire(import.meta.url)
const packageFile = (pkg, file) => join(dirname(require.resolve(`${pkg}/package.json`)), file)

// OFL fonts from npm. The .woff files, not .woff2: fontkit subsets WOFF2 glyphs incorrectly.
const HEBREW_FONT = packageFile(
  '@fontsource/noto-sans-hebrew',
  'files/noto-sans-hebrew-hebrew-400-normal.woff'
)
const CJK_FONT = packageFile(
  '@fontsource/noto-sans-sc',
  'files/noto-sans-sc-chinese-simplified-400-normal.woff'
)

const MARGIN = 54
const SCAN_SCALE = 1.25 // 90 dpi: enough to read, small enough to commit
const SCAN_JPEG_QUALITY = 60
const SCAN_PAPER = '#f4f1e8'

// ---------------------------------------------------------------- helpers

async function newDocument(title) {
  // updateMetadata: false keeps out the creation date and producer, so runs give the same output.
  const doc = await PDFDocument.create({ updateMetadata: false })
  // F-027: a null title writes no Info dictionary at all (a book with no title inside).
  if (title !== null) doc.setTitle(title)
  return doc
}

async function standardFonts(doc) {
  return {
    body: await doc.embedFont(StandardFonts.TimesRoman),
    heading: await doc.embedFont(StandardFonts.HelveticaBold),
    plain: await doc.embedFont(StandardFonts.Helvetica)
  }
}

/** A text page: heading, placeholder paragraphs in Times, page number at the bottom. */
function drawTextPage(doc, fonts, { heading, pageNumber, random, size = BOOK_SIZE }) {
  const page = doc.addPage(size)
  const [width, height] = size
  page.drawText(heading, { x: MARGIN, y: height - MARGIN - 18, size: 18, font: fonts.heading })
  const bodySize = 11
  const leading = 15
  const measure = (text) => fonts.body.widthOfTextAtSize(text, bodySize)
  let y = height - MARGIN - 50
  while (y > MARGIN + 30) {
    for (const line of wrapText(paragraph(random), width - 2 * MARGIN, measure)) {
      if (y <= MARGIN + 30) break
      page.drawText(line, { x: MARGIN, y, size: bodySize, font: fonts.body })
      y -= leading
    }
    y -= leading / 2
  }
  const label = String(pageNumber)
  page.drawText(label, {
    x: (width - fonts.plain.widthOfTextAtSize(label, 10)) / 2,
    y: MARGIN / 2,
    size: 10,
    font: fonts.plain
  })
  return page
}

/** A text book of `pages` pages; page n has the heading `${headingPrefix} ${n}`. */
async function textBook(title, pages, seed, headingPrefix = 'Page') {
  const doc = await newDocument(title)
  const fonts = await standardFonts(doc)
  const random = createRandom(seed)
  for (let n = 1; n <= pages; n++) {
    drawTextPage(doc, fonts, { heading: `${headingPrefix} ${n}`, pageNumber: n, random })
  }
  return doc
}

/** Renders every page of a PDF to a canvas, like a scanner would see the printed page. */
async function renderPages(bytes) {
  const pdf = await openPdf(bytes)
  const canvases = []
  for (let n = 1; n <= pdf.numPages; n++) {
    canvases.push(await renderPage(pdf, n, { scale: SCAN_SCALE, background: SCAN_PAPER }))
  }
  await pdf.loadingTask.destroy()
  return canvases
}

const toJpeg = (canvas) => canvas.toBuffer('image/jpeg', SCAN_JPEG_QUALITY)

/** Adds a page that holds only one full-page image: no text layer at all. */
async function addImagePage(doc, jpeg, size) {
  const image = await doc.embedJpg(jpeg)
  const page = doc.addPage(size)
  page.drawImage(image, { x: 0, y: 0, width: size[0], height: size[1] })
  return page
}

/** Finds `N 0 obj` ... `endobj` of an object in an uncompressed PDF. */
function findObject(bytes, objectNumber) {
  const start = bytes.indexOf(`\n${objectNumber} 0 obj`) + 1
  if (start === 0) throw new Error(`object ${objectNumber} not found`)
  const end = bytes.indexOf('endobj', start) + 'endobj'.length
  return { start, end }
}

function contentRefs(page) {
  const contents = page.node.get(PDFName.of('Contents'))
  if (contents instanceof PDFRef) return [contents]
  if (contents instanceof PDFArray) return contents.asArray()
  throw new Error('page has no indirect content stream')
}

// ---------------------------------------------------------------- fixtures

async function onePage() {
  return (await textBook(null, 1, 101)).save()
}

async function twoPages() {
  return (await textBook(null, 2, 102)).save()
}

/** F-027: a title the sensible-title rule rejects (a producer prefix and a file-name ending). */
async function badTitle() {
  return (await textBook(BAD_TITLE, 1, 113)).save()
}

/** F-027: a metadata title of exactly 120 characters, the longest the rule keeps. */
async function longTitle() {
  return (await textBook(LONG_TITLE, 1, 114)).save()
}

async function scanned() {
  const source = await textBook('Scanned book', SCANNED_PAGES, 103, 'Scanned page')
  const doc = await newDocument('Scanned book')
  for (const canvas of await renderPages(await source.save())) {
    await addImagePage(doc, toJpeg(canvas), BOOK_SIZE)
  }
  return doc.save()
}

async function mixedScanned() {
  const source = await textBook('Mixed scanned book', MIXED_SCANNED.pages, 104)
  const sourceBytes = await source.save()
  const canvases = await renderPages(sourceBytes)
  const doc = await newDocument('Mixed scanned book')
  for (let n = 1; n <= MIXED_SCANNED.pages; n++) {
    if (MIXED_SCANNED.imageOnlyPages.includes(n)) {
      await addImagePage(doc, toJpeg(canvases[n - 1]), BOOK_SIZE)
    } else {
      const [copy] = await doc.copyPages(source, [n - 1])
      doc.addPage(copy)
    }
  }
  return doc.save()
}

async function twoUpScan() {
  // Two book pages per scanned sheet: render 2 * pages book pages and put them side by side.
  const source = await textBook('Two-up scan', TWO_UP.pages * 2, 105, 'Book page')
  const canvases = await renderPages(await source.save())
  const doc = await newDocument('Two-up scan')
  for (let sheet = 0; sheet < TWO_UP.pages; sheet++) {
    const left = canvases[sheet * 2]
    const right = canvases[sheet * 2 + 1]
    const spread = createCanvas(left.width + right.width, left.height)
    const ctx = spread.getContext('2d')
    ctx.drawImage(left, 0, 0)
    ctx.drawImage(right, left.width, 0)
    // the shadow of the book's spine in the middle, as on a real flatbed scan
    const gutter = ctx.createLinearGradient(left.width - 14, 0, left.width + 14, 0)
    gutter.addColorStop(0, 'rgba(0,0,0,0)')
    gutter.addColorStop(0.5, 'rgba(0,0,0,0.35)')
    gutter.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = gutter
    ctx.fillRect(left.width - 14, 0, 28, left.height)
    await addImagePage(doc, toJpeg(spread), TWO_UP.size)
  }
  return doc.save()
}

async function password() {
  const doc = await textBook('Password protected', 3, 106)
  doc.encrypt({ userPassword: PASSWORDS.user, ownerPassword: PASSWORDS.owner }) // AES-256
  return doc.save()
}

async function ownerPassword() {
  const doc = await textBook('Owner password only', 3, 107)
  // No user password: anyone can open it. The owner password guards these restrictions.
  doc.encrypt({
    ownerPassword: PASSWORDS.owner,
    permissions: {
      printing: false,
      modifying: false,
      copying: false,
      annotating: false,
      fillingForms: false,
      contentAccessibility: true,
      documentAssembly: false
    }
  })
  return doc.save()
}

async function corrupt() {
  const doc = await textBook('Corrupt', 3, 108)
  const valid = Buffer.from(await doc.save({ useObjectStreams: false }))
  // Keep the %PDF- header and everything up to the middle of page 2's object, then end with a
  // damaged cross-reference table and a trailer without /Root.
  const page2 = findObject(valid, doc.getPage(1).ref.objectNumber)
  const cut = page2.start + Math.floor((page2.end - page2.start) / 2)
  const damagedTail = Buffer.from(
    '\nxref\n0 12\n0000000000 65535 f \n00000000#9 00000 n \n0000zz0088 0000 n\n' +
      'trailer\n<< /Size 12 /Ro#\nstartxref\n987654\n%%EOF\n',
    'latin1'
  )
  return Buffer.concat([valid.subarray(0, cut), damagedTail])
}

async function notAPdf() {
  return Buffer.from(NOT_A_PDF_TEXT, 'utf8')
}

async function rtl() {
  const doc = await newDocument(RTL_TITLE)
  doc.registerFontkit(fontkit)
  const hebrew = await doc.embedFont(readFileSync(HEBREW_FONT), { subset: true })
  const plain = await doc.embedFont(StandardFonts.Helvetica)
  const allText = HEBREW_SENTENCES.join('') + Array.from({ length: RTL_PAGES }, (_, i) => hebrewHeading(i + 1)).join('')
  for (const char of new Set(allText.replaceAll(' ', ''))) {
    if (!hebrew.getCharacterSet().includes(char.codePointAt(0))) {
      throw new Error(`Hebrew font has no glyph for "${char}"`)
    }
  }
  doc.catalog.getOrCreateViewerPreferences().setReadingDirection(ReadingDirection.R2L)
  const [width, height] = BOOK_SIZE
  // fontkit lays Hebrew out right to left, so drawText gets the text in logical order;
  // each line is right-aligned at the right margin.
  const drawRight = (page, text, y, size) => {
    page.drawText(text, { x: width - MARGIN - hebrew.widthOfTextAtSize(text, size), y, size, font: hebrew })
  }
  let sentence = 0
  for (let n = 1; n <= RTL_PAGES; n++) {
    const page = doc.addPage(BOOK_SIZE)
    drawRight(page, hebrewHeading(n), height - MARGIN - 22, 22)
    for (let y = height - MARGIN - 70; y > MARGIN + 30; y -= 26) {
      drawRight(page, HEBREW_SENTENCES[sentence++ % HEBREW_SENTENCES.length], y, 14)
    }
    const label = String(n)
    page.drawText(label, { x: (width - plain.widthOfTextAtSize(label, 10)) / 2, y: MARGIN / 2, size: 10, font: plain })
  }
  return doc.save()
}

/**
 * rotated.pdf: 300 x 400 pt pages with /Rotate 0, 90, 180, 270. The content (a red arrow, the
 * word TOP in block letters, one small square per page number) is drawn in "display" space and
 * mapped into the page's own space with the inverse rotation, so a viewer that applies /Rotate
 * correctly shows every page upright. Vector shapes only: no font differences between renderers.
 */
async function rotated() {
  const doc = await newDocument('Rotated pages')
  const [w, h] = ROTATED.size
  // display -> page space for a page shown rotated `r` degrees clockwise
  const toPageSpace = {
    0: [1, 0, 0, 1, 0, 0],
    90: [0, 1, -1, 0, w, 0],
    180: [-1, 0, 0, -1, w, h],
    270: [0, -1, 1, 0, 0, h]
  }
  ROTATED.rotations.forEach((rotation, index) => {
    const page = doc.addPage(ROTATED.size)
    page.setRotation(degrees(rotation))
    const upright = rotation % 180 === 0
    const dw = upright ? w : h
    const dh = upright ? h : w
    const cx = dw / 2
    const ops = [pushGraphicsState(), concatTransformationMatrix(...toPageSpace[rotation])]
    // red arrow pointing up: triangle head and a shaft
    ops.push(setFillingRgbColor(0.85, 0.1, 0.1))
    ops.push(moveTo(cx, dh - 20), lineTo(cx + 40, dh - 70), lineTo(cx - 40, dh - 70), closePath(), fill())
    ops.push(rectangle(cx - 12, dh - 120, 24, 50), fill())
    // TOP in black block letters, 40 x 60 each
    ops.push(setFillingRgbColor(0, 0, 0))
    const letterY = dh - 200
    const letterX = cx - 72
    const block = (x, y, bw, bh) => ops.push(rectangle(x, y, bw, bh), fill())
    // T
    block(letterX, letterY + 50, 40, 10)
    block(letterX + 15, letterY, 10, 60)
    // O
    const ox = letterX + 52
    block(ox, letterY, 10, 60)
    block(ox + 30, letterY, 10, 60)
    block(ox, letterY + 50, 40, 10)
    block(ox, letterY, 40, 10)
    // P
    const px = letterX + 104
    block(px, letterY, 10, 60)
    block(px, letterY + 50, 40, 10)
    block(px, letterY + 25, 40, 10)
    block(px + 30, letterY + 25, 10, 35)
    // page number as small squares under the word
    for (let i = 0; i <= index; i++) block(cx - (index + 1) * 9 + i * 18 + 2, letterY - 30, 14, 14)
    ops.push(popGraphicsState())
    page.pushOperators(...ops)
  })
  return doc.save()
}

/** Reference images: rotated.pdf rendered by PDF.js at device pixel ratio 1, 300 px wide. */
async function rotatedReferences(rotatedBytes) {
  const pdf = await openPdf(rotatedBytes)
  const files = []
  for (let n = 1; n <= pdf.numPages; n++) {
    const canvas = await renderPage(pdf, n, { width: ROTATED.refWidth })
    files.push([`rotated-ref/page-${n}.png`, canvas.toBuffer('image/png')])
  }
  await pdf.loadingTask.destroy()
  return files
}

async function mixedSizes() {
  const doc = await newDocument('Mixed page sizes')
  const fonts = await standardFonts(doc)
  const random = createRandom(109)
  MIXED_SIZES.forEach(([w, h], i) => {
    const page = drawTextPage(doc, fonts, { heading: `Page ${i + 1}`, pageNumber: i + 1, random, size: [w, h] })
    page.drawText(`${w} x ${h} pt`, { x: MARGIN, y: h - MARGIN - 36, size: 10, font: fonts.plain })
  })
  return doc.save()
}

async function links() {
  const doc = await newDocument('Links')
  const fonts = await standardFonts(doc)
  const ctx = doc.context
  const random = createRandom(110)
  const blue = rgb(0.1, 0.25, 0.75)

  // page 1: a contents page; pages 2-5: text pages
  const contents = doc.addPage(BOOK_SIZE)
  contents.drawText('Contents', { x: MARGIN, y: BOOK_SIZE[1] - MARGIN - 18, size: 18, font: fonts.heading })
  for (let n = 2; n <= LINKS.pages; n++) {
    drawTextPage(doc, fonts, { heading: `Page ${n}`, pageNumber: n, random })
  }
  const pageRef = (n) => doc.getPage(n - 1).ref

  // Draws a blue underlined label and puts a link annotation over it.
  const addLink = (pageNumber, text, y, action) => {
    const page = doc.getPage(pageNumber - 1)
    const size = 12
    const width = fonts.plain.widthOfTextAtSize(text, size)
    page.drawText(text, { x: MARGIN, y, size, font: fonts.plain, color: blue })
    page.drawLine({ start: { x: MARGIN, y: y - 2 }, end: { x: MARGIN + width, y: y - 2 }, thickness: 0.7, color: blue })
    const rect = [MARGIN - 2, y - 4, MARGIN + width + 2, y + size]
    const annotation = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0], ...action }))
    let annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray)
    if (!annots) {
      annots = ctx.obj([])
      page.node.set(PDFName.of('Annots'), annots)
    }
    annots.push(annotation)
  }

  const top = BOOK_SIZE[1] - MARGIN - 60
  LINKS.contentsTargets.forEach((target, i) => {
    addLink(1, `Go to page ${target}`, top - i * 24, { Dest: [pageRef(target), PDFName.of('Fit')] })
  })
  addLink(1, `Visit ${LINKS.url}`, top - LINKS.contentsTargets.length * 24, {
    A: ctx.obj({ Type: 'Action', S: 'URI', URI: PDFString.of(LINKS.url) })
  })
  // in the bottom margin, left of the page number
  for (const target of LINKS.contentsTargets) {
    addLink(target, 'Back to page 1', MARGIN / 2, { Dest: [pageRef(1), PDFName.of('Fit')] })
  }
  return doc.save()
}

/** F-013: a book with page labels, an outline (nested, broken, web and named entries) and a name tree. */
async function outline() {
  const doc = await newDocument('Outline')
  const fonts = await standardFonts(doc)
  const ctx = doc.context
  const random = createRandom(112)
  for (let n = 1; n <= OUTLINE.pages; n++) drawTextPage(doc, fonts, { heading: `Page ${n}`, pageNumber: n, random })
  const pageRef = (n) => doc.getPage(n - 1).ref
  const fit = (n) => [pageRef(n), PDFName.of('Fit')]

  // /PageLabels: "Cover" (no numbering), then lower-case roman from page 2, then decimal from page 4.
  doc.catalog.set(
    PDFName.of('PageLabels'),
    ctx.obj({
      Nums: [0, ctx.obj({ P: PDFString.of('Cover') }), 1, ctx.obj({ S: 'r', St: 1 }), 3, ctx.obj({ S: 'D', St: 1 })]
    })
  )
  // /Names /Dests: only `part-two`; `missing` is left out on purpose.
  const names = Object.entries(OUTLINE.namedDests).flatMap(([name, page]) => [PDFString.of(name), fit(page)])
  doc.catalog.set(PDFName.of('Names'), ctx.obj({ Dests: ctx.obj({ Names: names }) }))

  // /Outlines: the linked tree (First, Last, Next, Prev, Parent, Count). Returns the level's ends and entry count.
  const addLevel = (entries, parent) => {
    const refs = entries.map(() => ctx.nextRef())
    let total = entries.length
    entries.forEach((entry, i) => {
      const item = { Title: PDFString.of(entry.title), Parent: parent }
      if (i > 0) item.Prev = refs[i - 1]
      if (i < entries.length - 1) item.Next = refs[i + 1]
      if (entry.page !== undefined) item.Dest = fit(entry.page)
      else if (entry.dest !== undefined) item.Dest = PDFString.of(entry.dest)
      else item.A = ctx.obj({ Type: 'Action', S: 'URI', URI: PDFString.of(entry.url) })
      if (entry.children) {
        const kids = addLevel(entry.children, refs[i])
        item.First = kids.first
        item.Last = kids.last
        item.Count = kids.total
        total += kids.total
      }
      ctx.assign(refs[i], ctx.obj(item))
    })
    return { first: refs[0], last: refs[refs.length - 1], total }
  }
  const root = ctx.nextRef()
  const top = addLevel(OUTLINE.entries, root)
  ctx.assign(root, ctx.obj({ Type: 'Outlines', First: top.first, Last: top.last, Count: top.total }))
  doc.catalog.set(PDFName.of('Outlines'), root)
  return doc.save()
}

/** F-008: sentences at known places, so highlight tests can compare boxes with the spec. */
async function highlightText() {
  const doc = await newDocument('Highlight text')
  const fonts = await standardFonts(doc)
  const { pages, size, fontSize, rotatedPage, sentences } = HIGHLIGHT_TEXT
  for (let n = 1; n <= pages; n++) doc.addPage(size)
  doc.getPage(0).drawText('Cover', { x: MARGIN, y: size[1] - MARGIN - 18, size: 18, font: fonts.heading })
  doc.getPage(rotatedPage - 1).setRotation(degrees(90))
  for (const sentence of Object.values(sentences)) {
    for (const line of sentence.lines) {
      doc.getPage(line.page - 1).drawText(line.text, { x: line.x, y: line.baseline, size: fontSize, font: fonts.plain })
    }
  }
  return doc.save()
}

/**
 * ocr-text.pdf (F-019): highlight-text.pdf's four pages as grayscale 200 dpi JPEG images, one per
 * page, with no text layer; page 4 keeps its /Rotate 90. The words are known (HIGHLIGHT_TEXT),
 * so OCR accuracy and word boxes can be checked against them.
 */
async function ocrText() {
  const source = await openPdf(await highlightText())
  const doc = await newDocument('OCR text')
  const { size, pages } = HIGHLIGHT_TEXT
  for (let n = 1; n <= pages; n++) {
    const page = await source.getPage(n)
    const viewport = page.getViewport({ scale: 200 / 72, rotation: 0 }) // unrotated content
    const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height))
    const canvasContext = canvas.getContext('2d')
    await page.render({ canvas, canvasContext, viewport, background: '#ffffff' }).promise
    const pixels = canvasContext.getImageData(0, 0, canvas.width, canvas.height)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const gray = Math.round(0.299 * pixels.data[i] + 0.587 * pixels.data[i + 1] + 0.114 * pixels.data[i + 2])
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = gray
    }
    canvasContext.putImageData(pixels, 0, 0)
    const added = await addImagePage(doc, canvas.toBuffer('image/jpeg', 85), size)
    if (page.rotate) added.setRotation(degrees(page.rotate))
  }
  await source.loadingTask.destroy()
  return doc.save()
}

async function nonEmbeddedFonts() {
  const doc = await newDocument('Non-embedded fonts')
  // pdf-lib writes the 14 standard fonts as plain /Type1 references with no font file.
  const helvetica = await doc.embedFont(StandardFonts.Helvetica)
  const times = await doc.embedFont(StandardFonts.TimesRoman)
  const random = createRandom(111)
  for (let n = 1; n <= 2; n++) {
    const page = doc.addPage(BOOK_SIZE)
    let y = BOOK_SIZE[1] - MARGIN - 18
    page.drawText(`Page ${n}: Helvetica heading`, { x: MARGIN, y, size: 18, font: helvetica })
    y -= 36
    const measure = (text) => times.widthOfTextAtSize(text, 12)
    for (const line of wrapText(`Times-Roman body text. ${paragraph(random)} ${paragraph(random)}`, BOOK_SIZE[0] - 2 * MARGIN, measure)) {
      page.drawText(line, { x: MARGIN, y, size: 12, font: times })
      y -= 16
    }
  }
  return doc.save()
}

/**
 * cjk.pdf: Chinese text in a Type0 font whose /Encoding is the predefined CMap UniGB-UTF16-H.
 * Codes are UTF-16 and PDF.js needs the UniGB-UTF16-H cMap file to turn them into Adobe-GB1 CIDs
 * (and Adobe-GB1-UCS2 to extract the text). The glyphs are embedded (a subset of Noto Sans SC),
 * reached through a CIDToGIDMap built from the same cMap.
 */
async function cjk() {
  const { cids } = readBcmap(readFileSync(join(PDFJS_DIR, 'cmaps', 'UniGB-UTF16-H.bcmap')))
  const font = fontkit.create(readFileSync(CJK_FONT))
  const subset = font.createSubset()
  const cidToGid = new Map()
  const widths = new Map()
  for (const char of new Set(CJK_LINES.join(''))) {
    const codePoint = char.codePointAt(0)
    const cid = cids.get(codePoint)
    const glyph = font.glyphForCodePoint(codePoint)
    if (cid === undefined) throw new Error(`"${char}" has no Adobe-GB1 CID in UniGB-UTF16-H`)
    if (!glyph || glyph.id === 0) throw new Error(`Noto Sans SC has no glyph for "${char}"`)
    cidToGid.set(cid, subset.includeGlyph(glyph))
    widths.set(cid, Math.round((glyph.advanceWidth * 1000) / font.unitsPerEm))
  }
  const fontBytes = subset.encode()
  const cidToGidMap = new Uint8Array((Math.max(...cidToGid.keys()) + 1) * 2)
  for (const [cid, gid] of cidToGid) {
    cidToGidMap[cid * 2] = gid >> 8
    cidToGidMap[cid * 2 + 1] = gid & 255
  }

  const doc = await newDocument(CJK_TITLE)
  const ctx = doc.context
  const baseFont = 'BRCJKA+NotoSansSC'
  const scale = 1000 / font.unitsPerEm
  const descriptor = ctx.obj({
    Type: 'FontDescriptor',
    FontName: baseFont,
    Flags: 4,
    FontBBox: [font.bbox.minX, font.bbox.minY, font.bbox.maxX, font.bbox.maxY].map((v) => Math.round(v * scale)),
    ItalicAngle: 0,
    Ascent: Math.round(font.ascent * scale),
    Descent: Math.round(font.descent * scale),
    CapHeight: Math.round((font.capHeight || 733) * scale),
    StemV: 80,
    FontFile2: ctx.register(ctx.flateStream(fontBytes, { Length1: fontBytes.length }))
  })
  const w = []
  for (const [cid, width] of [...widths].sort((a, b) => a[0] - b[0])) w.push(cid, [width])
  const cidFont = ctx.obj({
    Type: 'Font',
    Subtype: 'CIDFontType2',
    BaseFont: baseFont,
    CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('GB1'), Supplement: 5 },
    FontDescriptor: ctx.register(descriptor),
    DW: 1000,
    W: w,
    CIDToGIDMap: ctx.register(ctx.flateStream(cidToGidMap))
  })
  // No /ToUnicode on purpose: text extraction must also go through the cMap files.
  const type0 = ctx.register(
    ctx.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: baseFont, Encoding: 'UniGB-UTF16-H', DescendantFonts: [ctx.register(cidFont)] })
  )
  const utf16Hex = (text) => [...text].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('')
  for (let n = 1; n <= CJK_PAGES; n++) {
    const page = doc.addPage(BOOK_SIZE)
    page.node.setFontDictionary(PDFName.of('FCJK'), type0)
    // 24 pt on a 36 pt line: the longest line (13 characters) fits the 324 pt text width
    let ops = `BT /FCJK 24 Tf ${MARGIN} ${BOOK_SIZE[1] - MARGIN - 24} Td 36 TL`
    for (const line of CJK_LINES) ops += ` <${utf16Hex(line)}> Tj T*`
    ops += ' ET'
    page.node.set(PDFName.of('Contents'), ctx.register(ctx.flateStream(ops)))
  }
  return doc.save()
}

async function scripted() {
  const doc = await newDocument('Scripted')
  const fonts = await standardFonts(doc)
  const page = doc.addPage(BOOK_SIZE)
  const top = BOOK_SIZE[1] - MARGIN
  page.drawText('Scripts must never run', { x: MARGIN, y: top - 18, size: 18, font: fonts.heading })
  page.drawText('If the open action ran, the field below would say SCRIPT RAN.', { x: MARGIN, y: top - 50, size: 11, font: fonts.body })
  const field = doc.getForm().createTextField(SCRIPTED.field)
  field.setText(SCRIPTED.value)
  field.addToPage(page, { x: MARGIN, y: top - 110, width: 200, height: 28, font: fonts.plain })
  const action = doc.context.obj({ Type: 'Action', S: 'JavaScript', JS: PDFString.of(SCRIPTED.script) })
  doc.catalog.set(PDFName.of('OpenAction'), doc.context.register(action))
  return doc.save()
}

async function brokenPage() {
  const doc = await textBook('Broken page', BROKEN.pages, 112)
  const bytes = Buffer.from(await doc.save({ useObjectStreams: false }))
  // Overwrite the body of page 7's content stream object, keeping `N 0 obj`, `endobj` and the
  // file length, so the cross-reference table still points at it. PDF.js then fails to parse
  // that object when it renders page 7; every other page is untouched.
  for (const ref of contentRefs(doc.getPage(BROKEN.brokenPage - 1))) {
    const { start, end } = findObject(bytes, ref.objectNumber)
    bytes.fill(')', start + `${ref.objectNumber} 0 obj`.length, end - 'endobj'.length, 'latin1')
  }
  return bytes
}

// ---------------------------------------------------------------- main

const FIXTURES = {
  'one-page.pdf': onePage,
  'two-pages.pdf': twoPages,
  'scanned.pdf': scanned,
  'mixed-scanned.pdf': mixedScanned,
  'two-up-scan.pdf': twoUpScan,
  'password.pdf': password,
  'owner-password.pdf': ownerPassword,
  'corrupt.pdf': corrupt,
  'not-a-pdf.pdf': notAPdf,
  'rtl.pdf': rtl,
  'rotated.pdf': rotated,
  'mixed-sizes.pdf': mixedSizes,
  'links.pdf': links,
  'outline.pdf': outline,
  'highlight-text.pdf': highlightText,
  'ocr-text.pdf': ocrText,
  'non-embedded-fonts.pdf': nonEmbeddedFonts,
  'cjk.pdf': cjk,
  'bad-title.pdf': badTitle,
  'long-title.pdf': longTitle,
  'scripted.pdf': scripted,
  'broken-page.pdf': brokenPage
}

async function main() {
  // cMap files must be where PDF.js will look for them (cjk.pdf relies on it)
  readFileSync(join(CMAP_URL, 'UniGB-UTF16-H.bcmap'))
  await rm(GENERATED_DIR, { recursive: true, force: true })
  await mkdir(ROTATED_REF_DIR, { recursive: true })
  let total = 0
  const write = async (name, bytes) => {
    await writeFile(join(GENERATED_DIR, name), bytes)
    total += bytes.length
    console.log(`  ${name.padEnd(26)} ${(bytes.length / 1024).toFixed(1).padStart(7)} KB`)
  }
  console.log(`Writing fixtures to ${GENERATED_DIR}`)
  for (const [name, make] of Object.entries(FIXTURES)) {
    const bytes = await make()
    await write(name, bytes)
    if (name === 'rotated.pdf') {
      for (const [refName, png] of await rotatedReferences(bytes)) await write(refName, png)
    }
  }
  console.log(`Done: ${(total / 1024).toFixed(1)} KB in total.`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
