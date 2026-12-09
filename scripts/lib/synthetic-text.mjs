// Synthetic book text for the generated fixtures. Nothing here comes from a real book.
// A seeded generator keeps the output the same on every run.

/** Small seeded PRNG (mulberry32): same seed, same sequence. */
export function createRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Placeholder words in the style of "lorem ipsum" filler text.
const WORDS = (
  'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut ' +
  'labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris ' +
  'nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse ' +
  'cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui ' +
  'officia deserunt mollit anim id est laborum'
).split(' ')

export function sentence(random) {
  const length = 6 + Math.floor(random() * 10)
  const words = Array.from({ length }, () => WORDS[Math.floor(random() * WORDS.length)])
  const text = words.join(' ')
  return `${text[0].toUpperCase()}${text.slice(1)}.`
}

export function paragraph(random) {
  const count = 3 + Math.floor(random() * 4)
  return Array.from({ length: count }, () => sentence(random)).join(' ')
}

/** Splits text into lines no wider than maxWidth, measured with measure(text). */
export function wrapText(text, maxWidth, measure) {
  const lines = []
  let line = ''
  for (const word of text.split(' ')) {
    const candidate = line ? `${line} ${word}` : word
    if (line && measure(candidate) > maxWidth) {
      lines.push(line)
      line = word
    } else {
      line = candidate
    }
  }
  if (line) lines.push(line)
  return lines
}

// Short Hebrew sentences written for rtl.pdf (plain statements about the test book).
export const HEBREW_SENTENCES = [
  'זהו ספר בדיקה שנכתב בעברית',
  'הטקסט נקרא מימין לשמאל',
  'הספר נועד לבדוק את קורא הספרים',
  'בכל עמוד יש כמה שורות קצרות',
  'העמוד הראשון נמצא בצד ימין',
  'אין בספר הזה תוכן אמיתי'
]

// Hebrew numerals 1-20 (letters used as numbers), for chapter headings.
const HEBREW_NUMERALS = [
  'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט', 'י',
  'יא', 'יב', 'יג', 'יד', 'טו', 'טז', 'יז', 'יח', 'יט', 'כ'
]

/** Heading of rtl.pdf page n (1-based), e.g. "פרק א" ("chapter 1"). */
export function hebrewHeading(n) {
  return `פרק ${HEBREW_NUMERALS[n - 1]}`
}

// Chinese lines written for cjk.pdf (plain statements about the test book). Eight lines, so each
// page is well above F-002 AC-3's "at least 1% of pixels differ from the background".
export const CJK_LINES = [
  '中文测试页面',
  '这是一本用于测试的书。',
  '每一页都有几行短文字。',
  '这些文字不是来自真实的书。',
  '阅读器必须正确显示汉字。',
  '没有映射文件就无法显示文字。',
  '文字从左向右横向排列。',
  '本书一共只有两页。'
]
