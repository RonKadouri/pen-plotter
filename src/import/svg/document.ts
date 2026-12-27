import { ImportError } from './errors'
import { XLINK_NAMESPACE } from './namespaces'

const MAX_CHARACTERS = 60_000_000

/**
 * What may stand before the root element: white space, instructions, comments and a DOCTYPE with its entities.
 * Every piece can match in one way only. Otherwise a damaged file could keep the expression busy for hours.
 */
const INSTRUCTION = String.raw`<\?[^?]*(?:\?(?!>)[^?]*)*\?>`
const COMMENT = String.raw`<!--[^-]*(?:-(?!->)[^-]*)*-->`
const QUOTED = String.raw`"[^"]*"|'[^']*'`
const ENTITIES = String.raw`\[(?:${COMMENT}|${QUOTED}|[^\]"'<]|<(?!!--))*\]`
const DOCTYPE = String.raw`<!DOCTYPE(?:${QUOTED}|${ENTITIES}|[^>["'])*>`
const ROOT_TAG = new RegExp(String.raw`^(?:\s|${INSTRUCTION}|${COMMENT}|${DOCTYPE})*<[^\s/>!?]+`)

/** Null when the text is not well-formed. Browsers say so by putting a `parsererror` element into the result. */
function parseXml(text: string): Element | null {
  const parsed = new DOMParser().parseFromString(text, 'image/svg+xml')
  const hasFailed = parsed.getElementsByTagNameNS('*', 'parsererror').length > 0
  return hasFailed ? null : parsed.documentElement
}

/** Many files use `xlink:href` but lost the line that says what `xlink` is. */
const declareXlink = (text: string): string =>
  text.replace(ROOT_TAG, (upToName) => `${upToName} xmlns:xlink="${XLINK_NAMESPACE}"`)

/** Parses the text and returns its `svg` element, which is never attached to the page. */
export function parseSvgDocument(text: string): Element {
  if (text.length > MAX_CHARACTERS) {
    throw new ImportError('too-large', `The file has more than ${MAX_CHARACTERS / 1e6} million characters.`)
  }
  // XML allows nothing before its first line, but a stray blank line there is easy to forgive.
  const source = text.trimStart()
  const root = parseXml(source) ?? (source.includes('xlink:') ? parseXml(declareXlink(source)) : null)
  if (!root) throw new ImportError('bad-xml', 'The file is not valid XML, so it cannot be read.')
  if (root.localName !== 'svg') {
    throw new ImportError('not-svg', `The file is not an SVG drawing: its outermost element is <${root.localName}>.`)
  }
  return root
}
