// Finds the names of the tests in a test file that actually run and are expected to pass, so
// check-ac only counts real coverage. Used by scripts/check-ac.mjs.
//
// Counted:     test(...), it(...), with the modifiers .only, .serial, .concurrent, .each
//              (in any combination, .each last), e.g. it.each([...])('name', ...).
// Not counted: .skip, .todo, .fixme, .fail (and any other modifier, e.g. .skipIf), tests
//              inside describe.skip / describe.todo / test.describe.skip / test.describe.fixme
//              / xdescribe / describe.skipIf(…) / describe.runIf(…) blocks, a test whose body
//              calls skip(…) or fixme(…), bare or as a method (test.skip(cond), ctx.skip(),
//              testInfo.fixme()), since it may skip at runtime, and anything in a comment.
//
// It is a small scanner, not a full JavaScript parser: it understands strings, template
// literals (without nested backticks inside ${...}) and comments, but not regex literals.
// Tests that prove an AC should use plain test(...) / it(...) with a string name.

const COUNTED_MODIFIERS = new Set(['only', 'serial', 'concurrent', 'each'])

/**
 * Returns the index just after the string literal that starts at src[start] (a quote or a
 * backtick). Unterminated strings end at the end of the line (quotes) or the file (backtick).
 */
function skipString(src, start) {
  const quote = src[start]
  let i = start + 1
  while (i < src.length) {
    const ch = src[i]
    if (ch === '\\') {
      i += 2
      continue
    }
    if (ch === quote) return i + 1
    if (ch === '\n' && quote !== '`') return i
    i++
  }
  return src.length
}

const isQuote = (ch) => ch === "'" || ch === '"' || ch === '`'

/** Replaces every comment with spaces (newlines are kept), leaving strings untouched. */
export function stripComments(src) {
  let out = ''
  let i = 0
  while (i < src.length) {
    const ch = src[i]
    if (isQuote(ch)) {
      const end = skipString(src, i)
      out += src.slice(i, end)
      i = end
    } else if (ch === '/' && src[i + 1] === '/') {
      let end = src.indexOf('\n', i)
      if (end === -1) end = src.length
      out += ' '.repeat(end - i)
      i = end
    } else if (ch === '/' && src[i + 1] === '*') {
      let end = src.indexOf('*/', i + 2)
      end = end === -1 ? src.length : end + 2
      out += src.slice(i, end).replace(/[^\n]/g, ' ')
      i = end
    } else {
      out += ch
      i++
    }
  }
  return out
}

/** Index of the `)` matching the `(` at src[open], skipping strings; -1 if there is none. */
function findClosingParen(src, open) {
  let depth = 0
  let i = open
  while (i < src.length) {
    const ch = src[i]
    if (isQuote(ch)) {
      i = skipString(src, i)
      continue
    }
    if (ch === '(') depth++
    if (ch === ')') {
      depth--
      if (depth === 0) return i
    }
    i++
  }
  return -1
}

const skipSpaces = (src, i) => {
  while (i < src.length && /\s/.test(src[i])) i++
  return i
}

const SKIPPED_BLOCK =
  /(?<![\w$.])(?:xdescribe|(?:test\.)?describe\.(?:skip|todo|fixme|(skipIf|runIf)))\s*\(/g

/**
 * Replaces the whole call of every skipped describe block with spaces. For the conditional forms,
 * describe.skipIf(cond)('name', fn) and describe.runIf(cond)('name', fn), both calls are blanked:
 * whether the block runs is only known at runtime, so its tests don't count.
 */
function blankSkippedBlocks(src) {
  let out = src
  for (const match of src.matchAll(SKIPPED_BLOCK)) {
    const open = match.index + match[0].length - 1
    if (out[open] !== '(') continue // inside a skipped block that is already blanked
    let close = findClosingParen(out, open)
    if (close === -1) close = out.length - 1
    if (match[1] !== undefined) {
      const next = skipSpaces(out, close + 1)
      if (out[next] === '(') {
        const blockClose = findClosingParen(out, next)
        close = blockClose === -1 ? out.length - 1 : blockClose
      }
    }
    out = out.slice(0, match.index) + out.slice(match.index, close + 1).replace(/[^\n]/g, ' ') + out.slice(close + 1)
  }
  return out
}

/** Replaces the contents of every string literal with spaces (quotes and newlines are kept). */
function blankStrings(src) {
  let out = ''
  let i = 0
  while (i < src.length) {
    if (isQuote(src[i])) {
      const end = skipString(src, i)
      const closed = end - 1 > i && src[end - 1] === src[i]
      const innerEnd = closed ? end - 1 : end
      out += src[i] + src.slice(i + 1, innerEnd).replace(/[^\n]/g, ' ') + src.slice(innerEnd, end)
      i = end
    } else {
      out += src[i]
      i++
    }
  }
  return out
}

/** A call to skip(…) or fixme(…), bare or as a method: test.skip(cond), ctx.skip(), testInfo.fixme(). */
const RUNTIME_SKIP = /(?<![\w$])(?:skip|fixme)\s*\(/

const TEST_START = /(?<![\w$.])(?:test|it)((?:\.\w+)*)/g

/** Names of the tests in `source` that run and are expected to pass. */
export function findTestNames(source) {
  const code = blankSkippedBlocks(stripComments(source))
  const names = []
  for (const match of code.matchAll(TEST_START)) {
    const modifiers = match[1].split('.').filter(Boolean)
    if (!modifiers.every((m) => COUNTED_MODIFIERS.has(m))) continue
    const eachAt = modifiers.indexOf('each')
    if (eachAt !== -1 && eachAt !== modifiers.length - 1) continue

    let i = skipSpaces(code, match.index + match[0].length)
    if (eachAt !== -1) {
      // it.each([...])('name') or it.each`table`('name'): skip the table first.
      if (code[i] === '(') {
        const close = findClosingParen(code, i)
        if (close === -1) continue
        i = close + 1
      } else if (code[i] === '`') {
        i = skipString(code, i)
      } else {
        continue
      }
      i = skipSpaces(code, i)
    }
    if (code[i] !== '(') continue
    const callOpen = i
    i = skipSpaces(code, i + 1)
    if (!isQuote(code[i])) continue
    const end = skipString(code, i)
    // A test that may skip itself at runtime (test.skip(cond), ctx.skip(), …) isn't counted.
    const callClose = findClosingParen(code, callOpen)
    const body = code.slice(end, callClose === -1 ? code.length : callClose)
    if (RUNTIME_SKIP.test(blankStrings(body))) continue
    names.push(code.slice(i + 1, end - 1))
  }
  return names
}
