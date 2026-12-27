import type { Point } from '../../core/types'
import { readAspectRatio, readViewBox } from './attributes'
import type { Border } from './cut'
import { bordersOf } from './cut'
import type { Matrix } from './matrix'
import { applyMatrix, multiply, scaling, translation } from './matrix'
import { transformOf } from './position'
import { isLetOut } from './properties'
import type { Style } from './style'
import type { Length } from './units'
import { MM_PER_PX, parseLength } from './units'
import type { Size } from './viewport'
import { fitViewBox, rootSize } from './viewport'
import type { Warn } from './warnings'

/** The page that the outermost `svg` describes. */
export interface Page {
  /** From the user units of the drawing to millimetres. */
  readonly matrix: Matrix
  /** The size of the page in user units. */
  readonly viewport: Size
  /** The corners in millimetres, in order around the part of the page the drawing is fitted to. */
  readonly corners: readonly Point[]
  /** What lies beyond them is off the page. None when the drawing asks to be shown beyond its page. */
  readonly borders: readonly Border[]
}

/** Ink may stick out of the page by this share of its size before it is worth a word. */
const OVERHANG = 0.01

/**
 * Only a real length says how large the drawing is meant to be. A style of `width: 100%` stretches it to its window,
 * so what the attribute says still counts. A size of zero or less counts as missing.
 */
function readSide(root: Element, name: 'width' | 'height', style: Style, warn: Warn): Length | null {
  const written = [style[name], root.getAttribute(name)?.trim() ?? ''].filter((text) => text !== '' && text !== 'auto')
  const lengths = written.map(parseLength)
  if (lengths.some((length) => length === null || length.value <= 0)) warn('bad-value', name)
  return lengths.find((length) => length !== null && length.value > 0 && length.unit !== '%') ?? null
}

const cornersOf = (left: number, top: number, right: number, bottom: number): readonly Point[] => [
  { x: left, y: top },
  { x: right, y: top },
  { x: right, y: bottom },
  { x: left, y: bottom },
]

/** The view box may be smaller than the page or stick out of it. What counts is the part they share. */
function sharedCorners(matrix: Matrix, viewport: Size, box: Point, size: Size): readonly Point[] {
  const from = applyMatrix(matrix, box)
  const to = applyMatrix(matrix, { x: box.x + viewport.width, y: box.y + viewport.height })
  return cornersOf(
    Math.max(0, from.x),
    Math.max(0, from.y),
    Math.min(size.width, to.x),
    Math.min(size.height, to.y),
  )
}

function bordersAround(moved: Matrix, { width, height }: Size): readonly Border[] {
  const start = translation(-width * OVERHANG, -height * OVERHANG)
  return bordersOf(multiply(moved, start), { width: width * (1 + 2 * OVERHANG), height: height * (1 + 2 * OVERHANG) })
}

export function readPage(root: Element, style: Style, warn: Warn): Page {
  const viewBox = readViewBox(root, warn)
  const aspect = readAspectRatio(root, warn)
  const size = rootSize(readSide(root, 'width', style, warn), readSide(root, 'height', style, warn), viewBox)
  const sizeInPixels = { width: size.width / MM_PER_PX, height: size.height / MM_PER_PX }
  const fitted = viewBox ? fitViewBox(viewBox, size, aspect) : scaling(MM_PER_PX, MM_PER_PX)
  const viewport = viewBox ?? sizeInPixels

  // A transform on the root moves the finished page, and is written in pixels whatever the view box says.
  const [a, b, c, d, e, f] = transformOf(root, { style, viewport: sizeInPixels, warn })
  const moved: Matrix = [a, b, c, d, e * MM_PER_PX, f * MM_PER_PX]
  const corners = sharedCorners(fitted, viewport, viewBox ?? { x: 0, y: 0 }, size)
  return {
    matrix: multiply(moved, fitted),
    viewport,
    corners: corners.map((corner) => applyMatrix(moved, corner)),
    borders: isLetOut(style.overflow) ? [] : bordersAround(moved, size),
  }
}
