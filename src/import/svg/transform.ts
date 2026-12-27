import type { Point } from '../../core/types'
import type { Matrix } from './matrix'
import { IDENTITY, multiply, rotation, scaling, skewing, translation } from './matrix'
import { NUMBER, readNumbers } from './numbers'
import { parseLength, toPixels } from './units'
import type { Size } from './viewport'

/**
 * SVG's `transform` attribute and the CSS property of the same name look alike but have
 * different grammars, and browsers drop the whole value at the first mistake in either.
 */
interface TransformFunction {
  readonly argCounts: readonly number[]
  readonly build: (...args: number[]) => Matrix
}

type ArgKind = 'number' | 'length' | 'angle'

interface CssFunction extends TransformFunction {
  readonly argKind: ArgKind
}

const toMatrix = (a: number, b: number, c: number, d: number, e: number, f: number): Matrix => [a, b, c, d, e, f]

const translate = (x: number, y = 0): Matrix => translation(x, y)

const scale = (x: number, y = x): Matrix => scaling(x, y)

const rotateAround = (degrees: number, x = 0, y = 0): Matrix =>
  multiply(multiply(translation(x, y), rotation(degrees)), translation(-x, -y))

const ATTRIBUTE_FUNCTIONS: ReadonlyMap<string, TransformFunction> = new Map([
  ['matrix', { argCounts: [6], build: toMatrix }],
  ['translate', { argCounts: [1, 2], build: translate }],
  ['scale', { argCounts: [1, 2], build: scale }],
  ['rotate', { argCounts: [1, 3], build: rotateAround }],
  ['skewX', { argCounts: [1], build: (degrees: number) => skewing(degrees, 0) }],
  ['skewY', { argCounts: [1], build: (degrees: number) => skewing(0, degrees) }],
])

const CSS_FUNCTIONS: ReadonlyMap<string, CssFunction> = new Map<string, CssFunction>([
  ['matrix', { argKind: 'number', argCounts: [6], build: toMatrix }],
  ['translate', { argKind: 'length', argCounts: [1, 2], build: translate }],
  ['translatex', { argKind: 'length', argCounts: [1], build: (x: number) => translation(x, 0) }],
  ['translatey', { argKind: 'length', argCounts: [1], build: (y: number) => translation(0, y) }],
  ['scale', { argKind: 'number', argCounts: [1, 2], build: scale }],
  ['scalex', { argKind: 'number', argCounts: [1], build: (x: number) => scaling(x, 1) }],
  ['scaley', { argKind: 'number', argCounts: [1], build: (y: number) => scaling(1, y) }],
  ['rotate', { argKind: 'angle', argCounts: [1], build: (degrees: number) => rotation(degrees) }],
  ['skew', { argKind: 'angle', argCounts: [1, 2], build: (x: number, y = 0) => skewing(x, y) }],
  ['skewx', { argKind: 'angle', argCounts: [1], build: (degrees: number) => skewing(degrees, 0) }],
  ['skewy', { argKind: 'angle', argCounts: [1], build: (degrees: number) => skewing(0, degrees) }],
  // In 3D, but still in the plane of the paper. Web pages like them for speed. Depth changes nothing there.
  ['translate3d', { argKind: 'length', argCounts: [3], build: translate }],
  ['translatez', { argKind: 'length', argCounts: [1], build: () => IDENTITY }],
  ['scale3d', { argKind: 'number', argCounts: [3], build: scale }],
  ['scalez', { argKind: 'number', argCounts: [1], build: () => IDENTITY }],
  ['rotatez', { argKind: 'angle', argCounts: [1], build: (degrees: number) => rotation(degrees) }],
])

/** One comma may stand between two functions, but not before the first or after the last. */
const ATTRIBUTE_SYNTAX = /([a-z]+)\s*\(([^()]*)\)\s*(?:,\s*(?=[a-z]))?/iy
const CSS_SYNTAX = /([a-z\d]+)\(([^()]*)\)\s*/iy

const DEGREES_PER_UNIT: Readonly<Record<string, number>> = { deg: 1, grad: 0.9, turn: 360, rad: 180 / Math.PI }
const ANGLE = new RegExp(`^(${NUMBER})(deg|grad|turn|rad)$`, 'i')
const RATIO = new RegExp(`^(${NUMBER})(%?)$`)
const ZERO = /^[+-]?0*\.?0+$/
const HAS_UNIT = /[a-z%]$/i

