import { isPropertyName } from './properties'
import type { Style } from './style'
import { parseLength, toPixels } from './units'
import type { AspectRatio, Size, ViewBox } from './viewport'
import { DEFAULT_ASPECT, parseAspectRatio, parseViewBox } from './viewport'
import type { Warn } from './warnings'

/** What an element needs around it before its lengths mean anything. */
export interface Setting {
  readonly style: Style
  /** What percentages refer to, in user units. */
  readonly viewport: Size
  readonly warn: Warn
}

/** Null when there is no view box, and with a warning when there is one that makes no sense. */
export function readViewBox(element: Element, warn: Warn): ViewBox | null {
  const written = element.getAttribute('viewBox')?.trim()
  if (!written) return null
  const box = parseViewBox(written)
  if (!box) warn('bad-value', 'viewBox')
  return box
}

export function readAspectRatio(element: Element, warn: Warn): AspectRatio {
  const written = element.getAttribute('preserveAspectRatio')?.trim()
  if (!written) return DEFAULT_ASPECT
  const aspect = parseAspectRatio(written)
  if (!aspect) warn('bad-value', 'preserveAspectRatio')
  return aspect ?? DEFAULT_ASPECT
}

type Base = (viewport: Size) => number

interface LengthRule {
  /** The length that 100% stands for. */
  readonly base: Base
  readonly isSize: boolean
}

const ofWidth: Base = ({ width }) => width
const ofHeight: Base = ({ height }) => height
/** SVG's middle way for lengths that are neither across nor down. */
const ofDiagonal: Base = ({ width, height }) => Math.hypot(width, height) / Math.SQRT2

const position = (base: Base): LengthRule => ({ base, isSize: false })
const size = (base: Base): LengthRule => ({ base, isSize: true })

const LENGTHS = {
  x: position(ofWidth),
  y: position(ofHeight),
  x1: position(ofWidth),
  y1: position(ofHeight),
  x2: position(ofWidth),
  y2: position(ofHeight),
  cx: position(ofWidth),
  cy: position(ofHeight),
  width: size(ofWidth),
  height: size(ofHeight),
  r: size(ofDiagonal),
  rx: size(ofWidth),
  ry: size(ofHeight),
} satisfies Readonly<Record<string, LengthRule>>

export type LengthName = keyof typeof LENGTHS

/** A length in user units. Null when it is empty, `auto` or missing, and with a warning when it makes no sense. */
function toUserUnits(written: string, name: LengthName, { viewport, warn }: Setting): number | null {
  if (written === '' || written === 'auto') return null
  const length = parseLength(written)
  const { base, isSize } = LENGTHS[name]
  if (!length || (isSize && length.value < 0)) {
    warn('bad-value', name)
    return null
  }
  return toPixels(length, base(viewport))
}

/** What the attribute says. Browsers let nothing else size a symbol, a `use` or an `svg` inside the page. */
export const readAttribute = (element: Element, name: LengthName, setting: Setting): number | null =>
  toUserUnits(element.getAttribute(name)?.trim() ?? '', name, setting)

/** What CSS says, or else the attribute. */
export function readLength(element: Element, name: LengthName, setting: Setting): number | null {
  const fromCss = isPropertyName(name) ? setting.style[name] : ''
  return fromCss === '' ? readAttribute(element, name, setting) : toUserUnits(fromCss, name, setting)
}
