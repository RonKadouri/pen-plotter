/**
 * Just enough CSS syntax for the style sheets that drawing programs write: rules, comments,
 * strings and at-rules. What the values mean is decided elsewhere.
 */
export interface Declaration {
  /** In lower case, except for custom properties, whose case matters. */
  readonly name: string
  readonly value: string
  readonly isImportant: boolean
}

export interface StyleRule {
  readonly selector: string
  readonly declarations: readonly Declaration[]
}

export interface StyleSheet {
  readonly rules: readonly StyleRule[]
  /** What was left out although it might change the picture: at-rule names, or `nesting`. */
  readonly unsupported: readonly string[]
}

const CLOSING_BRACKET: ReadonlyMap<string, string> = new Map([
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
])

const LINE_ENDS = '\n\r\f'

/** A string that nobody closes ends with its line, so that one forgotten quote does not swallow the whole sheet. */
function endOfString(text: string, start: number): number {
  const ends = text[start] + LINE_ENDS
  let index = start + 1
  while (index < text.length && !ends.includes(text[index])) index += text[index] === '\\' ? 2 : 1
  return index
}

/** The place behind the string, the escape or the plain character that starts at `index`. */
function behind(text: string, index: number): number {
  const char = text[index]
  if (char === '"' || char === "'") return endOfString(text, index) + 1
  return index + (char === '\\' ? 2 : 1)
}

/** The first of the `targets` characters that is outside strings and brackets, or the text's length. */
export function findOutside(text: string, targets: string, from = 0): number {
  const open: string[] = []
  let index = from
  while (index < text.length) {
    const char = text[index]
    if (open.length === 0 && targets.includes(char)) return index
    const closing = CLOSING_BRACKET.get(char)
    if (closing) open.push(closing)
    else if (char === open.at(-1)) open.pop()
    index = behind(text, index)
  }
  return text.length
}

/** Cuts the text at every separator that is outside strings and brackets. */
export function splitOutside(text: string, separator: string): readonly string[] {
  const parts: string[] = []
  let start = 0
  let end = 0
  while (end < text.length) {
    end = findOutside(text, separator, start)
    parts.push(text.slice(start, end))
    start = end + 1
  }
  return parts
}

/** What looks like a comment inside a string is none. */
function withoutComments(text: string): string {
  if (!text.includes('/*')) return text
  let result = ''
  let copied = 0
  let index = 0
  while (index < text.length) {
    if (!text.startsWith('/*', index)) {
      index = behind(text, index)
      continue
    }
    result += text.slice(copied, index)
    const close = text.indexOf('*/', index + 2)
    index = close < 0 ? text.length : close + 2
    copied = index
  }
  return result + text.slice(copied)
}

const DECLARATION = /^\s*(--[^\s:]+|[a-z-]+)\s*:([\s\S]*)$/i
const IMPORTANT = /!\s*important\s*$/i

/** Reads a `style` attribute or the inside of a rule. Pieces that are not declarations are dropped, as CSS says. */
export function parseDeclarations(text: string): readonly Declaration[] {
  return splitOutside(withoutComments(text), ';').flatMap((part) => {
    const match = DECLARATION.exec(part)
    if (!match) return []
    const [, name, written] = match
    const value = written.replace(IMPORTANT, '').trim()
    if (value === '') return []
    return [
      { name: name.startsWith('--') ? name : name.toLowerCase(), value, isImportant: IMPORTANT.test(written) },
    ]
  })
}

/** Queries that hold when ink goes onto white paper, and queries that never do. */
const MEDIA_HOLDS = /^(?:only\s+)?(?:all|screen)?$|^(?:(?:all|screen)\s+and\s+)?\(\s*prefers-color-scheme\s*:\s*light\s*\)$/i
const MEDIA_FAILS = /^(?:only\s+)?(?:print|speech)\b|prefers-color-scheme\s*:\s*dark/i

/** `unknown` is for conditions that depend on a screen that is not there, such as `min-width`. */
export function judgeMedia(query: string): 'holds' | 'fails' | 'unknown' {
  const parts = query.split(',').map((part) => part.trim())
  if (parts.some((part) => MEDIA_HOLDS.test(part))) return 'holds'
  return parts.every((part) => MEDIA_FAILS.test(part)) ? 'fails' : 'unknown'
}

/** At-rules about fonts, pages and names. They cannot move or hide a line. */
const HARMLESS = new Set([
  '@charset',
  '@namespace',
  '@font-face',
  '@font-feature-values',
  '@font-palette-values',
  '@counter-style',
  '@page',
  '@property',
])

/** Nobody puts more media queries inside each other. Every level is read anew, so there has to be an end to it. */
const MAX_NESTING = 10

function readAtRule(prelude: string, body: string, depth: number): StyleSheet {
  const name = (/^@[\w-]*/.exec(prelude)?.[0] ?? prelude).toLowerCase()
  if (HARMLESS.has(name)) return { rules: [], unsupported: [] }
  const verdict = name === '@media' ? judgeMedia(prelude.slice(name.length)) : 'unknown'
  if (verdict === 'holds' && depth < MAX_NESTING) return parseStyleSheet(body, depth + 1)
  return { rules: [], unsupported: verdict === 'fails' ? [] : [name] }
}

function readRule(selector: string, body: string): StyleSheet {
  const hasNesting = findOutside(body, '{') < body.length
  return { rules: [{ selector, declarations: parseDeclarations(body) }], unsupported: hasNesting ? ['nesting'] : [] }
}

/** White space, and the marks that once hid style sheets from browsers without CSS. */
const FILLER = /(?:\s|<!--|-->)*/y

/** `depth` is the number of media queries around the text. */
export function parseStyleSheet(text: string, depth = 0): StyleSheet {
  const source = withoutComments(text)
  const sheets: StyleSheet[] = []
  let position = 0
  while (position < source.length) {
    FILLER.lastIndex = position
    FILLER.exec(source)
    const start = FILLER.lastIndex
    const isAtRule = source[start] === '@'
    const end = findOutside(source, isAtRule ? '{;' : '{', start)
    const hasBlock = source[end] === '{'
    const close = hasBlock ? findOutside(source, '}', end + 1) : end
    const prelude = source.slice(start, end).trim()
    const body = source.slice(end + 1, close)
    if (isAtRule) sheets.push(readAtRule(prelude, body, depth))
    else if (hasBlock) sheets.push(readRule(prelude, body))
    position = close + 1
  }
  return { rules: sheets.flatMap(({ rules }) => rules), unsupported: sheets.flatMap(({ unsupported }) => unsupported) }
}
