import { parseAlpha, parsePaint } from './paint'
import { parseCssOrigin, parseCssTransform } from './transform'
import { parseLength } from './units'

type Check = (value: string) => boolean

/** The CSS properties that decide what a pen draws. All others are ignored without a word. */
interface Property {
  /** What it is when nobody sets it. Empty for "not set in CSS, look at the attribute". */
  readonly initial: string
  /** What the keyword `initial` makes of it. That is a value like any other, and the attribute has no say. */
  readonly reset: string
  readonly isInherited: boolean
  /** Whether the attribute of the same name means the same thing. */
  readonly isAttribute: boolean
  readonly isValid: Check
}

const own = (initial: string, isValid: Check): Property => ({
  initial,
  reset: initial,
  isInherited: false,
  isAttribute: true,
  isValid,
})

/** Every element inside a group reads the group's values again. One without end would keep a browser busy for hours. */
const LONGEST_INHERITED = 2000

const inherited = (initial: string, isValid: Check): Property => ({
  ...own(initial, (value) => value.length <= LONGEST_INHERITED && isValid(value)),
  isInherited: true,
})
const cssOnly = (initial: string, isValid: Check): Property => ({ ...own(initial, isValid), isAttribute: false })
/** Beats an attribute of the same name, which has a grammar of its own and is read elsewhere. */
const overAttribute = (reset: string, isValid: Check): Property => ({ ...cssOnly('', isValid), reset })

/** For values that are only looked at to see whether there is one. */
const isAnything: Check = (value) => value !== ''
const isOneOf =
  (...words: readonly string[]): Check =>
  (value) =>
    words.includes(value)

const isPaint: Check = (value) => parsePaint(value) !== null
const isColor: Check = (value) => ['color', 'current'].includes(parsePaint(value)?.kind ?? '')
const isAlpha: Check = (value) => parseAlpha(value) !== null
const isExtent: Check = (value) => (parseLength(value)?.value ?? -1) >= 0
const isPosition: Check = (value) => parseLength(value) !== null
const isSize: Check = (value) => value === 'auto' || isExtent(value)
const isDashes: Check = (value) => value === 'none' || value.split(/[\s,]+/).every(isExtent)
const isMarker: Check = (value) => value === 'none' || /^url\(.*\)$/i.test(value)
const isDisplay: Check = (value) =>
  /^(?:none|contents|(?:inline|block|flow|list-item|run-in|compact|marker|table|flex|grid|ruby|math)\b.*)$/.test(value)

/** Sizes do not matter when only the grammar is being checked. */
const ANY_BOX = { width: 1, height: 1 }
const isTransform: Check = (value) => parseCssTransform(value, ANY_BOX) !== null
const isOrigin: Check = (value) => parseCssOrigin(value, ANY_BOX) !== null

const PROPERTIES = {
  color: inherited('black', isColor),
  fill: inherited('black', isPaint),
  stroke: inherited('none', isPaint),
  'fill-rule': inherited('nonzero', isOneOf('nonzero', 'evenodd')),
  'fill-opacity': inherited('1', isAlpha),
  'stroke-opacity': inherited('1', isAlpha),
  'stroke-width': inherited('1', isExtent),
  'stroke-linecap': inherited('butt', isOneOf('butt', 'round', 'square')),
  'vector-effect': own('none', isAnything),
  'stroke-dasharray': inherited('none', isDashes),
  visibility: inherited('visible', isOneOf('visible', 'hidden', 'collapse')),
  'marker-start': inherited('none', isMarker),
  'marker-mid': inherited('none', isMarker),
  'marker-end': inherited('none', isMarker),
  'stop-color': own('black', isColor),
  'stop-opacity': own('1', isAlpha),
  display: own('inline', isDisplay),
  opacity: own('1', isAlpha),
  overflow: own('visible', isAnything),
  'clip-path': own('none', isAnything),
  mask: own('none', isAnything),
  filter: own('none', isAnything),
  'mix-blend-mode': cssOnly('normal', isAnything),
  transform: overAttribute('none', isTransform),
  'transform-origin': overAttribute('50% 50%', isOrigin),
  'transform-box': cssOnly('view-box', isOneOf('view-box', 'fill-box', 'stroke-box', 'content-box', 'border-box')),
  // The page behind the drawing, which CSS can paint on the outermost `svg`. Its colour stands in here too.
  background: cssOnly('none', isAnything),
  'background-image': cssOnly('none', isAnything),
  // Lines that CSS can put around the page and around any element.
  border: cssOnly('none', isAnything),
  outline: cssOnly('none', isAnything),
  // Newer ways to move or shape an element. They are only recognised, so that using one gives a warning.
  translate: cssOnly('none', isAnything),
  rotate: cssOnly('none', isAnything),
  scale: cssOnly('none', isAnything),
  'offset-path': cssOnly('none', isAnything),
  d: cssOnly('none', isAnything),
  x: overAttribute('0', isPosition),
  y: overAttribute('0', isPosition),
  width: overAttribute('auto', isSize),
  height: overAttribute('auto', isSize),
  cx: overAttribute('0', isPosition),
  cy: overAttribute('0', isPosition),
  r: overAttribute('0', isExtent),
  rx: overAttribute('auto', isSize),
  ry: overAttribute('auto', isSize),
} satisfies Readonly<Record<string, Property>>

export type PropertyName = keyof typeof PROPERTIES

export const isPropertyName = (name: string): name is PropertyName => Object.hasOwn(PROPERTIES, name)

export const isPresentationAttribute = (name: string): name is PropertyName =>
  isPropertyName(name) && PROPERTIES[name].isAttribute

export const isInherited = (name: PropertyName): boolean => PROPERTIES[name].isInherited

export const initialValue = (name: PropertyName): string => PROPERTIES[name].initial

export const resetValue = (name: PropertyName): string => PROPERTIES[name].reset

const WIDE_KEYWORD = /^(?:inherit|initial|unset|revert|revert-layer)$/

export const isValidValue = (name: PropertyName, value: string): boolean =>
  WIDE_KEYWORD.test(value) || PROPERTIES[name].isValid(value)

export const PROPERTY_NAMES: readonly PropertyName[] = Object.keys(PROPERTIES).filter(isPropertyName)

/** What browsers set of their own accord, before the drawing has a say: they cut off every page inside the page. */
export const browserValues = ({ localName }: Element): Partial<Record<PropertyName, string>> =>
  localName === 'svg' || localName === 'symbol' ? CUT_OFF : NOTHING_SET

const CUT_OFF = { overflow: 'hidden' }
const NOTHING_SET = {}

/** Both ways can be given on their own. Browsers go by the first, sideways, and let either everything out or nothing. */
export const isLetOut = (overflow: string): boolean => /^visible(?:\s+(?:visible|clip))?$/.test(overflow)