/** Reads `name(arguments)` until the text ends. Null when anything else gets in the way. */
function compose(
  text: string,
  syntax: RegExp,
  read: (name: string, args: string) => Matrix | null,
): Matrix | null {
  let result = IDENTITY
  let position = 0
  while (position < text.length) {
    syntax.lastIndex = position
    const match = syntax.exec(text)
    const next = match && read(match[1], match[2])
    if (!next) return null
    result = multiply(result, next)
    position = syntax.lastIndex
  }
  return result
}

function readAttributeFunction(name: string, args: string): Matrix | null {
  const found = ATTRIBUTE_FUNCTIONS.get(name)
  const { numbers, isComplete } = readNumbers(args)
  return found && isComplete && found.argCounts.includes(numbers.length) ? found.build(...numbers) : null
}

/** The `transform` attribute, in user units and degrees. Null when it is malformed. */
export function parseTransformAttribute(text: string): Matrix | null {
  const list = text.trim()
  return list === 'none' ? IDENTITY : compose(list, ATTRIBUTE_SYNTAX, readAttributeFunction)
}

function readAngle(text: string): number | null {
  const match = ANGLE.exec(text)
  if (!match) return ZERO.test(text) ? 0 : null
  return Number(match[1]) * DEGREES_PER_UNIT[match[2].toLowerCase()]
}

function readRatio(text: string): number | null {
  const match = RATIO.exec(text)
  if (!match) return null
  return match[2] ? Number(match[1]) / 100 : Number(match[1])
}

type ReadLength = (text: string, percentBase: number) => number | null

/** In an attribute a length without a unit is in user units. */
const readAttributeLength: ReadLength = (text, percentBase) => {
  const length = parseLength(text)
  return length && toPixels(length, percentBase)
}

/** CSS wants a unit on every length except zero. */
const readCssLength: ReadLength = (text, percentBase) => {
  const length = readAttributeLength(text, percentBase)
  return length === 0 || HAS_UNIT.test(text) ? length : null
}

function readCssArgument(kind: ArgKind, text: string, percentBase: number): number | null {
  if (kind === 'angle') return readAngle(text)
  return kind === 'length' ? readCssLength(text, percentBase) : readRatio(text)
}

/** What 100% stands for in an argument of a function. Depth cannot be a percentage. */
function percentBaseOf(name: string, index: number, { width, height }: Size): number {
  if (name === 'translatez' || index === 2) return Number.NaN
  return name === 'translatey' || index === 1 ? height : width
}

/**
 * The CSS `transform` property. `box` is what percentages refer to. Null when it is malformed, or when it turns the
 * drawing out of the plane of the paper.
 */
export function parseCssTransform(text: string, box: Size): Matrix | null {
  const list = text.trim().toLowerCase()
  if (list === 'none') return IDENTITY
  if (list === '') return null
  return compose(list, CSS_SYNTAX, (name, args) => {
    const found = CSS_FUNCTIONS.get(name)
    if (!found) return null
    const values = args
      .split(',')
      .map((arg, index) => readCssArgument(found.argKind, arg.trim(), percentBaseOf(name, index, box)))
    const numbers = values.filter((value): value is number => value !== null && Number.isFinite(value))
    const isSound = numbers.length === values.length && found.argCounts.includes(numbers.length)
    return isSound ? found.build(...numbers) : null
  })
}

const ACROSS: ReadonlyMap<string, string> = new Map([
  ['left', '0%'],
  ['center', '50%'],
  ['right', '100%'],
])
const DOWN: ReadonlyMap<string, string> = new Map([
  ['top', '0%'],
  ['center', '50%'],
  ['bottom', '100%'],
])

function parseOrigin(text: string, box: Size, readLength: ReadLength): Point | null {
  // A side that is not mentioned is centred. The depth has to be sound, although a flat drawing has none.
  const [first, second = 'center', depth = '0', ...rest] = text.trim().toLowerCase().split(/\s+/)
  // Two words may come in either order.
  const [across, down] = DOWN.has(first) && ACROSS.has(second) ? [second, first] : [first, second]
  const x = readLength(ACROSS.get(across) ?? across, box.width)
  const y = readLength(DOWN.get(down) ?? down, box.height)
  if (x === null || y === null || readLength(depth, 0) === null || rest.length > 0) return null
  return { x, y }
}

/** The pivot of a transform as CSS writes it, in user units. Null when it is malformed. */
export const parseCssOrigin = (text: string, box: Size): Point | null => parseOrigin(text, box, readCssLength)

/** The same as an attribute. */
export const parseOriginAttribute = (text: string, box: Size): Point | null =>
  parseOrigin(text, box, readAttributeLength)
